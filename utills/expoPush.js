const axios = require("axios");
const V1PushToken = require("../Model/V1/PushToken");

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

// Expo accepts up to 100 messages per request.
const CHUNK = 100;

const isExpoToken = (t) =>
  typeof t === "string" && /^Expo(nent)?PushToken\[[^\]]+\]$/.test(t.trim());

/**
 * Send a push notification to every live device of a user.
 *
 * Never throws: a notification failing must not take down the action that
 * triggered it (sending a message, accepting a request). Dead tokens reported
 * by Expo are marked invalid so they are not retried forever.
 *
 * Returns { sent, failed, skipped }.
 */
async function sendPushToUser(userId, { title, body, data = {}, badge }) {
  const result = { sent: 0, failed: 0, skipped: 0 };

  try {
    const rows = await V1PushToken.find({ userId, invalidatedAt: null }).lean();
    if (!rows.length) {
      result.skipped = 1;
      return result;
    }

    const valid = rows.filter((r) => isExpoToken(r.token));
    result.skipped = rows.length - valid.length;
    if (!valid.length) return result;

    for (let i = 0; i < valid.length; i += CHUNK) {
      const slice = valid.slice(i, i + CHUNK);

      const messages = slice.map((r) => ({
        to: r.token,
        title,
        body,
        data,
        sound: "default",
        channelId: "default",
        priority: "high",
        ...(badge !== undefined ? { badge } : {}),
      }));

      const headers = { "Content-Type": "application/json", Accept: "application/json" };
      // Only needed if the Expo project enforces push security.
      if (process.env.EXPO_ACCESS_TOKEN) {
        headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
      }

      const res = await axios.post(EXPO_PUSH_URL, messages, { headers, timeout: 12000 });
      const tickets = res.data?.data || [];

      for (let j = 0; j < tickets.length; j += 1) {
        const ticket = tickets[j];
        if (ticket?.status === "ok") {
          result.sent += 1;
          continue;
        }

        result.failed += 1;

        // DeviceNotRegistered means the app was uninstalled or the token was
        // rotated — retrying it forever is pure waste.
        if (ticket?.details?.error === "DeviceNotRegistered") {
          await V1PushToken.updateOne(
            { token: slice[j].token },
            { $set: { invalidatedAt: new Date() } }
          ).catch(() => {});
        }
      }
    }
  } catch (e) {
    console.error("[push] send failed:", e?.response?.data || e.message);
    result.failed += 1;
  }

  return result;
}

/** Attach a token to a user, moving it off any previous owner. */
async function registerPushToken(userId, token, { platform, deviceName } = {}) {
  if (!isExpoToken(token)) {
    throw { status: 400, message: "That does not look like an Expo push token" };
  }

  return V1PushToken.findOneAndUpdate(
    { token: token.trim() },
    {
      $set: {
        userId,
        platform: ["ios", "android", "web"].includes(platform) ? platform : "unknown",
        deviceName: String(deviceName || "").slice(0, 80),
        lastSeenAt: new Date(),
        invalidatedAt: null,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

/** Detach a token — called on sign-out so the next person is not notified. */
async function unregisterPushToken(token) {
  if (!token) return { deletedCount: 0 };
  return V1PushToken.deleteOne({ token: String(token).trim() });
}

module.exports = { sendPushToUser, registerPushToken, unregisterPushToken, isExpoToken };
