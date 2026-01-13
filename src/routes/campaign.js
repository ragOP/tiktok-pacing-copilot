const router = require("express").Router();
const Rollup = require("../models/RollupCampaignWindows");
const Campaign = require("../models/Campaign");

router.get("/campaign/:id", async (req, res) => {
  const campaign = await Campaign.findById(req.params.id).lean();
  if (!campaign) return res.status(404).json({ ok: false, error: "Campaign not found" });

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const rollups = await Rollup.find({
    account_id: campaign.account_id,
    tiktok_campaign_id: campaign.tiktok_campaign_id,
    ts: { $gte: since }
  }).sort({ ts: -1 }).lean();

  res.json({
    ok: true,
    campaign: {
      id: campaign._id,
      name: campaign.name,
      tiktok_campaign_id: campaign.tiktok_campaign_id,
      flags: { protected: campaign.protected, testing: campaign.testing }
    },
    rollups
  });
});

module.exports = router;
