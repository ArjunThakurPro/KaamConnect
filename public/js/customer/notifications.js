import { requireRole } from "../auth/auth-guard.js";
import { getOwnProfile } from "../services/user-service.js";
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead
} from "../services/notification-service.js";
import { renderCustomerSidebar } from "../components/customer-sidebar.js";
import { renderCustomerNavbar } from "../components/customer-navbar.js";
import { handleLogout } from "../auth/logout.js";
import { showToast } from "../components/toast.js";

const auth = await requireRole(["customer"]);
if (auth) initialize(auth);

let notifications = [];
let filter = "all";
const host = document.querySelector("#notification-list");
const markAllButton = document.querySelector("#mark-all-read");

async function initialize(currentAuth) {
  const profile = await getOwnProfile(currentAuth.user.id).catch(() => null);
  renderCustomerSidebar("notifications");
  renderCustomerNavbar(profile?.full_name || "Customer");
  document.querySelector("#customer-logout")?.addEventListener("click", handleLogout);
  document.querySelectorAll("[data-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-filter]").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      filter = button.dataset.filter;
      render();
    });
  });
  host.addEventListener("click", handleNotificationAction);
  markAllButton.addEventListener("click", () => markAllRead(currentAuth));
  await load(currentAuth);
}

async function load(currentAuth) {
  try {
    notifications = await getNotifications(currentAuth.user.id);
    render();
  } catch (_) {
    host.innerHTML = `
      <div class="dashboard-empty" role="alert">
        Notifications could not be loaded.
        <button type="button" class="btn" data-retry-notifications>Try again</button>
      </div>`;
  }
}

function render() {
  const filtered = notifications.filter((item) =>
    filter === "all" ||
    (filter === "unread" && !item.is_read) ||
    (filter === "read" && item.is_read)
  );
  if (!filtered.length) {
    host.innerHTML = '<div class="dashboard-empty">No notifications found.</div>';
    return;
  }
  host.innerHTML = filtered.map((item) => `
    <article class="notification-card ${item.is_read ? "read" : ""}" data-id="${escapeText(item.id)}">
      <div>
        <strong>${escapeText(item.title)}</strong>
        <p>${escapeText(item.message)}</p>
        <time>${new Date(item.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</time>
      </div>
      <button type="button" class="btn" data-mark-read ${item.is_read ? "disabled" : ""}>
        ${item.is_read ? "Read" : "Mark read"}
      </button>
    </article>`).join("");
}

async function handleNotificationAction(event) {
  if (event.target.closest("[data-retry-notifications]")) {
    return load(auth);
  }
  const button = event.target.closest("[data-mark-read]");
  if (!button) return;
  const card = button.closest("[data-id]");
  const item = notifications.find((notification) => notification.id === card.dataset.id);
  if (!item || item.is_read) return;
  button.disabled = true;
  try {
    await markNotificationRead(item.id);
    item.is_read = true;
    render();
  } catch {
    button.disabled = false;
    showToast("Could not update this notification. Check your connection and try again.", "error");
  }
}

async function markAllRead(currentAuth) {
  markAllButton.disabled = true;
  try {
    await markAllNotificationsRead(currentAuth.user.id);
    showToast("All notifications marked as read");
    await load(currentAuth);
  } catch {
    showToast("Could not update notifications. Check your connection and try again.", "error");
  } finally {
    markAllButton.disabled = false;
  }
}

function escapeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}
