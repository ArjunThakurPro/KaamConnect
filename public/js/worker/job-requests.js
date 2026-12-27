import { requireRole } from "../auth/auth-guard.js";
import { handleLogout } from "../auth/logout.js";
import { getOwnProfile } from "../services/user-service.js";
import { getNotifications } from "../services/notification-service.js";
import { getOwnWorkerProfile } from "../services/worker-service.js";
import { requireSupabase } from "../auth/session.js";
import { renderWorkerSidebar } from "../components/worker-sidebar.js";
import { renderWorkerNavbar } from "../components/worker-navbar.js";
import { showToast } from "../components/toast.js";
import { translateText } from "../utils/i18n.js?v=2";

const auth = await requireRole(["worker"]);
if (auth) initialize(auth);

async function initialize(auth) {
  renderWorkerSidebar("requests");
  const [profile, worker, notifications] = await Promise.all([getOwnProfile(auth.user.id).catch(() => null), getOwnWorkerProfile(auth.user.id).catch(() => null), getNotifications(auth.user.id).catch(() => [])]);
  if (!worker) { window.location.replace("profile.html"); return; }
  renderWorkerNavbar(profile?.full_name || worker.display_name, worker, notifications.filter((item) => !item.is_read).length);
  document.querySelector("#worker-logout")?.addEventListener("click", handleLogout);
  await loadRequests(worker.id);
}

async function loadRequests(workerId) {
  const host = document.querySelector("#job-request-list");
  const client = requireSupabase();
  const { data, error } = await client.from("bookings").select("id,booking_number,problem_description,scheduled_start,scheduled_end,estimated_price,booking_status,worker_services(price,description,service_categories(name)),addresses(address_line,landmark,city,state,pincode)").eq("worker_id", workerId).eq("booking_status", "pending").order("created_at", { ascending: false });
  if (error) { host.innerHTML = '<div class="worker-empty">Could not load job requests.</div>'; showToast(error.message, "error"); return; }
  if (!data?.length) { host.innerHTML = '<div class="worker-empty"><strong>No new job requests</strong><p>New assigned requests will appear here.</p></div>'; return; }
  host.innerHTML = data.map((booking) => `<article class="job-card" data-id="${booking.id}"><div class="job-card-header"><div><span class="booking-number">${escapeText(booking.booking_number)}</span><h2>${escapeText(booking.worker_services?.service_categories?.name || "Service")}</h2></div><span class="status-badge pending">Pending</span></div><p>${escapeText(booking.problem_description || "No problem description")}</p><p><strong>Date:</strong> ${booking.scheduled_start ? new Date(booking.scheduled_start).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Not set"} · <strong>Address:</strong> ${escapeText([booking.addresses?.address_line, booking.addresses?.locality, booking.addresses?.city, booking.addresses?.pincode].filter(Boolean).join(", "))}</p><p><strong>Estimated price:</strong> ₹${Number(booking.estimated_price || 0).toLocaleString("en-IN")}</p><div class="job-card-actions"><button type="button" class="btn" data-action="details">View details</button><button type="button" class="btn" data-action="reject">Reject</button><button type="button" class="btn btn-primary" data-action="accept">Accept</button></div></article>`).join("");
  host.querySelectorAll("[data-action]").forEach((button) => button.addEventListener("click", () => handleAction(button.closest(".job-card"), button.dataset.action, workerId)));
}

async function handleAction(card, action, workerId) {
  if (action === "details") { showToast("Use My Jobs for full status history", "success"); return; }
  if (!confirm(translateText(action === "accept" ? "Accept this job request?" : "Reject this job request?"))) return;
  card.querySelectorAll("button").forEach((button) => { button.disabled = true; });
  try {
    const { error } = await requireSupabase().rpc("change_booking_status", { p_booking_id: card.dataset.id, p_new_status: action === "accept" ? "accepted" : "rejected", p_cancellation_reason: null });
    if (error) throw error;
    showToast(action === "accept" ? "Job accepted" : "Job rejected");
    await loadRequests(workerId);
  } catch (error) {
    card.querySelectorAll("button").forEach((button) => { button.disabled = false; });
    showToast(error.message || "Status update failed", "error");
  }
}
function escapeText(value) { return String(value || "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char])); }
