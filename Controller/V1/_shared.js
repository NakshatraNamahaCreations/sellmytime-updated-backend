const mongoose = require("mongoose");
const V1Profile = require("../../Model/V1/Profile");
const Block = require("../../Model/Auth/Block");
const Notification = require("../../Model/Auth/Notification");
const User = require("../../Model/Auth/User");
const { EXPERIENCES, MIN_AGE, MAX_AGE } = require("../../data/v1Constants");

/* ────────────────────────────────────────────────────────────────
   Request helpers
   ──────────────────────────────────────────────────────────────── */

const ok = (res, data, message = "OK", extra = {}) =>
  res.status(200).json({ success: true, message, data, ...extra });

const fail = (res, status, message, extra = {}) =>
  res.status(status).json({ success: false, message, ...extra });

const isId = (v) => mongoose.Types.ObjectId.isValid(String(v || ""));

const toId = (v) => new mongoose.Types.ObjectId(String(v));

/**
 * The app is OTP-only (no JWT in this codebase), so the caller identifies
 * itself with `userId`. Accepted from header, query or body in that order.
 */
function callerId(req) {
  return String(
    req.headers["x-user-id"] || req.query.userId || req.body?.userId || ""
  ).trim();
}

/** Resolve and validate the acting user. Throws an {status,message} on failure. */
async function requireUser(req) {
  const id = callerId(req);
  if (!isId(id)) throw { status: 401, message: "A valid userId is required" };

  const user = await User.findById(id);
  if (!user) throw { status: 401, message: "User not found" };
  if (user.isDeleted) throw { status: 403, message: "This account has been deleted" };

  return user;
}

/**
 * Every route in this module is experience-scoped. Nothing may fall through
 * to a default — a missing experience is a hard error, which is what keeps
 * companionship and matrimony from ever bleeding into each other.
 */
function requireExperience(value) {
  const exp = String(value || "").trim().toLowerCase();
  if (!EXPERIENCES.includes(exp)) {
    throw {
      status: 400,
      message: `experience must be one of: ${EXPERIENCES.join(", ")}`,
    };
  }
  return exp;
}

/** Wrap an async controller so thrown {status,message} objects become responses. */
const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (err && err.status) return fail(res, err.status, err.message, err.extra || {});
    console.error(`[V1] ${req.method} ${req.originalUrl} ->`, err);
    return fail(res, 500, "Server error");
  }
};

/* ────────────────────────────────────────────────────────────────
   Age / DOB
   ──────────────────────────────────────────────────────────────── */

function ageFromDob(dob) {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1;
  return age;
}

/** 18+ gate. Returns a valid Date or throws. */
function requireAdultDob(dobInput) {
  const dob = new Date(dobInput);
  if (!dobInput || Number.isNaN(dob.getTime())) {
    throw { status: 400, message: "A valid date of birth is required" };
  }
  const age = ageFromDob(dob);
  if (age === null || age < MIN_AGE) {
    throw { status: 403, message: `You must be at least ${MIN_AGE} years old to use this app` };
  }
  if (age > MAX_AGE) {
    throw { status: 400, message: "Please check the date of birth you entered" };
  }
  return dob;
}

/* ────────────────────────────────────────────────────────────────
   Location privacy
   ──────────────────────────────────────────────────────────────── */

/**
 * Blueprint page 4: "Current location is approximate only" and exact
 * coordinates must never be shown. We therefore round to 2 decimals
 * (~1.1 km) BEFORE the coordinate is ever written to the database, so an
 * exact position is not merely hidden — it is never stored at all.
 */
function fuzzCoords(lat, lng) {
  const la = Number(lat);
  const ln = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(ln)) return null;
  if (la < -90 || la > 90 || ln < -180 || ln > 180) return null;
  return { lat: Number(la.toFixed(2)), lng: Number(ln.toFixed(2)) };
}

/* ────────────────────────────────────────────────────────────────
   Serialization — the single place that decides what leaves the server
   ──────────────────────────────────────────────────────────────── */

/**
 * Public shape of a profile. Deliberately omits: dateOfBirth, coordinates,
 * phone number, email, userId of the owner where not needed.
 * Blueprint page 8: "Never show phone, exact address, GPS or private documents."
 */
function publicProfile(doc, opts = {}) {
  if (!doc) return null;
  const p = doc.toObject ? doc.toObject() : doc;

  const out = {
    _id: String(p._id),
    experience: p.experience,
    displayName: p.displayName,
    age: ageFromDob(p.dateOfBirth),
    gender: p.gender,
    bio: p.bio || "",
    profilePhoto: p.profilePhoto || "",
    photos: (p.photos || []).map((ph) => ({ _id: String(ph._id || ""), url: ph.url })),
    // Approximate location only — city / state / country, nothing finer.
    city: p.city || "",
    state: p.state || "",
    country: p.country || "India",
    locationLabel: [p.city, p.state].filter(Boolean).join(", ") || p.country || "",
    languages: p.languages || [],
    interests: p.interests || [],
    status: p.status,
    viewCount: p.viewCount || 0,
    likeCount: p.likeCount || 0,
    createdAt: p.createdAt,
  };

  if (p.experience === "matrimony") out.maritalStatus = p.maritalStatus || "";

  // Owner-only extras (own profile screen needs DOB to pre-fill the form).
  if (opts.owner) {
    out.userId = String(p.userId);
    out.dateOfBirth = p.dateOfBirth || null;
    out.isHidden = !!p.isHidden;
    out.hiddenReason = p.hiddenReason || "";
    out.updatedAt = p.updatedAt;
  }

  // Needed when the viewer must be able to act (send request / block / report).
  if (opts.withOwnerId) out.userId = String(p.userId);

  if (opts.distanceKm !== undefined && opts.distanceKm !== null) {
    out.approxDistanceKm = opts.distanceKm;
  }

  return out;
}

/* ────────────────────────────────────────────────────────────────
   Blocking
   ──────────────────────────────────────────────────────────────── */

/**
 * Every user id that must be invisible to `userId`: people they blocked,
 * and people who blocked them. Blocking is symmetric in effect.
 */
async function blockedUserIds(userId) {
  const rows = await Block.find({
    $or: [{ blockerId: userId }, { blockedUserId: userId }],
  }).lean();

  const set = new Set();
  for (const r of rows) {
    set.add(String(r.blockerId));
    set.add(String(r.blockedUserId));
  }
  set.delete(String(userId));
  return [...set];
}

/** True when either side has blocked the other. */
async function isBlockedPair(a, b) {
  const hit = await Block.findOne({
    $or: [
      { blockerId: a, blockedUserId: b },
      { blockerId: b, blockedUserId: a },
    ],
  }).lean();
  return !!hit;
}

/* ────────────────────────────────────────────────────────────────
   Notifications
   ──────────────────────────────────────────────────────────────── */

const { sendPushToUser } = require("../../utills/expoPush");
const { emitToUser, isUserOnline } = require("../../utills/v1Realtime");

const NOTIF_PREF_KEY = {
  request_received: "requestReceived",
  request_accepted: "requestAccepted",
  message: "newMessage",
  safety: "safetyNotices",
};

/**
 * Create a notification, honouring the recipient's settings, then deliver it.
 *
 * Three channels, one call:
 *   1. a stored Notification row, so the in-app list is complete
 *   2. a socket event, when the person has the app open
 *   3. an Expo push, only when they do NOT — so somebody looking at the screen
 *      is not notified twice for the same thing
 *
 * Blueprint page 11: "Protect sensitive preview text" — when the user has asked
 * for it, every channel carries a neutral line instead of the real content.
 */
async function notify(toUserId, { type, title, body, relatedId, senderName, senderPhoto, data }) {
  try {
    const user = await User.findById(toUserId).select("notificationPrefs").lean();
    const prefKey = NOTIF_PREF_KEY[type];
    if (prefKey && user?.notificationPrefs && user.notificationPrefs[prefKey] === false) {
      return null;
    }

    const hide = !!user?.notificationPrefs?.hidePreviewText;
    const safeBody = hide ? "Open the app to view" : body;
    const safeTitle = hide ? "Sell My Time" : title;

    // The existing Notification model has a fixed `type` enum, so V1 types are
    // mapped onto the closest permitted value and the real type is kept in the
    // title/relatedId. This avoids a breaking migration of the shared model.
    const legacyType =
      type === "message" ? "message" : type === "request_accepted" ? "booking" : "like";

    const doc = await Notification.create({
      userId: toUserId,
      type: legacyType,
      title,
      body: safeBody,
      relatedId: relatedId ? String(relatedId) : null,
      senderName: hide ? "" : senderName || "",
      senderPhoto: hide ? "" : senderPhoto || "",
    });

    const payload = {
      _id: String(doc._id),
      type,
      title: safeTitle,
      body: safeBody,
      relatedId: relatedId ? String(relatedId) : null,
      senderName: doc.senderName,
      senderPhoto: doc.senderPhoto,
      createdAt: doc.createdAt,
      ...(data || {}),
    };

    emitToUser(toUserId, "v1:notification", payload);

    const online = await isUserOnline(toUserId);
    if (!online) {
      await sendPushToUser(toUserId, {
        title: safeTitle,
        body: safeBody,
        data: { type, relatedId: relatedId ? String(relatedId) : null, ...(data || {}) },
      });
    }

    return doc;
  } catch (e) {
    // A notification must never break the action that triggered it.
    console.error("[V1] notify failed:", e.message);
    return null;
  }
}

/* ────────────────────────────────────────────────────────────────
   Profile lookup helpers
   ──────────────────────────────────────────────────────────────── */

/** The caller's own profile for an experience, DOB included. */
function findOwnProfile(userId, experience) {
  return V1Profile.findOne({ userId, experience, isDeleted: false }).select("+dateOfBirth");
}

/** A profile that is allowed to appear to other users. */
function findVisibleProfile(profileId, experience) {
  return V1Profile.findOne({
    _id: profileId,
    experience,
    status: "published",
    isHidden: false,
    isDeleted: false,
  }).select("+dateOfBirth");
}

module.exports = {
  ok,
  fail,
  isId,
  toId,
  callerId,
  requireUser,
  requireExperience,
  handle,
  ageFromDob,
  requireAdultDob,
  fuzzCoords,
  publicProfile,
  blockedUserIds,
  isBlockedPair,
  notify,
  findOwnProfile,
  findVisibleProfile,
};
