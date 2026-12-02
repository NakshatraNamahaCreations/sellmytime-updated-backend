require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const morgan = require("morgan");
const bodyParser = require("body-parser");
const { cloudinary } = require("./utills/cloudinary");

const app = express();
app.use(express.json());
app.use(cors());
app.use(morgan("dev"));
app.use(express.urlencoded({ extended: true }));
app.use(bodyParser.json({ limit: "50mb" }));
app.use(bodyParser.urlencoded({ limit: "50mb", extended: true }));

// Static uploads — absolute path + explicit CORS headers for cross-origin img src
app.use("/uploads", (req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  next();
}, express.static(require("path").join(__dirname, "uploads")));

// Routes
app.use("/api/user", require("./Routes/Auth/User"));
app.use("/api/admin", require("./Routes/Auth/Admin"));
app.use("/api/profile", require("./Routes/Auth/Profile"));
app.use("/api/category", require("./Routes/Auth/Category"));
app.use("/api/enquiry", require("./Routes/Auth/Enquiry"));
app.use("/api/favorite", require("./Routes/Auth/Favorite"));
app.use("/api/Payment", require("./Routes/Auth/Payment"));
app.use("/api/review", require("./Routes/Auth/Review"));
app.use("/api/like", require("./Routes/Auth/Like"));
app.use("/api/block", require("./Routes/Auth/Block"));
app.use("/api/notification", require("./Routes/Auth/Notification"));
app.use("/api/plan", require("./Routes/Auth/Plan"));
app.use("/api/subscription", require("./Routes/Auth/Subscription"));
app.use("/api/subcategory", require("./Routes/Auth/Subcategory"));
app.use("/api/banner", require("./Routes/Auth/Banner"));
app.use("/api/booking", require("./Routes/Auth/SimpleBooking"));
app.use("/api/message", require("./Routes/Auth/Message"));

// Sell My Time — Version 1 (companionship + matrimony blueprint).
// Self-contained module; shares only User/Otp/Block/Notification.
app.use("/api/v1", require("./Routes/V1"));

const PORT = process.env.CONTENT_PORT || 8080;
const MONGO_URI = process.env.CONTENT_MONGO_URI;

mongoose
  .connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log("✅ Connected to MongoDB"))
  .catch((err) => console.error("❌ MongoDB connection failed:", err));

app.get("/", (_req, res) => res.send("Sell My Time API — Running ✅"));

// Cloudinary connectivity check endpoint
app.get("/cloudinary-check", async (_req, res) => {
  try {
    const result = await cloudinary.api.ping();
    res.json({ ok: true, status: result.status, cloud_name: process.env.CLOUDINARY_CLOUD_NAME });
  } catch (e) {
    res.status(500).json({ ok: false, error: e?.error?.message || e.message, cloud_name: process.env.CLOUDINARY_CLOUD_NAME });
  }
});

// An explicit HTTP server (rather than app.listen) so socket.io can attach to
// it. Behaviour for every existing route is unchanged.
const http = require("http");
const server = http.createServer(app);

const { initRealtime } = require("./utills/v1Realtime");
initRealtime(server);

server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`☁️  Cloudinary cloud_name: ${process.env.CLOUDINARY_CLOUD_NAME || "NOT SET"}`);
  cloudinary.api.ping()
    .then(() => console.log("✅ Cloudinary connected"))
    .catch(e => console.error("❌ Cloudinary error:", e?.error?.message || e.message));
});
