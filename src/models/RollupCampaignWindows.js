const mongoose = require("mongoose");

const RollupSchema = new mongoose.Schema(
  {
    account_id: { type: mongoose.Schema.Types.ObjectId, ref: "Account", required: true, index: true },
    tiktok_campaign_id: { type: String, required: true, index: true },
    ts: { type: Date, required: true, index: true },

    spend_w0: { type: Number, default: 0 },
    spend_w1: { type: Number, default: 0 },
    spend_w2: { type: Number, default: 0 },

    clicks_w0: { type: Number, default: 0 },
    button_clicks_w0: { type: Number, default: 0 },

    conversions_w1: { type: Number, default: 0 },
    conversions_w2: { type: Number, default: 0 },
    value_w1: { type: Number, default: 0 },
    value_w2: { type: Number, default: 0 },
    profit_w1: { type: Number, default: 0 },
    profit_w2: { type: Number, default: 0 },

    cpbc_w0: { type: Number, default: null },
    cpcv_w1: { type: Number, default: null },
    cpcv_w2: { type: Number, default: null },

    spend_velocity_per_min: { type: Number, default: 0 },

    status: { type: String, enum: ["WINNING","OK","PENDING_PAYBACK","BLEEDING","WAIT"], default: "WAIT", index: true },
    suggested_action: { type: String, enum: ["BOOST_50","CUT_50","PAUSE","DUPLICATE","DO_NOTHING"], default: "DO_NOTHING", index: true },
    reason: { type: String, default: "" },
    confidence_score: { type: Number, default: 0 }
  },
  { timestamps: false }
);

RollupSchema.index({ account_id: 1, tiktok_campaign_id: 1, ts: -1 });

module.exports = mongoose.model("RollupCampaignWindows", RollupSchema);
