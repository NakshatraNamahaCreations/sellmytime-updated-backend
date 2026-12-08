const express = require("express");
const c = require("../../Controller/V1/Search");

const router = express.Router();

// Longer paths first so they are not swallowed by shorter patterns.
router.post("/:experience/profile/:profileId/like", c.likeProfile);
router.get("/:experience/profile/:profileId", c.viewProfile);
router.get("/:experience", c.search);

module.exports = router;
