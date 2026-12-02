const mongoose = require("mongoose");

/** Version 1 chat: TEXT ONLY. No media, voice, video, coins or gifts. */
const v1MessageSchema = new mongoose.Schema(
  {
    connectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "V1Connection",
      required: true,
      index: true,
    },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
    readAt: { type: Date, default: null },
  },
  { versionKey: false, timestamps: true }
);

v1MessageSchema.index({ connectionId: 1, createdAt: 1 });

module.exports = mongoose.model("V1Message", v1MessageSchema, "v1messages");
