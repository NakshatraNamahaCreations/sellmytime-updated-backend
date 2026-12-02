const express = require("express");
const c = require("../../Controller/V1/Auth");

const router = express.Router();

router.get("/meta", c.meta);
router.get("/bootstrap", c.bootstrap);
router.post("/eligibility", c.confirmEligibility);
router.post("/experience", c.setExperience);
router.get("/settings", c.getSettings);
router.patch("/settings", c.updateSettings);
router.post("/push-token", c.registerPush);
router.delete("/push-token", c.unregisterPush);
router.delete("/account", c.deleteAccount);

module.exports = router;
