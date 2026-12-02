const mongoose = require("mongoose");

/**
 * A mutually-consented connection. This record is the ONLY thing that
 * unlocks chat. Created exclusively when a request is accepted.
 *
 * Duplicate protection uses `pairKey`, NOT a unique index on `users`.
 * A unique index on an array field is multikey, so it would enforce
 * uniqueness per ELEMENT — meaning each user could hold only one connection
 * per experience in total. `pairKey` is the two ids sorted and joined, so one
 * unique index per {pair, experience} is exactly right.
 */
const v1ConnectionSchema = new mongoose.Schema(
  {
    experience: {
      type: String,
      enum: ["companionship", "matrimony"],
      required: true,
      index: true,
    },

    users: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "user" }],
      required: true,
      validate: { validator: (a) => a.length === 2, message: "A connection has exactly 2 users" },
    },

    // "<smallerId>_<largerId>" — deterministic regardless of who requested.
    pairKey: { type: String, required: true, index: true },

    requestId: { type: mongoose.Schema.Types.ObjectId, ref: "V1Request", required: true },

    status: {
      type: String,
      enum: ["active", "disconnected"],
      default: "active",
      index: true,
    },

    disconnectedBy: { type: mongoose.Schema.Types.ObjectId, ref: "user", default: null },
    disconnectedAt: { type: Date, default: null },

    acceptedAt: { type: Date, default: Date.now },

    lastMessageAt: { type: Date, default: null },
    lastMessageText: { type: String, default: "" },
    lastMessageBy: { type: mongoose.Schema.Types.ObjectId, ref: "user", default: null },

    // unread counters keyed by userId string
    unread: { type: Map, of: Number, default: {} },
  },
  { versionKey: false, timestamps: true }
);

// One connection per pair per experience.
v1ConnectionSchema.index({ pairKey: 1, experience: 1 }, { unique: true });

// Membership lookups (multikey, intentionally NOT unique).
v1ConnectionSchema.index({ users: 1, experience: 1, status: 1, lastMessageAt: -1 });

/** Deterministic key for a pair of user ids. */
v1ConnectionSchema.statics.buildPairKey = function (a, b) {
  return [String(a), String(b)].sort().join("_");
};

/** Keep `users` sorted and `pairKey` in step with it. */
v1ConnectionSchema.pre("validate", function (next) {
  if (Array.isArray(this.users) && this.users.length === 2) {
    const sorted = this.users.map(String).sort();
    this.users = sorted.map((id) => new mongoose.Types.ObjectId(id));
    this.pairKey = sorted.join("_");
  }
  next();
});

module.exports = mongoose.model("V1Connection", v1ConnectionSchema, "v1connections");
