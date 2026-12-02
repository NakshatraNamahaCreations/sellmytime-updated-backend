const { cloudinary } = require("../../utills/cloudinary");
const V1Profile = require("../../Model/V1/Profile");
const {
  ok,
  fail,
  handle,
  isId,
  requireUser,
  requireExperience,
  requireAdultDob,
  fuzzCoords,
  publicProfile,
  findOwnProfile,
} = require("./_shared");
const { interestKeys, MAX_INTERESTS, LANGUAGES, MARITAL_STATUSES } = require("../../data/v1Constants");

const GENDER_KEYS = ["male", "female", "other", "prefer_not_to_say"];
const MARITAL_KEYS = MARITAL_STATUSES.map((m) => m.key);

/**
 * Validate and normalise the editable fields of a profile.
 * `partial` lets PATCH leave untouched fields alone while POST demands the
 * mandatory ones.
 */
function buildProfilePatch(body, experience, { partial }) {
  const patch = {};

  // ── Display name ──────────────────────────────────────────────
  if (body.displayName !== undefined || !partial) {
    const name = String(body.displayName || "").trim();
    if (!name) throw { status: 400, message: "Display name is required" };
    if (name.length > 40) throw { status: 400, message: "Display name must be 40 characters or fewer" };
    patch.displayName = name;
  }

  // ── Date of birth (stored, never published) ───────────────────
  if (body.dateOfBirth !== undefined || !partial) {
    patch.dateOfBirth = requireAdultDob(body.dateOfBirth);
  }

  // ── Gender ────────────────────────────────────────────────────
  if (body.gender !== undefined) {
    const g = String(body.gender).trim().toLowerCase();
    if (!GENDER_KEYS.includes(g)) throw { status: 400, message: "Invalid gender" };
    patch.gender = g;
  }

  // ── Bio ───────────────────────────────────────────────────────
  if (body.bio !== undefined) {
    const bio = String(body.bio || "").trim();
    if (bio.length > 300) throw { status: 400, message: "Introduction must be 300 characters or fewer" };
    patch.bio = bio;
  }

  // ── Location: city / state / country only ─────────────────────
  if (body.city !== undefined) patch.city = String(body.city || "").trim().slice(0, 60);
  if (body.state !== undefined) patch.state = String(body.state || "").trim().slice(0, 60);
  if (body.country !== undefined) patch.country = String(body.country || "India").trim().slice(0, 60);

  // Coordinates are fuzzed to ~1 km before they are ever stored.
  if (body.lat !== undefined && body.lng !== undefined) {
    const c = fuzzCoords(body.lat, body.lng);
    if (c) patch.location = { type: "Point", coordinates: [c.lng, c.lat] };
  }

  // ── Languages ─────────────────────────────────────────────────
  if (body.languages !== undefined) {
    const raw = Array.isArray(body.languages)
      ? body.languages
      : String(body.languages || "").split(",");
    const allowed = new Set(LANGUAGES.map((l) => l.toLowerCase()));
    const langs = [
      ...new Set(
        raw
          .map((l) => String(l).trim())
          .filter(Boolean)
          .filter((l) => allowed.has(l.toLowerCase()))
          .map((l) => LANGUAGES.find((x) => x.toLowerCase() === l.toLowerCase()))
      ),
    ];
    if (langs.length > 6) throw { status: 400, message: "Please select up to 6 languages" };
    patch.languages = langs;
  }

  // ── Interests — hard cap of five, enforced server-side ─────────
  if (body.interests !== undefined) {
    const raw = Array.isArray(body.interests)
      ? body.interests
      : String(body.interests || "").split(",");
    const allowed = new Set(interestKeys(experience));
    const list = [
      ...new Set(raw.map((i) => String(i).trim().toLowerCase()).filter(Boolean)),
    ];

    const unknown = list.filter((i) => !allowed.has(i));
    if (unknown.length) {
      throw { status: 400, message: `Unknown interest: ${unknown.join(", ")}` };
    }
    if (list.length > MAX_INTERESTS) {
      throw { status: 400, message: `A maximum of ${MAX_INTERESTS} interests is allowed` };
    }
    patch.interests = list;
  }

  // ── Matrimony-only optional field ─────────────────────────────
  if (experience === "matrimony" && body.maritalStatus !== undefined) {
    const ms = String(body.maritalStatus || "").trim().toLowerCase();
    if (ms && !MARITAL_KEYS.includes(ms)) {
      throw { status: 400, message: "Invalid marital status" };
    }
    patch.maritalStatus = ms;
  }

  return patch;
}

/**
 * GET /api/v1/profile/:experience
 * The caller's own profile — owner view, so DOB is included for the form.
 */
exports.getMyProfile = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);

  const profile = await findOwnProfile(user._id, experience);
  if (!profile) return ok(res, null, "No profile yet");

  return ok(res, publicProfile(profile, { owner: true }), "Profile loaded");
});

/** POST /api/v1/profile/:experience — create (starts as a draft). */
exports.createProfile = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);

  if (!user.ageConfirmed || !user.consent?.accepted) {
    return fail(res, 403, "Please complete age confirmation and legal consent first");
  }

  const existing = await V1Profile.findOne({ userId: user._id, experience });
  if (existing && !existing.isDeleted) {
    return fail(res, 409, "A profile already exists for this experience. Use edit instead.");
  }

  const patch = buildProfilePatch(req.body, experience, { partial: false });

  // Re-creating after a delete reuses the row so the unique index holds.
  if (existing) {
    Object.assign(existing, patch, {
      isDeleted: false,
      deletedAt: null,
      status: "draft",
      isHidden: false,
      hiddenReason: "",
    });
    await existing.save();
    return ok(res, publicProfile(existing, { owner: true }), "Profile created");
  }

  const profile = await V1Profile.create({
    ...patch,
    userId: user._id,
    experience,
    status: "draft",
  });

  return ok(res, publicProfile(profile, { owner: true }), "Profile created");
});

/** PATCH /api/v1/profile/:experience — edit. */
exports.updateProfile = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);

  const profile = await findOwnProfile(user._id, experience);
  if (!profile) return fail(res, 404, "No profile to edit");

  const patch = buildProfilePatch(req.body, experience, { partial: true });
  Object.assign(profile, patch);
  await profile.save();

  return ok(res, publicProfile(profile, { owner: true }), "Profile updated");
});

/**
 * PATCH /api/v1/profile/:experience/status
 * Blueprint page 8 owner controls: Publish / Pause / Hide.
 */
exports.setStatus = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);
  const status = String(req.body.status || "").trim().toLowerCase();

  if (!["draft", "published", "paused"].includes(status)) {
    return fail(res, 400, "status must be draft, published or paused");
  }

  const profile = await findOwnProfile(user._id, experience);
  if (!profile) return fail(res, 404, "No profile found");

  if (profile.isHidden && status === "published") {
    return fail(res, 403, "This profile is under review and cannot be published right now");
  }

  // A profile must be complete enough to be worth showing to anyone.
  if (status === "published") {
    const missing = [];
    if (!profile.displayName) missing.push("display name");
    if (!profile.dateOfBirth) missing.push("date of birth");
    if (!profile.city) missing.push("city");
    if (!profile.bio) missing.push("short introduction");
    if (missing.length) {
      return fail(res, 400, `Please add your ${missing.join(", ")} before publishing`);
    }
  }

  profile.status = status;
  await profile.save();

  return ok(res, { status: profile.status }, `Profile ${status}`);
});

/** DELETE /api/v1/profile/:experience — delete this experience's profile only. */
exports.deleteProfile = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);

  const profile = await findOwnProfile(user._id, experience);
  if (!profile) return fail(res, 404, "No profile found");

  profile.isDeleted = true;
  profile.deletedAt = new Date();
  profile.status = "paused";
  await profile.save();

  return ok(res, { deleted: true }, "Profile deleted");
});

/**
 * POST /api/v1/profile/:experience/photo
 * multipart/form-data, field name "photo". Max 6 photos; the first upload
 * also becomes the main photo.
 */
exports.uploadPhoto = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);

  if (!req.file) return fail(res, 400, "No photo uploaded");

  const profile = await findOwnProfile(user._id, experience);
  if (!profile) {
    // Nothing to attach it to — remove the orphaned upload.
    if (req.file.filename) {
      await cloudinary.uploader.destroy(req.file.filename).catch(() => {});
    }
    return fail(res, 404, "Create your profile before uploading photos");
  }

  if (profile.photos.length >= 6) {
    if (req.file.filename) {
      await cloudinary.uploader.destroy(req.file.filename).catch(() => {});
    }
    return fail(res, 400, "You can upload a maximum of 6 photos");
  }

  const url = req.file.path || req.file.secure_url || "";
  profile.photos.push({ url, publicId: req.file.filename || "" });
  if (!profile.profilePhoto) profile.profilePhoto = url;
  await profile.save();

  return ok(res, publicProfile(profile, { owner: true }), "Photo uploaded");
});

/** DELETE /api/v1/profile/:experience/photo/:photoId */
exports.deletePhoto = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);
  const { photoId } = req.params;

  if (!isId(photoId)) return fail(res, 400, "Invalid photo id");

  const profile = await findOwnProfile(user._id, experience);
  if (!profile) return fail(res, 404, "No profile found");

  const photo = profile.photos.id(photoId);
  if (!photo) return fail(res, 404, "Photo not found");

  const removedUrl = photo.url;
  if (photo.publicId) {
    await cloudinary.uploader.destroy(photo.publicId).catch(() => {});
  }
  profile.photos.pull(photoId);

  // If the main photo was the one removed, promote the next one.
  if (profile.profilePhoto === removedUrl) {
    profile.profilePhoto = profile.photos[0]?.url || "";
  }

  await profile.save();
  return ok(res, publicProfile(profile, { owner: true }), "Photo removed");
});

/** PATCH /api/v1/profile/:experience/photo/:photoId/main — set as main photo. */
exports.setMainPhoto = handle(async (req, res) => {
  const user = await requireUser(req);
  const experience = requireExperience(req.params.experience);
  const { photoId } = req.params;

  if (!isId(photoId)) return fail(res, 400, "Invalid photo id");

  const profile = await findOwnProfile(user._id, experience);
  if (!profile) return fail(res, 404, "No profile found");

  const photo = profile.photos.id(photoId);
  if (!photo) return fail(res, 404, "Photo not found");

  profile.profilePhoto = photo.url;
  await profile.save();

  return ok(res, publicProfile(profile, { owner: true }), "Main photo updated");
});
