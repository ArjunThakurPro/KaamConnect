import { requireRole } from "../auth/auth-guard.js";
import { handleLogout } from "../auth/logout.js";
import { getOwnProfile } from "../services/user-service.js";
import { getNotifications, markNotificationRead, markAllNotificationsRead } from "../services/notification-service.js";
import { getOwnWorkerProfile } from "../services/worker-service.js";
import { renderWorkerSidebar } from "../components/worker-sidebar.js";
import { renderWorkerNavbar } from "../components/worker-navbar.js";
import { showToast } from "../components/toast.js";
const auth = await requireRole(["worker"]); if (auth) initialize(auth);
async function initialize(auth) {
  renderWorkerSidebar("notifications");
  const [profile, worker, notifications] = await Promise.all([getOwnProfile(auth.user.id).catch(() => null), getOwnWorkerProfile(auth.user.id).catch(() => null), getNotifications(auth.user.id).catch(() => [])]);
  if (!worker) { window.location.replace("profile.html"); return; }
  renderWorkerNavbar(profile?.full_name || worker.display_name, worker, notifications.filter((item) => !item.is_read).length);
  document.querySelector("#worker-logout")?.addEventListener("click", handleLogout);
  await loadNotifications(auth.user.id);
  document.querySelector("#mark-all-read").addEventListener("click", async () => {
    try { await markAllNotificationsRead(auth.user.id); showToast("All notifications marked as read"); await loadNotifications(auth.user.id); } catch (error) { showToast(error.message, "error"); }
  });
}
async function loadNotifications(userId) {
  const host = document.querySelector("#notification-list");
  const rows = await getNotifications(userId).catch(() => []);
  if (!rows.length) { host.innerHTML = '<div class="worker-empty">No notifications yet.</div>'; return; }
  host.innerHTML = rows.map((item) => `<article class="worker-list-item ${item.is_read ? "" : "unread"}" data-id="${item.id}"><div><strong>${escapeText(item.title)}</strong><p>${escapeText(item.message)}</p><time>${new Date(item.created_at).toLocaleString("en-IN")}</time></div><button type="button" class="btn" ${item.is_read ? "disabled" : ""}>${item.is_read ? "Read" : "Mark read"}</button></article>`).join("");
  host.querySelectorAll("button:not(:disabled)").forEach((button) => button.addEventListener("click", async () => {
    try { await markNotificationRead(button.closest("[data-id]").dataset.id); showToast("Notification marked as read"); await loadNotifications(userId); } catch (error) { showToast(error.message, "error"); }
  }));
}
function escapeText(value) { return String(value || "").replace(/[&<>"']/g, (char) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[char])); }
