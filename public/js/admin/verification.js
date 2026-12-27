import { requireRole } from "../auth/auth-guard.js";
import { handleLogout } from "../auth/logout.js";
import { renderAdminShell } from "../components/admin-sidebar.js";
import { fetchAdminRows, decideWorkerVerification } from "../services/admin-service.js";
import { confirmAction } from "../components/confirmation-modal.js";
import { translateText } from "../utils/i18n.js?v=2";

const auth = await requireRole(["admin"]);
if (!auth) throw new Error("Unauthorized");
renderAdminShell("verification");
document.querySelector("#admin-sidebar-logout")?.addEventListener("click", event => { event.preventDefault(); handleLogout(); });

const host = document.querySelector("#admin-verification");
host.innerHTML = `
  <div class="admin-heading"><div><h1>Worker verification</h1><p>Review and approve worker eligibility</p></div></div>
  <div class="admin-tabs" role="tablist">
    ${["pending","submitted","approved","rejected"].map(status => `<button class="admin-tab ${status==="pending"?"active":""}" data-status="${status}" type="button">${status[0].toUpperCase()+status.slice(1)}</button>`).join("")}
  </div>
  <div class="admin-card"><div class="admin-toolbar"><div class="admin-filter"><input id="verification-search" type="search" placeholder="Search workers"></div></div><div id="verification-list"><div class="admin-empty">Loading...</div></div></div>`;

let activeStatus = "pending";
async function loadWorkers() {
  const search = document.querySelector("#verification-search").value.trim().toLowerCase();
  try {
    const { data } = await fetchAdminRows("worker_profiles", {
      select:"id,user_id,display_name,bio,experience_years,hourly_rate,visiting_charge,service_radius_km,verification_status,created_at",
      eq:{verification_status:activeStatus}, order:{column:"created_at",ascending:false},limit:100
    });
    const [profiles, services, areas, verifications] = await Promise.all([
      data,
      fetchAdminRows("worker_services",{select:"id,worker_id,price,description,service_categories(name)",limit:1000}),
      fetchAdminRows("worker_service_areas",{select:"worker_id,city,locality,pincode",limit:1000}),
      fetchAdminRows("worker_verifications",{select:"id,worker_id,document_type,private_storage_path,verification_status,rejection_reason,reviewed_at,created_at",limit:1000})
    ]);
    const filtered = profiles.filter(row => row.display_name?.toLowerCase().includes(search));
    if (!filtered.length) {
      document.querySelector("#verification-list").innerHTML = '<div class="admin-empty">No verification requests in this status.</div>';
      return;
    }
    document.querySelector("#verification-list").innerHTML = `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Worker</th><th>Experience</th><th>Services</th><th>Area</th><th>Submitted</th><th>Status</th><th>Action</th></tr></thead><tbody>${filtered.map(worker => {
      const workerServices = services.data.filter(row => row.worker_id===worker.id);
      const workerAreas = areas.data.filter(row => row.worker_id===worker.id);
      const latestVerification = verifications.data.filter(row => row.worker_id===worker.id).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at))[0];
      return `<tr>
        <td><strong>${escapeText(worker.display_name)}</strong><br><small>${escapeText(worker.bio || "No profile bio")}</small></td>
        <td>${worker.experience_years || 0} yrs</td>
        <td>${workerServices.length ? workerServices.map(row=>`${escapeText(row.service_categories?.name || "Service")} — ₹${Number(row.price||0).toLocaleString("en-IN")}`).join("<br>") : "None"}</td>
        <td>${workerAreas.length ? workerAreas.map(row=>[row.city,row.locality,row.pincode].filter(Boolean).join(", ")).join("<br>") : "None"}</td>
        <td>${formatDate(latestVerification?.created_at || worker.created_at)}</td>
        <td><span class="status-badge ${worker.verification_status}">${worker.verification_status}</span></td>
        <td>${worker.verification_status !== "approved" ? `<button class="admin-button success" data-action="approve" data-id="${worker.id}" type="button">Approve</button> <button class="admin-button danger" data-action="reject" data-id="${worker.id}" type="button">Reject</button>` : "Approved"}</td>
      </tr>`;
    }).join("")}</tbody></table></div>`;
  } catch (error) {
    document.querySelector("#verification-list").innerHTML = `<div class="admin-empty">Could not load verification requests: ${escapeText(error.message)}</div>`;
  }
}

host.addEventListener("click", async event => {
  const tab = event.target.closest("[data-status]");
  if (tab) {
    activeStatus = tab.dataset.status;
    host.querySelectorAll(".admin-tab").forEach(button=>button.classList.toggle("active",button===tab));
    await loadWorkers();
    return;
  }
  const action = event.target.closest("[data-action]");
  if (!action) return;
  const workerId = action.dataset.id;
  if (action.dataset.action === "approve") {
    const confirmed = await confirmAction({title:"Approve worker?",message:"This makes the worker eligible for public discovery.",confirmLabel:"Approve worker",danger:false});
    if (!confirmed) return;
    try {
      await decideWorkerVerification(workerId,"approved","");
      await loadWorkers();
    } catch (error) { alert(error.message); }
  } else {
    const reason = window.prompt(translateText("Enter a rejection reason:"));
    if (!reason?.trim()) return;
    const confirmed = await confirmAction({title:"Reject worker?",message:"The rejection reason will be stored and the worker will be notified.",confirmLabel:"Reject worker",danger:true});
    if (!confirmed) return;
    try {
      await decideWorkerVerification(workerId,"rejected",reason.trim());
      await loadWorkers();
    } catch (error) { alert(error.message); }
  }
});
document.querySelector("#verification-search")?.addEventListener("input", loadWorkers);
function formatDate(value){return value?new Date(value).toLocaleDateString("en-IN"):"—";}
function escapeText(value){return String(value||"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));}
await loadWorkers();
