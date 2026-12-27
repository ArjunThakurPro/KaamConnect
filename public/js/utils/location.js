import { getSavedLocation as readSavedLocation, saveLocation as persistLocation, formatLocation as formatLocationText } from "../services/location-service.js";
import { initLocationModal, updateLocationLabels, openLocationModal, closeLocationModal } from "../components/location-modal.js";

export function getSavedLocation() {
  return readSavedLocation();
}

export function saveLocation(location) {
  return persistLocation(location);
}

export function formatLocation(location) {
  return formatLocationText(location);
}

export function initLocation() {
  initLocationModal();
  updateLocationLabels(readSavedLocation());
}

export { openLocationModal, closeLocationModal, updateLocationLabels };
