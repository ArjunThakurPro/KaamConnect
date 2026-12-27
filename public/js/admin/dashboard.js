import { requireRole } from "../auth/auth-guard.js";
import { handleLogout } from "../auth/logout.js";
import { renderAdminShell } from "../components/admin-sidebar.js";
import { fetchAdminRows, safeCount } from "../services/admin-service.js";

const auth = await requireRole(["admin"]);
if (!auth) throw new Error("Unauthorized");
renderAdminShell("dashboard");
document.querySelector("#admin-sidebar-logout")?.addEventListener("click", (event) => {
  event.preventDefault();
  handleLogout();
});

const host = document.querySelector("#admin-dashboard");
host.innerHTML = `
  <div class="admin-heading"><div><h1>Business overview</h1><p>Real-time platform data</p></div><span id="admin-refresh-time"></span></div>
  <div class="stats-grid" id="admin-stats">${Array.from({length:10}, () => '<div class="admin-skeleton"></div>').join("")}</div>
  <div class="dashboard-grid">
    <article class="admin-card"><h2>Recent registrations</h2><div id="recent-users"></div></article>
    <article class="admin-card"><h2>Recent bookings</h2><div id="recent-bookings"></div></article>
    <article class="admin-card"><h2>Pending verification</h2><div id="pending-verifications"></div></article>
    <article class="admin-card"><h2>Recent complaints</h2><div id="recent-complaints"></div></article>
  </div>`;

async function loadDashboard() {
  try {
    const [customers, workers, approved, pending, bookings, active, completed, cancelled, reviews, complaints] =
      await Promise.all([
        safeCount("user_roles",{role:"customer"}), safeCount("user_roles",{role:"worker"}), safeCount("worker_profiles",{verification_status:"approved"}),
        safeCount("worker_profiles",{verification_status:"pending"}), safeCount("bookings"),
        safeCount("bookings",{booking_status:"in_progress"}), safeCount("bookings",{booking_status:"completed"}),
        safeCount("bookings",{booking_status:"cancelled"}),
        safeCount("reviews"),
        fetchAdminRows("complaints",{select:"id",eq:{status:"open"}})
      ]);
    const stats = [
      ["Total customers",customers],["Total workers",workers],["Approved workers",approved],["Pending verification",pending],
      ["Total bookings",bookings],["Active bookings",active],["Completed bookings",completed],["Cancelled bookings",cancelled],
      ["Total reviews",reviews],["Open complaints",complaints.count]
    ];
    document.querySelector("#admin-stats").innerHTML = stats.map(([label,value]) =>
      `<article class="stat-card"><div class="stat-card-label">${label}</div><div class="stat-card-value">${value}</div></article>`).join("");

    const [users, recentBookings, verifications, recentComplaints] = await Promise.all([
      fetchAdminRows("profiles",{select:"id,full_name,phone,city,created_at",order:{column:"created_at",ascending:false},limit:5}),
      fetchAdminRows("bookings",{select:"id,booking_number,booking_status,scheduled_start,created_at",order:{column:"created_at",ascending:false},limit:5}),
      fetchAdminRows("worker_profiles",{select:"id,display_name,experience_years,verification_status,created_at",eq:{verification_status:"pending"},order:{column:"created_at",ascending:false},limit:5}),
      fetchAdminRows("complaints",{select:"id,subject,status,created_at",order:{column:"created_at",ascending:false},limit:5})
    ]);
    renderSimpleTable("#recent-users", ["Name","City","Registered"], users.data.map(row => [row.full_name || "Unnamed",row.city || "—",formatDate(row.created_at)]));
    renderSimpleTable("#recent-bookings", ["Booking","Status","Date"], recentBookings.data.map(row => [row.booking_number,row.booking_status,formatDate(row.created_at)]));
    renderSimpleTable("#pending-verifications", ["Worker","Experience","Status"], verifications.data.map(row => [row.display_name,`${row.experience_years || 0} yrs`,row.verification_status]));
    renderSimpleTable("#recent-complaints", ["Subject","Status","Date"], recentComplaints.data.map(row => [row.subject,row.status,formatDate(row.created_at)]));
    document.querySelector("#admin-refresh-time").textContent = `Updated ${new Date().toLocaleTimeString("en-IN")}`;
  } catch (error) {
    host.querySelector("#admin-stats").innerHTML = `<div class="admin-empty full">Dashboard data could not be loaded: ${escapeText(error.message)}</div>`;
  }
}

function renderSimpleTable(selector, headers, rows) {
  const host = document.querySelector(selector);
  if (!rows.length) { host.innerHTML = '<div class="admin-empty">No data available</div>'; return; }
  host.innerHTML = `<div class="admin-table-wrap"><table class="admin-table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map((cell,i)=>`<td>${i===1&&/^(approved|pending|rejected|submitted|open|investigating|resolved|closed|completed|cancelled|in_progress)$/.test(String(cell))?`<span class="status-badge ${String(cell).replace(/ /g,"-")}">${escapeText(cell)}</span>`:escapeText(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function formatDate(value) { return value ? new Date(value).toLocaleDateString("en-IN") : "—"; }
function escapeText(value) { return String(value || "").replace(/[&<>"']/g, char => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[char])); }

await loadDashboard();
