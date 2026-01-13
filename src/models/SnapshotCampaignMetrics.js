const mongoose = require("mongoose");

const SnapshotSchema = new mongoose.Schema(
  {
    account_id: { type: mongoose.Schema.Types.ObjectId, ref: "Account", required: true, index: true },
    tiktok_campaign_id: { type: String, required: true, index: true },
    ts: { type: Date, required: true, index: true },

    spend: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },
    button_clicks: { type: Number, default: 0 },
    conversions: { type: Number, default: 0 },
    value: { type: Number, default: 0 },
    profit: { type: Number, default: 0 },

    raw_json: { type: Object, default: null },
    is_valid: { type: Boolean, default: true },
    invalid_reason: { type: String, default: "" }
  },
  { timestamps: false }
);

SnapshotSchema.index({ account_id: 1, tiktok_campaign_id: 1, ts: -1 });

module.exports = mongoose.model("SnapshotCampaignMetrics", SnapshotSchema);
