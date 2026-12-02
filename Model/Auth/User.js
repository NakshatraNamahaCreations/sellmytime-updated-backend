const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  phoneNumber: {
    type: String,
    required: true,
    unique: true,
  },
  name: {
    type: String,
    default: "",
  },
  email: {
    type: String,
    default: "",
  },
  role: {
    type: String,
    default: "",
  },
  profileStatus: {
    type: Boolean,
    // default: false,
  },
  panNumber: {
    type: String,
    default: null,
  },
  panImage: {
    type: String,
    default: null,
  },
  aadhaarNumber: {
    type: String,
    default: null,
  },
  aadhaarFront: {
    type: String,
    default: null,
  },
  aadhaarBack: {
    type: String,
    default: null,
  },
  referralCode: {
    type: String,
    default: null,
  },
  // ── Sell My Time V1 — eligibility, consent & preferences ──────────
  // Additive only: existing marketplace flows ignore these fields.
  ageConfirmed: {
    type: Boolean,
    default: false,
  },
  dateOfBirth: {
    type: Date,
    default: null,
  },
  consent: {
    accepted: { type: Boolean, default: false },
    version: { type: String, default: '' },
    acceptedAt: { type: Date, default: null },
  },
  activeExperience: {
    type: String,
    enum: ['companionship', 'matrimony', ''],
    default: '',
  },
  notificationPrefs: {
    requestReceived: { type: Boolean, default: true },
    requestAccepted: { type: Boolean, default: true },
    newMessage: { type: Boolean, default: true },
    safetyNotices: { type: Boolean, default: true },
    hidePreviewText: { type: Boolean, default: false },
  },
  privacyPrefs: {
    showInSearch: { type: Boolean, default: true },
    allowRequests: { type: Boolean, default: true },
  },
  isDeleted: {
    type: Boolean,
    default: false,
  },
  deletedAt: {
    type: Date,
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

const userModel = mongoose.model("user", userSchema);
module.exports = userModel;
