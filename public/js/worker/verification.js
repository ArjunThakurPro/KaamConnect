import { requireRole } from "../auth/auth-guard.js";
import { handleLogout } from "../auth/logout.js";
import { getOwnProfile } from "../services/user-service.js";
import { getNotifications } from "../services/notification-service.js";
import { getOwnWorkerProfile } from "../services/worker-service.js";
import { requireSupabase } from "../auth/session.js";
import { renderWorkerSidebar } from "../components/worker-sidebar.js";
import { renderWorkerNavbar } from "../components/worker-navbar.js";

const auth = await requireRole(["worker"]);
if (auth) initialize(auth);
async function initialize(auth) {
  renderWorkerSidebar("verification");
  const [profile, worker, notifications] = await Promise.all([getOwnProfile(auth.user.id).catch(() => null), getOwnWorkerProfile(auth.user.id).catch(() => null), getNotifications(auth.user.id).catch(() => [])]);
  if (!worker) { window.location.replace("profile.html"); return; }
  renderWorkerNavbar(profile?.full_name || worker.display_name, worker, notifications.filter((item) => !item.is_read).length);
  document.querySelector("#worker-logout")?.addEventListener("click", handleLogout);
  const { data: records } = await requireSupabase().from("worker_verifications").select("verification_status,rejection_reason,created_at").eq("worker_id", worker.id).order("created_at", { ascending: false }).limit(1);
  const record = records?.[0];
  const status = record?.verification_status || worker.verification_status;
  document.querySelector("#verification-status").innerHTML = `<h2>Status: ${escapeText(status)}</h2>${record?.rejection_reason ? `<p><strong>Rejection reason:</strong> ${escapeText(record.rejection_reason)}</p>` : ""}`;
  const steps = ["Complete personal details", "Complete professional details", "Submit verification", "Admin review", "Approval"];
  const activeIndex = status === "approved" ? 5 : status === "rejected" ? 3 : status === "submitted" ? 3 : status === "pending" ? 1 : 0;
  document.querySelector("#verification-progress").innerHTML = steps.map((step, index) => `<span class="${index < activeIndex ? "active" : ""}">${index + 1}. ${step}</span>`).join("");
}
function escapeText(value) { return String(value || "").replace(/[&<>"']/g, (char) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[char])); }
