import { isValidCoordinate } from "./coordinates.js";

export function isServiceAreaReady(area) {
  const hasCoordinates = isValidCoordinate(area.latitude, area.longitude);
  return Boolean(String(area.city || "").trim()) &&
    Boolean(String(area.locality || "").trim()) &&
    /^[1-9][0-9]{5}$/.test(String(area.pincode || "").trim()) &&
    (!hasCoordinates || area.locationConfirmed === true);
}

export function buildServiceAreaValues(area) {
  const hasCoordinates = isValidCoordinate(area.latitude, area.longitude);
  return {
    city: String(area.city || "").trim(),
    locality: String(area.locality || "").trim(),
    pincode: String(area.pincode || "").trim(),
    latitude: hasCoordinates ? Number(area.latitude) : null,
    longitude: hasCoordinates ? Number(area.longitude) : null
  };
}
