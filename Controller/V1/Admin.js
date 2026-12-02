const mongoose = require("mongoose");
const AdminUser = require("../../Model/Auth/Admin");
const User = require("../../Model/Auth/User");
const V1Profile = require("../../Model/V1/Profile");
const V1Report = require("../../Model/V1/Report");
const V1Request = require("../../Model/V1/Request");
const V1Connection = require("../../Model/V1/Connection");
const V1Message = require("../../Model/V1/Message");
const { ok, fail, handle, isId, ageFromDob } = require("./_shared");
const { EXPERIENCES } = require("../../data/v1Constants");

/**
 * Moderation API (blueprint page 12: "Moderation process").
 *
 * Auth follows the pattern the existing admin panel already uses — the panel
 * stores `admin_id` after sign-in — but unlike the legacy routes this module
 * actually verifies that the id belongs to a real admin before doing anything.
 * Header: `x-admin-id`.
 */
async function requireAdmin(req) {
  const id = String(req.headers["x-admin-id"] || req.query.adminId || req.body?.adminId || "").trim();
  if (!isId(id)) throw { status: 401, message: "Admin authentication required" };

  const admin = await AdminUser.findById(id).select("email");
  if (!admin) throw { status: 401, message: "Invalid admin credentials" };

  return admin;
}

/** Shape a profile for the moderation table — admins see more than users do. */
function adminProfile(p, user) {
  if (!p) return null;
  return {
    _id: String(p._id),
    experience: p.experience,
    displayName: p.displayName,
    age: ageFromDob(p.dateOfBirth),
    gender: p.gender,
    bio: p.bio || "",
    profilePhoto: p.profilePhoto || "",
    photos: (p.photos || []).map((ph) => ({ _id: String(ph._id || ""), url: ph.url })),
    locationLabel: [p.city, p.state].filter(Boolean).join(", "),
    interests: p.interests || [],
    languages: p.languages || [],
    maritalStatus: p.maritalStatus || "",
    status: p.status,
    isHidden: !!p.isHidden,
    hiddenReason: p.hiddenReason || "",
    reportCount: p.reportCount || 0,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    // Admin-only: needed to contact or suspend the account behind the profile.
    userId: String(p.userId),
    phoneNumber: user?.phoneNumber || "",
    accountName: user?.name || "",
    accountSuspended: !!user?.isDeleted,
  };
}

/* ────────────────────────────────────────────────────────────────
   Dashboard
   ──────────────────────────────────────────────────────────────── */

/** GET /api/v1/admin/stats */
exports.stats = handle(async (req, res) => {
  await requireAdmin(req);

  const [
    openReports,
    reviewingReports,
    hiddenProfiles,
    companionshipLive,
    matrimonyLive,
    totalProfiles,
    pendingRequests,
    activeConnections,
    messages24h,
  ] = await Promise.all([
    V1Report.countDocuments({ status: "open" }),
    V1Report.countDocuments({ status: "reviewing" }),
    V1Profile.countDocuments({ isHidden: true, isDeleted: false }),
    V1Profile.countDocuments({ experience: "companionship", status: "published", isDeleted: false }),
    V1Profile.countDocuments({ experience: "matrimony", status: "published", isDeleted: false }),
    V1Profile.countDocuments({ isDeleted: false }),
    V1Request.countDocuments({ status: "pending" }),
    V1Connection.countDocuments({ status: "active" }),
    V1Message.countDocuments({ createdAt: { $gte: new Date(Date.now() - 86400000) } }),
  ]);

  // Reports by reason, so a spike in one category is visible at a glance.
  const byReason = await V1Report.aggregate([
    { $match: { status: { $in: ["open", "reviewing"] } } },
    { $group: { _id: "$reason", n: { $sum: 1 } } },
    { $sort: { n: -1 } },
  ]);

  return ok(
    res,
    {
      reports: { open: openReports, reviewing: reviewingReports, needsAction: openReports + reviewingReports },
      profiles: {
        total: totalProfiles,
        hidden: hiddenProfiles,
        companionshipLive,
        matrimonyLive,
      },
      activity: { pendingRequests, activeConnections, messages24h },
      byReason: byReason.map((r) => ({ reason: r._id, count: r.n })),
    },
    "Stats loaded"
  );
});

/* ────────────────────────────────────────────────────────────────
   Reports
   ──────────────────────────────────────────────────────────────── */

/** GET /api/v1/admin/reports?status=open&experience=&page=&limit= */
exports.listReports = handle(async (req, res) => {
  await requireAdmin(req);

  const status = String(req.query.status || "open").trim().toLowerCase();
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

  const filter = {};
  if (status !== "all") {
    if (!["open", "reviewing", "actioned", "dismissed"].includes(status)) {
      return fail(res, 400, "Unknown status filter");
    }
    filter.status = status;
  }
  if (req.query.experience && EXPERIENCES.includes(req.query.experience)) {
    filter.experience = req.query.experience;
  }
  if (req.query.reason) filter.reason = String(req.query.reason);

  const [rows, total] = await Promise.all([
    V1Report.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    V1Report.countDocuments(filter),
  ]);

  // Pull the people and profiles involved in one round trip each.
  const userIds = [...new Set(rows.flatMap((r) => [String(r.reporterId), String(r.targetUserId)]))];
  const profileIds = rows.map((r) => r.targetProfileId).filter(Boolean);

  const [users, profiles] = await Promise.all([
    User.find({ _id: { $in: userIds } }).select("name phoneNumber isDeleted").lean(),
    V1Profile.find({ _id: { $in: profileIds } }).select("+dateOfBirth").lean(),
  ]);

  const userMap = new Map(users.map((u) => [String(u._id), u]));
  const profileMap = new Map(profiles.map((p) => [String(p._id), p]));

  // How many open reports each target carries in total — one bad actor
  // reported by five people should not read as five unrelated rows.
  const targetCounts = await V1Report.aggregate([
    {
      $match: {
        targetUserId: { $in: userIds.map((id) => new mongoose.Types.ObjectId(id)) },
        status: { $in: ["open", "reviewing"] },
      },
    },
    { $group: { _id: "$targetUserId", n: { $sum: 1 } } },
  ]);
  const countMap = new Map(targetCounts.map((t) => [String(t._id), t.n]));

  const data = rows.map((r) => {
    const target = userMap.get(String(r.targetUserId));
    const profile = r.targetProfileId ? profileMap.get(String(r.targetProfileId)) : null;
    return {
      _id: String(r._id),
      experience: r.experience,
      reason: r.reason,
      details: r.details || "",
      status: r.status,
      adminNote: r.adminNote || "",
      createdAt: r.createdAt,
      resolvedAt: r.resolvedAt,
      reporter: {
        userId: String(r.reporterId),
        name: userMap.get(String(r.reporterId))?.name || "Unknown",
      },
      target: {
        userId: String(r.targetUserId),
        name: target?.name || "Unknown",
        phoneNumber: target?.phoneNumber || "",
        suspended: !!target?.isDeleted,
        openReports: countMap.get(String(r.targetUserId)) || 0,
      },
      profile: profile ? adminProfile(profile, target) : null,
    };
  });

  return ok(res, data, "Reports loaded", {
    meta: { page, limit, total, hasMore: (page - 1) * limit + rows.length < total },
  });
});

/**
 * PATCH /api/v1/admin/reports/:id
 * body: { status, adminNote?, hideProfile?, suspendUser? }
 *
 * Resolving a report can also act on the profile or account in the same step,
 * because that is how moderation actually works — a decision and its
 * consequence belong together.
 */
exports.resolveReport = handle(async (req, res) => {
  const admin = await requireAdmin(req);
  const { id } = req.params;
  const { status, adminNote, hideProfile, suspendUser } = req.body;

  if (!isId(id)) return fail(res, 400, "Invalid report id");
  if (!["open", "reviewing", "actioned", "dismissed"].includes(String(status))) {
    return fail(res, 400, "status must be open, reviewing, actioned or dismissed");
  }

  const report = await V1Report.findById(id);
  if (!report) return fail(res, 404, "Report not found");

  report.status = status;
  if (adminNote !== undefined) {
    report.adminNote = String(adminNote).slice(0, 1000);
  }
  report.resolvedAt = ["actioned", "dismissed"].includes(status) ? new Date() : null;
  await report.save();

  const actions = [];

  if (hideProfile === true && report.targetProfileId) {
    await V1Profile.updateOne(
      { _id: report.targetProfileId },
      {
        $set: {
          isHidden: true,
          hiddenReason: `Hidden by moderation (${admin.email})`,
          status: "paused",
        },
      }
    );
    actions.push("profile hidden");
  }

  if (hideProfile === false && report.targetProfileId) {
    await V1Profile.updateOne(
      { _id: report.targetProfileId },
      { $set: { isHidden: false, hiddenReason: "" } }
    );
    actions.push("profile restored");
  }

  if (suspendUser === true) {
    const now = new Date();
    await User.updateOne(
      { _id: report.targetUserId },
      { $set: { isDeleted: true, deletedAt: now, updatedAt: now } }
    );
    // Suspending must also cut off reachability, exactly as deletion does.
    await V1Profile.updateMany(
      { userId: report.targetUserId, isDeleted: false },
      { $set: { status: "paused", isHidden: true, hiddenReason: "Account suspended" } }
    );
    await V1Request.updateMany(
      { $or: [{ fromUserId: report.targetUserId }, { toUserId: report.targetUserId }], status: "pending" },
      { $set: { status: "withdrawn", respondedAt: now } }
    );
    await V1Connection.updateMany(
      { users: report.targetUserId, status: "active" },
      { $set: { status: "disconnected", disconnectedAt: now } }
    );
    actions.push("account suspended");
  }

  // Keep the profile's denormalised counter honest after any status change.
  if (report.targetProfileId) {
    const openCount = await V1Report.countDocuments({
      targetProfileId: report.targetProfileId,
      status: { $in: ["open", "reviewing"] },
    });
    await V1Profile.updateOne({ _id: report.targetProfileId }, { $set: { reportCount: openCount } });
  }

  return ok(
    res,
    { reportId: String(report._id), status: report.status, actions },
    actions.length ? `Report updated — ${actions.join(", ")}` : "Report updated"
  );
});

/* ────────────────────────────────────────────────────────────────
   Profiles
   ──────────────────────────────────────────────────────────────── */

/** GET /api/v1/admin/profiles?experience=&status=&hidden=&q=&page=&limit= */
exports.listProfiles = handle(async (req, res) => {
  await requireAdmin(req);

  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

  const filter = { isDeleted: false };
  if (req.query.experience && EXPERIENCES.includes(req.query.experience)) {
    filter.experience = req.query.experience;
  }
  if (req.query.status && ["draft", "published", "paused"].includes(req.query.status)) {
    filter.status = req.query.status;
  }
  if (req.query.hidden === "true") filter.isHidden = true;
  if (req.query.hidden === "false") filter.isHidden = false;
  if (req.query.reported === "true") filter.reportCount = { $gt: 0 };

  const q = String(req.query.q || "").trim();
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ displayName: rx }, { city: rx }, { state: rx }];
  }

  const [rows, total] = await Promise.all([
    V1Profile.find(filter)
      .select("+dateOfBirth")
      .sort({ reportCount: -1, updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    V1Profile.countDocuments(filter),
  ]);

  const users = await User.find({ _id: { $in: rows.map((r) => r.userId) } })
    .select("name phoneNumber isDeleted")
    .lean();
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  return ok(
    res,
    rows.map((p) => adminProfile(p, userMap.get(String(p.userId)))),
    "Profiles loaded",
    { meta: { page, limit, total, hasMore: (page - 1) * limit + rows.length < total } }
  );
});

/** PATCH /api/v1/admin/profiles/:id/visibility — body: { hidden, reason? } */
exports.setProfileVisibility = handle(async (req, res) => {
  const admin = await requireAdmin(req);
  const { id } = req.params;
  const { hidden, reason } = req.body;

  if (!isId(id)) return fail(res, 400, "Invalid profile id");
  if (typeof hidden !== "boolean") return fail(res, 400, "hidden must be true or false");

  const update = hidden
    ? {
        isHidden: true,
        hiddenReason: String(reason || "").slice(0, 200) || `Hidden by moderation (${admin.email})`,
        status: "paused",
      }
    : { isHidden: false, hiddenReason: "" };

  const profile = await V1Profile.findByIdAndUpdate(id, { $set: update }, { new: true }).select(
    "+dateOfBirth"
  );
  if (!profile) return fail(res, 404, "Profile not found");

  const user = await User.findById(profile.userId).select("name phoneNumber isDeleted").lean();

  return ok(
    res,
    adminProfile(profile, user),
    hidden ? "Profile hidden from search" : "Profile restored"
  );
});

/* ────────────────────────────────────────────────────────────────
   Accounts
   ──────────────────────────────────────────────────────────────── */

/** PATCH /api/v1/admin/users/:id/suspend — body: { suspended } */
exports.setUserSuspended = handle(async (req, res) => {
  await requireAdmin(req);
  const { id } = req.params;
  const { suspended } = req.body;

  if (!isId(id)) return fail(res, 400, "Invalid user id");
  if (typeof suspended !== "boolean") return fail(res, 400, "suspended must be true or false");

  const now = new Date();
  const user = await User.findByIdAndUpdate(
    id,
    { $set: { isDeleted: suspended, deletedAt: suspended ? now : null, updatedAt: now } },
    { new: true }
  ).select("name phoneNumber isDeleted");

  if (!user) return fail(res, 404, "User not found");

  if (suspended) {
    await V1Profile.updateMany(
      { userId: id, isDeleted: false },
      { $set: { status: "paused", isHidden: true, hiddenReason: "Account suspended" } }
    );
    await V1Request.updateMany(
      { $or: [{ fromUserId: id }, { toUserId: id }], status: "pending" },
      { $set: { status: "withdrawn", respondedAt: now } }
    );
    await V1Connection.updateMany(
      { users: id, status: "active" },
      { $set: { status: "disconnected", disconnectedAt: now } }
    );
  } else {
    // Restoring lifts the suspension hide, but leaves the profile paused so
    // the person chooses when to go live again.
    await V1Profile.updateMany(
      { userId: id, hiddenReason: "Account suspended" },
      { $set: { isHidden: false, hiddenReason: "" } }
    );
  }

  return ok(
    res,
    { userId: String(user._id), suspended: !!user.isDeleted },
    suspended ? "Account suspended" : "Account restored"
  );
});

/** GET /api/v1/admin/users/:id — one account with both its profiles. */
exports.getUser = handle(async (req, res) => {
  await requireAdmin(req);
  const { id } = req.params;

  if (!isId(id)) return fail(res, 400, "Invalid user id");

  const user = await User.findById(id)
    .select("name phoneNumber isDeleted deletedAt ageConfirmed consent createdAt")
    .lean();
  if (!user) return fail(res, 404, "User not found");

  const profiles = await V1Profile.find({ userId: id }).select("+dateOfBirth").lean();

  const [reportsAgainst, reportsBy] = await Promise.all([
    V1Report.countDocuments({ targetUserId: id }),
    V1Report.countDocuments({ reporterId: id }),
  ]);

  return ok(
    res,
    {
      user: {
        _id: String(user._id),
        name: user.name || "",
        phoneNumber: user.phoneNumber,
        suspended: !!user.isDeleted,
        suspendedAt: user.deletedAt,
        ageConfirmed: !!user.ageConfirmed,
        consentVersion: user.consent?.version || "",
        consentAt: user.consent?.acceptedAt || null,
        joinedAt: user.createdAt,
      },
      profiles: profiles.map((p) => adminProfile(p, user)),
      reports: { against: reportsAgainst, by: reportsBy },
    },
    "Account loaded"
  );
});
