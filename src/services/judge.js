const Rollup = require("../models/RollupCampaignWindows");
const Campaign = require("../models/Campaign");
const { getEffectiveConfig } = require("./configService");

function safeNumber(n) {
  return typeof n === "number" && isFinite(n) ? n : null;
}

function minutesBetween(a, b) {
  return Math.abs(a.getTime() - b.getTime()) / 60000;
}

function isHighVelocity(vel) {
  return vel >= 2.0; // $2/min heuristic
}

function hasSufficientForCut(cfg, roll) {
  const clicksOk = (roll.button_clicks_w0 ?? 0) >= (cfg.min_clicks_for_cut ?? 0);
  const spendOk = (roll.spend_w0 ?? 0) >= (cfg.min_spend_for_cut ?? 0);
  return clicksOk && spendOk;
}

function computeConfidence(cfg, roll) {
  let score = 0.2;
  const hasW0 = (roll.spend_w0 ?? 0) > 0 || (roll.button_clicks_w0 ?? 0) > 0;
  const hasW1 = safeNumber(roll.cpcv_w1) !== null || (roll.conversions_w1 ?? 0) > 0;
  const hasW2 = safeNumber(roll.cpcv_w2) !== null || (roll.conversions_w2 ?? 0) > 0;

  if (hasW0) score += 0.2;
  if (hasW1) score += 0.3;
  if (hasW2) score += 0.2;

  const vol = Math.min(1, ((roll.button_clicks_w0 ?? 0) / Math.max(1, cfg.min_clicks_for_cut ?? 30)));
  score += 0.1 * vol;

  return Math.max(0, Math.min(1, score));
}

function determineStatus(cfg, roll) {
  const cpbc_w0 = safeNumber(roll.cpbc_w0);
  const cpcv_w1 = safeNumber(roll.cpcv_w1);
  const cpcv_w2 = safeNumber(roll.cpcv_w2);

  const w0Good = cpbc_w0 !== null && cpbc_w0 <= cfg.cpbc_max;

  const w1Good = cpcv_w1 !== null && cpcv_w1 < cfg.cpcv_break_even;
  const w2Good = cpcv_w2 !== null && cpcv_w2 < cfg.cpcv_break_even;

  const w1Bad = cpcv_w1 !== null && cpcv_w1 >= cfg.cpcv_break_even;
  const w2Bad = cpcv_w2 !== null && cpcv_w2 >= cfg.cpcv_break_even;

  if ((roll.spend_w0 ?? 0) < 1 && (roll.button_clicks_w0 ?? 0) < 3) return "WAIT";
  if (w0Good && (w1Good || w2Good)) return "WINNING";

  const noConfirmedGood = !(w1Good || w2Good);
  const noConfirmedBad = !(w1Bad || w2Bad);
  if (w0Good && noConfirmedGood && noConfirmedBad) return "PENDING_PAYBACK";

  const confirmedBad = (w1Bad || w2Bad);
  if (confirmedBad) return "BLEEDING";

  const velocity = roll.spend_velocity_per_min ?? 0;
  if (!w0Good && isHighVelocity(velocity)) return "BLEEDING";

  return "OK";
}

async function cooldownAllows(accountId, tiktokCampaignId, action, cfg, nowTs) {
  const last = await Rollup.findOne({
    account_id: accountId,
    tiktok_campaign_id: tiktokCampaignId,
    suggested_action: action
  }).sort({ ts: -1 }).lean();

  if (!last) return true;

  if (action === "BOOST_50" || action === "CUT_50" || action === "PAUSE") {
    return minutesBetween(nowTs, new Date(last.ts)) >= (cfg.cooldown_minutes_budget ?? 120);
  }
  if (action === "DUPLICATE") {
    return minutesBetween(nowTs, new Date(last.ts)) >= (cfg.cooldown_minutes_duplicate ?? 360);
  }
  return true;
}

async function determineAction(cfg, roll, campaign) {
  if (campaign?.protected || campaign?.testing) {
    return { action: "DO_NOTHING", reason: "Protected/testing campaign — no action suggested." };
  }

  if (roll.status === "WINNING") {
    const ok = await cooldownAllows(roll.account_id, roll.tiktok_campaign_id, "BOOST_50", cfg, roll.ts);
    if (ok) return { action: "BOOST_50", reason: "WINNING: W0 CPBC good + W1/W2 CPCv confirmed < break-even." };
    return { action: "DO_NOTHING", reason: "WINNING but budget-cooldown active." };
  }

  if (roll.status === "BLEEDING") {
    if (!hasSufficientForCut(cfg, roll)) {
      return { action: "DO_NOTHING", reason: "BLEEDING signals but insufficient clicks/spend to cut safely." };
    }

    const velocity = roll.spend_velocity_per_min ?? 0;
    const severe = (roll.cpcv_w1 ?? 0) >= (cfg.cpcv_break_even * 1.3) || (roll.cpcv_w2 ?? 0) >= (cfg.cpcv_break_even * 1.3);
    const highVel = isHighVelocity(velocity);

    if (severe && highVel) {
      const okPause = await cooldownAllows(roll.account_id, roll.tiktok_campaign_id, "PAUSE", cfg, roll.ts);
      if (okPause) return { action: "PAUSE", reason: "Severe BLEEDING + high velocity — suggest PAUSE." };
    }

    const okCut = await cooldownAllows(roll.account_id, roll.tiktok_campaign_id, "CUT_50", cfg, roll.ts);
    if (okCut) return { action: "CUT_50", reason: "BLEEDING confirmed after lag buffer — suggest cut budget -50%." };
    return { action: "DO_NOTHING", reason: "BLEEDING but budget-cooldown active." };
  }

  return { action: "DO_NOTHING", reason: "No confident action. Monitor and reassess next cadence." };
}

async function judgeLatestForAccount(accountId) {
  const latest = await Rollup.aggregate([
    { $match: { account_id: accountId } },
    { $sort: { ts: -1 } },
    { $group: { _id: "$tiktok_campaign_id", doc: { $first: "$$ROOT" } } },
    { $replaceRoot: { newRoot: "$doc" } }
  ]);

  const campaigns = await Campaign.find({ account_id: accountId }).lean();
  const byCid = new Map(campaigns.map(c => [c.tiktok_campaign_id, c]));

  const updates = [];
  for (const r of latest) {
    const cfg = await getEffectiveConfig(accountId, r.tiktok_campaign_id);
    const status = determineStatus(cfg, r);
    const campaign = byCid.get(r.tiktok_campaign_id);
    const { action, reason } = await determineAction(cfg, { ...r, status }, campaign);
    const confidence_score = computeConfidence(cfg, r);

    updates.push({
      account_id: accountId,
      tiktok_campaign_id: r.tiktok_campaign_id,
      ts: r.ts,
      status,
      suggested_action: action,
      reason,
      confidence_score
    });
  }

  const bulk = Rollup.collection.initializeUnorderedBulkOp();
  let hasOps = false;
  for (const u of updates) {
    hasOps = true;
    bulk.find({ account_id: u.account_id, tiktok_campaign_id: u.tiktok_campaign_id, ts: u.ts })
      .updateOne({ $set: { status: u.status, suggested_action: u.suggested_action, reason: u.reason, confidence_score: u.confidence_score } });
  }
  if (hasOps) await bulk.execute();

  return updates;
}

module.exports = { judgeLatestForAccount };
