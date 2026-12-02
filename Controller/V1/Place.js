const https = require("https");
const { searchPlaces, nearestCity, STATES, CITIES } = require("../../data/indiaPlaces");
const { ok, handle, fuzzCoords } = require("./_shared");
const { SEARCH_SCOPES } = require("../../data/v1Constants");

const GOOGLE_KEY = process.env.GOOGLE_MAPS_API_KEY;

/** Fetch a URL as JSON using the built-in https module (no extra deps). */
function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        try { resolve(JSON.parse(body)); }
        catch (e) { reject(e); }
      });
    }).on("error", reject);
  });
}

/**
 * GET /api/v1/place/search?q=chen
 * Uses Google Places Autocomplete (India-only) when a key is configured,
 * falls back to the bundled dataset otherwise.
 */
exports.search = handle(async (req, res) => {
  const q = String(req.query.q || "").trim();
  const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 20));

  if (GOOGLE_KEY && q.length >= 2) {
    try {
      const encoded = encodeURIComponent(q);
      const url =
        `https://maps.googleapis.com/maps/api/place/autocomplete/json` +
        `?input=${encoded}&components=country:in&types=(cities)&language=en&key=${GOOGLE_KEY}`;

      const data = await fetchJson(url);

      if (data.status === "OK" && data.predictions?.length) {
        const results = data.predictions.slice(0, limit).map((p) => {
          const terms = p.terms || [];
          const city = terms[0]?.value || p.structured_formatting?.main_text || "";
          const state = terms[1]?.value || "";
          return {
            type: "city",
            label: p.description,
            city,
            state,
            country: "India",
            placeId: p.place_id,
          };
        });
        return ok(res, results, "Places found", { meta: { query: q, scopes: SEARCH_SCOPES, source: "google" } });
      }
    } catch {
      // Fall through to bundled dataset on any Google error.
    }
  }

  // Bundled offline fallback
  const results = searchPlaces(q, limit);
  return ok(res, results, results.length ? "Places found" : "No places matched", {
    meta: { query: q, scopes: SEARCH_SCOPES, source: "bundled" },
  });
});

/**
 * GET /api/v1/place/reverse?lat=..&lng=..
 * Resolves a coordinate to the nearest city using Google Geocoding API
 * (India-only), falling back to the bundled dataset nearest-city lookup.
 */
exports.reverse = handle(async (req, res) => {
  const c = fuzzCoords(req.query.lat, req.query.lng);
  if (!c) throw { status: 400, message: "Valid lat and lng are required" };

  if (GOOGLE_KEY) {
    try {
      const url =
        `https://maps.googleapis.com/maps/api/geocode/json` +
        `?latlng=${c.lat},${c.lng}&result_type=locality&language=en&region=in&key=${GOOGLE_KEY}`;

      const data = await fetchJson(url);

      if (data.status === "OK" && data.results?.length) {
        const result = data.results[0];
        const components = result.address_components || [];
        const getComp = (type) =>
          components.find((c) => c.types.includes(type))?.long_name || "";

        const city = getComp("locality") || getComp("sublocality_level_1") || "";
        const state = getComp("administrative_area_level_1") || "";
        const country = getComp("country") || "India";

        if (city) {
          return ok(
            res,
            {
              type: "city",
              label: [city, state].filter(Boolean).join(", "),
              city,
              state,
              country,
              lat: c.lat,
              lng: c.lng,
              approximate: true,
            },
            "Approximate location resolved"
          );
        }
      }
    } catch {
      // Fall through to bundled nearest-city lookup.
    }
  }

  // Bundled offline fallback
  const city = nearestCity(c.lat, c.lng);
  if (!city) throw { status: 404, message: "No nearby city found" };

  return ok(
    res,
    {
      ...city,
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
