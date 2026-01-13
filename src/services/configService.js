const defaults = require("../config/defaults");
const ConfigAccount = require("../models/ConfigAccount");
const ConfigCampaignOverride = require("../models/ConfigCampaignOverride");

async function getAccountConfig(accountId) {
  const rows = await ConfigAccount.find({ account_id: accountId }).lean();
  const cfg = { ...defaults };
  for (const r of rows) cfg[r.key] = r.value;
  return cfg;
}

async function getCampaignOverrides(accountId, tiktokCampaignId) {
  const rows = await ConfigCampaignOverride.find({
    account_id: accountId,
    tiktok_campaign_id: tiktokCampaignId
  }).lean();
  const ov = {};
  for (const r of rows) ov[r.key] = r.value;
  return ov;
}

async function getEffectiveConfig(accountId, tiktokCampaignId) {
  const cfg = await getAccountConfig(accountId);
  if (!tiktokCampaignId) return cfg;
  const ov = await getCampaignOverrides(accountId, tiktokCampaignId);
  return { ...cfg, ...ov };
}

module.exports = { getAccountConfig, getEffectiveConfig };
