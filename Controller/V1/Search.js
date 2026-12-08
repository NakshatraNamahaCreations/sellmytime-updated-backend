const V1Profile = require("../../Model/V1/Profile");
const V1Request = require("../../Model/V1/Request");
const V1Connection = require("../../Model/V1/Connection");
const User = require("../../Model/Auth/User");
const {
  ok,
  handle,
  isId,
  requireUser,
  requireExperience,
  publicProfile,
  blockedUserIds,
  fuzzCoords,
} = require("./_shared");
const { interestKeys, MAX_INTERESTS, NEARBY_RADIUS_M, MIN_AGE, MAX_AGE } = require("../../data/v1Constants");

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Date range for an age range. Older people have EARLIER birth dates. */
function dobWindow(ageMin, ageMax) {
  const now = new Date();
  const win = {};
  if (Number.isFinite(ageMax)) {
    // Oldest allowed: born on or after this date.
    const d = new Date(now);
    d.setFullYear(d.getFullYear() - ageMax - 1);
    d.setDate(d.getDate() + 1);
    win.$gte = d;
  }
  if (Number.isFinite(ageMin)) {
    // Youngest allowed: born on or before this date.
    const d = new Date(now);
    d.setFullYear(d.getFullYear() - ageMin);
    win.$lte = d;
  }
  return Object.keys(win).length ? win : null;
}

function parseFilters(query, experience) {
  const f = { applied: 0, errors: [] };

  // ── Location ──────────────────────────────────────────────────
  f.scope = String(query.scope || "anywhere").trim().toLowerCase();
  if (!["nearby", "city", "state", "anywhere"].includes(f.scope)) f.scope = "anywhere";
  f.city = String(query.city || "").trim();
  f.state = String(query.state || "").trim();
  f.coords = fuzzCoords(query.lat, query.lng);

  // ── Age ───────────────────────────────────────────────────────
  const aMin = query.ageMin === undefined || query.ageMin === "" ? NaN : Number(query.ageMin);
  const aMax = query.ageMax === undefined || query.ageMax === "" ? NaN : Number(query.ageMax);
  f.ageMin = Number.isFinite(aMin) ? Math.max(MIN_AGE, Math.floor(aMin)) : NaN;
  f.ageMax = Number.isFinite(aMax) ? Math.min(MAX_AGE, Math.floor(aMax)) : NaN;
  if (Number.isFinite(f.ageMin) && Number.isFinite(f.ageMax) && f.ageMin > f.ageMax) {
    const t = f.ageMin;
    f.ageMin = f.ageMax;
    f.ageMax = t;
  }
  if (Number.isFinite(f.ageMin) || Number.isFinite(f.ageMax)) f.applied += 1;

  // ── Gender preference — "any" is the default ──────────────────
  f.gender = String(query.gender || "any").trim().toLowerCase();
  if (!["any", "male", "female", "other"].includes(f.gender)) f.gender = "any";
  if (f.gender !== "any") f.applied += 1;

  // ── Interests — capped at five ────────────────────────────────
  const rawInterests = String(query.interests || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const allowed = new Set(interestKeys(experience));
  f.interests = [...new Set(rawInterests.filter((i) => allowed.has(i)))].slice(0, MAX_INTERESTS);
  if (f.interests.length) f.applied += 1;

  // ── Matrimony-only optional filters ───────────────────────────
  if (experience === "matrimony") {
    f.maritalStatus = String(query.maritalStatus || "").trim().toLowerCase();
    if (f.maritalStatus) f.applied += 1;
    f.language = String(query.language || "").trim();
    if (f.language) f.applied += 1;
  }

  // ── Name / keyword search ─────────────────────────────────────
  f.q = String(query.q || "").trim().slice(0, 80);
  if (f.q) f.applied += 1;

  // ── Paging ────────────────────────────────────────────────────
  f.page = Math.max(1, Number(query.page) || 1);
  f.limit = Math.min(50, Math.max(1, Number(query.limit) || 20));

  return f;
}

/**
 * GET /api/v1/search/:experience
 * Blueprint pages 4-7. Every filter is optional; with none applied the
 * search is deliberately broad.
 */
exports.search = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);
  const f = parseFilters(req.query, experience);

  // Never show: myself, anyone in a block relationship with me, unpublished,
  // hidden (moderated), or deleted profiles — and never the other experience.
  const hidden = await blockedUserIds(user._id);
  const excludeUsers = [String(user._id), ...hidden];

  // Users who switched themselves off in Privacy settings stay out of search.
  const optedOut = await User.find({
    privacyPrefs: { $exists: true },
    "privacyPrefs.showInSearch": false,
  })
    .select("_id")
    .lean();
  for (const u of optedOut) excludeUsers.push(String(u._id));

  const match = {
    experience,
    status: "published",
    isHidden: false,
    isDeleted: false,
    userId: { $nin: [...new Set(excludeUsers)] },
  };

  // Location scope
  if (f.scope === "city" && f.city) {
    match.city = new RegExp(`^${esc(f.city)}$`, "i");
  } else if (f.scope === "state" && f.state) {
    match.state = new RegExp(`^${esc(f.state)}$`, "i");
  }

  // Age -> DOB window
  const win = dobWindow(f.ageMin, f.ageMax);
  if (win) match.dateOfBirth = win;

  if (f.gender !== "any") match.gender = f.gender;
  if (f.interests.length) match.interests = { $in: f.interests };
  if (f.maritalStatus) match.maritalStatus = f.maritalStatus;
  if (f.language) match.languages = new RegExp(`^${esc(f.language)}$`, "i");
  if (f.q) match.displayName = new RegExp(esc(f.q), "i");

  const skip = (f.page - 1) * f.limit;
  let rows = [];
  let total = 0;

  if (f.scope === "nearby" && f.coords) {
    // $geoNear must be the first stage, so paging rides along inside the
    // pipeline rather than as a separate countDocuments call.
    const pipeline = [
      {
        $geoNear: {
          near: { type: "Point", coordinates: [f.coords.lng, f.coords.lat] },
          distanceField: "distanceM",
          maxDistance: NEARBY_RADIUS_M,
          query: match,
          spherical: true,
        },
      },
      {
        $facet: {
          rows: [{ $skip: skip }, { $limit: f.limit }],
          count: [{ $count: "n" }],
        },
      },
    ];
    const [agg] = await V1Profile.aggregate(pipeline);
    rows = agg?.rows || [];
    total = agg?.count?.[0]?.n || 0;
  } else {
    [rows, total] = await Promise.all([
      V1Profile.find(match)
        .select("+dateOfBirth")
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(f.limit)
        .lean(),
      V1Profile.countDocuments(match),
    ]);
  }

  // Annotate each card with this viewer's relationship to it, so the UI can
  // show "Requested" / "Connected" instead of offering a duplicate request.
  const otherUserIds = rows.map((r) => r.userId);

  const [pending, connections] = await Promise.all([
    V1Request.find({
      experience,
      status: "pending",
      $or: [
        { fromUserId: user._id, toUserId: { $in: otherUserIds } },
        { toUserId: user._id, fromUserId: { $in: otherUserIds } },
      ],
    }).lean(),
    V1Connection.find({
      experience,
      status: "active",
      users: { $all: [user._id] },
    })
      .select("users")
      .lean(),
  ]);

  const sentTo = new Set(
    pending.filter((r) => String(r.fromUserId) === String(user._id)).map((r) => String(r.toUserId))
  );
  const receivedFrom = new Set(
    pending.filter((r) => String(r.toUserId) === String(user._id)).map((r) => String(r.fromUserId))
  );
  const connected = new Set(
    connections.flatMap((c) => c.users.map(String)).filter((id) => id !== String(user._id))
  );

  const data = rows.map((r) => {
    const uid = String(r.userId);
    const card = publicProfile(r, {
      withOwnerId: true,
      distanceKm:
        r.distanceM !== undefined ? Math.max(1, Math.round(r.distanceM / 1000)) : null,
    });
    card.relation = connected.has(uid)
      ? "connected"
      : sentTo.has(uid)
      ? "request_sent"
      : receivedFrom.has(uid)
      ? "request_received"
      : "none";
    return card;
  });

  return ok(
    res,
    data,
    total ? "Results loaded" : "No profiles matched",
    {
      meta: {
        page: f.page,
        limit: f.limit,
        total,
        hasMore: skip + rows.length < total,
        activeFilterCount: f.applied,
        scope: f.scope,
        locationLabel:
          f.scope === "city" && f.city
            ? [f.city, f.state].filter(Boolean).join(", ")
            : f.scope === "state" && f.state
            ? f.state
            : f.scope === "nearby"
            ? "Nearby"
            : "Anywhere",
      },
    }
  );
});

/**
 * GET /api/v1/search/:experience/profile/:profileId
 * Blueprint page 9 — the public "View Profile" screen. Returns only public
 * fields plus the viewer's relation, never contact details.
 */
exports.viewProfile = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);
  const { profileId } = req.params;

  // Guard before the query: an unparseable id must read as "not found",
  // not as a 500 from a cast error.
  if (!isId(profileId)) throw { status: 404, message: "Profile not found" };

  const profile = await V1Profile.findOne({
    _id: profileId,
    experience,
    isDeleted: false,
  }).select("+dateOfBirth");

  if (!profile) throw { status: 404, message: "Profile not found" };

  const isOwner = String(profile.userId) === String(user._id);

  if (!isOwner) {
    if (profile.status !== "published" || profile.isHidden) {
      throw { status: 404, message: "This profile is not available" };
    }
    const blocked = await blockedUserIds(user._id);
    if (blocked.includes(String(profile.userId))) {
      throw { status: 403, message: "This profile is not available" };
    }
  }

  const [request, connection] = await Promise.all([
    V1Request.findOne({
      experience,
      status: "pending",
      $or: [
        { fromUserId: user._id, toUserId: profile.userId },
        { fromUserId: profile.userId, toUserId: user._id },
      ],
    }).lean(),
    V1Connection.findOne({
      experience,
      status: "active",
      users: { $all: [user._id, profile.userId] },
    })
      .select("_id")
      .lean(),
  ]);

  const data = publicProfile(profile, { owner: isOwner, withOwnerId: true });

  data.relation = connection
    ? "connected"
    : request
    ? String(request.fromUserId) === String(user._id)
      ? "request_sent"
      : "request_received"
    : "none";
  data.requestId = request ? String(request._id) : null;
  data.connectionId = connection ? String(connection._id) : null;
  data.isOwner = isOwner;

  // Increment viewCount for every non-owner view (fire-and-forget)
  if (!isOwner) {
    V1Profile.updateOne({ _id: profile._id }, { $inc: { viewCount: 1 } }).catch(() => {});
  }

  return ok(res, data, "Profile loaded");
});

/**
 * POST /api/v1/search/:experience/profile/:profileId/like
 * Increments the like counter by 1. Called when a viewer favourites a profile.
 */
exports.likeProfile = handle(async (req, res) => {
  await requireUser(req);
  const experience = requireExperience(req.params.experience);
  const { profileId } = req.params;

  if (!isId(profileId)) throw { status: 404, message: "Profile not found" };

  const result = await V1Profile.updateOne(
    { _id: profileId, experience, isDeleted: false, status: "published" },
    { $inc: { likeCount: 1 } }
  );

  if (!result.matchedCount) throw { status: 404, message: "Profile not found" };

  return ok(res, { liked: true }, "Liked");
});
