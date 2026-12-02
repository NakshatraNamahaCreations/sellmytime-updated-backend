const { searchPlaces, nearestCity, STATES, CITIES } = require("../../data/indiaPlaces");
const { ok, handle, fuzzCoords } = require("./_shared");
const { SEARCH_SCOPES } = require("../../data/v1Constants");

/**
 * GET /api/v1/place/search?q=chen
 * Blueprint page 4: manual location search must work with no GPS permission
 * and no third-party geocoder, so this is served from the bundled dataset.
 * Open endpoint — it exposes no user data.
 */
exports.search = handle(async (req, res) => {
  const q = String(req.query.q || "").trim();
  const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 20));
  const results = searchPlaces(q, limit);

  return ok(res, results, results.length ? "Places found" : "No places matched", {
    meta: { query: q, scopes: SEARCH_SCOPES },
  });
});

/**
 * GET /api/v1/place/reverse?lat=..&lng=..
 * "Use my approximate location" — resolves a coordinate to the nearest known
 * city. The coordinate is fuzzed first and the exact value is never echoed
 * back or stored here.
 */
exports.reverse = handle(async (req, res) => {
  const c = fuzzCoords(req.query.lat, req.query.lng);
  if (!c) throw { status: 400, message: "Valid lat and lng are required" };

  const city = nearestCity(c.lat, c.lng);
  if (!city) throw { status: 404, message: "No nearby city found" };

  return ok(
    res,
    {
      ...city,
      // Echo the rounded coordinate only, so the client stores the same
      // approximate value the server would.
      lat: c.lat,
      lng: c.lng,
      approximate: true,
    },
    "Approximate location resolved"
  );
});

/** GET /api/v1/place/states */
exports.states = handle(async (_req, res) => ok(res, STATES, "States loaded"));

/** GET /api/v1/place/cities?state=Tamil%20Nadu */
exports.cities = handle(async (req, res) => {
  const state = String(req.query.state || "").trim().toLowerCase();
  const rows = state ? CITIES.filter((c) => c.state.toLowerCase() === state) : CITIES;
  return ok(res, rows, "Cities loaded");
});
