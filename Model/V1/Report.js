const mongoose = require("mongoose");

const V1_REPORT_REASONS = [
  "fake_profile",
  "inappropriate_photos",
  "harassment",
  "abusive_language",
  "spam_or_scam",
  "underage",
  "impersonation",
  "other",
];

const v1ReportSchema = new mongoose.Schema(
  {
    reporterId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, index: true },
    targetUserId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, index: true },
    targetProfileId: { type: mongoose.Schema.Types.ObjectId, ref: "V1Profile", default: null },

    experience: { type: String, enum: ["companionship", "matrimony"], required: true },

    reason: { type: String, enum: V1_REPORT_REASONS, required: true },
    details: { type: String, default: "", maxlength: 1000, trim: true },

    status: {
      type: String,
      enum: ["open", "reviewing", "actioned", "dismissed"],
      default: "open",
      index: true,
    },
    adminNote: { type: String, default: "" },
    resolvedAt: { type: Date, default: null },
  },
  { versionKey: false, timestamps: true }
);

v1ReportSchema.index({ reporterId: 1, targetUserId: 1, createdAt: -1 });

module.exports = mongoose.model("V1Report", v1ReportSchema, "v1reports");
module.exports.REASONS = V1_REPORT_REASONS;
