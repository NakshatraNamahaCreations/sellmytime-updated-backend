const V1Connection = require("../../Model/V1/Connection");
const V1Message = require("../../Model/V1/Message");
const V1Profile = require("../../Model/V1/Profile");
const {
  ok,
  fail,
  handle,
  isId,
  requireUser,
  requireExperience,
  publicProfile,
  isBlockedPair,
  blockedUserIds,
  notify,
  findOwnProfile,
} = require("./_shared");
const { emitToUser } = require("../../utills/v1Realtime");

/**
 * The consent gate.
 *
 * Every chat route goes through this. A message is only ever possible when an
 * ACTIVE connection row exists listing both users — which, per Request.accept,
 * can only come from an explicit acceptance. Hiding the chat button in the UI
 * is not the control; this is.
 */
async function requireActiveConnection(userId, connectionId, experience) {
  if (!isId(connectionId)) throw { status: 400, message: "Invalid connection id" };

  const connection = await V1Connection.findOne({
    _id: connectionId,
    experience,
    users: userId,
  });

  if (!connection) throw { status: 404, message: "Conversation not found" };

  if (connection.status !== "active") {
    throw { status: 403, message: "This conversation has been disconnected" };
  }

  const otherId = connection.users.map(String).find((id) => id !== String(userId));

  if (await isBlockedPair(userId, otherId)) {
    throw { status: 403, message: "This conversation is unavailable" };
  }

  return { connection, otherId };
}

/**
 * GET /api/v1/chat/:experience
 * Blueprint page 10: accepted connections only, and chats are listed
 * separately per experience.
 */
exports.list = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);

  const blocked = await blockedUserIds(user._id);

  const connections = await V1Connection.find({
    experience,
    users: user._id,
    status: "active",
  })
    .sort({ lastMessageAt: -1, acceptedAt: -1 })
    .lean();

  const visible = connections.filter((c) => {
    const other = c.users.map(String).find((id) => id !== String(user._id));
    return other && !blocked.includes(other);
  });

  const otherIds = visible.map((c) => c.users.map(String).find((id) => id !== String(user._id)));

  const profiles = await V1Profile.find({
    userId: { $in: otherIds },
    experience,
    isDeleted: false,
  })
    .select("+dateOfBirth")
    .lean();

  const byUser = new Map(profiles.map((p) => [String(p.userId), p]));

  const data = visible.map((c) => {
    const otherId = c.users.map(String).find((id) => id !== String(user._id));
    const profile = byUser.get(otherId);
    const unreadMap = c.unread || {};
    return {
      _id: String(c._id),
      experience: c.experience,
      acceptedAt: c.acceptedAt,
      lastMessage: c.lastMessageText || "",
      lastMessageAt: c.lastMessageAt,
      lastMessageMine: c.lastMessageBy ? String(c.lastMessageBy) === String(user._id) : false,
      unreadCount: Number(unreadMap[String(user._id)] || 0),
      profile: profile ? publicProfile(profile, { withOwnerId: true }) : null,
    };
  });

  return ok(res, data, data.length ? "Chats loaded" : "No chats yet");
});

/** GET /api/v1/chat/:experience/:connectionId/messages?after=<ISO> */
exports.messages = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);
  const { connection, otherId } = await requireActiveConnection(
    user._id,
    req.params.connectionId,
    experience
  );

  const filter = { connectionId: connection._id };
  if (req.query.after) {
    const after = new Date(req.query.after);
    if (!Number.isNaN(after.getTime())) filter.createdAt = { $gt: after };
  }

  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));

  const rows = await V1Message.find(filter).sort({ createdAt: 1 }).limit(limit).lean();

  // Mark the other side's messages as read and clear my unread counter.
  await V1Message.updateMany(
    { connectionId: connection._id, senderId: { $ne: user._id }, readAt: null },
    { $set: { readAt: new Date() } }
  );
  await V1Connection.updateOne(
    { _id: connection._id },
    { $set: { [`unread.${String(user._id)}`]: 0 } }
  );

  const profile = await V1Profile.findOne({ userId: otherId, experience, isDeleted: false })
    .select("+dateOfBirth")
    .lean();

  return ok(
    res,
    rows.map((m) => ({
      _id: String(m._id),
      text: m.text,
      mine: String(m.senderId) === String(user._id),
      readAt: m.readAt,
      createdAt: m.createdAt,
    })),
    "Messages loaded",
    {
      meta: {
        connectionId: String(connection._id),
        profile: profile ? publicProfile(profile, { withOwnerId: true }) : null,
      },
    }
  );
});

/**
 * POST /api/v1/chat/:experience/:connectionId/message
 * Version 1 is text only — there is no media field by design.
 */
exports.sendMessage = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);
  const { connection, otherId } = await requireActiveConnection(
    user._id,
    req.params.connectionId,
    experience
  );

  const text = String(req.body.text || "").trim();
  if (!text) return fail(res, 400, "Message cannot be empty");
  if (text.length > 2000) return fail(res, 400, "Message is too long (max 2000 characters)");

  const message = await V1Message.create({
    connectionId: connection._id,
    senderId: user._id,
    text,
  });

  await V1Connection.updateOne(
    { _id: connection._id },
    {
      $set: {
        lastMessageAt: message.createdAt,
        lastMessageText: text.slice(0, 120),
        lastMessageBy: user._id,
      },
      $inc: { [`unread.${otherId}`]: 1 },
    }
  );

  const myProfile = await findOwnProfile(user._id, experience);

  // Live delivery to the other side's open chat screen. `mine: false` because
  // the payload is written from the recipient's point of view.
  emitToUser(otherId, "v1:message", {
    connectionId: String(connection._id),
    experience,
    message: {
      _id: String(message._id),
      text: message.text,
      mine: false,
      readAt: null,
      createdAt: message.createdAt,
    },
    from: {
      userId: String(user._id),
      displayName: myProfile?.displayName || "",
      profilePhoto: myProfile?.profilePhoto || "",
    },
  });

  await notify(otherId, {
    type: "message",
    title: myProfile?.displayName || "New message",
    body: text.slice(0, 80),
    relatedId: connection._id,
    senderName: myProfile?.displayName || "",
    senderPhoto: myProfile?.profilePhoto || "",
    data: { connectionId: String(connection._id), experience },
  });

  return ok(
    res,
    {
      _id: String(message._id),
      text: message.text,
      mine: true,
      readAt: null,
      createdAt: message.createdAt,
    },
    "Message sent"
  );
});

/**
 * PATCH /api/v1/chat/:experience/:connectionId/disconnect
 * Blueprint page 10. Ends the conversation for BOTH sides; history stops
 * being readable because every route requires an active connection.
 */
exports.disconnect = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);
  const { connection } = await requireActiveConnection(
    user._id,
    req.params.connectionId,
    experience
  );

  connection.status = "disconnected";
  connection.disconnectedBy = user._id;
  connection.disconnectedAt = new Date();
  await connection.save();

  return ok(res, { connectionId: String(connection._id), status: "disconnected" }, "Disconnected");
});

/** GET /api/v1/chat/:experience/unread — total unread for the tab badge. */
exports.unreadCount = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);

  const rows = await V1Connection.find({ experience, users: user._id, status: "active" })
    .select("unread")
    .lean();

  const total = rows.reduce((sum, c) => sum + Number((c.unread || {})[String(user._id)] || 0), 0);

  return ok(res, { unread: total }, "Unread count loaded");
});
