const Block = require("../../Model/Auth/Block");
const Notification = require("../../Model/Auth/Notification");
const V1Report = require("../../Model/V1/Report");
const V1Profile = require("../../Model/V1/Profile");
const V1Request = require("../../Model/V1/Request");
const V1Connection = require("../../Model/V1/Connection");
const {
  ok,
  fail,
  handle,
  isId,
  requireUser,
  requireExperience,
  publicProfile,
} = require("./_shared");
const { REASONS } = require("../../Model/V1/Report");

// A profile this many open reports deep is hidden pending human review.
const AUTO_HIDE_AT = 3;

/**
 * POST /api/v1/safety/block
 * body: { targetUserId }
 * Blocking also tears down anything that keeps the two reachable to each
 * other: pending requests both ways, and any live conversation.
 */
exports.block = handle(async (req, res) => {
  const user = await requireUser(req);
  const { targetUserId } = req.body;

  if (!isId(targetUserId)) return fail(res, 400, "A valid targetUserId is required");
  if (String(targetUserId) === String(user._id)) {
    return fail(res, 400, "You cannot block yourself");
  }

  await Block.findOneAndUpdate(
    { blockerId: user._id, blockedUserId: targetUserId },
    { $setOnInsert: { blockerId: user._id, blockedUserId: targetUserId } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const now = new Date();

  await V1Request.updateMany(
    {
      status: "pending",
      $or: [
        { fromUserId: user._id, toUserId: targetUserId },
        { fromUserId: targetUserId, toUserId: user._id },
      ],
    },
    { $set: { status: "withdrawn", respondedAt: now } }
  );

  await V1Connection.updateMany(
    { users: { $all: [user._id, targetUserId] }, status: "active" },
    { $set: { status: "disconnected", disconnectedBy: user._id, disconnectedAt: now } }
  );

  return ok(res, { blocked: true }, "User blocked");
});

/** DELETE /api/v1/safety/block/:targetUserId */
exports.unblock = handle(async (req, res) => {
  const user = await requireUser(req);
  const { targetUserId } = req.params;

  if (!isId(targetUserId)) return fail(res, 400, "Invalid user id");

  const r = await Block.deleteOne({ blockerId: user._id, blockedUserId: targetUserId });
  if (!r.deletedCount) return fail(res, 404, "This user is not in your blocked list");

  return ok(res, { blocked: false }, "User unblocked");
});

/**
 * GET /api/v1/safety/block
 * The blocked list shows people THIS user blocked — not people who blocked
 * them, which must stay invisible.
 */
exports.blockedList = handle(async (req, res) => {
  const user = await requireUser(req);

  const rows = await Block.find({ blockerId: user._id }).sort({ createdAt: -1 }).lean();
  const ids = rows.map((r) => r.blockedUserId);

  const profiles = await V1Profile.find({ userId: { $in: ids }, isDeleted: false })
    .select("+dateOfBirth")
    .lean();

  // A blocked person may hold a profile in either experience; show whichever
  // exists so the entry is recognisable.
  const byUser = new Map();
  for (const p of profiles) {
    if (!byUser.has(String(p.userId))) byUser.set(String(p.userId), p);
  }

  const data = rows.map((r) => {
    const p = byUser.get(String(r.blockedUserId));
    return {
      _id: String(r._id),
      targetUserId: String(r.blockedUserId),
      blockedAt: r.createdAt,
      profile: p ? publicProfile(p, { withOwnerId: true }) : null,
    };
  });

  return ok(res, data, data.length ? "Blocked users loaded" : "No blocked users");
});

/**
 * POST /api/v1/safety/report
 * body: { experience, targetUserId, targetProfileId?, reason, details?, alsoBlock? }
 */
exports.report = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.body.experience);
  const { targetUserId, targetProfileId, reason, details, alsoBlock } = req.body;

  if (!isId(targetUserId)) return fail(res, 400, "A valid targetUserId is required");
  if (String(targetUserId) === String(user._id)) {
    return fail(res, 400, "You cannot report yourself");
  }
  if (!REASONS.includes(String(reason))) {
    return fail(res, 400, `reason must be one of: ${REASONS.join(", ")}`);
  }

  // One open report per person per target — repeat taps must not inflate the
  // auto-hide counter.
  const open = await V1Report.findOne({
    reporterId: user._id,
    targetUserId,
    status: { $in: ["open", "reviewing"] },
  });

  if (open) {
    if (alsoBlock === true) {
      await Block.findOneAndUpdate(
        { blockerId: user._id, blockedUserId: targetUserId },
        { $setOnInsert: { blockerId: user._id, blockedUserId: targetUserId } },
        { upsert: true, setDefaultsOnInsert: true }
      );
    }
    return ok(
      res,
      { reportId: String(open._id), alreadyReported: true },
      "You have already reported this person. Our team is reviewing it."
    );
  }

  const report = await V1Report.create({
    reporterId: user._id,
    targetUserId,
    targetProfileId: isId(targetProfileId) ? targetProfileId : null,
    experience,
    reason: String(reason),
    details: String(details || "").trim().slice(0, 1000),
  });

  // Count open reports against the profile and hide it past the threshold.
  let autoHidden = false;
  if (isId(targetProfileId)) {
    const openCount = await V1Report.countDocuments({
      targetProfileId,
      status: { $in: ["open", "reviewing"] },
    });

    const update = { $set: { reportCount: openCount } };
    if (openCount >= AUTO_HIDE_AT) {
      update.$set.isHidden = true;
      update.$set.hiddenReason = "Hidden automatically pending moderation review";
      autoHidden = true;
    }
    await V1Profile.updateOne({ _id: targetProfileId }, update);
  }

  if (alsoBlock === true) {
    await Block.findOneAndUpdate(
      { blockerId: user._id, blockedUserId: targetUserId },
      { $setOnInsert: { blockerId: user._id, blockedUserId: targetUserId } },
      { upsert: true, setDefaultsOnInsert: true }
    );

    const now = new Date();
    await V1Connection.updateMany(
      { users: { $all: [user._id, targetUserId] }, status: "active" },
      { $set: { status: "disconnected", disconnectedBy: user._id, disconnectedAt: now } }
    );
  }

  return ok(
    res,
    { reportId: String(report._id), autoHidden, blocked: alsoBlock === true },
    "Report submitted. Our moderation team will review it."
  );
});

/** GET /api/v1/safety/report/reasons */
exports.reportReasons = handle(async (_req, res) =>
  ok(
    res,
    REASONS.map((key) => ({
      key,
      label: key
        .split("_")
        .map((w) => w[0].toUpperCase() + w.slice(1))
        .join(" "),
    })),
    "Reasons loaded"
  )
);

/* ────────────────────────────────────────────────────────────────
   Notifications
   ──────────────────────────────────────────────────────────────── */

/** GET /api/v1/safety/notifications */
exports.notifications = handle(async (req, res) => {
  const user = await requireUser(req);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));

  const rows = await Notification.find({ userId: user._id })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  const unread = await Notification.countDocuments({ userId: user._id, isRead: false });

  return ok(res, rows, "Notifications loaded", { meta: { unread } });
});

/** PATCH /api/v1/safety/notifications/read — all, or one via ?id= */
exports.markNotificationsRead = handle(async (req, res) => {
  const user = await requireUser(req);
  const id = req.body.id || req.query.id;

  const filter = { userId: user._id, isRead: false };
  if (id) {
    if (!isId(id)) return fail(res, 400, "Invalid notification id");
    filter._id = id;
  }

  const r = await Notification.updateMany(filter, { $set: { isRead: true } });
  return ok(res, { updated: r.modifiedCount }, "Notifications marked read");
});
