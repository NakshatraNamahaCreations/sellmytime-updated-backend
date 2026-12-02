const express = require("express");
const c = require("../../Controller/V1/Admin");

const router = express.Router();

router.get("/stats", c.stats);

router.get("/reports", c.listReports);
router.patch("/reports/:id", c.resolveReport);

router.get("/profiles", c.listProfiles);
router.patch("/profiles/:id/visibility", c.setProfileVisibility);

router.get("/users/:id", c.getUser);
router.patch("/users/:id/suspend", c.setUserSuspended);

module.exports = router;
