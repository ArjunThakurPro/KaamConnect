import { requireRole } from "../auth/auth-guard.js";
import { handleLogout } from "../auth/logout.js";
import { getOwnProfile } from "../services/user-service.js";
import { getNotifications } from "../services/notification-service.js";
import { getOwnWorkerProfile } from "../services/worker-service.js";
import { listPortfolio, uploadPortfolioImage, deletePortfolioImage, getPortfolioPublicUrl } from "../services/portfolio-service.js";
import { renderWorkerSidebar } from "../components/worker-sidebar.js";
import { renderWorkerNavbar } from "../components/worker-navbar.js";
import { showToast } from "../components/toast.js";
import { translateText } from "../utils/i18n.js?v=2";
const auth = await requireRole(["worker"]); if (auth) initialize(auth);
async function initialize(auth) {
  renderWorkerSidebar("portfolio");
  const [profile, worker, notifications] = await Promise.all([getOwnProfile(auth.user.id).catch(() => null), getOwnWorkerProfile(auth.user.id).catch(() => null), getNotifications(auth.user.id).catch(() => [])]);
  if (!worker) { window.location.replace("profile.html"); return; }
  renderWorkerNavbar(profile?.full_name || worker.display_name, worker, notifications.filter((item) => !item.is_read).length);
  document.querySelector("#worker-logout")?.addEventListener("click", handleLogout);
  await loadPortfolio(auth.user.id);
  document.querySelector("#portfolio-input").addEventListener("change", async (event) => {
    const file = event.target.files[0]; if (!file) return;
    document.querySelector("#portfolio-progress").hidden = false;
    try { await uploadPortfolioImage(auth.user.id, file); showToast("Portfolio image uploaded"); await loadPortfolio(auth.user.id); }
    catch (error) { showToast(error.message || "Upload failed", "error"); }
    finally { document.querySelector("#portfolio-progress").hidden = true; event.target.value = ""; }
  });
}
async function loadPortfolio(userId) {
  const host = document.querySelector("#portfolio-grid");
  const files = await listPortfolio(userId).catch(() => []);
  if (!files.length) { host.innerHTML = '<div class="worker-empty">No portfolio images uploaded yet.</div>'; return; }
  host.innerHTML = files.filter((file) => !file.name.endsWith(".emptyFolderPlaceholder")).map((file) => {
    const path = `${userId}/${file.name}`;
    return `<article class="portfolio-card" data-path="${path}"><img src="${getPortfolioPublicUrl(path)}" alt="Portfolio work"><button type="button" aria-label="Delete image" data-delete>×</button></article>`;
  }).join("");
  host.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", async () => {
    if (!confirm(translateText("Delete this portfolio image?"))) return;
    try { await deletePortfolioImage(button.closest("[data-path]").dataset.path); showToast("Image deleted"); await loadPortfolio(userId); } catch (error) { showToast(error.message || "Could not delete image", "error"); }
  }));
}
