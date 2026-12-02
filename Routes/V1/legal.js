const express = require("express");
const c = require("../../Controller/V1/Legal");

const router = express.Router();

// Specific routes first so "meta" is not swallowed by ":key".
router.get("/meta/support", c.support);
router.get("/", c.index);
router.get("/:key", c.getDocument);

module.exports = router;
