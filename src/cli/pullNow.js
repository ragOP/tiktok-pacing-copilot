require("dotenv").config();
const { connectMongo } = require("../db/connect");
const { runCadence } = require("../jobs/runCadence");
const logger = require("../utils/logger");

(async () => {
  await connectMongo();
  const result = await runCadence();
  logger.info({ msg: "pull-now finished", result });
  process.exit(0);
})().catch((e) => {
  logger.error({ msg: "pull-now failed", err: e.message });
  process.exit(1);
});
