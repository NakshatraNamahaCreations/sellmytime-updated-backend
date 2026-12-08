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
  viewCount:    { type: Number, default: 0 },
  likeCount:    { type: Number, default: 0 },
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
  { city: "Bengaluru",  state: "Karnataka",     coords: [77.5946, 12.9716] },
  { city: "Hyderabad",  state: "Telangana",     coords: [78.4867, 17.3850] },
  { city: "New Delhi",  state: "Delhi",         coords: [77.2090, 28.6139] },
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

  // Bangalore ladies — fresh high-quality South Asian women portraits
  b1:  W("1534528741775-53994a69daeb"),  // Bangalore lady 1
  b2:  W("1570295999919-56ceb5ecca61"),  // Bangalore lady 2
  b3:  W("1552508744-1696d9464564"),     // Bangalore lady 3
  b4:  W("1544005313-94ddf0286df2"),     // Bangalore lady 4
  b5:  W("1531746020798-e6953c6e8e04"),  // Bangalore lady 5
  b6:  W("1587614382346-28823be417a1"),  // Bangalore lady 6
  b7:  W("1543269824-bfc65b9d75c8"),     // Bangalore lady 7
  b8:  W("1611784601-9c40e3a67f78"),     // Bangalore lady 8
  b9:  W("1583394838336-acd977736f90"),  // Bangalore lady 9
  b10: W("1620932255-1a0dbab18c24"),     // Bangalore lady 10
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

  // ── Bangalore ladies (10 female profiles) ─────────────────────
  { phone:"+919900000021", name:"Nandini Gowda",   dob:"1998-03-14", gender:"female", bio:"Software engineer at a Bangalore startup. Love filter coffee, rain-soaked rides and late-night conversations.", photo:PHOTOS.b1,  city:2, interests:["coffee","conversation","music"],  languages:["Kannada","English","Hindi"],   experience:"companionship", viewCount:1840, likeCount:148 },
  { phone:"+919900000022", name:"Deepika Rao",     dob:"1996-07-22", gender:"female", bio:"Dance teacher and foodie. Bangalore's street food is my therapy — come explore it with me!",                   photo:PHOTOS.b2,  city:2, interests:["food","art","music"],            languages:["Kannada","Telugu","English"],  experience:"companionship", viewCount:2210, likeCount:201 },
  { phone:"+919900000023", name:"Sahana Murthy",   dob:"1999-11-08", gender:"female", bio:"UX designer who loves weekend treks to Nandi Hills and cozy bookstores in Indiranagar.",                         photo:PHOTOS.b3,  city:2, interests:["travel","reading","nature"],     languages:["Kannada","English"],           experience:"companionship", viewCount:1560, likeCount:132 },
  { phone:"+919900000024", name:"Preethi Shetty",  dob:"1995-05-30", gender:"female", bio:"Marketing manager, yoga lover and very passionate about Bangalore's indie music scene.",                          photo:PHOTOS.b4,  city:2, interests:["yoga","music","coffee"],          languages:["Kannada","Tulu","English"],    experience:"companionship", viewCount:1990, likeCount:179 },
  { phone:"+919900000025", name:"Ashwini Kulkarni",dob:"1997-09-18", gender:"female", bio:"Architect and amateur painter. Happiest when exploring old Bangalore with a camera in hand.",                    photo:PHOTOS.b5,  city:2, interests:["art","travel","walking"],        languages:["Kannada","Marathi","English"], experience:"companionship", viewCount:1720, likeCount:155 },
  { phone:"+919900000026", name:"Kaveri Hegde",    dob:"1994-01-25", gender:"female", bio:"Doctor working in Jayanagar. Looking for a kind soul to share quiet dinners and long drives with.",              photo:PHOTOS.b6,  city:2, interests:["food","movies","nature"],        languages:["Kannada","English"],           experience:"matrimony", maritalStatus:"never_married", viewCount:2450, likeCount:218 },
  { phone:"+919900000027", name:"Bhavana Reddy",   dob:"1993-08-03", gender:"female", bio:"Finance professional with a love for travel and good food. Looking for a genuine partner to build a life with.", photo:PHOTOS.b7,  city:2, interests:["travel","food","fitness"],       languages:["Kannada","Telugu","English"],  experience:"matrimony", maritalStatus:"never_married", viewCount:2680, likeCount:242 },
  { phone:"+919900000028", name:"Sindhu Nair",     dob:"1996-12-11", gender:"female", bio:"HR manager and book club founder. I believe great conversations build great relationships.",                       photo:PHOTOS.b8,  city:2, interests:["reading","conversation","yoga"], languages:["Kannada","Malayalam","English"],experience:"matrimony", maritalStatus:"never_married", viewCount:2100, likeCount:189 },
  { phone:"+919900000029", name:"Trisha Bhat",     dob:"1992-04-07", gender:"female", bio:"Professor at a Bangalore college. Intellectual, warm and ready for the next chapter.",                            photo:PHOTOS.b9,  city:2, interests:["reading","art","coffee"],        languages:["Kannada","English","Hindi"],   experience:"matrimony", maritalStatus:"never_married", viewCount:1880, likeCount:163 },
  { phone:"+919900000030", name:"Mridula Kamath",  dob:"1990-06-19", gender:"female", bio:"Entrepreneur running a homegrown brand. Looking for someone who values warmth, honesty and shared dreams.",       photo:PHOTOS.b10, city:2, interests:["food","travel","conversation"],  languages:["Kannada","Konkani","English"], experience:"matrimony", maritalStatus:"never_married", viewCount:3010, likeCount:271 },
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
      const loc = CITIES[p.city];
      await V1Profile.updateOne(
        { _id: existing._id },
        { $set: {
          profilePhoto: p.photo,
          photos: [{ url: p.photo, publicId: "" }],
          city: loc.city,
          state: loc.state,
        }}
      );
      console.log(`  UPDATE [${p.experience}] ${p.name} — ${loc.city}`);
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
      ...(p.viewCount != null ? { viewCount: p.viewCount } : {}),
      ...(p.likeCount  != null ? { likeCount:  p.likeCount  } : {}),
    });
    console.log(`  CREATE [${p.experience}] ${p.name} — ${loc.city}`);
    updated++;
  }

  console.log(`\nDone — ${updated} profiles updated/created, ${skipped} skipped.`);
  await mongoose.disconnect();
}

seed().catch(err => { console.error("Seed failed:", err.message); process.exit(1); });
