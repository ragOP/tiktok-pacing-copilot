const mongoose = require("mongoose");

const AccountSchema = new mongoose.Schema(
  {
    advertiser_id: { type: String, required: true, index: true },
    name: { type: String, required: true },
    status: { type: String, enum: ["active", "inactive"], default: "active", index: true },
    slack_webhook_url: { type: String, default: "" }
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

AccountSchema.index({ advertiser_id: 1 }, { unique: true });

module.exports = mongoose.model("Account", AccountSchema);
