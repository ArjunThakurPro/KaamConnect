import { requireRole } from "../auth/auth-guard.js";
import { getOwnProfile } from "../services/user-service.js";
import { getAllCategories } from "../services/category-service.js";
import { getFavourites, addFavourite, removeFavourite } from "../services/favourite-service.js";
import { renderCustomerSidebar } from "../components/customer-sidebar.js";
import { renderCustomerNavbar } from "../components/customer-navbar.js";
import { createWorkerCard } from "../components/worker-card.js";
import { handleLogout } from "../auth/logout.js";
import { getCurrentUser } from "../auth/session.js";
import { getSavedLocation } from "../services/location-service.js";
import { initLocationModal, openLocationModal } from "../components/location-modal.js";
import { workerMatchesLocation } from "../services/nearby-worker-service.js";
import { getWorkerDiscoveryData } from "../services/recommendation-service.js";
import { getPlatformAverageRating, rankWorkers } from "../utils/worker-ranking.js";
import { isValidCoordinate } from "../utils/coordinates.js";
import { formatDistance } from "../utils/distance.js";
import { loadLeaflet, createTileLayer } from "../services/map-service.js";

const auth = await requireRole(["customer"]);
if (auth) initialize(auth);

let allWorkers = [];
let visibleCount = 12;
let favouriteIds = new Set();
let filteredWorkers = [];
let workerMap;
let workerMarkers = [];

function isDevelopmentHost() {
  const hostname = window.location.hostname;
  return hostname === "localhost" || hostname === "127.0.0.1" ||
    hostname === "::1" || hostname.endsWith(".localhost");
}

function redactDiagnosticValue(value) {
  return String(value || "")
    .replace(/\bBearer\s+\S+/gi, "Bearer [REDACTED]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[REDACTED TOKEN]")
    .replace(/\bsb_(?:publishable|secret)_[A-Za-z0-9_-]+\b/g, "[REDACTED KEY]");
}

function logWorkerSearchError(operation, error) {
  if (!isDevelopmentHost()) return;
  console.error("[worker search]", {
    operation,
    code: redactDiagnosticValue(error?.code),
    message: redactDiagnosticValue(error?.message),
    details: redactDiagnosticValue(error?.details),
    hint: redactDiagnosticValue(error?.hint)
  });
}

async function loadWorkers() {
  const host = document.querySelector("#worker-results");
  host.innerHTML = '<div class="worker-loading">Loading workers...</div>';
  try {
    allWorkers = await getWorkerDiscoveryData();
    if (!allWorkers.length) {
      renderWorkers([], "No approved workers are available yet.");
      return;
    }
    if (!allWorkers.some((worker) => worker.services.length)) {
      renderWorkers([], "Approved workers have not listed any services yet.");
      return;
    }
    applyFilters();
  } catch (error) {
    logWorkerSearchError("load worker discovery results", error);
    host.innerHTML = '<div class="worker-empty">Could not load workers right now. Please try again.</div>';
  }
}

function applyFilters() {
  const category = document.querySelector("#filter-category").value;
  const city = document.querySelector("#filter-city").value.trim().toLowerCase();
  const locality = document.querySelector("#filter-locality").value.trim().toLowerCase();
  const pincode = document.querySelector("#filter-pincode").value.trim();
  const distanceRadius = Number(document.querySelector("#filter-distance").value || 50);
  const min = Number(document.querySelector("#filter-min-price").value || 0);
  const max = Number(document.querySelector("#filter-max-price").value || Infinity);
  const rating = Number(document.querySelector("#filter-rating").value || 0);
  const experience = Number(document.querySelector("#filter-experience").value || 0);
  const availability = document.querySelector("#filter-availability").value;
  const sort = document.querySelector("#filter-sort").value;
  const saved = getSavedLocation();
  const hasLocationFilter = Boolean(city || locality || pincode);
  const matchesSavedLocation =
    city === String(saved.city || "").trim().toLowerCase() &&
    locality === String(saved.locality || "").trim().toLowerCase() &&
    pincode === String(saved.pincode || "").trim();
  const customerLocation = hasLocationFilter
    ? {
        ...saved,
        city,
        locality,
        pincode,
        ...(!matchesSavedLocation ? { latitude: null, longitude: null } : {})
      }
    : saved;
  const serviceMatches = allWorkers.map((worker) => {
    const services = worker.services.filter((service) => !category || service.category_id === category);
    const pricedServices = services.filter((service) => {
      const price = Number(service.price ?? worker.hourly_rate ?? 0);
      return price >= min && price <= max;
    });
    if (!pricedServices.length) return null;
    return { ...worker, selectedService: pricedServices[0] };
  }).filter(Boolean);
  const profileMatches = serviceMatches.filter((worker) => {
    if (rating && worker.average_rating < rating) return false;
    if (experience && (worker.experience_years || 0) < experience) return false;
    if (availability === "available" && worker.availability_status !== "available") return false;
    return true;
  });
  filteredWorkers = profileMatches.filter((worker) => {
    const locationMatch = workerMatchesLocation(worker, customerLocation, distanceRadius);
    worker.approximateDistanceKm = locationMatch.distance;
    worker.matchType = locationMatch.matchType;
    if (!locationMatch.matches) return false;
    return true;
  }).map((worker) => ({
    ...worker,
    service_id: worker.selectedService.id,
    category_id: worker.selectedService.category_id,
    price: worker.selectedService.price,
    category_name: worker.selectedService.service_categories?.name
  }));
  let emptyMessage = "No workers match these filters in this area.";
  if (category && !allWorkers.some((worker) =>
    worker.services.some((service) => service.category_id === category)
  )) {
    emptyMessage = "No matching services are available for this category.";
  } else if (!serviceMatches.length && allWorkers.length) {
    emptyMessage = "No services match the selected price range.";
  } else if (!profileMatches.length && serviceMatches.length) {
    emptyMessage = "No workers match the selected rating, experience, and availability filters.";
  } else if (!filteredWorkers.length && profileMatches.length) {
    const hasCustomerCoordinates = isValidCoordinate(customerLocation?.latitude, customerLocation?.longitude);
    const areas = profileMatches.flatMap((worker) => worker.areas);
    if (!areas.length) {
      emptyMessage = "Location information is not available for these workers yet.";
    } else if (!hasLocationFilter && !hasCustomerCoordinates) {
      emptyMessage = "Add a city, locality, PIN code, or coordinates to find workers by location.";
    } else if (hasCustomerCoordinates && !areas.some((area) => isValidCoordinate(area.latitude, area.longitude))) {
      emptyMessage = "Worker coordinates are unavailable. Try searching by city, locality, or PIN code.";
    } else if (hasCustomerCoordinates) {
      emptyMessage = `No workers meet both the ${distanceRadius} km search radius and their service radius. Try expanding the distance or searching by area.`;
    }
  }
  const nearestFirst = (a, b) => {
    const aHasDistance = Number.isFinite(a.approximateDistanceKm);
    const bHasDistance = Number.isFinite(b.approximateDistanceKm);
    if (!aHasDistance && !bHasDistance) return 0;
    if (!aHasDistance) return 1;
    if (!bHasDistance) return -1;
    return a.approximateDistanceKm - b.approximateDistanceKm;
  };
  filteredWorkers = rankWorkers(filteredWorkers, {
    platformAverageRating: getPlatformAverageRating(allWorkers)
  });
  if (sort === "nearest") filteredWorkers.sort(nearestFirst);
  else if (sort === "rating") filteredWorkers.sort((a, b) => b.average_rating - a.average_rating);
  else if (sort === "price-low") filteredWorkers.sort((a, b) => {
    const chargeA = a.visiting_charge === null || a.visiting_charge === undefined || a.visiting_charge === "" ? Infinity : Number(a.visiting_charge);
    const chargeB = b.visiting_charge === null || b.visiting_charge === undefined || b.visiting_charge === "" ? Infinity : Number(b.visiting_charge);
    if (!Number.isFinite(chargeA) && !Number.isFinite(chargeB)) return 0;
    if (!Number.isFinite(chargeA)) return 1;
    if (!Number.isFinite(chargeB)) return -1;
    return chargeA - chargeB;
  });
  else if (sort === "price-high") filteredWorkers.sort((a, b) => (b.price || 0) - (a.price || 0));
  else if (sort === "experience") filteredWorkers.sort((a, b) => (b.experience_years || 0) - (a.experience_years || 0));
  else filteredWorkers.sort((a, b) => b.recommendationScore - a.recommendationScore);
  renderWorkers(filteredWorkers, emptyMessage);
  renderActiveChips();
  updateUrl(category);
}

function renderWorkers(workers, emptyMessage = "No workers match these filters in this area.") {
  const host = document.querySelector("#worker-results");
  const count = document.querySelector("#worker-result-count");
  count.textContent = `${workers.length} professional${workers.length === 1 ? "" : "s"} found`;
  host.replaceChildren();
  if (!workers.length) {
    const empty = document.createElement("div");
    empty.className = "worker-empty";
    empty.textContent = emptyMessage;
    host.appendChild(empty);
    document.querySelector("#load-more-workers").hidden = true;
    return;
  }
  workers.slice(0, visibleCount).forEach((worker) => {
    const card = createWorkerCard(worker, {
      categoryName: worker.category_name,
      onFavourite: async (selected, button) => {
        const user = await getCurrentUser();
        if (favouriteIds.has(selected.id)) {
          await removeFavourite(user.id, selected.id);
          favouriteIds.delete(selected.id);
          button.textContent = "♡";
        } else {
          await addFavourite(user.id, selected.id);
          favouriteIds.add(selected.id);
          button.textContent = "♥";
        }
      }
    });
    const distance = card.querySelector(".worker-card-meta");
    if (distance && Number.isFinite(worker.approximateDistanceKm)) {
      const label = document.createElement("span");
      label.textContent = `Approx. ${formatDistance(worker.approximateDistanceKm)}`;
      distance.prepend(label);
    } else if (distance && worker.matchType === "locality") {
      const label = document.createElement("span");
      label.textContent = "Locality match";
      distance.prepend(label);
    }
    card.querySelector(".worker-favourite").textContent = favouriteIds.has(worker.id) ? "♥" : "♡";
    host.appendChild(card);
  });
  document.querySelector("#load-more-workers").hidden = visibleCount >= workers.length;
  if (workerMap && !document.querySelector("#worker-map").hidden) renderWorkerMap(workers);
}

function renderActiveChips() {
  const chips = document.querySelector("#active-filter-chips");
  const values = [
    ["distance", document.querySelector("#filter-distance").value ? `${document.querySelector("#filter-distance").value} km` : ""],
    ["rating", document.querySelector("#filter-rating").selectedOptions[0]?.text],
    ["experience", document.querySelector("#filter-experience").selectedOptions[0]?.text],
    ["availability", document.querySelector("#filter-availability").selectedOptions[0]?.text]
  ].filter(([, value]) => value && value !== "All matching workers" && value !== "Any rating" && value !== "Any experience");
  chips.innerHTML = values.map(([, value]) => `<span>${escapeText(value)}</span>`).join("");
}

function updateUrl(category) {
  const params = new URLSearchParams(location.search);
  if (category) params.set("category", category); else params.delete("category");
  history.replaceState(null, "", params.size ? `?${params}` : location.pathname);
}

async function renderWorkerMap(workers) {
  const host = document.querySelector("#worker-map");
  try {
    const L = await loadLeaflet();
    if (!workerMap) {
      workerMap = L.map(host, { zoomControl: true });
      createTileLayer(L).addTo(workerMap);
      workerMap.setView([27.4955539, 77.6855554], 11);
    }
    workerMarkers.forEach((marker) => marker.remove());
    workerMarkers = [];
    const location = getSavedLocation();
    if (isValidCoordinate(location.latitude, location.longitude)) {
      L.marker([location.latitude, location.longitude], { title: "Selected location" }).addTo(workerMap).bindPopup("You selected this location");
    }
    workers.forEach((worker) => {
      (worker.areas || []).forEach((area) => {
        if (!isValidCoordinate(area.latitude, area.longitude)) return;
        const marker = L.circleMarker([Number(area.latitude), Number(area.longitude)], {
          radius: 8, color: "#067647", fillColor: "#22c55e", fillOpacity: 0.8
        }).addTo(workerMap);
        marker.bindPopup(`<strong>${escapeText(worker.display_name)}</strong><br>${escapeText(worker.category_name || "Service")}<br>₹${Number(worker.price || 0).toLocaleString("en-IN")}<br>${Number.isFinite(worker.approximateDistanceKm) ? `Approx. ${formatDistance(worker.approximateDistanceKm)}` : "Locality match"}<br><a href="worker-profile.html?id=${encodeURIComponent(worker.id)}">View Profile</a>`);
        workerMarkers.push(marker);
      });
    });
    workerMap.invalidateSize();
  } catch (_) {
    host.innerHTML = '<div class="worker-empty">Map unavailable. List view remains available.</div>';
  }
}

function escapeText(value) {
  return String(value || "").replace(/[&<>"']/g, (char) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[char]));
}

async function initialize(auth) {
  const profile = await getOwnProfile(auth.user.id).catch(() => null);
  renderCustomerSidebar("search");
  renderCustomerNavbar(profile?.full_name || "Customer");
  initLocationModal();
  document.querySelector("#customer-logout")?.addEventListener("click", handleLogout);
  document.querySelector("#change-search-location")?.addEventListener("click", openLocationModal);
  const categories = await getAllCategories().catch(() => []);
  const select = document.querySelector("#filter-category");
  categories.forEach((category) => {
    const option = document.createElement("option");
    option.value = category.id;
    option.textContent = category.name;
    select.appendChild(option);
  });
  const params = new URLSearchParams(location.search);
  if (params.get("category")) select.value = params.get("category");
  const map = { city:"filter-city", locality:"filter-locality", pincode:"filter-pincode", min_price:"filter-min-price", max_price:"filter-max-price", rating:"filter-rating", experience:"filter-experience", availability:"filter-availability", sort:"filter-sort", distance:"filter-distance" };
  Object.entries(map).forEach(([key, id]) => {
    if (params.get(key)) document.querySelector("#" + id).value = params.get(key);
  });
  const saved = getSavedLocation();
  if (!params.get("city") && saved.city) document.querySelector("#filter-city").value = saved.city;
  if (!params.get("locality") && saved.locality) document.querySelector("#filter-locality").value = saved.locality;
  if (!params.get("pincode") && saved.pincode) document.querySelector("#filter-pincode").value = saved.pincode;
  document.querySelector("#results-title").textContent = params.get("category_name") || "Find workers";
  favouriteIds = new Set((await getFavourites(auth.user.id).catch(() => [])).map((item) => item.worker_id));
  await loadWorkers();
  document.querySelector("#worker-filter-form").addEventListener("submit", (event) => {
    event.preventDefault();
    visibleCount = 12;
    applyFilters();
  });
  document.querySelector("#clear-worker-filters").addEventListener("click", () => {
    document.querySelector("#worker-filter-form").reset();
    visibleCount = 12;
    applyFilters();
  });
  document.querySelector("#load-more-workers").addEventListener("click", () => {
    visibleCount += 12;
    renderWorkers(filteredWorkers);
  });
  document.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", () => {
    document.querySelectorAll("[data-view]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    const mapView = button.dataset.view === "map";
    document.querySelector("#worker-results").hidden = mapView;
    document.querySelector("#load-more-workers").hidden = mapView;
    document.querySelector("#worker-map").hidden = !mapView;
    if (mapView) renderWorkerMap(filteredWorkers);
  }));
  window.addEventListener("kaam-location-change", applyFilters);
}
