/**
 * Seed script — V1 dummy profiles (Indian faces, high quality).
 * Run:  node seed-v1-profiles.js
 */

const mongoose = require("mongoose");

const MONGO_URI = "mongodb+srv://dating:dating@cluster0.sfdwkju.mongodb.net/test?retryWrites=true&w=majority";

const userSchema = new mongoose.Schema({
  phoneNumber: { type: String, required: true, unique: true },
  name:        { type: String, default: "" },
  ageConfirmed:{ type: Boolean, default: true },
  dateOfBirth: { type: Date, default: null },
  consent:     { accepted: { type: Boolean, default: true }, version: { type: String, default: "1.0" }, acceptedAt: { type: Date, default: Date.now } },
  activeExperience: { type: String, default: "" },
  privacyPrefs: { showInSearch: { type: Boolean, default: true }, allowRequests: { type: Boolean, default: true } },
  isDeleted: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});
const User = mongoose.model("user", userSchema);

const photoSchema = new mongoose.Schema({ url: String, publicId: { type: String, default: "" } }, { _id: true });
const geoSchema   = new mongoose.Schema({ type: { type: String, default: "Point" }, coordinates: [Number] }, { _id: false });
const v1ProfileSchema = new mongoose.Schema({
  userId:       { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
  experience:   { type: String, enum: ["companionship", "matrimony"], required: true },
  displayName:  { type: String, required: true },
  dateOfBirth:  { type: Date, required: true, select: false },
  gender:       { type: String, enum: ["male", "female", "other", "prefer_not_to_say"], default: "prefer_not_to_say" },
  bio:          { type: String, default: "" },
  profilePhoto: { type: String, default: "" },
  photos:       { type: [photoSchema], default: [] },
  city:         { type: String, default: "" },
  state:        { type: String, default: "" },
  country:      { type: String, default: "India" },
  location:     { type: geoSchema, default: undefined },
  languages:    { type: [String], default: [] },
  interests:    { type: [String], default: [] },
  maritalStatus:{ type: String, default: "" },
  status:       { type: String, enum: ["draft", "published", "paused"], default: "published" },
  isHidden:     { type: Boolean, default: false },
  isDeleted:    { type: Boolean, default: false },
}, { versionKey: false, timestamps: true });
v1ProfileSchema.index({ userId: 1, experience: 1 }, { unique: true });
v1ProfileSchema.index({ location: "2dsphere" });
const V1Profile = mongoose.model("V1Profile", v1ProfileSchema, "v1profiles");

const CITIES = [
  { city: "Chennai",    state: "Tamil Nadu",    coords: [80.2707, 13.0827] },
  { city: "Mumbai",     state: "Maharashtra",   coords: [72.8777, 19.0760] },
  { city: "Bangalore",  state: "Karnataka",     coords: [77.5946, 12.9716] },
  { city: "Hyderabad",  state: "Telangana",     coords: [78.4867, 17.3850] },
  { city: "Delhi",      state: "Delhi",         coords: [77.1025, 28.7041] },
  { city: "Pune",       state: "Maharashtra",   coords: [73.8567, 18.5204] },
  { city: "Kolkata",    state: "West Bengal",   coords: [88.3639, 22.5726] },
  { city: "Jaipur",     state: "Rajasthan",     coords: [75.7873, 26.9124] },
  { city: "Kochi",      state: "Kerala",        coords: [76.2673,  9.9312] },
  { city: "Coimbatore", state: "Tamil Nadu",    coords: [76.9558, 11.0168] },
];

// High-quality Indian portrait photos (Unsplash — specific IDs for South Asian faces)
// Format: https://images.unsplash.com/photo-{ID}?w=600&q=90&fit=crop&crop=face
const W = (id) => `https://images.unsplash.com/photo-${id}?w=600&q=90&fit=crop&crop=faces`;
const M = (id) => `https://images.unsplash.com/photo-${id}?w=600&q=90&fit=crop&crop=faces`;

const PHOTOS = {
  // Women — South Asian / Indian faces
  w1:  W("1573496359142-b8d87734a5a2"),  // Indian professional woman
  w2:  W("1512316609839-ce8a2f9b4d93"),  // South Asian woman smiling
  w3:  W("1594744803329-e59dd50a3f43"),  // Indian woman portrait
  w4:  W("1529626455594-4ff0802cfb7e"),  // South Asian woman
  w5:  W("1618077360395-f3068be8e001"),  // Indian woman
  w6:  W("1534751516642-a1af1ef26a56"),  // South Asian woman close-up
  w7:  W("1551836022-d5d88e9218df"),     // Indian woman smiling
  w8:  W("1488426862026-3ee34a7d66df"),  // South Asian woman outdoors
  w9:  W("1601931935821-7f6a5e55b34f"),  // Indian woman portrait
  w10: W("1548438294-1ad5d5f4f063"),     // Indian woman

  // Men — South Asian / Indian faces
  m1:  M("1507003211169-0a1dd7228f2d"),  // South Asian man portrait
  m2:  M("1500648767791-00dcc994a43e"),  // Indian man smiling
  m3:  M("1472099645785-5658abf4ff4e"),  // South Asian man
  m4:  M("1519345182560-3f2917c472ef"),  // Indian man professional
  m5:  M("1480455624526-ac7e832c50a3"),  // South Asian man portrait
  m6:  M("1504593811423-6dd665756598"),  // Indian man smiling
  m7:  M("1548372290-8d01b6c8e78c"),     // South Asian man
  m8:  M("1506794778202-cad84cf45f1d"),  // Indian man
  m9:  M("1552374196-1ab2a1c593e8"),     // South Asian man portrait
  m10: M("1535713875002-d1d0cf5e1521"),  // Indian man close-up
};

const SEED_PROFILES = [
  // ── Companionship ──────────────────────────────────────────────
  { phone:"+919900000001", name:"Priya Sharma",    dob:"1997-04-12", gender:"female", bio:"Love long walks, strong coffee and good conversations. Looking for genuine company.",                        photo:PHOTOS.w1,  city:0, interests:["walking","coffee","conversation"], languages:["Tamil","English"],            experience:"companionship" },
  { phone:"+919900000002", name:"Arjun Nair",      dob:"1993-08-22", gender:"male",   bio:"Software engineer who loves hiking and indie music. Always up for a walk by the beach.",                    photo:PHOTOS.m1,  city:2, interests:["travel","music","nature"],       languages:["Kannada","English","Hindi"],   experience:"companionship" },
  { phone:"+919900000003", name:"Meera Iyer",      dob:"1999-01-05", gender:"female", bio:"Bookworm and chai lover. Happy to spend time at a bookstore or just talk about life.",                      photo:PHOTOS.w2,  city:9, interests:["reading","coffee","art"],        languages:["Tamil","English"],            experience:"companionship" },
  { phone:"+919900000004", name:"Rahul Verma",     dob:"1991-11-30", gender:"male",   bio:"Foodie and travel enthusiast. Can talk for hours over a good meal.",                                        photo:PHOTOS.m2,  city:4, interests:["food","travel","movies"],        languages:["Hindi","English"],            experience:"companionship" },
  { phone:"+919900000005", name:"Divya Krishnan",  dob:"1996-06-18", gender:"female", bio:"Yoga instructor. Looking for someone to explore the city with on weekends.",                                photo:PHOTOS.w3,  city:3, interests:["yoga","nature","food"],          languages:["Telugu","English","Tamil"],   experience:"companionship" },
  { phone:"+919900000006", name:"Karthik Raj",     dob:"1994-03-25", gender:"male",   bio:"Musician and coffee enthusiast. Looking for genuine friendships and meaningful outings.",                   photo:PHOTOS.m3,  city:0, interests:["music","coffee","art"],          languages:["Tamil","English"],            experience:"companionship" },
  { phone:"+919900000007", name:"Sneha Pillai",    dob:"1998-09-14", gender:"female", bio:"Design student who loves art galleries and street food. Let's explore the city together.",                  photo:PHOTOS.w4,  city:8, interests:["art","food","walking"],          languages:["Malayalam","English"],        experience:"companionship" },
  { phone:"+919900000008", name:"Amit Desai",      dob:"1990-12-03", gender:"male",   bio:"Fitness freak and movie buff. Looking for company for morning runs and film discussions.",                  photo:PHOTOS.m4,  city:5, interests:["fitness","movies","food"],       languages:["Marathi","Hindi","English"],  experience:"companionship" },
  { phone:"+919900000009", name:"Lakshmi Menon",   dob:"2000-02-28", gender:"female", bio:"Nature lover and amateur photographer. Happiest on a trail or by a quiet lake.",                            photo:PHOTOS.w5,  city:8, interests:["nature","travel","reading"],     languages:["Malayalam","Tamil","English"],experience:"companionship" },
  { phone:"+919900000010", name:"Vikram Singh",    dob:"1992-07-07", gender:"male",   bio:"Entrepreneur and conversation junkie. Love meeting interesting people over coffee.",                        photo:PHOTOS.m5,  city:7, interests:["conversation","coffee","travel"], languages:["Hindi","Punjabi","English"],  experience:"companionship" },
  // ── Matrimony ──────────────────────────────────────────────────
  { phone:"+919900000011", name:"Ananya Rajan",    dob:"1996-05-20", gender:"female", bio:"Doctor by profession, reader at heart. Looking for someone grounded and genuine.",                          photo:PHOTOS.w6,  city:0, interests:["reading","food","travel"],       languages:["Tamil","English"],            experience:"matrimony", maritalStatus:"never_married" },
  { phone:"+919900000012", name:"Rohan Mehta",     dob:"1990-09-11", gender:"male",   bio:"CA working in finance. Family-oriented and looking for a life partner who values simplicity.",              photo:PHOTOS.m6,  city:1, interests:["music","food","fitness"],        languages:["Hindi","Gujarati","English"], experience:"matrimony", maritalStatus:"never_married" },
  { phone:"+919900000013", name:"Pooja Nambiar",   dob:"1994-12-08", gender:"female", bio:"Teacher and home baker. Looking for a kind and honest partner to build a life with.",                       photo:PHOTOS.w7,  city:8, interests:["food","art","yoga"],             languages:["Malayalam","English"],        experience:"matrimony", maritalStatus:"never_married" },
  { phone:"+919900000014", name:"Suresh Babu",     dob:"1988-04-16", gender:"male",   bio:"Software architect. Looking for a partner who enjoys both quiet evenings and adventures.",                  photo:PHOTOS.m7,  city:2, interests:["travel","movies","coffee"],      languages:["Kannada","English","Telugu"], experience:"matrimony", maritalStatus:"divorced" },
  { phone:"+919900000015", name:"Kavitha Reddy",   dob:"1993-07-24", gender:"female", bio:"Interior designer with a love for art. Ready to settle down with someone who shares big dreams.",           photo:PHOTOS.w8,  city:3, interests:["art","travel","nature"],         languages:["Telugu","English"],           experience:"matrimony", maritalStatus:"never_married" },
  { phone:"+919900000016", name:"Nikhil Joshi",    dob:"1991-01-29", gender:"male",   bio:"Architect and weekend trekker. Looking for a companion who appreciates life's simple moments.",            photo:PHOTOS.m8,  city:5, interests:["nature","art","coffee"],         languages:["Marathi","Hindi","English"],  experience:"matrimony", maritalStatus:"never_married" },
  { phone:"+919900000017", name:"Sonal Gupta",     dob:"1995-10-02", gender:"female", bio:"HR professional and yoga practitioner. Believe in strong values and open communication.",                  photo:PHOTOS.w9,  city:4, interests:["yoga","reading","conversation"],  languages:["Hindi","English"],            experience:"matrimony", maritalStatus:"never_married" },
  { phone:"+919900000018", name:"Prashanth Kumar", dob:"1987-06-13", gender:"male",   bio:"Veterinarian and fitness enthusiast. Looking for a genuine connection and a partner for life.",            photo:PHOTOS.m9,  city:2, interests:["fitness","nature","food"],       languages:["Kannada","Telugu","English"], experience:"matrimony", maritalStatus:"never_married" },
  { phone:"+919900000019", name:"Ritu Agarwal",    dob:"1997-03-17", gender:"female", bio:"Fashion designer with a passion for travel. Looking for someone as curious about the world as I am.",      photo:PHOTOS.w10, city:7, interests:["travel","art","coffee"],         languages:["Hindi","English"],            experience:"matrimony", maritalStatus:"never_married" },
  { phone:"+919900000020", name:"Senthil Murugan", dob:"1989-11-04", gender:"male",   bio:"Civil engineer and music lover. Family comes first — looking for a partner who feels the same.",           photo:PHOTOS.m10, city:9, interests:["music","food","movies"],         languages:["Tamil","English"],            experience:"matrimony", maritalStatus:"never_married" },
];

function jitter(coord) { return coord + (Math.random() - 0.5) * 0.018; }

async function seed() {
  console.log("Connecting to MongoDB...");
  await mongoose.connect(MONGO_URI);
  console.log("Connected.\n");

  let updated = 0, skipped = 0;

  for (const p of SEED_PROFILES) {
    let user = await User.findOne({ phoneNumber: p.phone });
    if (!user) {
      user = await User.create({
        phoneNumber: p.phone, name: p.name, ageConfirmed: true,
        dateOfBirth: new Date(p.dob),
        consent: { accepted: true, version: "1.0", acceptedAt: new Date() },
      });
    }

    const existing = await V1Profile.findOne({ userId: user._id, experience: p.experience });
    if (existing) {
      // Update photo to new high-quality URL
      await V1Profile.updateOne(
        { _id: existing._id },
        { $set: { profilePhoto: p.photo, photos: [{ url: p.photo, publicId: "" }] } }
      );
      console.log(`  UPDATE [${p.experience}] ${p.name}`);
      updated++; continue;
    }

    const loc = CITIES[p.city];
    await V1Profile.create({
      userId: user._id, experience: p.experience,
      displayName: p.name, dateOfBirth: new Date(p.dob),
      gender: p.gender, bio: p.bio,
      profilePhoto: p.photo, photos: [{ url: p.photo, publicId: "" }],
      city: loc.city, state: loc.state, country: "India",
      location: { type: "Point", coordinates: [jitter(loc.coords[0]), jitter(loc.coords[1])] },
      languages: p.languages, interests: p.interests,
      maritalStatus: p.maritalStatus || "",
      status: "published", isHidden: false, isDeleted: false,
    });
    console.log(`  CREATE [${p.experience}] ${p.name} — ${loc.city}`);
    updated++;
  }

  console.log(`\nDone — ${updated} profiles updated/created, ${skipped} skipped.`);
  await mongoose.disconnect();
}

seed().catch(err => { console.error("Seed failed:", err.message); process.exit(1); });
