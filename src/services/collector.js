const Campaign = require("../models/Campaign");
const Snapshot = require("../models/SnapshotCampaignMetrics");
const { fetchCampaignMetricsForAccount } = require("./tiktokClient");

async function collectForAccount(account) {
  const now = new Date();
  const { campaigns } = await fetchCampaignMetricsForAccount({ advertiser_id: account.advertiser_id });

  const bulkCampaign = Campaign.collection.initializeUnorderedBulkOp();
  const bulkSnapshots = Snapshot.collection.initializeUnorderedBulkOp();
  let hasCampaignOps = false;
  let hasSnapshotOps = false;

  for (const c of campaigns) {
    hasCampaignOps = true;
   bulkCampaign.find({
  account_id: account._id,
  tiktok_campaign_id: c.tiktok_campaign_id
})
.upsert()
.updateOne({
  $setOnInsert: {
    account_id: account._id,
    tiktok_campaign_id: c.tiktok_campaign_id,
    name: c.name,
    status: "active",
    protected: false,
    testing: false,
    created_at: now
  },
  $set: {
    updated_at: now
  }
});


    hasSnapshotOps = true;
    bulkSnapshots.insert({
      account_id: account._id,
      tiktok_campaign_id: c.tiktok_campaign_id,
      ts: now,
      spend: c.spend || 0,
      clicks: c.clicks || 0,
      button_clicks: c.button_clicks || 0,
      conversions: c.conversions || 0,
      value: c.value || 0,
      profit: typeof c.profit === "number" ? c.profit : (c.value || 0) - (c.spend || 0),
      raw_json: c.raw_json || null,
      is_valid: true,
      invalid_reason: ""
    });
  }

  if (hasCampaignOps) await bulkCampaign.execute()
  if (hasSnapshotOps) await bulkSnapshots.execute()
  return { ts: now, campaign_count: campaigns.length };
}

module.exports = { collectForAccount };
