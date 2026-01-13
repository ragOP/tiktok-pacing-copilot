const mongoose = require("mongoose");

const ConfigSchema = new mongoose.Schema(
  {
    account_id: { type: mongoose.Schema.Types.ObjectId, ref: "Account", required: true, index: true },
    key: { type: String, required: true, index: true },
    value: { type: mongoose.Schema.Types.Mixed, required: true }
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
);

ConfigSchema.index({ account_id: 1, key: 1 }, { unique: true });

module.exports = mongoose.model("ConfigAccount", ConfigSchema);
