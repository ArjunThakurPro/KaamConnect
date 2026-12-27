import { requireRole } from "../auth/auth-guard.js";
import { getOwnProfile } from "../services/user-service.js";
import { renderCustomerSidebar } from "../components/customer-sidebar.js";
import { renderCustomerNavbar } from "../components/customer-navbar.js";
import { handleLogout } from "../auth/logout.js";

const auth = await requireRole(["customer"]);
if (auth) initialize(auth);

async function initialize(auth) {
  const profile = await getOwnProfile(auth.user.id).catch(() => null);
  renderCustomerSidebar("bookings");
  renderCustomerNavbar(profile?.full_name || "Customer");
  document.querySelector("#customer-logout")?.addEventListener("click", handleLogout);

  const details = JSON.parse(sessionStorage.getItem("kaamBookingSuccess") || "null");
  const host = document.querySelector("#booking-success-details");
  if (!details) {
    host.innerHTML = "<dt>Status</dt><dd>Booking details are no longer available</dd>";
    return;
  }
  host.innerHTML = `
    <dt>Booking number</dt><dd>${escapeText(details.bookingNumber)}</dd>
    <dt>Worker</dt><dd>${escapeText(details.workerName)}</dd>
    <dt>Service</dt><dd>${escapeText(details.serviceName)}</dd>
    <dt>Date</dt><dd>${escapeText(details.date)}</dd>
    <dt>Time</dt><dd>${escapeText(details.time)}</dd>
    <dt>Service price</dt><dd>₹${Number(details.estimatedPrice || 0).toLocaleString("en-IN")}</dd>
    <dt>Status</dt><dd>Pending</dd>`;
  sessionStorage.removeItem("kaamBookingSuccess");
}

function escapeText(value) {
  return String(value || "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}
