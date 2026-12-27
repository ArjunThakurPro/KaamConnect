import { requireRole } from "../auth/auth-guard.js";
import { handleLogout } from "../auth/logout.js";
import { getOwnProfile } from "../services/user-service.js";
import { getNotifications } from "../services/notification-service.js";
import { getOwnWorkerProfile } from "../services/worker-service.js";
import { requireSupabase } from "../auth/session.js";
import { renderWorkerSidebar } from "../components/worker-sidebar.js";
import { renderWorkerNavbar } from "../components/worker-navbar.js";
const auth = await requireRole(["worker"]); let reviews = [];
if (auth) initialize(auth);
async function initialize(auth) {
  renderWorkerSidebar("reviews");
  const [profile, worker, notifications] = await Promise.all([getOwnProfile(auth.user.id).catch(() => null), getOwnWorkerProfile(auth.user.id).catch(() => null), getNotifications(auth.user.id).catch(() => [])]);
  if (!worker) { window.location.replace("profile.html"); return; }
  renderWorkerNavbar(profile?.full_name || worker.display_name, worker, notifications.filter((item) => !item.is_read).length);
  document.querySelector("#worker-logout")?.addEventListener("click", handleLogout);
  const { data } = await requireSupabase().from("reviews").select("id,rating,review_text,created_at").eq("worker_id", worker.id).order("created_at", { ascending: false });
  reviews = data || [];
  renderReviews(0);
  document.querySelector("#review-filter").addEventListener("change", (event) => renderReviews(Number(event.target.value)));
}
function renderReviews(rating) {
  const average = reviews.length ? reviews.reduce((sum, item) => sum + item.rating, 0) / reviews.length : 0;
  const distribution = [5,4,3,2,1].map((star) => [star, reviews.filter((item) => item.rating === star).length]);
  document.querySelector("#review-summary").innerHTML = `<article class="worker-summary-card"><span>Average rating</span><strong>${reviews.length ? average.toFixed(1) : "—"}</strong></article><article class="worker-summary-card"><span>Total reviews</span><strong>${reviews.length}</strong></article>${distribution.map(([star,count]) => `<article class="worker-summary-card"><span>${star} star reviews</span><strong>${count}</strong></article>`).join("")}`;
  const rows = rating ? reviews.filter((item) => item.rating === rating) : reviews;
  const host = document.querySelector("#review-list");
  if (!rows.length) { host.innerHTML = '<div class="worker-empty">No reviews yet</div>'; return; }
  host.innerHTML = rows.map((item) => `<article class="worker-list-item"><div><strong>${"★".repeat(item.rating)}${"☆".repeat(5-item.rating)}</strong><p>${escapeText(item.review_text || "No written feedback")}</p></div><time>${new Date(item.created_at).toLocaleDateString("en-IN")}</time></article>`).join("");
}
function escapeText(value) { return String(value || "").replace(/[&<>"']/g, (char) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[char])); }
