import { isValidCoordinate } from "../utils/coordinates.js";

const CACHE_KEY = "kaam-geocoding-cache";
let lastRequestAt = 0;
let searchQueue = Promise.resolve();
let geocodingQueue = Promise.resolve();

function requestGeocoding(url) {
  const task = geocodingQueue.catch(() => {}).then(async () => {
    const wait = 1100 - (Date.now() - lastRequestAt);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastRequestAt = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      return await fetch(url, {
        headers: { "Accept-Language": "en-IN" },
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeout);
    }
  });
  geocodingQueue = task;
  return task;
}

function readCache(query) {
  try {
    const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
    return cache[query] || null;
  } catch (_) {
    return null;
  }
}

function writeCache(query, results) {
  try {
    const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
    cache[query] = results;
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch (_) {}
}

function formatStreetAddress(address = {}) {
  return [address.house_number, address.road || address.pedestrian || address.footway || address.path]
    .filter(Boolean)
    .join(" ");
}

export function searchLocation(query) {
  const cleaned = String(query || "").trim();
  if (cleaned.length < 3) return [];
  const task = searchQueue.catch(() => {}).then(() => searchLocationOnce(cleaned));
  searchQueue = task;
  return task;
}

async function searchLocationOnce(cleaned) {
  const cacheKey = cleaned.toLowerCase();
  const cached = readCache(cacheKey);
  if (cached) return cached;
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("countrycodes", "in");
  url.searchParams.set("limit", "5");
  url.searchParams.set("q", cleaned);
  const response = await requestGeocoding(url);
  if (!response.ok) throw new Error("Location search is temporarily unavailable");
  const data = await response.json();
  const results = data.map((item) => {
    if (item.lat === null || item.lat === undefined || item.lon === null || item.lon === undefined ||
      String(item.lat).trim() === "" || String(item.lon).trim() === "") return null;
    return {
      name: item.display_name,
      city: item.address?.city || item.address?.town || item.address?.village || "",
      locality: item.address?.suburb || item.address?.neighbourhood || item.address?.city_district || "",
      addressLine: formatStreetAddress(item.address),
      district: item.address?.state_district || item.address?.county || "",
      state: item.address?.state || "",
      pincode: item.address?.postcode || "",
      latitude: Number(item.lat),
      longitude: Number(item.lon)
    };
  }).filter((item) => item && isValidCoordinate(item.latitude, item.longitude));
  writeCache(cacheKey, results);
  return results;
}

export async function reverseGeocode(latitude, longitude) {
  if (!isValidCoordinate(latitude, longitude)) throw new RangeError("A valid coordinate is required for reverse geocoding");
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("lat", String(latitude));
  url.searchParams.set("lon", String(longitude));
  const response = await requestGeocoding(url);
  if (!response.ok) throw new Error("Could not identify this point");
  const item = await response.json();
  if (item.error) throw new Error("Could not identify this point");
  const address = item.address || {};
  return {
    name: item.display_name,
    city: address.city || address.town || address.village || address.municipality || "",
    locality: address.suburb || address.neighbourhood || address.city_district || "",
    addressLine: formatStreetAddress(address),
    district: address.state_district || address.county || "",
    state: address.state || "",
    pincode: address.postcode || "",
    latitude: Number(latitude),
    longitude: Number(longitude)
  };
}
