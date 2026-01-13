const mongoose = require("mongoose");
const logger = require("../utils/logger");

async function connectMongo() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI is required");

  mongoose.set("strictQuery", true);
  await mongoose.connect(uri, { autoIndex: true });

  logger.info({ msg: "MongoDB connected" });
}

module.exports = { connectMongo };
