const mongoose = require("mongoose");

/**
 * V1 Profile — Sell My Time "Visual Screen Flow" blueprint.
 *
 * One user may hold AT MOST TWO profiles: one per experience
 * ("companionship" | "matrimony"). The two are fully isolated:
 * every query in this module must filter by `experience`.
 *
 * Deliberately EXCLUDED per blueprint page 13 (DO NOT BUILD):
 *   hourlyRate / pricing, category, ratings, verification badges,
 *   compatibility scores, horoscope, income, property.
 */

const photoSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, default: "" },
  },
  { _id: true }
);

/**
 * GeoJSON point. `default: undefined` on the field below matters: without it
 * Mongoose would persist `location: { type: "Point" }` with no coordinates,
 * which the 2dsphere index rejects outright ("Point must be an array").
 * Profiles without a coordinate simply carry no `location` key at all.
 */
const geoSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["Point"], default: "Point" },
    coordinates: {
      type: [Number], // [lng, lat]
      required: true,
      validate: {
        validator: (c) => Array.isArray(c) && c.length === 2 && c.every(Number.isFinite),
        message: "coordinates must be [lng, lat]",
      },
    },
  },
  { _id: false }
);

const v1ProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },

    experience: {
      type: String,
      enum: ["companionship", "matrimony"],
      required: true,
      index: true,
    },

    // ── Public identity ───────────────────────────────────────
    displayName: { type: String, trim: true, required: true, maxlength: 40 },

    // DOB is stored but NEVER returned to other users — only `age` is derived.
    dateOfBirth: { type: Date, required: true, select: false },

    gender: {
      type: String,
      enum: ["male", "female", "other", "prefer_not_to_say"],
      default: "prefer_not_to_say",
    },

    bio: { type: String, default: "", maxlength: 300, trim: true },

    // ── Media ─────────────────────────────────────────────────
    profilePhoto: { type: String, default: "" },
    photos: {
      type: [photoSchema],
      default: [],
      validate: { validator: (a) => a.length <= 6, message: "Max 6 photos" },
    },

    // ── Location (approximate only — never exact) ──────────────
    city: { type: String, trim: true, default: "", index: true },
    state: { type: String, trim: true, default: "", index: true },
    country: { type: String, trim: true, default: "India" },

    // Coordinates are rounded to ~1 km before saving (see controller).
    // Never exposed in any public response.
    location: { type: geoSchema, default: undefined },

    // ── Soft attributes ───────────────────────────────────────
    languages: { type: [String], default: [] },

    interests: {
      type: [String],
      default: [],
      validate: {
        validator: (a) => a.length <= 5,
        message: "A maximum of 5 interests is allowed",
      },
    },

    // Matrimony-only, optional
    maritalStatus: {
      type: String,
      enum: ["never_married", "divorced", "widowed", "separated", ""],
      default: "",
    },

    // ── Owner controls ────────────────────────────────────────
    status: {
      type: String,
      enum: ["draft", "published", "paused"],
      default: "draft",
      index: true,
    },

    // ── Engagement counters ───────────────────────────────────
    viewCount: { type: Number, default: 0, min: 0 },
    likeCount: { type: Number, default: 0, min: 0 },

    // ── Moderation ────────────────────────────────────────────
    isHidden: { type: Boolean, default: false, index: true }, // set by admin on report
    hiddenReason: { type: String, default: "" },
    reportCount: { type: Number, default: 0 },

    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { versionKey: false, timestamps: true }
);

// One profile per user per experience
v1ProfileSchema.index({ userId: 1, experience: 1 }, { unique: true });

// Search support
v1ProfileSchema.index({ experience: 1, status: 1, isHidden: 1, isDeleted: 1 });
v1ProfileSchema.index({ location: "2dsphere" });

/** Age derived from DOB — DOB itself is never sent to clients. */
v1ProfileSchema.methods.getAge = function () {
  if (!this.dateOfBirth) return null;
  const dob = new Date(this.dateOfBirth);
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age;
};

module.exports = mongoose.model("V1Profile", v1ProfileSchema, "v1profiles");
