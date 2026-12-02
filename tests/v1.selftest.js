/**
 * V1 API self-test — run with:  npm run test:v1
 *
 * Mounts the real Routes/V1 router on a throwaway Express server backed by an
 * in-memory MongoDB, exercises it over real HTTP, then drops the database and
 * stops the server. It never touches the configured production cluster.
 *
 * Covers the blueprint's acceptance checklist (page 14), most importantly that
 * chat is impossible before mutual consent and that the two experiences stay
 * isolated from each other.
 */

const path = require("path");
const mongoose = require("mongoose");
const express = require("express");
const http = require("http");

const BACKEND = __dirname;

const TEST_DB = "smt_v1_selftest";

let pass = 0;
let fail = 0;
const failures = [];

function check(name, cond, extra) {
  if (cond) {
    pass += 1;
    console.log("  PASS  " + name);
  } else {
    fail += 1;
    failures.push(name + (extra ? "  <- " + JSON.stringify(extra) : ""));
    console.log("  FAIL  " + name + (extra ? "  <- " + JSON.stringify(extra) : ""));
  }
}

function section(t) {
  console.log("\n== " + t + " ==");
}

/* ── tiny HTTP client against the live app ──────────────────────── */
let baseUrl;

function call(method, urlPath, { userId, adminId, body } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const u = new URL(baseUrl + urlPath);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method,
        headers: Object.assign(
          { "Content-Type": "application/json" },
          userId ? { "x-user-id": String(userId) } : {},
          adminId ? { "x-admin-id": String(adminId) } : {},
          payload ? { "Content-Length": Buffer.byteLength(payload) } : {}
        ),
      },
      (res) => {
        let data = "";
        res.on("data", (d) => (data += d));
        res.on("end", () => {
          let json = null;
          try {
            json = JSON.parse(data);
          } catch (e) {
            json = { raw: data };
          }
          resolve({ status: res.statusCode, body: json });
        });
      }
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

const dobFor = (age) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - age);
  d.setDate(d.getDate() - 1);
  return d.toISOString();
};

(async () => {
  let MongoMemoryServer;
  try {
    ({ MongoMemoryServer } = require("mongodb-memory-server"));
  } catch (e) {
    console.error(
      [
        "This test needs an in-memory MongoDB:",
        "  npm i -D mongodb-memory-server",
        "",
        "On Windows, MongoDB 5+ binaries require the VC++ redistributable,",
        "so this suite pins 4.4.29, which runs without it.",
      ].join("\n")
    );
    process.exit(1);
  }
  const mongod = await MongoMemoryServer.create({ binary: { version: "4.4.29" } });
  const uri = mongod.getUri();
  global.__MONGOD__ = mongod;

  await mongoose.connect(uri, { dbName: TEST_DB });
  console.log("Connected to throwaway db:", mongoose.connection.name);
  if (mongoose.connection.name !== TEST_DB) {
    console.error("Refusing to run: not on the throwaway database");
    process.exit(1);
  }

  const User = require("../Model/Auth/User");
  const AdminUser = require("../Model/Auth/Admin");
  const V1Profile = require("../Model/V1/Profile");
  const V1Connection = require("../Model/V1/Connection");
  const V1Message = require("../Model/V1/Message");
  const V1Report = require("../Model/V1/Report");
  const V1PushToken = require("../Model/V1/PushToken");

  const app = express();
  app.use(express.json());
  app.use("/api/v1", require("../Routes/V1"));
  const server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  baseUrl = "http://127.0.0.1:" + server.address().port;

  try {
    /* ── users ─────────────────────────────────────────────────── */
    const alice = await User.create({ phoneNumber: "9000000001", name: "Alice" });
    const bob = await User.create({ phoneNumber: "9000000002", name: "Bob" });
    const carol = await User.create({ phoneNumber: "9000000003", name: "Carol" });

    section("Auth / identity");
    let r = await call("GET", "/api/v1/auth/bootstrap");
    check("bootstrap without userId -> 401", r.status === 401, r.body);

    r = await call("GET", "/api/v1/auth/bootstrap", { userId: alice._id });
    check("bootstrap ok", r.status === 200 && r.body.success, r.body);
    check("gates: needs age confirmation", r.body.data?.gates?.needsAgeConfirmation === true);
    check("gates: needs consent", r.body.data?.gates?.needsConsent === true);

    section("18+ age gate");
    r = await call("POST", "/api/v1/auth/eligibility", {
      userId: alice._id,
      body: { userId: String(alice._id), dateOfBirth: dobFor(16), acceptedLegal: true },
    });
    check("16-year-old rejected -> 403", r.status === 403, r.body);

    r = await call("POST", "/api/v1/auth/eligibility", {
      userId: alice._id,
      body: { userId: String(alice._id), dateOfBirth: dobFor(25), acceptedLegal: false },
    });
    check("consent not accepted -> 400", r.status === 400, r.body);

    for (const u of [alice, bob, carol]) {
      r = await call("POST", "/api/v1/auth/eligibility", {
        userId: u._id,
        body: { userId: String(u._id), dateOfBirth: dobFor(27), acceptedLegal: true },
      });
      if (r.status !== 200) console.log("    eligibility setup failed:", JSON.stringify(r.body));
    }
    check("adult + consent accepted -> 200", r.status === 200, r.body);

    r = await call("GET", "/api/v1/auth/bootstrap", { userId: alice._id });
    check("gates cleared after eligibility", r.body.data?.gates?.needsConsent === false);

    section("Experience isolation");
    r = await call("GET", "/api/v1/profile/dating", { userId: alice._id });
    check("unknown experience rejected -> 400", r.status === 400, r.body);

    section("Profile create / interests cap");
    const mkProfile = (u, exp, over) =>
      call("POST", "/api/v1/profile/" + exp, {
        userId: u._id,
        body: Object.assign(
          {
            userId: String(u._id),
            displayName: "User " + String(u.phoneNumber).slice(-2),
            dateOfBirth: dobFor(27),
            gender: "female",
            bio: "Hello there, happy to chat.",
            city: "Chennai",
            state: "Tamil Nadu",
            interests: ["coffee", "music"],
            languages: ["Tamil", "English"],
          },
          over || {}
        ),
      });

    r = await mkProfile(alice, "companionship", { interests: ["coffee", "music", "art", "yoga", "food", "travel"] });
    check("6 interests rejected -> 400", r.status === 400, r.body);

    r = await mkProfile(alice, "companionship", { interests: ["astrology"] });
    check("unknown interest rejected -> 400", r.status === 400, r.body);

    r = await mkProfile(alice, "companionship", { dateOfBirth: dobFor(15) });
    check("minor profile rejected -> 403", r.status === 403, r.body);

    r = await mkProfile(alice, "companionship");
    check("alice companionship profile created", r.status === 200, r.body);
    const aliceCompId = r.body.data?._id;
    check("profile starts as draft", r.body.data?.status === "draft");
    check("DOB not in public payload", r.body.data?.age === 27);

    r = await mkProfile(alice, "companionship");
    check("duplicate profile same experience -> 409", r.status === 409, r.body);

    r = await mkProfile(alice, "matrimony", { maritalStatus: "never_married" });
    check("alice matrimony profile created (separate)", r.status === 200, r.body);

    r = await mkProfile(bob, "companionship", { interests: ["coffee"] });
    const bobCompId = r.body.data?._id;
    check("bob companionship profile created", r.status === 200, r.body);

    r = await mkProfile(carol, "matrimony", { maritalStatus: "divorced" });
    const carolMatId = r.body.data?._id;
    check("carol matrimony profile created", r.status === 200, r.body);

    section("Publish gate");
    r = await call("PATCH", "/api/v1/profile/companionship/status", {
      userId: alice._id,
      body: { userId: String(alice._id), status: "published" },
    });
    check("alice companionship published", r.status === 200, r.body);

    for (const [u, exp] of [[alice, "matrimony"], [bob, "companionship"], [carol, "matrimony"]]) {
      await call("PATCH", "/api/v1/profile/" + exp + "/status", {
        userId: u._id,
        body: { userId: String(u._id), status: "published" },
      });
    }

    section("Search isolation + filters");
    r = await call("GET", "/api/v1/search/companionship?userId=" + alice._id);
    const compIds = (r.body.data || []).map((p) => p._id);
    check("companionship search returns bob", compIds.includes(bobCompId), compIds);
    check("companionship search excludes self", !compIds.includes(aliceCompId));
    check("companionship search excludes matrimony profiles", !compIds.includes(carolMatId));

    r = await call("GET", "/api/v1/search/matrimony?userId=" + alice._id);
    const matIds = (r.body.data || []).map((p) => p._id);
    check("matrimony search returns carol", matIds.includes(carolMatId), matIds);
    check("matrimony search excludes companionship profiles", !matIds.includes(bobCompId));

    r = await call("GET", "/api/v1/search/companionship?userId=" + alice._id + "&ageMin=50&ageMax=60");
    check("age filter excludes 27-year-olds", (r.body.data || []).length === 0, r.body.data);

    r = await call("GET", "/api/v1/search/companionship?userId=" + alice._id + "&ageMin=25&ageMax=30");
    check("age filter includes 27-year-olds", (r.body.data || []).length === 1);
    check("activeFilterCount reported", r.body.meta?.activeFilterCount === 1, r.body.meta);

    r = await call("GET", "/api/v1/search/companionship?userId=" + alice._id + "&interests=yoga");
    check("interest filter excludes non-matching", (r.body.data || []).length === 0);

    r = await call("GET", "/api/v1/search/companionship?userId=" + alice._id + "&gender=male");
    check("gender filter excludes non-matching", (r.body.data || []).length === 0);

    r = await call("GET", "/api/v1/search/companionship?userId=" + alice._id + "&scope=city&city=Mumbai");
    check("city scope excludes other cities", (r.body.data || []).length === 0);

    r = await call("GET", "/api/v1/search/companionship?userId=" + alice._id + "&scope=city&city=Chennai");
    check("city scope matches Chennai", (r.body.data || []).length === 1);

    section("View profile privacy");
    r = await call("GET", "/api/v1/search/companionship/profile/" + bobCompId + "?userId=" + alice._id);
    check("view profile ok", r.status === 200, r.body);
    check("no dateOfBirth leaked", r.body.data?.dateOfBirth === undefined, Object.keys(r.body.data || {}));
    check("no coordinates leaked", r.body.data?.location === undefined);
    check("age present", typeof r.body.data?.age === "number");
    check("relation none initially", r.body.data?.relation === "none");

    r = await call("GET", "/api/v1/search/matrimony/profile/" + bobCompId + "?userId=" + alice._id);
    check("cross-experience profile view blocked -> 404", r.status === 404, r.body);

    section("THE CONSENT GATE — chat must be impossible before acceptance");
    const fakeConn = new mongoose.Types.ObjectId();
    r = await call("POST", "/api/v1/chat/companionship/" + fakeConn + "/message", {
      userId: alice._id,
      body: { userId: String(alice._id), text: "hi" },
    });
    check("message to non-existent connection -> 404", r.status === 404, r.body);

    // Forge a connection row that does NOT include alice, then try to use it.
    const forged = await V1Connection.create({
      experience: "companionship",
      users: [bob._id, carol._id],
      requestId: new mongoose.Types.ObjectId(),
      status: "active",
    });
    r = await call("POST", "/api/v1/chat/companionship/" + forged._id + "/message", {
      userId: alice._id,
      body: { userId: String(alice._id), text: "intruding" },
    });
    check("non-member cannot post to a connection -> 404", r.status === 404, r.body);
    check("no message was written", (await V1Message.countDocuments({ connectionId: forged._id })) === 0);

    section("Request -> consent -> chat");
    r = await call("POST", "/api/v1/request/companionship", {
      userId: alice._id,
      body: { userId: String(alice._id), toProfileId: bobCompId },
    });
    check("alice sends request to bob", r.status === 200, r.body);
    const reqId = r.body.data?._id;

    r = await call("POST", "/api/v1/request/companionship", {
      userId: alice._id,
      body: { userId: String(alice._id), toProfileId: bobCompId },
    });
    check("duplicate request -> 409", r.status === 409, r.body);

    r = await call("POST", "/api/v1/request/companionship", {
      userId: bob._id,
      body: { userId: String(bob._id), toProfileId: bobCompId },
    });
    check("request to self -> 400", r.status === 400, r.body);

    r = await call("GET", "/api/v1/chat/companionship?userId=" + alice._id);
    check("chat list empty while request pending", (r.body.data || []).length === 0, r.body.data);

    r = await call("POST", "/api/v1/request/companionship", {
      userId: bob._id,
      body: { userId: String(bob._id), toProfileId: aliceCompId },
    });
    check("crossing request blocked, told to accept -> 409", r.status === 409 && r.body.action === "accept", r.body);

    r = await call("GET", "/api/v1/request/companionship/received?userId=" + bob._id);
    check("bob sees 1 received request", (r.body.data || []).length === 1, r.body.data);

    r = await call("GET", "/api/v1/request/companionship/sent?userId=" + alice._id);
    check("alice sees 1 sent request", (r.body.data || []).length === 1);

    r = await call("PATCH", "/api/v1/request/companionship/" + reqId + "/accept", {
      userId: alice._id,
      body: { userId: String(alice._id) },
    });
    check("sender cannot accept own request -> 404", r.status === 404, r.body);

    r = await call("PATCH", "/api/v1/request/companionship/" + reqId + "/accept", {
      userId: bob._id,
      body: { userId: String(bob._id) },
    });
    check("bob accepts -> connection created", r.status === 200 && r.body.data?.connectionId, r.body);
    const connId = r.body.data?.connectionId;

    r = await call("PATCH", "/api/v1/request/companionship/" + reqId + "/accept", {
      userId: bob._id,
      body: { userId: String(bob._id) },
    });
    check("re-accept -> 409", r.status === 409, r.body);

    r = await call("POST", "/api/v1/chat/companionship/" + connId + "/message", {
      userId: alice._id,
      body: { userId: String(alice._id), text: "Hi Bob!" },
    });
    check("chat works after consent", r.status === 200, r.body);

    r = await call("POST", "/api/v1/chat/companionship/" + connId + "/message", {
      userId: carol._id,
      body: { userId: String(carol._id), text: "me too" },
    });
    check("third party still cannot post -> 404", r.status === 404, r.body);

    r = await call("POST", "/api/v1/chat/companionship/" + connId + "/message", {
      userId: alice._id,
      body: { userId: String(alice._id), text: "   " },
    });
    check("empty message rejected -> 400", r.status === 400, r.body);

    r = await call("GET", "/api/v1/chat/companionship/" + connId + "/messages?userId=" + bob._id);
    check("bob reads the message", (r.body.data || []).length === 1, r.body.data);
    check("message marked not-mine for bob", r.body.data?.[0]?.mine === false);

    r = await call("GET", "/api/v1/chat/matrimony/" + connId + "/messages?userId=" + bob._id);
    check("companionship chat not reachable via matrimony -> 404", r.status === 404, r.body);

    r = await call("GET", "/api/v1/chat/companionship?userId=" + alice._id);
    check("chat list now has 1 conversation", (r.body.data || []).length === 1);

    section("Block tears down access");
    r = await call("POST", "/api/v1/safety/block", {
      userId: bob._id,
      body: { userId: String(bob._id), targetUserId: String(alice._id) },
    });
    check("bob blocks alice", r.status === 200, r.body);

    r = await call("POST", "/api/v1/chat/companionship/" + connId + "/message", {
      userId: alice._id,
      body: { userId: String(alice._id), text: "still there?" },
    });
    check("blocked pair cannot chat -> 403", r.status === 403, r.body);

    r = await call("GET", "/api/v1/search/companionship?userId=" + alice._id);
    check("blocked user hidden from search", !(r.body.data || []).map((p) => p._id).includes(bobCompId));

    r = await call("GET", "/api/v1/safety/block?userId=" + bob._id);
    check("bob's blocked list has 1 entry", (r.body.data || []).length === 1);

    r = await call("GET", "/api/v1/safety/block?userId=" + alice._id);
    check("alice cannot see she was blocked", (r.body.data || []).length === 0);

    section("Report");
    r = await call("POST", "/api/v1/safety/report", {
      userId: carol._id,
      body: {
        userId: String(carol._id),
        experience: "companionship",
        targetUserId: String(bob._id),
        targetProfileId: bobCompId,
        reason: "fake_profile",
      },
    });
    check("report submitted", r.status === 200, r.body);

    r = await call("POST", "/api/v1/safety/report", {
      userId: carol._id,
      body: {
        userId: String(carol._id),
        experience: "companionship",
        targetUserId: String(bob._id),
        targetProfileId: bobCompId,
        reason: "spam_or_scam",
      },
    });
    check("duplicate report deduped", r.body.data?.alreadyReported === true, r.body);

    r = await call("POST", "/api/v1/safety/report", {
      userId: carol._id,
      body: {
        userId: String(carol._id),
        experience: "companionship",
        targetUserId: String(bob._id),
        reason: "not_a_real_reason",
      },
    });
    check("invalid reason -> 400", r.status === 400, r.body);

    section("Privacy: pause / hide");
    await call("PATCH", "/api/v1/profile/matrimony/status", {
      userId: carol._id,
      body: { userId: String(carol._id), status: "paused" },
    });
    r = await call("GET", "/api/v1/search/matrimony?userId=" + alice._id);
    check("paused profile leaves search", !(r.body.data || []).map((p) => p._id).includes(carolMatId));

    r = await call("GET", "/api/v1/search/matrimony/profile/" + carolMatId + "?userId=" + alice._id);
    check("paused profile not viewable -> 404", r.status === 404, r.body);

    section("Places (no GPS required)");
    r = await call("GET", "/api/v1/place/search?q=madu");
    check("manual city search works", r.status === 200 && (r.body.data || []).length > 0, r.body.data?.[0]);

    r = await call("GET", "/api/v1/place/reverse?lat=13.0123456&lng=80.2098765");
    check("reverse geocode works", r.status === 200, r.body);
    check("coordinate fuzzed to 2dp", r.body.data?.lat === 13.01 && r.body.data?.lng === 80.21, r.body.data);

    section("Location privacy at rest");
    await call("PATCH", "/api/v1/profile/companionship", {
      userId: alice._id,
      body: { userId: String(alice._id), lat: 13.0876543, lng: 80.2712345 },
    });
    const stored = await V1Profile.findById(aliceCompId).lean();
    check(
      "stored coords are rounded, not exact",
      stored.location?.coordinates?.[0] === 80.27 && stored.location?.coordinates?.[1] === 13.09,
      stored.location
    );

    section("Legal + meta");
    r = await call("GET", "/api/v1/legal/terms");
    check("terms document served", r.status === 200 && (r.body.data?.sections || []).length > 0);
    r = await call("GET", "/api/v1/legal/nope");
    check("unknown legal doc -> 404", r.status === 404);
    r = await call("GET", "/api/v1/auth/meta");
    check("meta serves 12 interests", r.body.data?.interests?.companionship?.length === 12);

    section("Push tokens");
    r = await call("POST", "/api/v1/auth/push-token", {
      userId: alice._id,
      body: { userId: String(alice._id), token: "not-a-token", platform: "android" },
    });
    check("malformed push token rejected -> 400", r.status === 400, r.body);

    r = await call("POST", "/api/v1/auth/push-token", {
      userId: alice._id,
      body: {
        userId: String(alice._id),
        token: "ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]",
        platform: "android",
        deviceName: "Test device",
      },
    });
    check("valid push token registered", r.status === 200, r.body);
    check("token stored once", (await V1PushToken.countDocuments({ userId: alice._id })) === 1);

    // The same device signing in as someone else must move the token across,
    // not leave the previous owner being notified.
    r = await call("POST", "/api/v1/auth/push-token", {
      userId: bob._id,
      body: {
        userId: String(bob._id),
        token: "ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]",
        platform: "android",
      },
    });
    check("token moves to the new owner", r.status === 200, r.body);
    check("old owner has no token", (await V1PushToken.countDocuments({ userId: alice._id })) === 0);
    check("new owner has the token", (await V1PushToken.countDocuments({ userId: bob._id })) === 1);

    r = await call("DELETE", "/api/v1/auth/push-token", {
      userId: bob._id,
      body: { userId: String(bob._id), token: "ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]" },
    });
    check("token removed on sign-out", r.status === 200 && r.body.data?.removed === 1, r.body);

    section("Admin moderation");
    const admin = await AdminUser.create({ email: "mod@test.local", password: "x" });

    r = await call("GET", "/api/v1/admin/reports");
    check("admin API requires an admin id -> 401", r.status === 401, r.body);

    r = await call("GET", "/api/v1/admin/reports", { adminId: alice._id });
    check("a normal user id is not an admin -> 401", r.status === 401, r.body);

    r = await call("GET", "/api/v1/admin/reports?status=open", { adminId: admin._id });
    check("admin lists open reports", r.status === 200 && (r.body.data || []).length >= 1, r.body);
    const reportRow = (r.body.data || [])[0];
    check("report carries reporter and target", !!reportRow?.reporter && !!reportRow?.target, reportRow);
    check("report carries the reported profile", !!reportRow?.profile, reportRow?.profile);
    check(
      "admin sees the phone number users never see",
      typeof reportRow?.target?.phoneNumber === "string",
      reportRow?.target
    );

    r = await call("GET", "/api/v1/admin/stats", { adminId: admin._id });
    check("admin stats load", r.status === 200 && r.body.data?.reports, r.body);
    check("stats count the open report", r.body.data?.reports?.needsAction >= 1, r.body.data?.reports);

    // Hide the reported profile while resolving the report.
    r = await call("PATCH", "/api/v1/admin/reports/" + reportRow._id, {
      adminId: admin._id,
      body: { status: "actioned", adminNote: "Checked the photos.", hideProfile: true },
    });
    check("report actioned + profile hidden", r.status === 200, r.body);
    check("action was reported back", (r.body.data?.actions || []).includes("profile hidden"), r.body.data);

    const hidden = await V1Profile.findById(reportRow.profile._id).lean();
    check("profile really is hidden", hidden.isHidden === true, { isHidden: hidden.isHidden });
    check("hidden profile was paused too", hidden.status === "paused", { status: hidden.status });

    r = await call("GET", "/api/v1/search/companionship?userId=" + carol._id);
    check(
      "hidden profile is gone from search",
      !(r.body.data || []).map((p) => p._id).includes(reportRow.profile._id),
      r.body.data
    );

    r = await call("GET", "/api/v1/search/companionship/profile/" + reportRow.profile._id + "?userId=" + carol._id);
    check("hidden profile is not viewable -> 404", r.status === 404, r.body);

    r = await call("PATCH", "/api/v1/profile/companionship/status", {
      userId: bob._id,
      body: { userId: String(bob._id), status: "published" },
    });
    check("owner cannot self-publish a moderated profile -> 403", r.status === 403, r.body);

    r = await call("PATCH", "/api/v1/admin/profiles/" + reportRow.profile._id + "/visibility", {
      adminId: admin._id,
      body: { hidden: false },
    });
    check("admin can restore the profile", r.status === 200, r.body);
    check("restored profile is visible again", r.body.data?.isHidden === false, r.body.data);

    r = await call("GET", "/api/v1/admin/profiles?experience=companionship", { adminId: admin._id });
    check("admin lists V1 profiles", r.status === 200 && (r.body.data || []).length >= 1, r.body.meta);

    r = await call("GET", "/api/v1/admin/users/" + bob._id, { adminId: admin._id });
    check("admin can open one account", r.status === 200 && r.body.data?.user, r.body);
    check("account shows its profiles", Array.isArray(r.body.data?.profiles), r.body.data?.profiles);
    check("account shows report counts", r.body.data?.reports?.against >= 1, r.body.data?.reports);

    section("Admin suspension");
    r = await call("PATCH", "/api/v1/admin/users/" + bob._id + "/suspend", {
      adminId: admin._id,
      body: { suspended: true },
    });
    check("admin suspends an account", r.status === 200, r.body);

    r = await call("GET", "/api/v1/auth/bootstrap", { userId: bob._id });
    check("suspended user is locked out -> 403", r.status === 403, r.body);

    r = await call("GET", "/api/v1/search/companionship?userId=" + carol._id);
    check(
      "suspended user is gone from search",
      !(r.body.data || []).map((p) => p._id).includes(reportRow.profile._id),
      r.body.data
    );

    r = await call("PATCH", "/api/v1/admin/users/" + bob._id + "/suspend", {
      adminId: admin._id,
      body: { suspended: false },
    });
    check("admin restores the account", r.status === 200, r.body);

    r = await call("GET", "/api/v1/auth/bootstrap", { userId: bob._id });
    check("restored user can sign in again", r.status === 200, r.body);

    section("Support content configuration");
    r = await call("GET", "/api/v1/legal/meta/support");
    check("support content loads", r.status === 200, r.body);
    check(
      "unset grievance details are reported as unconfigured",
      r.body.data?.company?.configured === false,
      r.body.data?.company
    );

    section("Account deletion");
    r = await call("DELETE", "/api/v1/auth/account", {
      userId: carol._id,
      body: { userId: String(carol._id) },
    });
    check("account deleted", r.status === 200, r.body);
    r = await call("GET", "/api/v1/auth/bootstrap", { userId: carol._id });
    check("deleted account locked out -> 403", r.status === 403, r.body);
  } finally {
    console.log("\nDropping throwaway database...");
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    server.close();
    if (global.__MONGOD__) await global.__MONGOD__.stop();
  }

  console.log("\n────────────────────────────────");
  console.log("PASS: " + pass + "   FAIL: " + fail);
  if (failures.length) {
    console.log("\nFailures:");
    for (const f of failures) console.log("  - " + f);
  }
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error("\nSELF-TEST CRASHED:", e);
  process.exit(1);
});
