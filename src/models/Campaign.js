const mongoose = require("mongoose");

const CampaignSchema = new mongoose.Schema(
  {
    account_id: { type: mongoose.Schema.Types.ObjectId, ref: "Account", required: true, index: true },
    tiktok_campaign_id: { type: String, required: true, index: true },
    name: { type: String, required: true },
    status: { type: String, enum: ["active", "paused"], default: "active", index: true },
    protected: { type: Boolean, default: false, index: true },
    testing: { type: Boolean, default: false, index: true }
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

CampaignSchema.index({ account_id: 1, tiktok_campaign_id: 1 }, { unique: true });

module.exports = mongoose.model("Campaign", CampaignSchema);
