import { requireRole } from "../auth/auth-guard.js";
import { handleLogout } from "../auth/logout.js";
import { renderAdminShell } from "../components/admin-sidebar.js";
import { fetchAdminRows, safeCount } from "../services/admin-service.js";
import { requireSupabase } from "../auth/session.js";
import { confirmAction } from "../components/confirmation-modal.js";
import { translateText } from "../utils/i18n.js?v=2";

export async function initAdminCrud(page, title, subtitle) {
  const auth = await requireRole(["admin"]);
  if (!auth) throw new Error("Unauthorized");
  renderAdminShell(page);
  document.querySelector("#admin-sidebar-logout")?.addEventListener("click", event => { event.preventDefault(); handleLogout(); });
  const host = document.querySelector("#admin-page");
  host.innerHTML = `
    <div class="admin-heading"><div><h1>${title}</h1><p>${subtitle}</p></div></div>
    <div class="admin-card"><div class="admin-toolbar" id="admin-toolbar"></div><div id="admin-result"><div class="admin-empty">Loading...</div></div></div>`;

  const toolbar = host.querySelector("#admin-toolbar");
  const result = host.querySelector("#admin-result");

  async function run(action) {
    try {
      if (action === "users") return renderUsers(toolbar,result);
      if (action === "workers") return renderWorkers(toolbar,result);
      if (action === "bookings") return renderBookings(toolbar,result);
      if (action === "categories") return renderCategories(toolbar,result);
      if (action === "complaints") return renderComplaints(toolbar,result);
      if (action === "reviews") return renderReviews(toolbar,result);
      if (action === "notifications") return renderNotifications(toolbar,result);
      if (action === "analytics") return renderAnalytics(toolbar,result);
      if (action === "audit") return renderAudit(toolbar,result);
      if (action === "settings") return renderSettings(toolbar,result,auth.user.id);
      return;
    } catch (error) { result.innerHTML = `<div class="admin-empty">${escapeText(error.message)}</div>`; }
  }
  await run(page);
  return {toolbar,result};
}

async function renderUsers(toolbar,result) {
  await renderAccounts("customer",toolbar,result);
}

async function renderWorkers(toolbar,result) {
  await renderAccounts("worker",toolbar,result);
}

async function renderAccounts(role,toolbar,result) {
  const pageSize=25;
  let offset=0, total=0, request=0, debounce;
  toolbar.innerHTML=`<div class="admin-filter"><input id="account-search" type="search" placeholder="Search ${role==="customer"?"customers":"workers"} by name or city"></div>
    ${role==="worker"?`<div class="admin-filter"><select id="account-status-filter"><option value="">All verification statuses</option><option value="approved">Approved</option><option value="pending">Pending</option><option value="submitted">Submitted</option><option value="rejected">Rejected</option></select></div>`:""}`;
  const search=toolbar.querySelector("#account-search");
  const status=toolbar.querySelector("#account-status-filter");

  async function load() {
    const currentRequest=++request;
    result.innerHTML='<div class="admin-empty">Loading accounts...</div>';
    try {
      const {data,error}=await requireSupabase().rpc("kc_admin_accounts",{
        p_role:role,p_search:search.value.trim(),p_limit:pageSize,p_offset:offset
      });
      if(error) throw error;
      if(currentRequest!==request) return;
      const rows=data||[];
      if(rows.length) total=Number(rows[0].total_count)||0;
      else if(offset===0) total=0;
      else { offset=Math.max(0,offset-pageSize); return load(); }
      if(!rows.length) {
        result.innerHTML='<div class="admin-empty">No registered '+(role==="customer"?"customers":"workers")+' found.</div>';
        renderAccountPagination(toolbar,()=>offset,value=>{offset=value;load();},pageSize,total);
        return;
      }
      const {data:bookingCounts,error:bookingCountError}=await requireSupabase().rpc("kc_admin_account_booking_counts",{
        p_user_ids:rows.map(row=>row.user_id)
      });
      if(currentRequest!==request) return;
      const countByUser=new Map((bookingCounts||[]).map(item=>{
        const count=Number(item.booking_count);
        return [item.user_id,item.booking_count==null||!Number.isFinite(count)?null:count];
      }));
      const accounts=rows.map(row=>({...row,booking_count:bookingCountError?null:(countByUser.get(row.user_id)??null)}));
      const visibleRows=role==="worker"&&status?.value
        ?accounts.filter(row=>row.verification_status===status.value):accounts;
      const headings=role==="customer"
        ?["Customer","Email","City","Registered","Account status","Bookings","Actions"]
        :["Worker","Email","City","Verification","Registered","Bookings","Actions"];
      const countWarning=bookingCountError
        ?`<div class="admin-empty admin-error">Booking counts could not be loaded: ${escapeText(bookingCountError.message)}. Counts are shown as —.</div>`:"";
      result.innerHTML=countWarning+(visibleRows.length?table(headings,visibleRows.map(row=>role==="customer"
        ?[
          escapeText(row.display_name||"Unnamed customer"),escapeText(row.masked_email||"—"),escapeText(row.city||"—"),
          formatDate(row.registered_at),badge(row.account_status||"active"),row.booking_count==null?"—":String(row.booking_count),
          `<button class="admin-button secondary" type="button" data-account-view="${escapeAttribute(row.user_id)}">View details</button>
           <button class="admin-button ${row.account_status==="suspended"?"success":"danger"}" type="button" data-account-status="${escapeAttribute(row.user_id)}">${row.account_status==="suspended"?"Reactivate":"Suspend"}</button>`
        ]
        :[
          escapeText(row.display_name||"Unnamed worker"),escapeText(row.masked_email||"—"),escapeText(row.city||"—"),
          badge(row.verification_status||(row.worker_id?"pending":"profile missing")),formatDate(row.registered_at),row.booking_count==null?"—":String(row.booking_count),
          `<button class="admin-button secondary" type="button" data-account-view="${escapeAttribute(row.user_id)}">View profile</button>
           <button class="admin-button ${row.account_status==="suspended"?"success":"danger"}" type="button" data-account-status="${escapeAttribute(row.user_id)}">${row.account_status==="suspended"?"Reactivate":"Suspend"}</button>`
        ])):`<div class="admin-empty">No workers with that verification status on this page.</div>`);
      renderAccountPagination(toolbar,()=>offset,value=>{offset=value;load();},pageSize,total);
      result.querySelectorAll("[data-account-view]").forEach(button=>button.addEventListener("click",()=>{
        const row=accounts.find(item=>item.user_id===button.dataset.accountView);
        if(row) showAccountDetails(row,role);
      }));
      result.querySelectorAll("[data-account-status]").forEach(button=>button.addEventListener("click",async()=>{
        const row=accounts.find(item=>item.user_id===button.dataset.accountStatus);
        if(!row) return;
        const suspended=row.account_status==="suspended";
        const confirmed=await confirmAction({
          title:suspended?"Reactivate account?":"Suspend account?",
          message:suspended?"This restores access to protected features and keeps the account active.":"This blocks access to protected features and keeps all account data and records.",
          confirmLabel:suspended?"Reactivate":"Suspend"
        });
        if(!confirmed) return;
        button.disabled=true;
        try {
          await submitAccountStatus(row,suspended?"reactivate":"suspend");
          await load();
        } catch(error) {
          showAccountStatusError(error);
          button.disabled=false;
        }
      }));
    } catch(error) {
      if(currentRequest===request) result.innerHTML=`<div class="admin-empty admin-error">Accounts could not be loaded: ${escapeText(error.message)}</div>`;
    }
  }
  search.addEventListener("input",()=>{
    clearTimeout(debounce);
    debounce=setTimeout(()=>{offset=0;load();},250);
  });
  status?.addEventListener("change",()=>{offset=0;load();});
  await load();
}

function renderAccountPagination(toolbar,getOffset,setOffset,pageSize,total) {
  const offset=getOffset();
  let nav=toolbar.querySelector(".admin-pagination");
  if(!nav) {
    nav=document.createElement("div");
    nav.className="admin-pagination";
    toolbar.appendChild(nav);
  }
  const previousDisabled=offset===0?"disabled":"";
  const nextDisabled=offset+pageSize>=total?"disabled":"";
  nav.innerHTML=`<button class="admin-button secondary" type="button" data-page="previous" ${previousDisabled}>Previous</button>
    <span>${total?`${offset+1}–${Math.min(offset+pageSize,total)} of ${total}`:"0 accounts"}</span>
    <button class="admin-button secondary" type="button" data-page="next" ${nextDisabled}>Next</button>`;
  nav.querySelector('[data-page="previous"]').addEventListener("click",()=>setOffset(Math.max(0,offset-pageSize)));
  nav.querySelector('[data-page="next"]').addEventListener("click",()=>setOffset(offset+pageSize));
}

async function showAccountDetails(row,role) {
  const backdrop=document.createElement("div");
  backdrop.className="admin-modal-backdrop";
  backdrop.innerHTML=`<section class="admin-modal admin-account-modal" role="dialog" aria-modal="true" aria-labelledby="account-details-title">
    <h2 id="account-details-title">${role==="worker"?"Worker profile":"Customer details"}</h2>
    <div class="admin-account-detail"><strong>Name:</strong> ${escapeText(row.display_name||"Unnamed")}</div>
    <div class="admin-account-detail"><strong>Email:</strong> ${escapeText(row.masked_email||"—")}</div>
    <div class="admin-account-detail"><strong>City:</strong> ${escapeText(row.city||"Not provided")}</div>
    <div class="admin-account-detail"><strong>Roles:</strong> ${escapeText((row.roles||[]).join(", ")||"—")}</div>
    <div class="admin-account-detail"><strong>Registered:</strong> ${formatDate(row.registered_at)}</div>
    <div class="admin-account-detail"><strong>Bookings:</strong> ${row.booking_count==null?"—":Number(row.booking_count)}</div>
    <div id="account-extra-details"><div class="admin-empty">Loading profile and booking history...</div></div>
    <div class="admin-modal-actions"><button class="admin-button secondary" type="button" data-close>Close</button></div>
  </section>`;
  document.body.appendChild(backdrop);
  backdrop.querySelector("[data-close]").addEventListener("click",()=>backdrop.remove());
  backdrop.addEventListener("click",event=>{if(event.target===backdrop)backdrop.remove();});
  try {
    const client=requireSupabase();
    const profileQuery=client.from("profiles").select("phone,state").eq("id",row.user_id).maybeSingle();
    const detailsQuery=role==="worker"&&row.worker_id
      ?client.from("worker_profiles").select("bio,experience_years,hourly_rate,visiting_charge,service_radius_km,availability_status,verification_status").eq("id",row.worker_id).maybeSingle()
      :Promise.resolve({data:null,error:null});
    const bookingQuery=role==="customer"
      ?client.from("bookings").select("booking_number,booking_status,scheduled_start").eq("customer_id",row.user_id).order("created_at",{ascending:false}).limit(20)
      :row.worker_id
        ?client.from("bookings").select("booking_number,booking_status,scheduled_start").eq("worker_id",row.worker_id).order("created_at",{ascending:false}).limit(20)
        :Promise.resolve({data:[],error:null});
    const [profile,details,bookings]=await Promise.all([profileQuery,detailsQuery,bookingQuery]);
    if(profile.error) throw profile.error;
    if(details.error) throw details.error;
    if(bookings.error) throw bookings.error;
    const workerFields=details.data?`<p><strong>Profile:</strong> ${escapeText(details.data.bio||"No bio provided")}</p>
      <p><strong>Experience:</strong> ${Number(details.data.experience_years)||0} years · <strong>Hourly rate:</strong> ${details.data.hourly_rate==null?"Not set":money(details.data.hourly_rate)}</p>
      <p><strong>Availability:</strong> ${escapeText(details.data.availability_status||"—")}</p>`:"";
    const profileFields=profile.data?`<p><strong>Phone:</strong> ${escapeText(profile.data.phone||"Not provided")} · <strong>State:</strong> ${escapeText(profile.data.state||"Not provided")}</p>`:"";
    const history=bookings.data.length?`<ul class="admin-booking-history">${bookings.data.map(booking=>`<li>${escapeText(booking.booking_number||"Booking")} · ${escapeText(booking.booking_status)} · ${formatDate(booking.scheduled_start)}</li>`).join("")}</ul>`:"<p>No booking history.</p>";
    backdrop.querySelector("#account-extra-details").innerHTML=`${profileFields}${workerFields}<h3>Booking history</h3>${history}`;
  } catch(error) {
    backdrop.querySelector("#account-extra-details").innerHTML=`<div class="admin-empty admin-error">Details could not be loaded: ${escapeText(error.message)}</div>`;
  }
}

async function submitAccountStatus(row,action) {
  const accountStatus=action==="suspend"?"suspended":"active";
  const {error}=await requireSupabase().rpc("kc_admin_set_account_status",{
    p_target_user_id:row.user_id,
    p_account_status:accountStatus
  });
  if(error) throw error;
  showAdminToast(action==="suspend"
    ?"Account suspended. Protected features are blocked, and account data is retained."
    :"Account reactivated. Access to protected features is restored.");
}

function showAccountStatusError(error) {
  const translatedErrors=new Set([
    "Only authenticated administrators may change account status.",
    "Administrators cannot change their own account status.",
    "Administrator accounts are protected.",
    "Account not found.",
    "Account status must be active or suspended."
  ]);
  if(!translatedErrors.has(error?.message)) {
    console.error("[admin] Could not update account status.",error);
    showAdminToast("Could not update account status. Please try again.","error");
    return;
  }
  showAdminToast(error.message,"error");
}

function showAdminToast(message,type="success") {
  let toast=document.querySelector(".admin-toast");
  if(!toast) { toast=document.createElement("div");toast.className="admin-toast";document.body.appendChild(toast); }
  toast.classList.toggle("error",type==="error");
  toast.setAttribute("role",type==="error"?"alert":"status");
  toast.textContent=translateText(message);
  setTimeout(()=>toast.remove(),5000);
}

async function renderBookings(toolbar,result) {
  toolbar.innerHTML=`<div class="admin-filter"><input id="table-search" type="search" placeholder="Search booking number"></div><div class="admin-filter"><select id="status-filter"><option value="">All statuses</option>${["pending","accepted","in_progress","completed","cancelled","rejected"].map(s=>`<option>${s.replace("_"," ")}</option>`).join("")}</select></div>`;
  const rows=(await fetchAdminRows("bookings",{select:"id,booking_number,scheduled_start,estimated_price,final_price,booking_status,created_at",order:{column:"created_at",ascending:false},limit:500})).data;
  const search=toolbar.querySelector("#table-search"),filter=toolbar.querySelector("#status-filter");
  const draw=()=>{const term=search.value.toLowerCase();const filtered=rows.filter(row=>(!term||row.booking_number.toLowerCase().includes(term))&&(!filter.value||row.booking_status===filter.value.replace(" ","_")));
    result.innerHTML=table(["Booking","Scheduled","Estimated","Final","Status","Created"],filtered.map(row=>[row.booking_number,formatDate(row.scheduled_start),money(row.estimated_price),money(row.final_price),badge(row.booking_status),formatDate(row.created_at)]));};
  search.addEventListener("input",draw);filter.addEventListener("change",draw);draw();
}

async function renderCategories(toolbar,result) {
  toolbar.innerHTML=`<button class="admin-button primary" id="add-category" type="button">Add category</button>`;
  const categories=(await fetchAdminRows("service_categories",{select:"id,name,description,icon,is_active",order:{column:"name",ascending:true},limit:500})).data;
  const counts=await Promise.all(categories.map(async c=>({id:c.id,workers:await safeCount("worker_services",{category_id:c.id})})));
  result.innerHTML=table(["Category","Description","Workers","Active","Action"],categories.map(c=>[escapeText(c.name),escapeText(c.description||"—"),counts.find(x=>x.id===c.id)?.workers||0,badge(c.is_active?"active":"inactive"),`<button class="admin-button secondary" data-category-id="${c.id}" data-active="${c.is_active}" type="button">Toggle</button>`]));
  result.querySelectorAll("[data-category-id]").forEach(button=>button.addEventListener("click",async()=>{
    const confirmed=await confirmAction({title:"Change category status?",message:"This updates whether the category is active.",confirmLabel:"Update"});
    if(!confirmed)return;const client=requireSupabase();const {error}=await client.from("service_categories").update({is_active:button.dataset.active!=="true"}).eq("id",button.dataset.categoryId);if(error)return alert(error.message);location.reload();
  }));
  toolbar.querySelector("#add-category").addEventListener("click",async()=>{
    const name=prompt(translateText("Category name"));if(!name?.trim())return;const client=requireSupabase();const {error}=await client.from("service_categories").insert({name:name.trim(),is_active:true});if(error)alert(error.message);else location.reload();
  });
}

async function renderComplaints(toolbar,result) {
  toolbar.innerHTML=`<div class="admin-filter"><input id="table-search" type="search" placeholder="Search complaints"></div><div class="admin-filter"><select id="status-filter"><option value="">All statuses</option><option>open</option><option>investigating</option><option>resolved</option><option>closed</option></select></div>`;
  const rows=(await fetchAdminRows("complaints",{select:"id,booking_id,subject,description,status,resolution_notes,created_at",order:{column:"created_at",ascending:false},limit:500})).data;
  const search=toolbar.querySelector("#table-search"),filter=toolbar.querySelector("#status-filter");
  const draw=()=>{const term=search.value.toLowerCase();const filtered=rows.filter(row=>(!term||`${row.subject} ${row.description}`.toLowerCase().includes(term))&&(!filter.value||row.status===filter.value));result.innerHTML=table(["Subject","Description","Status","Submitted","Action"],filtered.map(row=>[escapeText(row.subject),escapeText(row.description).slice(0,100),badge(row.status),formatDate(row.created_at),`<button class="admin-button secondary" data-id="${row.id}" data-status="${row.status}" type="button">Update</button>`]));
    result.querySelectorAll("[data-id]").forEach(button=>button.addEventListener("click",async()=>{const status=prompt(translateText("Status: open, investigating, resolved, closed"),button.dataset.status);if(!status)return;let notes=prompt(translateText("Resolution notes (required before closing)"),"");if(status==="closed"&&!notes?.trim())return alert(translateText("Resolution explanation is required."));const client=requireSupabase();const {error}=await client.rpc("resolve_complaint",{p_complaint_id:button.dataset.id,p_status:status,p_resolution_notes:notes||null});if(error)return alert(error.message);location.reload();}));
  };search.addEventListener("input",draw);filter.addEventListener("change",draw);draw();
}

async function renderReviews(toolbar,result) {
  const pageSize=25;
  let offset=0,total=0,request=0;
  toolbar.innerHTML=`<div class="admin-filter"><select id="rating-filter"><option value="">All ratings</option><option value="1">1 star</option><option value="2">2 stars</option><option value="3">3 stars</option><option value="4">4 stars</option><option value="5">5 stars</option></select></div><div class="admin-pagination" id="reviews-pagination"></div>`;
  const rating=toolbar.querySelector("#rating-filter"),pagination=toolbar.querySelector("#reviews-pagination");
  async function load() {
    const currentRequest=++request;
    result.innerHTML='<div class="admin-empty">Loading reviews...</div>';
    try {
      const {data,error}=await requireSupabase().rpc("kc_admin_reviews",{
        p_rating:rating.value?Number(rating.value):null,p_limit:pageSize,p_offset:offset
      });
      if(error) throw error;
      if(currentRequest!==request) return;
      const rows=data||[];
      if(rows.length) total=Number(rows[0].total_count)||0;
      else if(offset===0) total=0;
      else if(offset>0) { offset=Math.max(0,offset-pageSize);return load(); }
      if(!rows.length) {
        result.innerHTML=`<div class="admin-empty">${total===0&& !rating.value?"No reviews submitted yet.":"No reviews match this rating."}</div>`;
      } else {
        result.innerHTML=table(["Customer","Worker","Booking number","Rating","Review","Submitted","Moderation"],rows.map(row=>[
          escapeText(row.customer_name||"Unknown customer"),escapeText(row.worker_name||"Unknown worker"),
          escapeText(row.booking_number||"—"),`${Number(row.rating)} / 5`,
          `<span class="admin-review-text">${escapeText(row.review_text||"—")}</span>`,
          formatDate(row.submitted_at),badge(row.moderation_status||"visible")
        ]));
      }
      pagination.innerHTML=`<button class="admin-button secondary" type="button" data-page="previous" ${offset===0?"disabled":""}>Previous</button>
        <span>${total?`${offset+1}–${Math.min(offset+pageSize,total)} of ${total}`:"0 reviews"}</span>
        <button class="admin-button secondary" type="button" data-page="next" ${offset+pageSize>=total?"disabled":""}>Next</button>`;
      pagination.querySelector('[data-page="previous"]').addEventListener("click",()=>{offset=Math.max(0,offset-pageSize);load();});
      pagination.querySelector('[data-page="next"]').addEventListener("click",()=>{offset+=pageSize;load();});
    } catch(error) {
      if(currentRequest===request) result.innerHTML=`<div class="admin-empty admin-error">Reviews could not be loaded: ${escapeText(error.message)}</div>`;
    }
  }
  rating.addEventListener("change",()=>{offset=0;load();});
  await load();
}

async function renderNotifications(toolbar,result) {
  toolbar.innerHTML=`<button class="admin-button primary" id="prepare-announcement" type="button">Prepare announcement</button><p>Development mode: announcements are drafts only and are not sent.</p>`;
  toolbar.querySelector("#prepare-announcement").addEventListener("click",async()=>{const title=prompt(translateText("Announcement title"));if(!title?.trim())return;const message=prompt(translateText("Announcement message"));if(!message?.trim())return;const audience=prompt(translateText("Audience: all customers, all workers, approved workers, individual users, selected city"),"all customers");const confirmed=await confirmAction({title:translateText("Save announcement draft?"),message:translateText("No real notifications or SMS/WhatsApp messages will be sent."),confirmLabel:translateText("Save draft")});if(!confirmed)return;const client=requireSupabase();const {error}=await client.from("announcement_history").insert({title:title.trim(),message:message.trim(),audience,audience_city:null,draft_only:true,recipient_count:0});if(error)return alert(error.message);location.reload();});
  const rows=(await fetchAdminRows("announcement_history",{select:"id,title,message,audience,draft_only,created_at",order:{column:"created_at",ascending:false},limit:100})).data;
  result.innerHTML=table(["Title","Audience","Mode","Created"],rows.map(row=>[escapeText(row.title),escapeText(row.audience),row.draft_only?"Draft":"Sent",formatDate(row.created_at)]))||`<div class="admin-empty">No announcements yet.</div>`;
}

async function renderAnalytics(toolbar,result) {
  toolbar.innerHTML=`<div class="admin-filter"><select id="range-filter"><option>Last 30 days</option><option>Today</option><option>Last 7 days</option><option>Last 3 months</option><option>Last year</option></select></div>`;
  const [registrations,bookings,categories]=await Promise.all([
    fetchAdminRows("profiles",{select:"id,created_at",limit:10000}),
    fetchAdminRows("bookings",{select:"id,booking_status,created_at",limit:10000}),
    fetchAdminRows("worker_services",{select:"id,category_id",limit:10000})
  ]);
  const cancelled=bookings.data.filter(row=>row.booking_status==="cancelled").length;
  result.innerHTML=`<div class="stats-grid"><article class="stat-card"><div class="stat-card-label">Registrations</div><div class="stat-card-value">${registrations.data.length}</div></article><article class="stat-card"><div class="stat-card-label">Bookings</div><div class="stat-card-value">${bookings.data.length}</div></article><article class="stat-card"><div class="stat-card-label">Cancellations</div><div class="stat-card-value">${bookings.data.length?((cancelled/bookings.data.length)*100).toFixed(1):0}%</div></article></div><div class="admin-card"><h2>Most used service relationships</h2><p>${categories.data.length} active worker-service relationships</p></div>`;
}

async function renderAudit(toolbar,result) {
  toolbar.innerHTML=`<div class="admin-filter"><input id="table-search" type="search" placeholder="Search actions"></div>`;
  const rows=(await fetchAdminRows("admin_audit_logs",{select:"id,admin_id,action,target_type,target_id,reason,created_at",order:{column:"created_at",ascending:false},limit:500})).data;
  const search=toolbar.querySelector("#table-search");
  const draw=()=>{const term=search.value.toLowerCase();const filtered=rows.filter(row=>`${row.action} ${row.target_type} ${row.reason||""}`.toLowerCase().includes(term));result.innerHTML=table(["Action","Target","Target ID","Reason","Date"],filtered.map(row=>[escapeText(row.action),escapeText(row.target_type),row.target_id||"—",escapeText(row.reason||"—"),formatDate(row.created_at)]));};search.addEventListener("input",draw);draw();
}

async function renderSettings(toolbar,result,adminId) {
  toolbar.innerHTML=`<p>Settings are loaded from and saved to the platform settings record.</p>`;
  const client=requireSupabase();
  const {data,error}=await client.from("platform_settings").select("*").eq("id",1).maybeSingle();
  if(error) throw error;
  if(!data) throw new Error("Platform settings record (id = 1) is missing. Apply the admin management migration in Supabase.");
  result.innerHTML=`<form class="admin-form" id="settings-form">
    <label>Platform name<input name="platform_name" required value="${escapeAttribute(data.platform_name||"Kaam Connect")}"></label>
    <label>Support email<input name="support_email" type="email" value="${escapeAttribute(data.support_email||"")}"></label>
    <label>Support phone<input name="support_phone" type="tel" value="${escapeAttribute(data.support_phone||"")}"></label>
    <label class="full">Service cities (comma separated)<input name="service_cities" value="${escapeAttribute(jsonListToInput(data.service_cities))}"></label>
    <label>Default search radius (km)<input name="default_search_radius_km" type="number" min="1" required value="${Number(data.default_search_radius_km)||50}"></label>
    <label>Booking duration (minutes)<input name="booking_duration_minutes" type="number" min="1" required value="${Number(data.booking_duration_minutes)||60}"></label>
    <label class="full">Cancellation settings (JSON)<textarea name="cancellation_settings" required>${escapeText(JSON.stringify(data.cancellation_settings||{},null,2))}</textarea></label>
    <label>Language preferences (comma separated)<input name="language_preferences" value="${escapeAttribute(jsonListToInput(data.language_preferences))}"></label>
    <label class="admin-checkbox"><input name="worker_registration_enabled" type="checkbox" ${data.worker_registration_enabled?"checked":""}> Worker registration enabled</label>
    <label class="full admin-checkbox"><input name="maintenance_mode" type="checkbox" ${data.maintenance_mode?"checked":""}> Maintenance mode (off unless you explicitly enable it)</label>
    <div class="admin-form-actions full"><button class="admin-button primary" type="submit">Save settings</button><span class="admin-settings-status" role="status"></span></div>
  </form>`;
  result.querySelector("#settings-form").addEventListener("submit",async event=>{
    event.preventDefault();
    const form=event.currentTarget,status=form.querySelector(".admin-settings-status");
    const submit=form.querySelector('[type="submit"]');
    status.textContent="";
    try {
      const formData=new FormData(form);
      let cancellation;
      try { cancellation=JSON.parse(String(formData.get("cancellation_settings"))); }
      catch { throw new Error("Cancellation settings must contain valid JSON."); }
      const payload={
        platform_name:String(formData.get("platform_name")).trim(),
        support_email:String(formData.get("support_email")||"").trim()||null,
        support_phone:String(formData.get("support_phone")||"").trim()||null,
        service_cities:inputToJsonList(formData.get("service_cities")),
        default_search_radius_km:Number(formData.get("default_search_radius_km")),
        booking_duration_minutes:Number(formData.get("booking_duration_minutes")),
        cancellation_settings:cancellation,
        worker_registration_enabled:formData.has("worker_registration_enabled"),
        language_preferences:inputToJsonList(formData.get("language_preferences")),
        maintenance_mode:formData.has("maintenance_mode"),
        updated_by:adminId,
        updated_at:new Date().toISOString()
      };
      if(!payload.platform_name||!Number.isInteger(payload.default_search_radius_km)||payload.default_search_radius_km<1||
        !Number.isInteger(payload.booking_duration_minutes)||payload.booking_duration_minutes<1) {
        throw new Error("Provide a platform name and positive whole-number radius and booking duration.");
      }
      submit.disabled=true;
      const {data:saved,error:saveError}=await client.from("platform_settings").update(payload).eq("id",1).select("id,updated_at").single();
      if(saveError) throw saveError;
      if(!saved) throw new Error("Supabase did not confirm the settings update.");
      status.textContent=`Settings saved at ${formatDate(saved.updated_at)}.`;
      status.classList.remove("admin-error");
    } catch(saveError) {
      status.textContent=`Settings were not saved: ${saveError.message}`;
      status.classList.add("admin-error");
    } finally { submit.disabled=false; }
  });
}

function jsonListToInput(value) {
  if(Array.isArray(value)) return value.filter(item=>typeof item==="string").join(", ");
  return "";
}
function inputToJsonList(value) {
  return String(value||"").split(",").map(item=>item.trim()).filter(Boolean);
}

function table(headers,rows) {
  if(!rows.length)return `<div class="admin-empty">No data available</div>`;
  return `<div class="admin-table-wrap"><table class="admin-table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(cell=>`<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function badge(value){const raw=String(value||"—");const text=raw.replace(/_/g," ");const className=raw.toLowerCase().replace(/[^a-z0-9-]+/g,"-");return `<span class="status-badge ${className}">${escapeText(text)}</span>`;}
function formatDate(value){return value?new Date(value).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"}):"—";}
function money(value){return `₹${Number(value||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}`;}
function maskPhone(value){const text=String(value||"");return text.length>4?`******${text.slice(-4)}`:"—";}
function escapeText(value){return String(value||"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));}
function escapeAttribute(value){return escapeText(value).replace(/`/g,"&#96;");}
