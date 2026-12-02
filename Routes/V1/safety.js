const express = require("express");
const c = require("../../Controller/V1/Safety");

const router = express.Router();

router.get("/block", c.blockedList);
router.post("/block", c.block);
router.delete("/block/:targetUserId", c.unblock);

router.get("/report/reasons", c.reportReasons);
router.post("/report", c.report);

router.get("/notifications", c.notifications);
router.patch("/notifications/read", c.markNotificationsRead);

module.exports = router;
