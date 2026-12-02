const V1Request = require("../../Model/V1/Request");
const V1Connection = require("../../Model/V1/Connection");
const V1Profile = require("../../Model/V1/Profile");
const User = require("../../Model/Auth/User");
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
  findVisibleProfile,
} = require("./_shared");
const { emitToUser } = require("../../utills/v1Realtime");

// Spam guard: how many requests one user may send in a rolling 24 hours.
const DAILY_REQUEST_LIMIT = 30;

const wording = (experience) =>
  experience === "matrimony"
    ? { noun: "interest", verb: "expressed interest in" }
    : { noun: "request", verb: "sent a connect request to" };

/**
 * POST /api/v1/request/:experience
 * body: { toProfileId }
 * Companionship = "Request to Connect"; Matrimony = "Express Interest".
 */
exports.sendRequest = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);
  const { toProfileId } = req.body;
  const words = wording(experience);

  if (!isId(toProfileId)) return fail(res, 400, "A valid profile id is required");

  // The sender must have a published profile of their own — requests are not
  // anonymous, the other side has to have something to look at.
  const myProfile = await findOwnProfile(user._id, experience);
  if (!myProfile) return fail(res, 403, "Create your profile before sending requests");
  if (myProfile.status !== "published") {
    return fail(res, 403, "Publish your profile before sending requests");
  }

  const target = await findVisibleProfile(toProfileId, experience);
  if (!target) return fail(res, 404, "This profile is not available");

  if (String(target.userId) === String(user._id)) {
    return fail(res, 400, "You cannot send a request to yourself");
  }

  if (await isBlockedPair(user._id, target.userId)) {
    return fail(res, 403, "This profile is not available");
  }

  // Respect the recipient's privacy setting.
  const targetUser = await User.findById(target.userId).select("privacyPrefs name isDeleted").lean();
  if (!targetUser || targetUser.isDeleted) return fail(res, 404, "This profile is not available");
  if (targetUser.privacyPrefs && targetUser.privacyPrefs.allowRequests === false) {
    return fail(res, 403, "This person is not accepting requests right now");
  }

  // Already connected?
  const existingConn = await V1Connection.findOne({
    experience,
    users: { $all: [user._id, target.userId] },
    status: "active",
  }).lean();
  if (existingConn) {
    return fail(res, 409, "You are already connected", {
      connectionId: String(existingConn._id),
    });
  }

  // Duplicate / crossing requests.
  const live = await V1Request.findOne({
    experience,
    status: "pending",
    $or: [
      { fromUserId: user._id, toUserId: target.userId },
      { fromUserId: target.userId, toUserId: user._id },
    ],
  });

  if (live) {
    if (String(live.fromUserId) === String(user._id)) {
      return fail(res, 409, `You have already sent a ${words.noun}. It is still pending.`);
    }
    // They requested us first — accepting is the sensible action, not a
    // second crossing request.
    return fail(res, 409, `This person has already sent you a ${words.noun}. Accept it instead.`, {
      requestId: String(live._id),
      action: "accept",
    });
  }

  // Rolling 24h rate limit.
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const sentToday = await V1Request.countDocuments({
    fromUserId: user._id,
    createdAt: { $gte: since },
  });
  if (sentToday >= DAILY_REQUEST_LIMIT) {
    return fail(res, 429, "You have reached today's request limit. Please try again tomorrow.");
  }

  const request = await V1Request.create({
    experience,
    fromUserId: user._id,
    toUserId: target.userId,
    fromProfileId: myProfile._id,
    toProfileId: target._id,
    status: "pending",
  });

  await notify(target.userId, {
    type: "request_received",
    title: experience === "matrimony" ? "New interest received" : "New connect request",
    body: `${myProfile.displayName} ${words.verb} you.`,
    relatedId: request._id,
    senderName: myProfile.displayName,
    senderPhoto: myProfile.profilePhoto || "",
  });

  return ok(
    res,
    { _id: String(request._id), status: request.status, createdAt: request.createdAt },
    experience === "matrimony" ? "Interest sent" : "Request sent"
  );
});

/** GET /api/v1/request/:experience/received */
exports.received = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);

  const blocked = await blockedUserIds(user._id);

  const rows = await V1Request.find({
    experience,
    toUserId: user._id,
    status: "pending",
    fromUserId: { $nin: blocked },
  })
    .sort({ createdAt: -1 })
    .populate({ path: "fromProfileId", select: "+dateOfBirth" })
    .lean();

  const data = rows
    .filter((r) => r.fromProfileId && !r.fromProfileId.isDeleted && !r.fromProfileId.isHidden)
    .map((r) => ({
      _id: String(r._id),
      status: r.status,
      createdAt: r.createdAt,
      profile: publicProfile(r.fromProfileId, { withOwnerId: true }),
    }));

  return ok(res, data, data.length ? "Requests loaded" : "No requests yet");
});

/** GET /api/v1/request/:experience/sent */
exports.sent = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);

  const rows = await V1Request.find({
    experience,
    fromUserId: user._id,
    status: { $in: ["pending", "declined"] },
  })
    .sort({ createdAt: -1 })
    .populate({ path: "toProfileId", select: "+dateOfBirth" })
    .lean();

  const data = rows
    .filter((r) => r.toProfileId && !r.toProfileId.isDeleted)
    .map((r) => ({
      _id: String(r._id),
      status: r.status,
      createdAt: r.createdAt,
      respondedAt: r.respondedAt,
      canWithdraw: r.status === "pending",
      profile: publicProfile(r.toProfileId, { withOwnerId: true }),
    }));

  return ok(res, data, data.length ? "Sent requests loaded" : "Nothing sent yet");
});

/**
 * PATCH /api/v1/request/:experience/:requestId/accept
 * The ONLY place a Connection is ever created — which is what makes
 * "no chat before mutual consent" structurally true rather than a UI rule.
 */
exports.accept = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);
  const { requestId } = req.params;

  if (!isId(requestId)) return fail(res, 400, "Invalid request id");

  const request = await V1Request.findOne({ _id: requestId, experience, toUserId: user._id });
  if (!request) return fail(res, 404, "Request not found");
  if (request.status !== "pending") {
    return fail(res, 409, `This request was already ${request.status}`);
  }

  if (await isBlockedPair(user._id, request.fromUserId)) {
    return fail(res, 403, "This profile is not available");
  }

  request.status = "accepted";
  request.respondedAt = new Date();
  await request.save();

  // Find-then-create rather than upsert: an upsert whose filter uses
  // `users: { $all: [...] }` cannot also $setOnInsert `users`
  // ("cannot infer query fields to set, path 'users' is matched twice").
  // The unique index on {pairKey, experience} is the real duplicate guard, so
  // the E11000 branch below handles two accepts racing.
  const pair = [user._id, request.fromUserId];
  const pairKey = V1Connection.buildPairKey(user._id, request.fromUserId);

  let connection = await V1Connection.findOne({ experience, pairKey });

  if (connection) {
    // Re-connecting after a previous disconnect reuses the same row.
    connection.status = "active";
    connection.disconnectedBy = null;
    connection.disconnectedAt = null;
    connection.acceptedAt = new Date();
    connection.requestId = request._id;
    await connection.save();
  } else {
    try {
      connection = await V1Connection.create({
        experience,
        users: pair,
        requestId: request._id,
        status: "active",
      });
    } catch (e) {
      if (e && e.code === 11000) {
        connection = await V1Connection.findOne({ experience, pairKey });
      }
      if (!connection) throw e;
    }
  }

  const myProfile = await findOwnProfile(user._id, experience);

  // Tell the sender their chat just opened, so their list updates without a
  // pull-to-refresh.
  emitToUser(request.fromUserId, "v1:connection", {
    connectionId: String(connection._id),
    experience,
    requestId: String(request._id),
    with: {
      userId: String(user._id),
      profileId: String(myProfile?._id || ""),
      displayName: myProfile?.displayName || "",
      profilePhoto: myProfile?.profilePhoto || "",
    },
  });

  await notify(request.fromUserId, {
    type: "request_accepted",
    title: "Request accepted",
    body: `${myProfile?.displayName || "Someone"} accepted your request. You can chat now.`,
    relatedId: connection._id,
    senderName: myProfile?.displayName || "",
    senderPhoto: myProfile?.profilePhoto || "",
    data: { connectionId: String(connection._id), experience },
  });

  return ok(
    res,
    { requestId: String(request._id), connectionId: String(connection._id), status: "accepted" },
    "Request accepted — chat unlocked"
  );
});

/** PATCH /api/v1/request/:experience/:requestId/decline */
exports.decline = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);
  const { requestId } = req.params;

  if (!isId(requestId)) return fail(res, 400, "Invalid request id");

  const request = await V1Request.findOne({ _id: requestId, experience, toUserId: user._id });
  if (!request) return fail(res, 404, "Request not found");
  if (request.status !== "pending") {
    return fail(res, 409, `This request was already ${request.status}`);
  }

  request.status = "declined";
  request.respondedAt = new Date();
  await request.save();

  // Deliberately NOT notifying the sender — a decline is private.
  return ok(res, { requestId: String(request._id), status: "declined" }, "Request declined");
});

/** PATCH /api/v1/request/:experience/:requestId/withdraw */
exports.withdraw = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);
  const { requestId } = req.params;

  if (!isId(requestId)) return fail(res, 400, "Invalid request id");

  const request = await V1Request.findOne({ _id: requestId, experience, fromUserId: user._id });
  if (!request) return fail(res, 404, "Request not found");
  if (request.status !== "pending") {
    return fail(res, 409, `This request was already ${request.status} and cannot be withdrawn`);
  }

  request.status = "withdrawn";
  request.respondedAt = new Date();
  await request.save();

  return ok(res, { requestId: String(request._id), status: "withdrawn" }, "Request withdrawn");
});

/** GET /api/v1/request/:experience/counts — badge counts for the tab bar. */
exports.counts = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);

  const blocked = await blockedUserIds(user._id);

  const [received, sent] = await Promise.all([
    V1Request.countDocuments({
      experience,
      toUserId: user._id,
      status: "pending",
      fromUserId: { $nin: blocked },
    }),
    V1Request.countDocuments({ experience, fromUserId: user._id, status: "pending" }),
  ]);

  return ok(res, { received, sent }, "Counts loaded");
});
