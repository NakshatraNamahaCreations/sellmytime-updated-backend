const mongoose = require("mongoose");

/**
 * Realtime delivery for the V1 app.
 *
 * Every socket joins exactly one room — `user:<id>` — and the server only ever
 * emits into those rooms. Nothing is broadcast, and a socket is never told
 * about a conversation it is not part of: the emit sites look up the
 * participants and push to each of them individually.
 *
 * The app still polls as a fallback, so a dropped socket degrades to the
 * previous behaviour rather than to silence.
 */

let io = null;

const room = (userId) => `user:${String(userId)}`;

/** Attach socket.io to the HTTP server. Safe to call once, at boot. */
function initRealtime(httpServer) {
  if (io) return io;

  let Server;
  try {
    ({ Server } = require("socket.io"));
  } catch (e) {
    console.warn("[realtime] socket.io not installed — the app will fall back to polling");
    return null;
  }

  io = new Server(httpServer, {
    cors: { origin: "*", methods: ["GET", "POST"] },
    // Mobile networks drop idle connections; these keep reconnects quick
    // without hammering the server.
    pingInterval: 25000,
    pingTimeout: 20000,
    transports: ["websocket", "polling"],
  });

  io.use(async (socket, next) => {
    try {
      const userId = String(
        socket.handshake.auth?.userId || socket.handshake.query?.userId || ""
      ).trim();

      if (!mongoose.Types.ObjectId.isValid(userId)) {
        return next(new Error("A valid userId is required"));
      }

      // Verify the account on connect, so a suspended or deleted user cannot
      // keep a live socket open.
      const User = require("../Model/Auth/User");
      const user = await User.findById(userId).select("isDeleted").lean();
      if (!user) return next(new Error("User not found"));
      if (user.isDeleted) return next(new Error("This account is no longer active"));

      socket.data.userId = userId;
      return next();
    } catch (e) {
      return next(new Error("Authentication failed"));
    }
  });

  io.on("connection", (socket) => {
    socket.join(room(socket.data.userId));

    // Typing indicators are relayed, never stored.
    socket.on("v1:typing", async ({ connectionId, experience, typing }) => {
      try {
        if (!mongoose.Types.ObjectId.isValid(connectionId)) return;

        const V1Connection = require("../Model/V1/Connection");
        const conn = await V1Connection.findOne({
          _id: connectionId,
          experience,
          users: socket.data.userId,
          status: "active",
        })
          .select("users")
          .lean();

        if (!conn) return; // not a participant — say nothing

        const other = conn.users.map(String).find((id) => id !== socket.data.userId);
        if (other) {
          io.to(room(other)).emit("v1:typing", {
            connectionId: String(connectionId),
            experience,
            typing: !!typing,
          });
        }
      } catch {
        // A failed typing relay is not worth reporting.
      }
    });

    socket.on("disconnect", () => {
      socket.leave(room(socket.data.userId));
    });
  });

  console.log("⚡ Realtime (socket.io) ready");
  return io;
}

/** Push an event to one user's devices. No-op when realtime is unavailable. */
function emitToUser(userId, event, payload) {
  if (!io || !userId) return false;
  try {
    io.to(room(userId)).emit(event, payload);
    return true;
  } catch (e) {
    console.error("[realtime] emit failed:", e.message);
    return false;
  }
}

/** True when a user has at least one live socket — used to skip a push. */
async function isUserOnline(userId) {
  if (!io || !userId) return false;
  try {
    const sockets = await io.in(room(userId)).fetchSockets();
    return sockets.length > 0;
  } catch {
    return false;
  }
}

module.exports = { initRealtime, emitToUser, isUserOnline, getIO: () => io };
