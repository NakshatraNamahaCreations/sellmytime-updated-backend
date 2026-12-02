const express = require("express");
const c = require("../../Controller/V1/Request");

const router = express.Router();

router.get("/:experience/received", c.received);
router.get("/:experience/sent", c.sent);
router.get("/:experience/counts", c.counts);
router.post("/:experience", c.sendRequest);
router.patch("/:experience/:requestId/accept", c.accept);
router.patch("/:experience/:requestId/decline", c.decline);
router.patch("/:experience/:requestId/withdraw", c.withdraw);

module.exports = router;
