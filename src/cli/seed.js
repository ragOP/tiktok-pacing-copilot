require("dotenv").config();
const { connectMongo } = require("../db/connect");
const Account = require("../models/Account");
const ConfigAccount = require("../models/ConfigAccount");
const defaults = require("../config/defaults");
const logger = require("../utils/logger");

(async () => {
  await connectMongo();

  const advertiser_id = process.env.SEED_ADVERTISER_ID || "DEMO_ADVERTISER";
  const name = process.env.SEED_ACCOUNT_NAME || "Demo Account";

  const acc = await Account.findOneAndUpdate(
    { advertiser_id },
    { $set: { name, status: "active", slack_webhook_url: process.env.SLACK_WEBHOOK_URL || "" } },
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

  logger.info({ msg: "Seeded account", account_id: acc._id.toString(), advertiser_id });
  process.exit(0);
})().catch((e) => {
  logger.error({ msg: "Seed failed", err: e.message });
  process.exit(1);
});
