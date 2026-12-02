/**
 * Sell My Time — Version 1 fixed vocabularies.
 * Blueprint pages 5–7: filters stay few, optional and capped.
 */

// Blueprint page 6 — the exact 12 companionship interests.
const COMPANIONSHIP_INTERESTS = [
  { key: "walking", label: "Walking", icon: "walk-outline" },
  { key: "travel", label: "Travel", icon: "airplane-outline" },
  { key: "coffee", label: "Coffee", icon: "cafe-outline" },
  { key: "reading", label: "Reading", icon: "book-outline" },
  { key: "movies", label: "Movies", icon: "film-outline" },
  { key: "music", label: "Music", icon: "musical-notes-outline" },
  { key: "food", label: "Food", icon: "restaurant-outline" },
  { key: "nature", label: "Nature", icon: "leaf-outline" },
  { key: "fitness", label: "Fitness", icon: "barbell-outline" },
  { key: "yoga", label: "Yoga", icon: "body-outline" },
  { key: "art", label: "Art", icon: "color-palette-outline" },
  { key: "conversation", label: "Conversation", icon: "chatbubbles-outline" },
];

// Matrimony reuses the same vocabulary (blueprint page 7: "Interests (maximum FIVE)").
const MATRIMONY_INTERESTS = COMPANIONSHIP_INTERESTS;

const MAX_INTERESTS = 5;

const GENDERS = [
  { key: "male", label: "Man" },
  { key: "female", label: "Woman" },
  { key: "other", label: "Other" },
  { key: "prefer_not_to_say", label: "Prefer not to say" },
];

// Filter-side gender preference — "any" is the default (blueprint page 6).
const GENDER_PREFERENCES = [
  { key: "any", label: "Any" },
  { key: "female", label: "Women" },
  { key: "male", label: "Men" },
  { key: "other", label: "Other" },
];

const MARITAL_STATUSES = [
  { key: "never_married", label: "Never married" },
  { key: "divorced", label: "Divorced" },
  { key: "widowed", label: "Widowed" },
  { key: "separated", label: "Separated" },
];

const LANGUAGES = [
  "Tamil", "English", "Hindi", "Telugu", "Kannada", "Malayalam",
  "Marathi", "Gujarati", "Bengali", "Punjabi", "Odia", "Assamese",
  "Urdu", "Konkani", "Tulu", "Kashmiri", "Nepali", "Manipuri",
];

const SEARCH_SCOPES = [
  { key: "nearby", label: "Nearby", hint: "Within about 25 km" },
  { key: "city", label: "Selected city / area", hint: "Same city" },
  { key: "state", label: "State / region", hint: "Anywhere in the state" },
  { key: "anywhere", label: "Anywhere", hint: "No location limit" },
];

const EXPERIENCES = ["companionship", "matrimony"];

// Bumping this string forces every user to re-accept on next launch.
const LEGAL_CONSENT_VERSION = "2026-12-01";

const MIN_AGE = 18;
const MAX_AGE = 99;

// "Nearby" radius, in metres.
const NEARBY_RADIUS_M = 25000;

module.exports = {
  COMPANIONSHIP_INTERESTS,
  MATRIMONY_INTERESTS,
  MAX_INTERESTS,
  GENDERS,
  GENDER_PREFERENCES,
  MARITAL_STATUSES,
  LANGUAGES,
  SEARCH_SCOPES,
  EXPERIENCES,
  LEGAL_CONSENT_VERSION,
  MIN_AGE,
  MAX_AGE,
  NEARBY_RADIUS_M,
  interestsFor: (exp) =>
    exp === "matrimony" ? MATRIMONY_INTERESTS : COMPANIONSHIP_INTERESTS,
  interestKeys: (exp) =>
    (exp === "matrimony" ? MATRIMONY_INTERESTS : COMPANIONSHIP_INTERESTS).map((i) => i.key),
};
