const router = require("express").Router();
const { z } = require("zod");
const Account = require("../models/Account");
const Campaign = require("../models/Campaign");
const ConfigAccount = require("../models/ConfigAccount");
const ConfigCampaignOverride = require("../models/ConfigCampaignOverride");
const defaults = require("../config/defaults");

router.post("/admin/accounts", async (req, res) => {
  const schema = z.object({
    advertiser_id: z.string().min(1),
    name: z.string().min(1),
    slack_webhook_url: z.string().optional().default("")
  });
  const p = schema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ ok: false, error: p.error.flatten() });

  const acc = await Account.findOneAndUpdate(
    { advertiser_id: p.data.advertiser_id },
    { $set: { name: p.data.name, slack_webhook_url: p.data.slack_webhook_url, status: "active" } },
    { upsert: true, new: true }
  );

  const existing = await ConfigAccount.find({ account_id: acc._id }).lean();
  if (!existing.length) {
    await ConfigAccount.insertMany(Object.entries(defaults).map(([key, value]) => ({
      account_id: acc._id,
      key,
      value
    })));
  }

  res.json({ ok: true, account: acc });
});

router.post("/admin/accounts/:id/config", async (req, res) => {
  const schema = z.object({ key: z.string().min(1), value: z.any() });
  const p = schema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ ok: false, error: p.error.flatten() });

  const row = await ConfigAccount.findOneAndUpdate(
    { account_id: req.params.id, key: p.data.key },
    { $set: { value: p.data.value } },
    { upsert: true, new: true }
  );

  res.json({ ok: true, config: row });
});

router.post("/admin/accounts/:id/overrides/:tiktok_campaign_id", async (req, res) => {
  const schema = z.object({ key: z.string().min(1), value: z.any() });
  const p = schema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ ok: false, error: p.error.flatten() });

  const row = await ConfigCampaignOverride.findOneAndUpdate(
    { account_id: req.params.id, tiktok_campaign_id: req.params.tiktok_campaign_id, key: p.data.key },
    { $set: { value: p.data.value } },
    { upsert: true, new: true }
  );

  res.json({ ok: true, override: row });
});

router.post("/admin/campaigns/:id/flags", async (req, res) => {
  const schema = z.object({
    protected: z.boolean().optional(),
    testing: z.boolean().optional(),
    status: z.enum(["active", "paused"]).optional()
  });
  const p = schema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ ok: false, error: p.error.flatten() });

  const row = await Campaign.findByIdAndUpdate(req.params.id, { $set: p.data }, { new: true }).lean();
  if (!row) return res.status(404).json({ ok: false, error: "Campaign not found" });

  res.json({ ok: true, campaign: row });
});

module.exports = router;
