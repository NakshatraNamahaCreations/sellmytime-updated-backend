const express = require("express");

/**
 * Sell My Time — Version 1 API, mounted at /api/v1.
 *
 * This module is self-contained and additive: it shares only the User, Otp,
 * Block and Notification models with the existing marketplace API, and adds
 * nothing to it. Nothing here touches payments, plans, bookings or ratings,
 * which the blueprint (page 13) excludes from version 1.
 */
const router = express.Router();

router.use("/auth", require("./auth"));
router.use("/profile", require("./profile"));
router.use("/search", require("./search"));
router.use("/request", require("./request"));
router.use("/chat", require("./chat"));
router.use("/safety", require("./safety"));
router.use("/place", require("./place"));
router.use("/legal", require("./legal"));
router.use("/admin", require("./admin"));

// Health probe for the app's connectivity / retry states.
router.get("/", (_req, res) =>
  res.json({
    success: true,
    message: "Sell My Time V1 API",
    experiences: ["companionship", "matrimony"],
    endpoints: [
      "/api/v1/auth",
      "/api/v1/profile",
      "/api/v1/search",
      "/api/v1/request",
      "/api/v1/chat",
      "/api/v1/safety",
      "/api/v1/place",
      "/api/v1/legal",
      "/api/v1/admin",
    ],
  })
);

module.exports = router;
