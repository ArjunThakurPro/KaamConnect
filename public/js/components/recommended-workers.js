import { formatDistance } from "../utils/distance.js";

export function renderRecommendedWorkers(host, workers, options = {}) {
  host.replaceChildren();
  if (options.error) {
    host.textContent = "Recommended workers could not be loaded right now.";
    host.classList.add("recommendation-empty");
    return;
  }
  if (!workers.length) {
    host.textContent = "No workers currently match your service area.";
    host.classList.add("recommendation-empty");
    return;
  }
  host.classList.remove("recommendation-empty");

  workers.slice(0, 6).forEach((worker) => {
    const card = document.createElement("article");
    card.className = "recommendation-card";
    const photo = document.createElement("div");
    photo.className = "recommendation-photo";
    const photoUrl = worker.profile_image || worker.photo_url;
    if (photoUrl) {
      const image = document.createElement("img");
      image.src = photoUrl;
      image.alt = `${worker.display_name || "Worker"} photo`;
      image.addEventListener("error", () => {
        photo.textContent = String(worker.display_name || "W").charAt(0).toUpperCase();
        photo.setAttribute("aria-label", "Worker photo unavailable");
      }, { once: true });
      photo.appendChild(image);
    } else {
      photo.textContent = String(worker.display_name || "W").charAt(0).toUpperCase();
      photo.setAttribute("aria-label", "Worker photo unavailable");
    }

    const details = document.createElement("div");
    details.className = "recommendation-details";
    const name = document.createElement("h3");
    name.textContent = worker.display_name || "Worker";
    const service = document.createElement("p");
    service.className = "recommendation-service";
    service.textContent = worker.category_name || "Local professional";
    const rating = document.createElement("p");
    rating.className = "recommendation-rating";
    const actualRating = Number(worker.average_rating || 0);
    rating.textContent = `${actualRating ? actualRating.toFixed(1) : "No rating"} · ${Number(worker.review_count || 0)} reviews`;
    const facts = document.createElement("p");
    facts.className = "recommendation-facts";
    facts.textContent = `${Number(worker.experience_years || 0)} years experience · Visiting charge: ${worker.visiting_charge === null || worker.visiting_charge === undefined ? "Not listed" : `₹${Number(worker.visiting_charge).toLocaleString("en-IN")}`} · ${Number.isFinite(worker.approximateDistanceKm) ? formatDistance(worker.approximateDistanceKm) : "Distance unavailable"}`;

    const actions = document.createElement("div");
    actions.className = "recommendation-actions";
    const profile = document.createElement("a");
    profile.className = "btn";
    profile.href = `worker-profile.html?id=${encodeURIComponent(worker.id)}`;
    profile.textContent = "View Profile";
    const book = document.createElement("a");
    book.className = "btn btn-primary";
    book.href = `booking.html?worker=${encodeURIComponent(worker.id)}&service=${encodeURIComponent(worker.service_id || "")}`;
    book.textContent = "Book Now";

    details.append(name, service, rating, facts);
    actions.append(profile, book);
    card.append(photo, details, actions);
    host.appendChild(card);
  });
}
