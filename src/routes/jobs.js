const router = require("express").Router();
const { runCadence } = require("../jobs/runCadence");

router.post("/jobs/pull-now", async (req, res) => {
  const result = await runCadence();
  res.json(result);
});

module.exports = router;
