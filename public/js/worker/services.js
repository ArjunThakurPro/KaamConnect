import { requireRole } from "../auth/auth-guard.js";
import { handleLogout } from "../auth/logout.js";
import { getOwnProfile } from "../services/user-service.js";
import { getNotifications } from "../services/notification-service.js";
import { getOwnWorkerProfile } from "../services/worker-service.js";
import { requireSupabase } from "../auth/session.js";
import { renderWorkerSidebar } from "../components/worker-sidebar.js";
import { renderWorkerNavbar } from "../components/worker-navbar.js";
import { showToast } from "../components/toast.js";
import { isValidNonNegativeNumber, validationMessage } from "../utils/validation.js";
import { translateText } from "../utils/i18n.js?v=2";
const auth = await requireRole(["worker"]); if (auth) initialize(auth);
async function initialize(auth) {
  renderWorkerSidebar("services");
  const [profile, worker, notifications] = await Promise.all([getOwnProfile(auth.user.id).catch(() => null), getOwnWorkerProfile(auth.user.id).catch(() => null), getNotifications(auth.user.id).catch(() => [])]);
  if (!worker) { window.location.replace("profile.html"); return; }
  renderWorkerNavbar(profile?.full_name || worker.display_name, worker, notifications.filter((item) => !item.is_read).length);
  document.querySelector("#worker-logout")?.addEventListener("click", handleLogout);
  await loadCategories();
  await loadServices(worker);
  document.querySelector("#service-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const price = Number(document.querySelector("#service-price").value);
    if (!isValidNonNegativeNumber(document.querySelector("#service-price").value)) { showToast(validationMessage("invalidPrice"), "error"); return; }
    const payload = { worker_id: worker.id, category_id: document.querySelector("#service-category").value, price, description: document.querySelector("#service-description").value.trim() };
    const { error } = await requireSupabase().from("worker_services").upsert(payload, { onConflict: "worker_id,category_id" });
    if (error) showToast(error.message, "error"); else { showToast("Service saved"); await loadServices(worker); }
  });
}
async function loadCategories() {
  const { data } = await requireSupabase().from("service_categories").select("id,name").eq("is_active", true).order("name");
  document.querySelector("#service-category").innerHTML = (data || []).map((item) => `<option value="${escapeText(item.id)}">${escapeText(item.name)}</option>`).join("");
}
async function loadServices(worker) {
  const host = document.querySelector("#service-list");
  const { data, error } = await requireSupabase().from("worker_services").select("id,price,description,category_id,service_categories(name)").eq("worker_id", worker.id).order("created_at");
  if (error) { host.innerHTML = '<div class="worker-empty">Could not load services.</div>'; return; }
  if (!data?.length) { host.innerHTML = '<div class="worker-empty">No services added yet.</div>'; return; }
  host.innerHTML = data.map((item) => `<article class="worker-list-item" data-id="${item.id}" data-category="${item.category_id}" data-price="${item.price}" data-description="${escapeText(item.description || "")}"><div><strong>${escapeText(item.service_categories?.name || "Service")}</strong><p>${escapeText(item.description || "")}</p></div><div><strong>₹${Number(item.price).toLocaleString("en-IN")}</strong> <button type="button" class="btn" data-remove>Remove</button></div></article>`).join("");
  host.querySelectorAll("[data-remove]").forEach((button) => button.addEventListener("click", async () => {
    const card = button.closest("[data-id]");
    if (!confirm(translateText("Remove this service? Historical bookings will remain unchanged."))) return;
    const { error } = await requireSupabase().from("worker_services").delete().eq("id", card.dataset.id);
    if (error) showToast(error.message || "Could not remove service", "error"); else { showToast("Service removed"); await loadServices(worker); }
  }));
}
function escapeText(value) { return String(value || "").replace(/[&<>"']/g, (char) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[char])); }
