export function createWorkerCard(worker, options = {}) {
  const card = document.createElement("article");
  card.className = "worker-card";
  const name = worker.display_name || "Worker";
  const rating = Number(worker.average_rating || 0);
  const reviews = Number(worker.review_count || 0);
  card.innerHTML = `<div class="worker-card-top"><div class="worker-card-avatar">${String(name).charAt(0).toUpperCase()}</div><button type="button" class="worker-favourite" aria-label="Add to favourites">♡</button></div><h3></h3><p class="worker-service"></p><div class="worker-card-meta"><span>${worker.experience_years || 0} yrs experience</span><span>${worker.availability_status === "available" ? "Available" : "Availability not stated"}</span></div><div class="worker-rating"><strong>${rating ? rating.toFixed(1) : "New professional"}</strong><span>${reviews ? `${reviews} reviews` : ""}</span></div><div class="worker-card-footer"><strong>₹${Number(worker.hourly_rate || worker.price || 0).toLocaleString("en-IN")}</strong><div><a class="btn worker-profile-link" href="worker-profile.html?id=${encodeURIComponent(worker.id)}">View Profile</a><a class="btn btn-primary" href="booking.html?worker=${encodeURIComponent(worker.id)}&service=${encodeURIComponent(worker.service_id || "")}">Book Now</a></div></div>`;
  card.querySelector("h3").textContent = name;
  card.querySelector(".worker-service").textContent = options.categoryName || "Local professional";
  const favourite = card.querySelector(".worker-favourite");
  favourite.addEventListener("click", () => options.onFavourite?.(worker, favourite));
  return card;
}
