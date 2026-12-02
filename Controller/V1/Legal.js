const { ok, handle, fail } = require("./_shared");
const { LEGAL_CONSENT_VERSION, MIN_AGE } = require("../../data/v1Constants");

/**
 * Legal and support content (blueprint page 12).
 *
 * Served from the API rather than hard-coded in the app so the wording can be
 * corrected without shipping a new build, and so bumping
 * LEGAL_CONSENT_VERSION forces every user to re-accept.
 *
 * ⚠️  PLACEHOLDERS BELOW MUST BE REPLACED BEFORE RELEASE.
 *     The blueprint requires an India legal review (DPDP Act 2023 and the
 *     IT Rules 2021). Company name, address, grievance officer and contact
 *     details are marked [TO BE FILLED] and must come from that review.
 */

/**
 * Set these in .env and the app picks them up on the next server restart —
 * no code change and no new build. Until they are set, the app shows
 * "Not set up yet" rather than a fake name.
 *
 *   SMT_COMPANY_NAME=...
 *   SMT_COMPANY_ADDRESS=...
 *   SMT_SUPPORT_EMAIL=...
 *   SMT_GRIEVANCE_OFFICER=...
 *   SMT_GRIEVANCE_EMAIL=...
 *   SMT_GRIEVANCE_PHONE=...
 */
const PLACEHOLDER = "[TO BE FILLED]";

const env = (key, hint) => process.env[key] || `${PLACEHOLDER} — ${hint}`;

const COMPANY = {
  name: env("SMT_COMPANY_NAME", "registered company name"),
  address: env("SMT_COMPANY_ADDRESS", "registered office address"),
  supportEmail: env("SMT_SUPPORT_EMAIL", "support@yourdomain.in"),
  grievanceOfficer: env("SMT_GRIEVANCE_OFFICER", "officer name"),
  grievanceEmail: env("SMT_GRIEVANCE_EMAIL", "grievance@yourdomain.in"),
  grievancePhone: env("SMT_GRIEVANCE_PHONE", "contact number"),
  // IT Rules 2021 service levels.
  acknowledgeWithinHours: Number(process.env.SMT_ACK_HOURS) || 24,
  resolveWithinDays: Number(process.env.SMT_RESOLVE_DAYS) || 15,
  // Lets the app and the admin panel show a clear warning while unset.
  get configured() {
    return ![this.name, this.grievanceOfficer, this.grievanceEmail, this.grievancePhone].some((v) =>
      String(v).includes(PLACEHOLDER)
    );
  },
};

const TERMS = {
  key: "terms",
  title: "Terms of Use",
  version: LEGAL_CONSENT_VERSION,
  updatedAt: LEGAL_CONSENT_VERSION,
  sections: [
    {
      heading: "1. Who may use this app",
      body: `You must be at least ${MIN_AGE} years old. By continuing you confirm your age and that the information you provide is your own and is accurate. Accounts found to belong to minors are removed.`,
    },
    {
      heading: "2. What this app is",
      body: "Sell My Time offers two separate experiences inside one application: Companionship, for friendship and conversation, and Matrimony, for exploring profiles for matrimonial purposes. Your profile, searches, requests and chats are kept separate between the two.",
    },
    {
      heading: "3. What this app is not",
      body: "This app does not provide bookings, appointments, paid sessions, hourly pricing, payments, escort services or any matchmaking guarantee. We do not verify, endorse or warrant any person's identity, claims or intentions.",
    },
    {
      heading: "4. Consent before contact",
      body: "You cannot message another person until both of you have agreed to connect. You may decline, withdraw, disconnect, block or report at any time, and you never have to give a reason.",
    },
    {
      heading: "5. Your conduct",
      body: "Do not harass, threaten, impersonate, solicit money from, or send sexual content to other users. Do not post another person's photo or details. Do not use the app for any commercial or illegal purpose. Breaking these rules can remove your profile or account without notice.",
    },
    {
      heading: "6. Meeting in person is your decision",
      body: "Any decision to meet, to share contact details, or to continue a conversation is entirely yours and is at your own risk. Meet in public places, tell someone you trust where you are going, and arrange your own transport. We are not a party to anything that happens between users.",
    },
    {
      heading: "7. Limitation of liability",
      body: "To the extent permitted by law, we are not liable for the conduct, statements, acts or omissions of any user, whether online or offline. Nothing here excludes liability that cannot be excluded under applicable Indian law.",
    },
    {
      heading: "8. Ending your account",
      body: "You can delete your account from Settings at any time. On deletion your profiles are removed from search, pending requests are withdrawn and live conversations are closed.",
    },
    {
      heading: "9. Governing law",
      body: `These terms are governed by the laws of India. ${COMPANY.name}, ${COMPANY.address}.`,
    },
  ],
};

const PRIVACY = {
  key: "privacy",
  title: "Privacy Policy",
  version: LEGAL_CONSENT_VERSION,
  updatedAt: LEGAL_CONSENT_VERSION,
  sections: [
    {
      heading: "1. What we collect",
      body: "Your mobile number (to sign you in), your date of birth (to confirm you are an adult and to show your age), and whatever you choose to put on a profile: display name, photos, city, a short introduction, languages and up to five interests.",
    },
    {
      heading: "2. Location",
      body: "Location is always under your control. You can search by typing a city, town, area, state or country, with no location permission at all. If you choose 'use my approximate location', we round your coordinate before storing it and use it only to widen a nearby search. We never store or display your exact coordinates, street address or home location.",
    },
    {
      heading: "3. What other users can see",
      body: "Other users see only your display name, age, approximate city or area, photos, introduction, languages and interests. They never see your phone number, your date of birth, your exact location or any document.",
    },
    {
      heading: "4. Data minimisation",
      body: "We ask for the minimum needed to run the app. There is no income, property, caste, horoscope, family or compatibility questionnaire, and no profession or education catalogue.",
    },
    {
      heading: "5. Messages",
      body: "Messages are stored so your conversation is there when you return. They may be reviewed when someone reports abuse. Version 1 supports text only.",
    },
    {
      heading: "6. Your rights",
      body: "You can view and edit your profile, pause it so it disappears from search, delete either profile separately, or delete your whole account. For access, correction or erasure requests, contact the grievance officer below.",
    },
    {
      heading: "7. Retention",
      body: "Deleted accounts are retained in a disabled state only for as long as needed to meet legal, safety and fraud-prevention obligations, and are then removed.",
    },
    {
      heading: "8. Security",
      body: "Data is transmitted over HTTPS and media is stored with a managed provider. No system is perfectly secure, so please do not share sensitive documents through chat.",
    },
    {
      heading: "9. Contact",
      body: `Grievance Officer: ${COMPANY.grievanceOfficer}. Email: ${COMPANY.grievanceEmail}. Phone: ${COMPANY.grievancePhone}. We acknowledge complaints within ${COMPANY.acknowledgeWithinHours} hours and aim to resolve them within ${COMPANY.resolveWithinDays} days.`,
    },
  ],
};

const GUIDELINES = {
  key: "guidelines",
  title: "Community Guidelines",
  version: LEGAL_CONSENT_VERSION,
  updatedAt: LEGAL_CONSENT_VERSION,
  sections: [
    {
      heading: "Be real",
      body: "Use your own recent photos and your own details. Impersonation and fake profiles are removed.",
    },
    {
      heading: "Be respectful",
      body: "No harassment, abuse, threats, hate speech or sexual content. A decline is an answer — do not send repeat requests.",
    },
    {
      heading: "Be safe",
      body: "Never send money, UPI details, OTPs or bank information to anyone here. Nobody from this app will ever ask you for them.",
    },
    {
      heading: "Protect privacy",
      body: "Do not share screenshots, chats, photos or contact details of other users anywhere.",
    },
    {
      heading: "Adults only",
      body: `This app is for people aged ${MIN_AGE} and over. Report any profile you believe belongs to a minor.`,
    },
    {
      heading: "What happens when you report",
      body: `Reports go to our moderation team. A profile with several open reports is hidden from search automatically while it is reviewed. We acknowledge within ${COMPANY.acknowledgeWithinHours} hours.`,
    },
  ],
};

const SAFETY_TIPS = {
  key: "safety",
  title: "Safety Tips",
  version: LEGAL_CONSENT_VERSION,
  sections: [
    { heading: "Keep it in the app", body: "Stay in app chat until you are comfortable. There is no need to share your number." },
    { heading: "Meet in public", body: "Choose a busy public place for a first meeting and arrange your own transport." },
    { heading: "Tell someone", body: "Tell a friend or family member where you are going and when you expect to be back." },
    { heading: "Never send money", body: "Any request for money, a loan, a gift card, UPI details or an OTP is a scam. Report it." },
    { heading: "Trust your instincts", body: "If something feels wrong, you can block, report and disconnect immediately. You do not owe anyone an explanation." },
  ],
};

const DOCS = {
  terms: TERMS,
  privacy: PRIVACY,
  guidelines: GUIDELINES,
  safety: SAFETY_TIPS,
};

/** GET /api/v1/legal/:key — terms | privacy | guidelines | safety */
exports.getDocument = handle(async (req, res) => {
  const key = String(req.params.key || "").trim().toLowerCase();
  const doc = DOCS[key];
  if (!doc) {
    return fail(res, 404, `Unknown document. Available: ${Object.keys(DOCS).join(", ")}`);
  }
  return ok(res, doc, "Document loaded");
});

/** GET /api/v1/legal — index plus the current consent version. */
exports.index = handle(async (_req, res) =>
  ok(
    res,
    {
      consentVersion: LEGAL_CONSENT_VERSION,
      documents: Object.values(DOCS).map((d) => ({
        key: d.key,
        title: d.title,
        version: d.version,
      })),
    },
    "Legal index loaded"
  )
);

/** GET /api/v1/legal/meta/support — Help & Support screen content. */
exports.support = handle(async (_req, res) =>
  ok(
    res,
    {
      company: {
        name: COMPANY.name,
        address: COMPANY.address,
        supportEmail: COMPANY.supportEmail,
        grievanceOfficer: COMPANY.grievanceOfficer,
        grievanceEmail: COMPANY.grievanceEmail,
        grievancePhone: COMPANY.grievancePhone,
        acknowledgeWithinHours: COMPANY.acknowledgeWithinHours,
        resolveWithinDays: COMPANY.resolveWithinDays,
        configured: COMPANY.configured,
      },
      faqs: [
        {
          q: "Why can I not message someone?",
          a: "Chat opens only after both people agree to connect. Send a request and wait for it to be accepted.",
        },
        {
          q: "Do I need to turn on location?",
          a: "No. You can type any city, town, area, state or country. Location permission is entirely optional.",
        },
        {
          q: "Can I use Companionship and Matrimony together?",
          a: "They are separate. Each has its own profile, search, requests and chats, and nothing crosses over.",
        },
        {
          q: "How do I hide my profile for a while?",
          a: "Open your profile and choose Pause. It disappears from search until you publish it again.",
        },
        {
          q: "How do I delete only one profile?",
          a: "Open that experience's profile and choose Delete. Your other profile and your account stay as they are.",
        },
        {
          q: "Someone is behaving badly. What do I do?",
          a: "Use Report on their profile or in the chat. You can block them in the same step. Reports are reviewed by our moderation team.",
        },
      ],
    },
    "Support content loaded"
  )
);
