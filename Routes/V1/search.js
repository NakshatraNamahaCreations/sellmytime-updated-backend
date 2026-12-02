const express = require("express");
const c = require("../../Controller/V1/Search");

const router = express.Router();

// Longer path first so it is not captured by the list route.
router.get("/:experience/profile/:profileId", c.viewProfile);
router.get("/:experience", c.search);

module.exports = router;
