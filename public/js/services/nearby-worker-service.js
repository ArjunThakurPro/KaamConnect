import { calculateDistance } from "../utils/distance.js";
import { isValidCoordinate } from "../utils/coordinates.js";

export function findNearestServiceArea(worker, customerLocation) {
  if (!isValidCoordinate(customerLocation?.latitude, customerLocation?.longitude)) return null;
  let nearest = null;
  for (const area of worker.areas || []) {
    if (!isValidCoordinate(area.latitude, area.longitude)) continue;
    const distance = calculateDistance(
      customerLocation.latitude,
      customerLocation.longitude,
      area.latitude,
      area.longitude
    );
    if (distance !== null && (!nearest || distance < nearest.distance)) {
      nearest = { area, distance };
    }
  }
  return nearest;
}

export function workerMatchesLocation(worker, customerLocation, selectedRadiusKm) {
  if (!customerLocation) return { matches: true, distance: null, matchType: "fallback" };
  const customerHasCoordinates = isValidCoordinate(customerLocation.latitude, customerLocation.longitude);
  const workerRadius = Number(worker.service_radius_km ?? 0);
  const selectedRadius = Number.isFinite(Number(selectedRadiusKm)) ? Number(selectedRadiusKm) : Infinity;
  let nearest = null;
  let addressMatch = false;
  const areas = worker.areas || [];

  for (const area of areas) {
    if (customerHasCoordinates && isValidCoordinate(area.latitude, area.longitude)) {
      const distance = calculateDistance(
        customerLocation.latitude,
        customerLocation.longitude,
        area.latitude,
        area.longitude
      );
      if (distance !== null) {
        if (!nearest || distance < nearest.distance) nearest = { area, distance };
        if (distance <= workerRadius && distance <= selectedRadius) {
          return { matches: true, distance, matchType: "coordinates" };
        }
      }
      continue;
    }
    if (matchesAreaAddress(area, customerLocation)) addressMatch = true;
  }

  if (addressMatch) return { matches: true, distance: null, matchType: "locality" };
  if (nearest) return { matches: false, distance: nearest.distance, matchType: "coordinates" };
  if (!hasAddress(customerLocation)) return { matches: false, distance: null, matchType: "fallback" };
  return { matches: false, distance: null, matchType: "locality" };
}

function matchesAreaAddress(area, customerLocation) {
  const pincode = normalizePincode(customerLocation.pincode);
  const areaPincode = normalizePincode(area.pincode);
  if (pincode && areaPincode && pincode === areaPincode) return true;

  const city = normalizeText(customerLocation.city);
  const areaCity = normalizeText(area.city);
  const locality = normalizeText(customerLocation.locality);
  const areaLocality = normalizeText(area.locality);
  const localityMatches = locality && areaLocality === locality;
  if (city) return areaCity === city && (!locality || localityMatches);
  return Boolean(localityMatches);
}

function hasAddress(location) {
  return Boolean(normalizePincode(location.pincode) || normalizeText(location.city) || normalizeText(location.locality));
}

function normalizePincode(value) {
  return String(value || "").replace(/\s/g, "");
}

function normalizeText(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}
