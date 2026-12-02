const mongoose = require("mongoose");

/**
 * Expo push tokens, one row per device.
 *
 * A token is owned by the device, not the account: when someone signs out and
 * a different person signs in on the same phone, the token must move with the
 * new session, which is why `token` (not userId) carries the unique index.
 */
const v1PushTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, index: true },
    token: { type: String, required: true, unique: true, trim: true },
    platform: { type: String, enum: ["ios", "android", "web", "unknown"], default: "unknown" },
    deviceName: { type: String, default: "" },
    lastSeenAt: { type: Date, default: Date.now },
    // Set when Expo tells us the token is dead, so we stop sending to it.
    invalidatedAt: { type: Date, default: null },
  },
  { versionKey: false, timestamps: true }
);

v1PushTokenSchema.index({ userId: 1, invalidatedAt: 1 });

module.exports = mongoose.model("V1PushToken", v1PushTokenSchema, "v1pushtokens");
