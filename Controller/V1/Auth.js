const User = require("../../Model/Auth/User");
const V1Profile = require("../../Model/V1/Profile");
const V1Connection = require("../../Model/V1/Connection");
const V1Request = require("../../Model/V1/Request");
const V1PushToken = require("../../Model/V1/PushToken");
const {
  ok,
  fail,
  handle,
  requireUser,
  requireExperience,
  requireAdultDob,
  ageFromDob,
} = require("./_shared");
const { registerPushToken, unregisterPushToken } = require("../../utills/expoPush");
const {
  LEGAL_CONSENT_VERSION,
  MIN_AGE,
  COMPANIONSHIP_INTERESTS,
  MATRIMONY_INTERESTS,
  GENDERS,
  GENDER_PREFERENCES,
  MARITAL_STATUSES,
  LANGUAGES,
  SEARCH_SCOPES,
  MAX_INTERESTS,
} = require("../../data/v1Constants");

/**
 * GET /api/v1/auth/bootstrap
 * Single call the app makes on launch: who am I, have I cleared the gates,
 * which profiles exist. Drives the whole splash -> gate -> choose flow.
 */
exports.bootstrap = handle(async (req, res) => {
  const user = await requireUser(req);

  const profiles = await V1Profile.find({ userId: user._id, isDeleted: false })
    .select("experience status displayName profilePhoto city state")
    .lean();

  const byExperience = {};
  for (const p of profiles) {
    byExperience[p.experience] = {
      _id: String(p._id),
      status: p.status,
      displayName: p.displayName,
      profilePhoto: p.profilePhoto || "",
      locationLabel: [p.city, p.state].filter(Boolean).join(", "),
    };
  }

  const consentCurrent =
    !!user.consent?.accepted && user.consent?.version === LEGAL_CONSENT_VERSION;

  return ok(
    res,
    {
      user: {
        _id: String(user._id),
        name: user.name || "",
        phoneNumber: user.phoneNumber,
        ageConfirmed: !!user.ageConfirmed,
        age: ageFromDob(user.dateOfBirth),
        activeExperience: user.activeExperience || "",
        notificationPrefs: user.notificationPrefs,
        privacyPrefs: user.privacyPrefs,
      },
      gates: {
        // The app must walk these in order.
        needsName: !user.name,
        needsAgeConfirmation: !user.ageConfirmed,
        needsConsent: !consentCurrent,
        consentVersion: LEGAL_CONSENT_VERSION,
      },
      profiles: byExperience,
    },
    "Bootstrap loaded"
  );
});

/**
 * POST /api/v1/auth/eligibility
 * Blueprint page 2: "OTP + 18+ + LEGAL CONSENT".
 * Accepts the DOB and the legal acceptance in one step so a user can never
 * end up age-confirmed but consent-less (or the reverse).
 */
exports.confirmEligibility = handle(async (req, res) => {
  const user = await requireUser(req);
  const { dateOfBirth, acceptedLegal, name } = req.body;

  if (acceptedLegal !== true) {
    return fail(res, 400, "You must accept the Terms, Privacy Policy and Community Guidelines");
  }

  const dob = requireAdultDob(dateOfBirth);

  if (name !== undefined && String(name).trim()) {
    user.name = String(name).trim().slice(0, 40);
  }

  user.dateOfBirth = dob;
  user.ageConfirmed = true;
  user.consent = {
    accepted: true,
    version: LEGAL_CONSENT_VERSION,
    acceptedAt: new Date(),
  };
  user.updatedAt = new Date();
  await user.save();

  return ok(
    res,
    {
      _id: String(user._id),
      name: user.name,
      age: ageFromDob(user.dateOfBirth),
      ageConfirmed: true,
      consent: user.consent,
    },
    "Eligibility confirmed"
  );
});

/**
 * POST /api/v1/auth/experience
 * Remembers the last experience chosen so the app can resume there.
 */
exports.setExperience = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.body.experience);

  user.activeExperience = experience;
  user.updatedAt = new Date();
  await user.save();

  const profile = await V1Profile.findOne({
    userId: user._id,
    experience,
    isDeleted: false,
  })
    .select("status displayName")
    .lean();

  return ok(
    res,
    {
      activeExperience: experience,
      hasProfile: !!profile,
      profileStatus: profile?.status || null,
    },
    "Experience selected"
  );
});

/**
 * POST /api/v1/auth/push-token
 * body: { token, platform?, deviceName? }
 * Called after the app obtains an Expo push token.
 */
exports.registerPush = handle(async (req, res) => {
  const user = await requireUser(req);
  const { token, platform, deviceName } = req.body;

  if (!token) return fail(res, 400, "A push token is required");

  const row = await registerPushToken(user._id, token, { platform, deviceName });

  return ok(res, { registered: true, platform: row.platform }, "Push token registered");
});

/**
 * DELETE /api/v1/auth/push-token
 * Called on sign-out, so the next person to use this phone is not notified
 * about someone else's messages.
 */
exports.unregisterPush = handle(async (req, res) => {
  await requireUser(req);
  const token = req.body?.token || req.query?.token;

  const r = await unregisterPushToken(token);

  return ok(res, { removed: r.deletedCount || 0 }, "Push token removed");
});

/** GET /api/v1/auth/settings */
exports.getSettings = handle(async (req, res) => {
  const user = await requireUser(req);
  return ok(
    res,
    {
      notificationPrefs: user.notificationPrefs,
      privacyPrefs: user.privacyPrefs,
    },
    "Settings loaded"
  );
});

/** PATCH /api/v1/auth/settings — notification + privacy toggles. */
exports.updateSettings = handle(async (req, res) => {
  const user = await requireUser(req);
  const { notificationPrefs, privacyPrefs } = req.body;

  const boolKeys = (obj, keys, target) => {
    if (!obj || typeof obj !== "object") return;
    for (const k of keys) {
      if (typeof obj[k] === "boolean") target[k] = obj[k];
    }
  };

  boolKeys(
    notificationPrefs,
    ["requestReceived", "requestAccepted", "newMessage", "safetyNotices", "hidePreviewText"],
    user.notificationPrefs
  );
  boolKeys(privacyPrefs, ["showInSearch", "allowRequests"], user.privacyPrefs);

  user.markModified("notificationPrefs");
  user.markModified("privacyPrefs");
  user.updatedAt = new Date();
  await user.save();

  return ok(
    res,
    { notificationPrefs: user.notificationPrefs, privacyPrefs: user.privacyPrefs },
    "Settings saved"
  );
});

/**
 * DELETE /api/v1/auth/account
 * Blueprint page 12: account deletion must be available.
 * Soft-deletes the account and tears down everything that could still make
 * the user reachable: both profiles, pending requests, live connections.
 */
exports.deleteAccount = handle(async (req, res) => {
  const user = await requireUser(req);
  const now = new Date();

  await V1Profile.updateMany(
    { userId: user._id, isDeleted: false },
    { $set: { isDeleted: true, deletedAt: now, status: "paused" } }
  );

  await V1Request.updateMany(
    { $or: [{ fromUserId: user._id }, { toUserId: user._id }], status: "pending" },
    { $set: { status: "withdrawn", respondedAt: now } }
  );

  await V1Connection.updateMany(
    { users: user._id, status: "active" },
    { $set: { status: "disconnected", disconnectedBy: user._id, disconnectedAt: now } }
  );

  // Stop every device from being notified about an account that no longer exists.
  await V1PushToken.deleteMany({ userId: user._id });

  user.isDeleted = true;
  user.deletedAt = now;
  user.activeExperience = "";
  user.updatedAt = now;
  await user.save();

  return ok(res, { deletedAt: now }, "Account deleted");
});

/**
 * GET /api/v1/auth/meta
 * Every fixed vocabulary the UI needs, served from one place so the app and
 * the server can never disagree about what a valid interest or scope is.
 */
exports.meta = handle(async (_req, res) =>
  ok(
    res,
    {
      consentVersion: LEGAL_CONSENT_VERSION,
      minAge: MIN_AGE,
      maxInterests: MAX_INTERESTS,
      interests: {
        companionship: COMPANIONSHIP_INTERESTS,
        matrimony: MATRIMONY_INTERESTS,
      },
      genders: GENDERS,
      genderPreferences: GENDER_PREFERENCES,
      maritalStatuses: MARITAL_STATUSES,
      languages: LANGUAGES,
      searchScopes: SEARCH_SCOPES,
    },
    "Meta loaded"
  )
);
