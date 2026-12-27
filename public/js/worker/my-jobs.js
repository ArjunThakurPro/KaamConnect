import { requireRole } from "../auth/auth-guard.js";
import { handleLogout } from "../auth/logout.js";
import { getOwnProfile } from "../services/user-service.js";
import { respondToWorkerPayment } from "../services/booking-service.js";
import { getNotifications } from "../services/notification-service.js";
import { getOwnWorkerProfile } from "../services/worker-service.js";
import { requireSupabase } from "../auth/session.js";
import { renderWorkerSidebar } from "../components/worker-sidebar.js";
import { renderWorkerNavbar } from "../components/worker-navbar.js";
import { openWorkerPaymentConfirmation } from "../components/worker-payment-confirmation.js";
import { getBookingPaymentStatus } from "../utils/booking-payment-status.js";
import { showToast } from "../components/toast.js";
import { translateText } from "../utils/i18n.js?v=2";

const auth = await requireRole(["worker"]);
let allBookings = [];
let worker;
let activeStatus = "upcoming";
let paymentPromptOpen = false;
let paymentRequestPending = false;
if (auth) initialize(auth);

async function initialize(auth) {
  renderWorkerSidebar("jobs");
  const [profile, foundWorker, notifications] = await Promise.all([
    getOwnProfile(auth.user.id).catch(() => null),
    getOwnWorkerProfile(auth.user.id).catch(() => null),
    getNotifications(auth.user.id).catch(() => [])
  ]);
  worker = foundWorker;
  if (!worker) { window.location.replace("profile.html"); return; }
  renderWorkerNavbar(profile?.full_name || worker.display_name, worker, notifications.filter((item) => !item.is_read).length);
  document.querySelector("#worker-logout")?.addEventListener("click", handleLogout);
  document.querySelectorAll("#job-tabs button").forEach((button) => button.addEventListener("click", () => {
    document.querySelectorAll("#job-tabs button").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    activeStatus = button.dataset.status;
    render(activeStatus);
  }));
  await loadJobs();
}

async function loadJobs() {
  const { data, error } = await requireSupabase()
    .from("bookings")
    .select("id,booking_number,problem_description,scheduled_start,scheduled_end,estimated_price,booking_status,payment_received,payment_confirmed_at,addresses(address_line,city,state,pincode),worker_services(price,description,service_categories(name)),booking_status_history(previous_status,new_status,created_at)")
    .eq("worker_id", worker.id)
    .order("scheduled_start", { ascending: false });
  if (error) { showToast(error.message, "error"); return; }
  allBookings = data || [];
  render(activeStatus);
}

function render(status) {
  let rows = allBookings;
  if (status === "upcoming") rows = rows.filter((item) => ["pending", "accepted"].includes(item.booking_status));
  else rows = rows.filter((item) => item.booking_status === status);
  const host = document.querySelector("#my-job-list");
  if (!rows.length) { host.innerHTML = '<div class="worker-empty">No jobs in this section.</div>'; return; }
  host.innerHTML = rows.map((item) => {
    const next = item.booking_status === "accepted" ? "in_progress" :
      item.booking_status === "in_progress" ? "completed" : null;
    const paymentStatus = item.booking_status === "completed"
      ? getBookingPaymentStatus(item.payment_received)
      : null;
    const paymentBadge = paymentStatus
      ? `<span class="booking-payment-status ${paymentStatus.className}">${paymentStatus.label}</span>`
      : "";
    const paymentAction = item.booking_status === "completed" && item.payment_received !== true
      ? `<button type="button" class="btn" data-payment-confirm="${escapeText(item.id)}">${item.payment_received === false ? "Confirm payment received" : "Record payment status"}</button>`
      : "";
    return `<article class="job-card" data-id="${escapeText(item.id)}"><div class="job-card-header"><div><span class="booking-number">${escapeText(item.booking_number)}</span><h2>${escapeText(item.worker_services?.service_categories?.name || "Service")}</h2></div><span class="status-badge ${escapeText(item.booking_status)}">${escapeText(item.booking_status.replace("_", " "))}</span></div><p>${escapeText(item.problem_description || "No problem description")}</p><p><strong>Scheduled:</strong> ${item.scheduled_start ? new Date(item.scheduled_start).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Not set"}</p><p><strong>Address:</strong> ${escapeText([item.addresses?.address_line, item.addresses?.city, item.addresses?.state, item.addresses?.pincode].filter(Boolean).join(", "))}</p><p><strong>Service price:</strong> ₹${Number(item.estimated_price || item.worker_services?.price || 0).toLocaleString("en-IN")}</p>${paymentBadge}<div class="job-card-actions">${paymentAction}${next ? `<button type="button" class="btn btn-primary" data-next="${next}">${next === "in_progress" ? "Start work" : "Complete work"}</button>` : ""}</div></article>`;
  }).join("");

  host.querySelectorAll("[data-next]").forEach((button) =>
    button.addEventListener("click", () => updateStatus(button.closest(".job-card"), button.dataset.next))
  );
  host.querySelectorAll("[data-payment-confirm]").forEach((button) =>
    button.addEventListener("click", () => promptForPayment(button.dataset.paymentConfirm))
  );
  if (status === "completed") promptForNextPendingPayment();
}

async function updateStatus(card, status) {
  if (status === "completed" && !confirm(translateText("Confirm that this work is completed?"))) return;
  if (status === "in_progress" && !confirm(translateText("Start work for this booking?"))) return;
  card.querySelectorAll("button").forEach((button) => { button.disabled = true; });
  try {
    const { error } = await requireSupabase().rpc("change_booking_status", {
      p_booking_id: card.dataset.id,
      p_new_status: status,
      p_cancellation_reason: null
    });
    if (error) throw error;
    showToast(status === "completed" ? "Work marked complete" : "Work started");
    if (status === "completed") {
      activeStatus = "completed";
      document.querySelectorAll("#job-tabs button").forEach((button) =>
        button.classList.toggle("active", button.dataset.status === activeStatus)
      );
    }
    await loadJobs();
  } catch (error) {
    showToast(error.message || "Could not update job", "error");
    card.querySelectorAll("button").forEach((button) => { button.disabled = false; });
  }
}

function promptForPayment(bookingId) {
  if (paymentPromptOpen || paymentRequestPending) return;
  paymentPromptOpen = true;
  openWorkerPaymentConfirmation(async (received) => {
    paymentPromptOpen = false;
    paymentRequestPending = true;
    let paymentRecorded = false;
    try {
      await respondToWorkerPayment(bookingId, received);
      paymentRecorded = true;
      allBookings = allBookings.map((booking) =>
        booking.id === bookingId ? { ...booking, payment_received: received } : booking
      );
      showToast(received ? "Payment received status recorded" : "Payment marked pending");
      await loadJobs();
    } catch (error) {
      showToast(error.message || "Could not record payment status", "error");
      await loadJobs();
    } finally {
      paymentRequestPending = false;
      if (paymentRecorded) promptForNextPendingPayment();
    }
  });
}

function promptForNextPendingPayment() {
  if (activeStatus !== "completed" || paymentPromptOpen || paymentRequestPending) return;
  const booking = allBookings.find((item) =>
    item.booking_status === "completed" && item.payment_received === null
  );
  if (booking) promptForPayment(booking.id);
}

function escapeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}
