const express = require("express");
const c = require("../../Controller/V1/Place");

const router = express.Router();

router.get("/search", c.search);
router.get("/reverse", c.reverse);
router.get("/states", c.states);
router.get("/cities", c.cities);

module.exports = router;
