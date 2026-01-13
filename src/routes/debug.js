const router = require("express").Router();
const { z } = require("zod");
const mongoose = require("mongoose");

const Snapshot = require("../models/SnapshotCampaignMetrics");
const Rollup = require("../models/RollupCampaignWindows");
const Campaign = require("../models/Campaign");

const qSchema = z.object({ account_id: z.string().min(1) });

router.get("/debug/stats", async (req, res) => {
  const parsed = qSchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: parsed.error.flatten() });

  const account_id = parsed.data.account_id;
  const oid = new mongoose.Types.ObjectId(account_id);

  const [snapshots, rollups, campaigns] = await Promise.all([
    Snapshot.countDocuments({ account_id: oid }),
    Rollup.countDocuments({ account_id: oid }),
    Campaign.countDocuments({ account_id: oid })
  ]);

  const snapCampaigns = await Snapshot.distinct("tiktok_campaign_id", { account_id: oid });
  const rollCampaigns = await Rollup.distinct("tiktok_campaign_id", { account_id: oid });

  res.json({
    ok: true,
    account_id,
    counts: { snapshots, rollups, campaigns },
    distinct: { snapshot_campaigns: snapCampaigns.length, rollup_campaigns: rollCampaigns.length }
  });
});
const { computeRollupsForAccount } = require("../services/windowCalculator");


router.get("/debug/recompute-rollups", async (req, res) => {
  const parsed = qSchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: parsed.error.flatten() });

  const account_id = parsed.data.account_id;
  const cadence = Number(req.query.cadence || 30);

  const result = await computeRollupsForAccount(account_id, cadence);

  const oid = new mongoose.Types.ObjectId(account_id);
  const rollups = await Rollup.countDocuments({ account_id: oid });

  res.json({ ok: true, account_id, cadence, compute: result, rollups_after: rollups });
});

module.exports = router;
