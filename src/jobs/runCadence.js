const Account = require("../models/Account");
const defaults = require("../config/defaults");
const { getAccountConfig } = require("../services/configService");
const { collectForAccount } = require("../services/collector");
const { computeRollupsForAccount } = require("../services/windowCalculator");
const { judgeLatestForAccount } = require("../services/judge");
const { notifyOnTransitions } = require("../services/notifier");
const logger = require("../utils/logger");

async function runOnceForAccount(account) {
  const cfg = await getAccountConfig(account._id);
  const cadenceMinutes = Number(cfg.cadence_minutes ?? defaults.cadence_minutes);

  const collected = await collectForAccount(account);
  await computeRollupsForAccount(account._id, cadenceMinutes);
  const updates = await judgeLatestForAccount(account._id);
  await notifyOnTransitions(account._id, updates);

  return { account_id: account._id, advertiser_id: account.advertiser_id, ...collected };
}

async function runCadence() {
  const accounts = await Account.find({ status: "active" }).lean();
  if (!accounts.length) {
    logger.warn({ msg: "No active accounts found. Create one via POST /admin/accounts or run npm run seed." });
    return { ok: true, accounts_processed: 0, results: [] };
  }

  const results = [];
  for (const a of accounts) {
    try {
      const r = await runOnceForAccount(a);
      results.push({ ok: true, ...r });
    } catch (e) {
      logger.error({ msg: "Account run failed", advertiser_id: a.advertiser_id, err: e.message });
      results.push({ ok: false, advertiser_id: a.advertiser_id, err: e.message });
    }
  }
  return { ok: true, accounts_processed: results.length, results };
}

module.exports = { runCadence, runOnceForAccount };
