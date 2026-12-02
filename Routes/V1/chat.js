const express = require("express");
const c = require("../../Controller/V1/Chat");

const router = express.Router();

router.get("/:experience/unread", c.unreadCount);
router.get("/:experience", c.list);
router.get("/:experience/:connectionId/messages", c.messages);
router.post("/:experience/:connectionId/message", c.sendMessage);
router.patch("/:experience/:connectionId/disconnect", c.disconnect);

module.exports = router;
