import { requireRole } from "../auth/auth-guard.js";
import { getOwnProfile } from "../services/user-service.js";
import { cancelBooking, getCustomerBookings } from "../services/booking-service.js";
import { renderCustomerSidebar } from "../components/customer-sidebar.js";
import { renderCustomerNavbar } from "../components/customer-navbar.js";
import { handleLogout } from "../auth/logout.js";
import { openModal } from "../components/modal.js";
import { showToast } from "../components/toast.js";
import { getBookingPaymentStatus } from "../utils/booking-payment-status.js";
import { translateText } from "../utils/i18n.js?v=2";

const auth = await requireRole(["customer"]);
if (auth) initialize(auth);
let bookings = [];

async function initialize(auth) {
  const profile = await getOwnProfile(auth.user.id).catch(() => null);
  renderCustomerSidebar("bookings");
  renderCustomerNavbar(profile?.full_name || "Customer");
  document.querySelector("#customer-logout")?.addEventListener("click", handleLogout);
  document.querySelector("#booking-list").addEventListener("click", handleAction);
  const tabs = ["all", "pending", "accepted", "in_progress", "completed", "cancelled", "rejected"];
  const host = document.querySelector("#booking-tabs");
  host.innerHTML = tabs.map((tab) =>
    `<button type="button" data-status="${tab}" class="${tab === "all" ? "active" : ""}">${tab === "all" ? "All" : tab.replace("_", " ").replace(/(^|\s)\w/g, (match) => match.toUpperCase())}</button>`
  ).join("");
  host.querySelectorAll("button").forEach((button) => button.addEventListener("click", () => {
    host.querySelectorAll("button").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    render(button.dataset.status);
  }));
  await refreshBookings();
}

async function refreshBookings() {
  try {
    bookings = await getCustomerBookings(auth.user.id);
    render(document.querySelector("#booking-tabs .active")?.dataset.status || "all");
  } catch (error) {
    showToast(error.message || "Could not load bookings", "error");
    document.querySelector("#booking-list").innerHTML =
      `<div class="dashboard-empty">Bookings could not be loaded. ${escapeText(error.message)}</div>`;
  }
}

function render(status) {
  const filtered = status === "all" ? bookings : bookings.filter((booking) => booking.booking_status === status);
  const host = document.querySelector("#booking-list");
  if (!filtered.length) {
    host.innerHTML = '<div class="dashboard-empty">No bookings found in this category.</div>';
    return;
  }
  host.innerHTML = filtered.map((booking) => {
    const paymentStatus = getBookingPaymentStatus(booking.payment_received);
    const paymentBadge = paymentStatus
      ? `<span class="booking-payment-status ${paymentStatus.className}">${paymentStatus.label}</span>`
      : "";
    const serviceCategory = booking.worker_services?.service_categories?.name;
    const serviceText = serviceCategory || booking.worker_services?.description || "Service";
    return `<article class="booking-card"><div><span class="booking-number" data-i18n-preserve>${escapeText(booking.booking_number)}</span><h3 data-i18n-preserve>${escapeText(booking.worker_profiles?.display_name || "Worker")}</h3><p ${serviceCategory ? "" : "data-i18n-preserve"}>${escapeText(serviceText)}</p></div><div><span class="status-badge ${escapeText(booking.booking_status)}">${escapeText(booking.booking_status.replace("_", " "))}</span>${paymentBadge}<time>${new Date(booking.scheduled_start).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</time></div><div><strong>${formatMoney(booking.final_price ?? booking.estimated_price ?? booking.worker_services?.price ?? 0)}</strong><button type="button" class="btn" data-booking-id="${escapeText(booking.id)}">View Details</button>${["pending", "accepted"].includes(booking.booking_status) ? `<button type="button" class="btn btn-danger" data-cancel-id="${escapeText(booking.id)}">Cancel</button>` : ""}${booking.booking_status === "completed" ? `<a class="btn" href="reviews.html">Review worker</a>` : ""}</div></article>`;
  }).join("");
}

async function handleAction(event) {
  const cancel = event.target.closest("[data-cancel-id]");
  const detail = event.target.closest("[data-booking-id]");
  if (cancel) return cancelBookingAction(cancel.dataset.cancelId);
  if (detail) showDetails(bookings.find((item) => item.id === detail.dataset.bookingId));
}

async function cancelBookingAction(bookingId) {
  if (!window.confirm(translateText("Cancel this booking?"))) return;
  const reason = window.prompt(translateText("Reason for cancellation (optional)"))?.trim() || null;
  try {
    await cancelBooking(bookingId, reason);
    showToast("Booking cancelled");
    await refreshBookings();
  } catch (error) {
    showToast(error.message || "Could not cancel booking", "error");
  }
}

function showDetails(booking) {
  if (!booking) return;
  const address = booking.addresses
    ? `${booking.addresses.address_line}, ${booking.addresses.city}, ${booking.addresses.state} ${booking.addresses.pincode}`
    : "Not available";
  const paymentStatus = getBookingPaymentStatus(booking.payment_received);
  const paymentDetails = paymentStatus
    ? `<dt>Payment status</dt><dd><span class="booking-payment-status ${paymentStatus.className}">${paymentStatus.label}</span></dd>`
    : "";
  const body = document.createElement("div");
  body.innerHTML = `<dl class="booking-details"><dt>Booking number</dt><dd data-i18n-preserve>${escapeText(booking.booking_number)}</dd><dt>Worker</dt><dd data-i18n-preserve>${escapeText(booking.worker_profiles?.display_name || "Worker")}</dd><dt>Scheduled</dt><dd>${new Date(booking.scheduled_start).toLocaleString("en-IN", { dateStyle: "long", timeStyle: "short" })}</dd><dt>Service price</dt><dd>${formatMoney(booking.worker_services?.price ?? booking.estimated_price)}</dd><dt>Status</dt><dd>${escapeText(booking.booking_status)}</dd>${paymentDetails}<dt>Address</dt><dd data-i18n-preserve>${escapeText(address)}</dd><dt>Problem</dt><dd data-i18n-preserve>${escapeText(booking.problem_description || "Not provided")}</dd></dl>`;
  openModal("Booking details", body);
}

function formatMoney(value) { return `₹${Number(value || 0).toLocaleString("en-IN")}`; }
function escapeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}
