import { requireRole } from "../auth/auth-guard.js";
import { handleLogout } from "../auth/logout.js";
import { getOwnProfile } from "../services/user-service.js";
import { getNotifications } from "../services/notification-service.js";
import { getOwnWorkerProfile, getWorkerDashboardData, updateWorkerProfile } from "../services/worker-service.js";
import { renderWorkerSidebar } from "../components/worker-sidebar.js";
import { renderWorkerNavbar } from "../components/worker-navbar.js";
import { showToast } from "../components/toast.js";
import { initializeLanguage, t } from "../utils/i18n.js?v=2";

await initializeLanguage();
const auth = await requireRole(["worker"]);
if (auth) initialize(auth);

async function initialize(auth) {
  renderWorkerSidebar("dashboard");
  const [profile, worker, notifications] = await Promise.all([
    getOwnProfile(auth.user.id).catch(() => null),
    getOwnWorkerProfile(auth.user.id).catch(() => null),
    getNotifications(auth.user.id).catch(() => [])
  ]);
  if (!worker) {
    window.location.replace("profile.html");
    return;
  }
  const name = profile?.full_name || worker.display_name || "Worker";
  renderWorkerNavbar(name, worker, notifications.filter((item) => !item.is_read).length);
  const greeting = document.querySelector("#worker-dashboard-title");
  const verification = document.querySelector("#worker-verification");
  const updateDashboardLabels = () => {
    greeting.textContent = t("phrases.welcomeBack", { name });
    verification.textContent = t("phrases.verificationStatus", {
      status: t(`statuses.${worker.verification_status}`)
    });
  };
  updateDashboardLabels();
  window.addEventListener("kaam-language-change", updateDashboardLabels);
  document.querySelector("#worker-logout")?.addEventListener("click", handleLogout);
  document.querySelector("#worker-availability-nav")?.addEventListener("change", async (event) => {
    const previous = worker.availability_status;
    const select = event.target;
    try {
      await updateWorkerProfile(worker.id, { availability_status: select.value });
      worker.availability_status = select.value;
      select.className = `availability-select ${select.value}`;
      showToast("Availability updated");
    } catch (error) {
      select.value = previous;
      select.className = `availability-select ${previous}`;
      showToast(error.message || "Could not update availability", "error");
    }
  });
  const data = await getWorkerDashboardData(worker.id).catch((error) => {
    showToast(error.message || "Could not load dashboard", "error");
    return { bookings: [], reviews: [], areas: [], services: [], availability: [] };
  });
  renderDashboard(data, worker);
  renderProfileCompletion(profile, worker, data);
}

function isToday(date) {
  const d = new Date(date), now = new Date();
  return d.toDateString() === now.toDateString();
}
function escapeText(value) { return String(value || "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char])); }

function renderDashboard(data, worker) {
  const todayJobs = data.bookings.filter((item) => isToday(item.scheduled_start) && ["accepted", "in_progress", "completed"].includes(item.booking_status));
  const pending = data.bookings.filter((item) => item.booking_status === "pending");
  const completed = data.bookings.filter((item) => item.booking_status === "completed");
  document.querySelector("#worker-summary-grid").innerHTML = [
    ["Today's Jobs", todayJobs.length], ["Pending Requests", pending.length], ["Completed Jobs", completed.length], ["Services Offered", data.services.length]
  ].map(([label, value]) => `<article class="worker-summary-card"><span>${label}</span><strong>${value}</strong></article>`).join("");
  renderList("#new-job-requests", pending.slice(0, 5), (item) => `${escapeText(item.booking_number)} · ${escapeText(item.worker_services?.service_categories?.name || "Service")}`, (item) => item.scheduled_start ? new Date(item.scheduled_start).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "");
  renderList("#today-schedule", todayJobs.slice(0, 5), (item) => `${escapeText(item.booking_number)} · ${escapeText(item.worker_services?.service_categories?.name || "Service")}`, (item) => item.scheduled_start ? new Date(item.scheduled_start).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "");
  renderList("#recent-completed-jobs", completed.slice(0, 5), (item) => `${escapeText(item.booking_number)} · ${escapeText(item.worker_services?.service_categories?.name || "Service")}`, (item) => item.scheduled_start ? new Date(item.scheduled_start).toLocaleDateString("en-IN") : "");
  renderList("#customer-reviews", data.reviews.slice(0, 5), (item) => `${"★".repeat(item.rating)}${"☆".repeat(5 - item.rating)} · ${escapeText(item.review_text || "No comment")}`, (item) => new Date(item.created_at).toLocaleDateString("en-IN"));
}
function renderList(selector, rows, title, subtitle) {
  const host = document.querySelector(selector);
  if (!rows.length) { host.innerHTML = '<div class="worker-empty">No records yet.</div>'; return; }
  host.innerHTML = rows.map((item) => `<div class="worker-list-item"><strong data-i18n-preserve>${title(item)}</strong><span data-i18n-preserve>${subtitle(item)}</span></div>`).join("");
}
function renderProfileCompletion(profile, worker, data) {
  const checks = [Boolean(profile?.profile_image), Boolean(profile?.full_name), Boolean(worker.bio), data.services.length > 0, data.areas.length > 0, worker.availability_status !== "offline", worker.verification_status === "approved"];
  const percent = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  document.querySelector("#profile-progress").textContent = `${percent}%`;
  document.querySelector("#profile-progress-bar").style.width = `${percent}%`;
  const recommendations = [];
  if (!profile?.profile_image) recommendations.push("Add profile picture");
  if (!worker.bio) recommendations.push("Add a professional bio");
  if (!data.services.length) recommendations.push("Add services");
  if (!data.areas.length) recommendations.push("Add working area");
  if (worker.availability_status === "offline") recommendations.push("Set availability");
  if (worker.verification_status !== "approved") recommendations.push("Complete verification");
  document.querySelector("#profile-recommendations").innerHTML = recommendations.length ? recommendations.map((text) => `<div>${text}</div>`).join("") : "<div>Profile is complete.</div>";
}
