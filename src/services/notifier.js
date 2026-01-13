const axios = require("axios");
const Rollup = require("../models/RollupCampaignWindows");
const Campaign = require("../models/Campaign");
const Account = require("../models/Account");
const logger = require("../utils/logger");

function slackEnabled() {
  return (process.env.SLACK_ENABLED || "false").toLowerCase() === "true";
}

function formatMoney(n) {
  if (n === null || n === undefined || !isFinite(n)) return "—";
  return `$${Number(n).toFixed(2)}`;
}

async function sendSlack(webhookUrl, text) {
  if (!webhookUrl) return;
  await axios.post(webhookUrl, { text }, { timeout: 8000 });
}

async function notifyOnTransitions(accountId, updates) {
  if (!slackEnabled()) return;

  const account = await Account.findById(accountId).lean();
  const webhook = account?.slack_webhook_url || process.env.SLACK_WEBHOOK_URL;
  if (!webhook) return;

  for (const u of updates) {
    const prev = await Rollup.findOne({
      account_id: accountId,
      tiktok_campaign_id: u.tiktok_campaign_id,
      ts: { $lt: u.ts }
    }).sort({ ts: -1 }).lean();

    const transitioned = !prev || prev.status !== u.status;
    const severe = u.status === "BLEEDING" || u.suggested_action === "PAUSE";
    if (!transitioned && !severe) continue;

    const camp = await Campaign.findOne({ account_id: accountId, tiktok_campaign_id: u.tiktok_campaign_id }).lean();
    const latest = await Rollup.findOne({ account_id: accountId, tiktok_campaign_id: u.tiktok_campaign_id, ts: u.ts }).lean();

    const msg = [
      "*TikTok Pacing Copilot*",
      `Account: *${account?.name || "Unknown"}*`,
      `Campaign: *${camp?.name || u.tiktok_campaign_id}*`,
      `Status: *${u.status}*  →  Action: *${u.suggested_action}*`,
      `W0: Spend ${formatMoney(latest?.spend_w0)} | CPBC ${latest?.cpbc_w0 ? latest.cpbc_w0.toFixed(2) : "—"} | Velocity $/min ${(latest?.spend_velocity_per_min ?? 0).toFixed(2)}`,
      `W1 CPCv: ${latest?.cpcv_w1 ? latest.cpcv_w1.toFixed(2) : "—"} | W2 CPCv: ${latest?.cpcv_w2 ? latest.cpcv_w2.toFixed(2) : "—"}`,
      `Reason: ${u.reason}`,
      `Confidence: ${(u.confidence_score * 100).toFixed(0)}%`
    ].join("\n");

    try {
      await sendSlack(webhook, msg);
    } catch (e) {
      logger.warn({ msg: "Slack send failed", err: e.message });
    }
  }
}

module.exports = { notifyOnTransitions };
