const router = require("express").Router();
const { z } = require("zod");
const mongoose = require("mongoose");
const Rollup = require("../models/RollupCampaignWindows");
const Campaign = require("../models/Campaign");

const qSchema = z.object({ account_id: z.string().min(1) });

function urgencyScore(r) {
  let s = 0;
  if (r.status === "BLEEDING") s += 100;
  if (r.suggested_action === "PAUSE") s += 30;
  if (r.suggested_action === "CUT_50") s += 20;
  if (r.status === "PENDING_PAYBACK") s += 10;
  s += Math.min(20, (r.spend_velocity_per_min ?? 0));
  s += Math.min(10, (r.spend_w0 ?? 0) / 10);
  return s;
}

router.get("/war-room", async (req, res) => {
  const parsed = qSchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: parsed.error.flatten() });

  const account_id = parsed.data.account_id;
  const accountObjId = new mongoose.Types.ObjectId(account_id);

  const latest = await Rollup.aggregate([
    { $match: { account_id: accountObjId } },
    { $sort: { ts: -1 } },
    { $group: { _id: "$tiktok_campaign_id", doc: { $first: "$$ROOT" } } },
    { $replaceRoot: { newRoot: "$doc" } }
  ]);

  const campaigns = await Campaign.find({ account_id }).lean();
  const byCid = new Map(campaigns.map(c => [c.tiktok_campaign_id, c]));

  const rows = latest.map(r => {
    const c = byCid.get(r.tiktok_campaign_id);
    return {
      campaign_id: c?._id || null,
      tiktok_campaign_id: r.tiktok_campaign_id,
      name: c?.name || r.tiktok_campaign_id,
      flags: { protected: !!c?.protected, testing: !!c?.testing },
      status: r.status,
      suggested_action: r.suggested_action,
      reason: r.reason,
      confidence_score: r.confidence_score,
      ts: r.ts,
      spend_w0: r.spend_w0,
      cpbc_w0: r.cpbc_w0,
      cpcv_w1: r.cpcv_w1,
      cpcv_w2: r.cpcv_w2,
      spend_velocity_per_min: r.spend_velocity_per_min
    };
  });

  rows.sort((a, b) => urgencyScore(b) - urgencyScore(a));
  res.json({ ok: true, account_id, count: rows.length, rows });
});

module.exports = router;
