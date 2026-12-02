const mongoose = require("mongoose");

/**
 * Connect request (Companionship) / Interest (Matrimony).
 * Chat is NEVER possible from a Request alone — a Connection must exist.
 */
const v1RequestSchema = new mongoose.Schema(
  {
    experience: {
      type: String,
      enum: ["companionship", "matrimony"],
      required: true,
      index: true,
    },

    fromUserId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, index: true },
    toUserId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, index: true },

    fromProfileId: { type: mongoose.Schema.Types.ObjectId, ref: "V1Profile", required: true },
    toProfileId: { type: mongoose.Schema.Types.ObjectId, ref: "V1Profile", required: true },

    status: {
      type: String,
      enum: ["pending", "accepted", "declined", "withdrawn"],
      default: "pending",
      index: true,
    },

    respondedAt: { type: Date, default: null },
  },
  { versionKey: false, timestamps: true }
);

// Only ONE live request per direction per experience (spam / duplicate guard).
v1RequestSchema.index(
  { fromUserId: 1, toUserId: 1, experience: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } }
);

v1RequestSchema.index({ toUserId: 1, experience: 1, status: 1, createdAt: -1 });
v1RequestSchema.index({ fromUserId: 1, experience: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model("V1Request", v1RequestSchema, "v1requests");
