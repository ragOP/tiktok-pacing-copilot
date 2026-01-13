require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cron = require("node-cron");
const pinoHttp = require("pino-http");
const logger = require("./utils/logger");
const { connectMongo } = require("./db/connect");
const defaults = require("./config/defaults");

const health = require("./routes/health");
const jobs = require("./routes/jobs");
const warRoom = require("./routes/warRoom");
const campaign = require("./routes/campaign");
const admin = require("./routes/admin");
const debug = require("./routes/debug");

const { runCadence } = require("./jobs/runCadence");

async function main() {
  await connectMongo();

  const app = express();
  app.use(cors());
  app.use(helmet());
  app.use(express.json({ limit: "1mb" }));
  app.use(pinoHttp({ logger }));

  app.use(health);
  app.use(jobs);
  app.use(warRoom);
  app.use(campaign);
  app.use(admin);
  app.use(debug);

  app.use((err, req, res, next) => {
    logger.error({ msg: "Unhandled error", err: err.message });
    res.status(500).json({ ok: false, error: err.message });
  });

  const port = Number(process.env.PORT || 8080);
  app.listen(port, () => logger.info({ msg: `Server running on :${port}` }));

  const cadenceMinutes = Number(process.env.CADENCE_MINUTES || defaults.cadence_minutes);
  const expr = `*/${cadenceMinutes} * * * *`;

  cron.schedule(expr, async () => {
    try {
      logger.info({ msg: "Cadence job starting" });
      const result = await runCadence();
      logger.info({ msg: "Cadence job finished", result });
    } catch (e) {
      logger.error({ msg: "Cadence job failed", err: e.message });
    }
  });

  logger.info({ msg: `Scheduler active: ${expr}` });
}

main().catch((e) => {
  logger.error({ msg: "Fatal startup error", err: e.message });
  process.exit(1);
});
