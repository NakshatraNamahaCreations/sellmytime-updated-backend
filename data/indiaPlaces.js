/**
 * Offline place dataset for manual location search (blueprint page 4).
 *
 * The blueprint requires manual location search to work WITHOUT any GPS
 * permission and without a paid geocoding API, so cities ship with the server.
 * Coordinates are city centroids - used only to widen "Nearby" search, never
 * to pinpoint a person.
 */

// [city, state, lat, lng]
const CITY_ROWS = [
  // Tamil Nadu
  ["Chennai", "Tamil Nadu", 13.0827, 80.2707],
  ["Coimbatore", "Tamil Nadu", 11.0168, 76.9558],
  ["Madurai", "Tamil Nadu", 9.9252, 78.1198],
  ["Tiruchirappalli", "Tamil Nadu", 10.7905, 78.7047],
  ["Salem", "Tamil Nadu", 11.6643, 78.146],
  ["Tirunelveli", "Tamil Nadu", 8.7139, 77.7567],
  ["Erode", "Tamil Nadu", 11.341, 77.7172],
  ["Vellore", "Tamil Nadu", 12.9165, 79.1325],
  ["Thoothukudi", "Tamil Nadu", 8.7642, 78.1348],
  ["Thanjavur", "Tamil Nadu", 10.787, 79.1378],
  ["Dindigul", "Tamil Nadu", 10.3624, 77.9695],
  ["Hosur", "Tamil Nadu", 12.7409, 77.8253],
  ["Nagercoil", "Tamil Nadu", 8.178, 77.4344],
  ["Kanchipuram", "Tamil Nadu", 12.8342, 79.7036],
  ["Karur", "Tamil Nadu", 10.9601, 78.0766],
  ["Cuddalore", "Tamil Nadu", 11.748, 79.7714],
  ["Tiruppur", "Tamil Nadu", 11.1085, 77.3411],
  ["Namakkal", "Tamil Nadu", 11.2189, 78.1674],
  ["Sivakasi", "Tamil Nadu", 9.4533, 77.7976],
  ["Ooty", "Tamil Nadu", 11.4064, 76.6932],
  ["Kodaikanal", "Tamil Nadu", 10.2381, 77.4892],
  ["Pollachi", "Tamil Nadu", 10.6589, 77.0085],
  ["Rameswaram", "Tamil Nadu", 9.2876, 79.3129],
  ["Villupuram", "Tamil Nadu", 11.9401, 79.4861],
  ["Tiruvannamalai", "Tamil Nadu", 12.2253, 79.0747],

  // Karnataka
  ["Bengaluru", "Karnataka", 12.9716, 77.5946],
  ["Mysuru", "Karnataka", 12.2958, 76.6394],
  ["Mangaluru", "Karnataka", 12.9141, 74.856],
  ["Hubballi", "Karnataka", 15.3647, 75.124],
  ["Belagavi", "Karnataka", 15.8497, 74.4977],
  ["Davanagere", "Karnataka", 14.4644, 75.9218],
  ["Ballari", "Karnataka", 15.1394, 76.9214],
  ["Shivamogga", "Karnataka", 13.9299, 75.5681],
  ["Tumakuru", "Karnataka", 13.3379, 77.1173],
  ["Udupi", "Karnataka", 13.3409, 74.7421],

  // Kerala
  ["Kochi", "Kerala", 9.9312, 76.2673],
  ["Thiruvananthapuram", "Kerala", 8.5241, 76.9366],
  ["Kozhikode", "Kerala", 11.2588, 75.7804],
  ["Thrissur", "Kerala", 10.5276, 76.2144],
  ["Kollam", "Kerala", 8.8932, 76.6141],
  ["Kannur", "Kerala", 11.8745, 75.3704],
  ["Alappuzha", "Kerala", 9.4981, 76.3388],
  ["Palakkad", "Kerala", 10.7867, 76.6548],
  ["Kottayam", "Kerala", 9.5916, 76.5222],
  ["Malappuram", "Kerala", 11.051, 76.0711],

  // Telangana and Andhra Pradesh
  ["Hyderabad", "Telangana", 17.385, 78.4867],
  ["Warangal", "Telangana", 17.9689, 79.5941],
  ["Nizamabad", "Telangana", 18.6725, 78.0941],
  ["Karimnagar", "Telangana", 18.4386, 79.1288],
  ["Visakhapatnam", "Andhra Pradesh", 17.6868, 83.2185],
  ["Vijayawada", "Andhra Pradesh", 16.5062, 80.648],
  ["Guntur", "Andhra Pradesh", 16.3067, 80.4365],
  ["Nellore", "Andhra Pradesh", 14.4426, 79.9865],
  ["Tirupati", "Andhra Pradesh", 13.6288, 79.4192],
  ["Kurnool", "Andhra Pradesh", 15.8281, 78.0373],
  ["Rajahmundry", "Andhra Pradesh", 17.0005, 81.804],
  ["Kakinada", "Andhra Pradesh", 16.9891, 82.2475],

  // Maharashtra
  ["Mumbai", "Maharashtra", 19.076, 72.8777],
  ["Pune", "Maharashtra", 18.5204, 73.8567],
  ["Nagpur", "Maharashtra", 21.1458, 79.0882],
  ["Nashik", "Maharashtra", 19.9975, 73.7898],
  ["Thane", "Maharashtra", 19.2183, 72.9781],
  ["Navi Mumbai", "Maharashtra", 19.033, 73.0297],
  ["Aurangabad", "Maharashtra", 19.8762, 75.3433],
  ["Solapur", "Maharashtra", 17.6599, 75.9064],
  ["Kolhapur", "Maharashtra", 16.705, 74.2433],
  ["Amravati", "Maharashtra", 20.9374, 77.7796],

  // Delhi NCR
  ["New Delhi", "Delhi", 28.6139, 77.209],
  ["Noida", "Uttar Pradesh", 28.5355, 77.391],
  ["Gurugram", "Haryana", 28.4595, 77.0266],
  ["Ghaziabad", "Uttar Pradesh", 28.6692, 77.4538],
  ["Faridabad", "Haryana", 28.4089, 77.3178],

  // Uttar Pradesh
  ["Lucknow", "Uttar Pradesh", 26.8467, 80.9462],
  ["Kanpur", "Uttar Pradesh", 26.4499, 80.3319],
  ["Varanasi", "Uttar Pradesh", 25.3176, 82.9739],
  ["Agra", "Uttar Pradesh", 27.1767, 78.0081],
  ["Prayagraj", "Uttar Pradesh", 25.4358, 81.8463],
  ["Meerut", "Uttar Pradesh", 28.9845, 77.7064],
  ["Bareilly", "Uttar Pradesh", 28.367, 79.4304],
  ["Gorakhpur", "Uttar Pradesh", 26.7606, 83.3732],

  // West Bengal
  ["Kolkata", "West Bengal", 22.5726, 88.3639],
  ["Howrah", "West Bengal", 22.5958, 88.2636],
  ["Siliguri", "West Bengal", 26.7271, 88.3953],
  ["Durgapur", "West Bengal", 23.5204, 87.3119],
  ["Asansol", "West Bengal", 23.6739, 86.9524],

  // Gujarat
  ["Ahmedabad", "Gujarat", 23.0225, 72.5714],
  ["Surat", "Gujarat", 21.1702, 72.8311],
  ["Vadodara", "Gujarat", 22.3072, 73.1812],
  ["Rajkot", "Gujarat", 22.3039, 70.8022],
  ["Bhavnagar", "Gujarat", 21.7645, 72.1519],
  ["Gandhinagar", "Gujarat", 23.2156, 72.6369],

  // Rajasthan
  ["Jaipur", "Rajasthan", 26.9124, 75.7873],
  ["Jodhpur", "Rajasthan", 26.2389, 73.0243],
  ["Udaipur", "Rajasthan", 24.5854, 73.7125],
  ["Kota", "Rajasthan", 25.2138, 75.8648],
  ["Ajmer", "Rajasthan", 26.4499, 74.6399],
  ["Bikaner", "Rajasthan", 28.0229, 73.3119],

  // Madhya Pradesh and Chhattisgarh
  ["Indore", "Madhya Pradesh", 22.7196, 75.8577],
  ["Bhopal", "Madhya Pradesh", 23.2599, 77.4126],
  ["Jabalpur", "Madhya Pradesh", 23.1815, 79.9864],
  ["Gwalior", "Madhya Pradesh", 26.2183, 78.1828],
  ["Ujjain", "Madhya Pradesh", 23.1765, 75.7885],
  ["Raipur", "Chhattisgarh", 21.2514, 81.6296],
  ["Bhilai", "Chhattisgarh", 21.1938, 81.3509],
  ["Bilaspur", "Chhattisgarh", 22.0797, 82.1409],

  // North India
  ["Chandigarh", "Chandigarh", 30.7333, 76.7794],
  ["Ludhiana", "Punjab", 30.901, 75.8573],
  ["Amritsar", "Punjab", 31.634, 74.8723],
  ["Jalandhar", "Punjab", 31.326, 75.5762],
  ["Patiala", "Punjab", 30.3398, 76.3869],
  ["Panipat", "Haryana", 29.3909, 76.9635],
  ["Ambala", "Haryana", 30.3752, 76.7821],
  ["Shimla", "Himachal Pradesh", 31.1048, 77.1734],
  ["Dharamshala", "Himachal Pradesh", 32.219, 76.3234],
  ["Srinagar", "Jammu and Kashmir", 34.0837, 74.7973],
  ["Jammu", "Jammu and Kashmir", 32.7266, 74.857],
  ["Dehradun", "Uttarakhand", 30.3165, 78.0322],
  ["Haridwar", "Uttarakhand", 29.9457, 78.1642],
  ["Rishikesh", "Uttarakhand", 30.0869, 78.2676],

  // East and North-East
  ["Patna", "Bihar", 25.5941, 85.1376],
  ["Gaya", "Bihar", 24.7914, 84.9994],
  ["Bhagalpur", "Bihar", 25.2425, 86.9842],
  ["Ranchi", "Jharkhand", 23.3441, 85.3096],
  ["Jamshedpur", "Jharkhand", 22.8046, 86.2029],
  ["Dhanbad", "Jharkhand", 23.7957, 86.4304],
  ["Bhubaneswar", "Odisha", 20.2961, 85.8245],
  ["Cuttack", "Odisha", 20.4625, 85.883],
  ["Rourkela", "Odisha", 22.2604, 84.8536],
  ["Puri", "Odisha", 19.8135, 85.8312],
  ["Guwahati", "Assam", 26.1445, 91.7362],
  ["Silchar", "Assam", 24.8333, 92.7789],
  ["Dibrugarh", "Assam", 27.4728, 94.912],
  ["Shillong", "Meghalaya", 25.5788, 91.8933],
  ["Imphal", "Manipur", 24.817, 93.9368],
  ["Aizawl", "Mizoram", 23.7271, 92.7176],
  ["Agartala", "Tripura", 23.8315, 91.2868],
  ["Kohima", "Nagaland", 25.6751, 94.1086],
  ["Itanagar", "Arunachal Pradesh", 27.0844, 93.6053],
  ["Gangtok", "Sikkim", 27.3314, 88.6138],

  // Union territories
  ["Puducherry", "Puducherry", 11.9416, 79.8083],
  ["Panaji", "Goa", 15.4909, 73.8278],
  ["Margao", "Goa", 15.2832, 73.9862],
  ["Port Blair", "Andaman and Nicobar Islands", 11.6234, 92.7265],
  ["Kavaratti", "Lakshadweep", 10.5669, 72.642],
  ["Daman", "Dadra and Nagar Haveli and Daman and Diu", 20.3974, 72.8328],
];

const CITIES = CITY_ROWS.map(function (row) {
  return {
    type: "city",
    city: row[0],
    state: row[1],
    country: "India",
    label: row[0] + ", " + row[1],
    lat: row[2],
    lng: row[3],
  };
});

// Derive the state list from the city rows so the two can never drift apart.
const STATES = Array.from(new Set(CITY_ROWS.map((r) => r[1])))
  .sort()
  .map(function (state) {
    const rows = CITY_ROWS.filter((r) => r[1] === state);
    const lat = rows.reduce((a, r) => a + r[2], 0) / rows.length;
    const lng = rows.reduce((a, r) => a + r[3], 0) / rows.length;
    return {
      type: "state",
      city: "",
      state: state,
      country: "India",
      label: state,
      lat: Number(lat.toFixed(4)),
      lng: Number(lng.toFixed(4)),
    };
  });

const COUNTRY = {
  type: "country",
  city: "",
  state: "",
  country: "India",
  label: "India",
  lat: 22.3511,
  lng: 78.6677,
};

const ALL_PLACES = CITIES.concat(STATES).concat([COUNTRY]);

/** Fuzzy prefix/substring search across city, state and country names. */
function searchPlaces(query, limit) {
  const max = limit || 20;
  const q = String(query || "").trim().toLowerCase();
  if (!q) return CITIES.slice(0, max);

  const scored = [];
  for (const p of ALL_PLACES) {
    const city = p.city.toLowerCase();
    const state = p.state.toLowerCase();
    const label = p.label.toLowerCase();

    // A matching STATE row outranks that state's cities, so "State / region"
    // scope stays reachable even for states with many listed cities.
    let score = -1;
    if (p.type === "city" && city === q) score = 0;
    else if (p.type !== "city" && state === q) score = 1;
    else if (p.type === "city" && city.startsWith(q)) score = 2;
    else if (p.type !== "city" && state.startsWith(q)) score = 3;
    else if (p.type === "city" && state.startsWith(q)) score = 4;
    else if (city.includes(q)) score = 5;
    else if (label.includes(q)) score = 6;

    if (score >= 0) scored.push({ place: p, score });
  }

  return scored
    .sort((a, b) => a.score - b.score || a.place.label.localeCompare(b.place.label))
    .slice(0, max)
    .map((s) => s.place);
}

/** Nearest known city to a coordinate - powers "use my approximate location". */
function nearestCity(lat, lng) {
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;

  let best = null;
  let bestD = Infinity;
  for (const c of CITIES) {
    const dLat = (c.lat - lat) * 111;
    const dLng = (c.lng - lng) * 111 * Math.cos((lat * Math.PI) / 180);
    const d = dLat * dLat + dLng * dLng;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  if (!best) return null;
  return Object.assign({}, best, { approxDistanceKm: Math.round(Math.sqrt(bestD)) });
}

module.exports = { CITIES, STATES, COUNTRY, ALL_PLACES, searchPlaces, nearestCity };
