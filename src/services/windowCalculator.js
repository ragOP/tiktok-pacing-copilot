const mongoose = require("mongoose");
const Snapshot = require("../models/SnapshotCampaignMetrics");
const Rollup = require("../models/RollupCampaignWindows");

function delta(curr, prev) {
  if (!curr || !prev) return null;
  const fields = ["spend", "clicks", "button_clicks", "conversions", "value", "profit"];
  const d = {};
  for (const f of fields) d[f] = (curr[f] ?? 0) - (prev[f] ?? 0);
  return d;
}

function hasNegative(d) {
  if (!d) return false;
  return Object.values(d).some((v) => v < -1e-9);
}

function safeDiv(a, b) {
  if (!b || b <= 0) return null;
  return a / b;
}

async function computeRollupsForAccount(accountId, cadenceMinutes) {
  const accountOid = typeof accountId === "string" ? new mongoose.Types.ObjectId(accountId) : accountId;

  const since = new Date(Date.now() - 8 * 60 * 60 * 1000);

  const snaps = await Snapshot.find({ account_id: accountOid, ts: { $gte: since } })
    .sort({ ts: -1 })
    .lean();

  // Group last 4 snapshots per campaign
  const byCampaign = new Map();
  for (const s of snaps) {
    if (!byCampaign.has(s.tiktok_campaign_id)) byCampaign.set(s.tiktok_campaign_id, []);
    const arr = byCampaign.get(s.tiktok_campaign_id);
    if (arr.length < 4) arr.push(s);
  }

  const results = [];

  for (const [cid, arr] of byCampaign.entries()) {
    const s0 = arr[0],
      s1 = arr[1],
      s2 = arr[2],
      s3 = arr[3];

    // Need at least 2 snapshots to compute W0
    if (!s0 || !s1) {
      results.push({ tiktok_campaign_id: cid, rollup: null, stale: true });
      continue;
    }

    // W0 = s0 - s1 (0-30m)
    // W1 = s1 - s2 (30-60m)
    // W2 = s2 - s3 (60-90m)
    const d0 = delta(s0, s1);
    const d1 = s2 ? delta(s1, s2) : null;
    const d2 = s3 ? delta(s2, s3) : null;

    /**
     * ✅ IMPORTANT FIX:
     * Only block if W0 is negative.
     * W1/W2 can be negative right after restarts (older snapshots have higher totals).
     * In that case, ignore W1/W2 and still write rollups for W0.
     */
    if (hasNegative(d0)) {
      results.push({ tiktok_campaign_id: cid, rollup: null, stale: true, reset_detected: true });
      continue;
    }

    const d1Safe = d1 && !hasNegative(d1) ? d1 : null;
    const d2Safe = d2 && !hasNegative(d2) ? d2 : null;

    const spend_w0 = d0?.spend ?? 0;
    const spend_w1 = d1Safe?.spend ?? 0;
    const spend_w2 = d2Safe?.spend ?? 0;

    const button_clicks_w0 = d0?.button_clicks ?? 0;

    const rollup = {
      account_id: accountOid,
      tiktok_campaign_id: cid,
      ts: s0.ts,

      spend_w0,
      spend_w1,
      spend_w2,

      clicks_w0: d0?.clicks ?? 0,
      button_clicks_w0,

      conversions_w1: d1Safe?.conversions ?? 0,
      conversions_w2: d2Safe?.conversions ?? 0,

      value_w1: d1Safe?.value ?? 0,
      value_w2: d2Safe?.value ?? 0,

      profit_w1: d1Safe?.profit ?? ((d1Safe?.value ?? 0) - (d1Safe?.spend ?? 0)),
      profit_w2: d2Safe?.profit ?? ((d2Safe?.value ?? 0) - (d2Safe?.spend ?? 0)),

      cpbc_w0: safeDiv(spend_w0, button_clicks_w0),
      cpcv_w1: d1Safe ? safeDiv(d1Safe.spend ?? 0, d1Safe.conversions ?? 0) : null,
      cpcv_w2: d2Safe ? safeDiv(d2Safe.spend ?? 0, d2Safe.conversions ?? 0) : null,

      spend_velocity_per_min: spend_w0 / Math.max(1, cadenceMinutes),
    };

    results.push({ tiktok_campaign_id: cid, rollup, stale: false });
  }

  // ✅ Reliable Mongoose bulkWrite
  const ops = [];

  for (const r of results) {
    if (!r.rollup) continue;

    ops.push({
      updateOne: {
        filter: {
          account_id: accountOid,
          tiktok_campaign_id: r.tiktok_campaign_id,
          ts: r.rollup.ts,
        },
        update: {
          $setOnInsert: {
            account_id: accountOid,
            tiktok_campaign_id: r.tiktok_campaign_id,
            ts: r.rollup.ts,
            status: "WAIT",
            suggested_action: "DO_NOTHING",
            reason: "Pending judgment",
            confidence_score: 0,
          },
          $set: {
            spend_w0: r.rollup.spend_w0,
            spend_w1: r.rollup.spend_w1,
            spend_w2: r.rollup.spend_w2,

            clicks_w0: r.rollup.clicks_w0,
            button_clicks_w0: r.rollup.button_clicks_w0,

            conversions_w1: r.rollup.conversions_w1,
            conversions_w2: r.rollup.conversions_w2,

            value_w1: r.rollup.value_w1,
            value_w2: r.rollup.value_w2,

            profit_w1: r.rollup.profit_w1,
            profit_w2: r.rollup.profit_w2,

            cpbc_w0: r.rollup.cpbc_w0,
            cpcv_w1: r.rollup.cpcv_w1,
            cpcv_w2: r.rollup.cpcv_w2,

            spend_velocity_per_min: r.rollup.spend_velocity_per_min,
          },
        },
        upsert: true,
      },
    });
  }

  if (ops.length) {
    await Rollup.bulkWrite(ops, { ordered: false });
  }

  return {
    snapsFound: snaps.length,
    campaignGroups: byCampaign.size,
    rollupsBuilt: results.filter((x) => !!x.rollup).length,
    opsCount: ops.length,
  };
}

module.exports = { computeRollupsForAccount };
