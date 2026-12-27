export function isValidCoordinate(lat, lon) {
  const hasValue = (value) => value !== null && value !== undefined &&
    !(typeof value === "string" && value.trim() === "");
  if (!hasValue(lat) || !hasValue(lon)) return false;
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lon)) &&
    Number(lat) >= -90 && Number(lat) <= 90 &&
    Number(lon) >= -180 && Number(lon) <= 180;
}

export function toCoordinatePair(location) {
  if (!isValidCoordinate(location?.latitude, location?.longitude)) return null;
  return { latitude: Number(location.latitude), longitude: Number(location.longitude) };
}

export function toNullableCoordinatePair(latitude, longitude) {
  const isMissing = (value) => value === null || value === undefined ||
    (typeof value === "string" && value.trim() === "");
  if (isMissing(latitude) && isMissing(longitude)) {
    return { latitude: null, longitude: null };
  }
  const pair = toCoordinatePair({ latitude, longitude });
  if (!pair) throw new Error("Enter a valid latitude and longitude, or leave both blank.");
  return pair;
}
