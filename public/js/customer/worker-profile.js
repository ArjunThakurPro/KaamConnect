import { requireRole } from "../auth/auth-guard.js";
import { getOwnProfile } from "../services/user-service.js";
import { isFavourite,addFavourite,removeFavourite } from "../services/favourite-service.js";
import { renderCustomerSidebar } from "../components/customer-sidebar.js";
import { renderCustomerNavbar } from "../components/customer-navbar.js";
import { handleLogout } from "../auth/logout.js";
import { requireSupabase } from "../auth/session.js";
import { showToast } from "../components/toast.js";

const auth=await requireRole(["customer"]);if(auth)initialize(auth);
async function initialize(auth){
 const profile=await getOwnProfile(auth.user.id).catch(()=>null);renderCustomerSidebar("worker");renderCustomerNavbar(profile?.full_name||"Customer");document.querySelector("#customer-logout")?.addEventListener("click",handleLogout);
 const id=new URLSearchParams(location.search).get("id");const host=document.querySelector("#worker-profile-content");if(!id){host.innerHTML='<div class="worker-empty">Invalid worker profile.</div>';return;}
 try{
  const client=requireSupabase();
  const [{data:worker,error},{data:services},{data:areas},{data:availability},{data:reviews}] = await Promise.all([
   client.from("worker_public_discovery").select("*").eq("id",id).maybeSingle(),
   client.from("worker_services").select("id,price,description,service_categories(name)").eq("worker_id",id),
   client.from("worker_service_areas").select("city,locality,pincode").eq("worker_id",id),
   client.from("worker_availability").select("day_of_week,start_time,end_time,is_available").eq("worker_id",id).eq("is_available",true),
   client.from("reviews").select("rating,review_text,created_at").eq("worker_id",id).order("created_at",{ascending:false})
  ]);
  if(error||!worker){host.innerHTML='<div class="worker-empty">This worker is unavailable or the profile is invalid.</div>';return;}
  const favourite=await isFavourite(auth.user.id,id).catch(()=>false);
  host.innerHTML=`<section class="worker-profile-hero"><div class="worker-profile-avatar">${escapeText(worker.display_name||"W").charAt(0).toUpperCase()}</div><div><p class="eyebrow">Approved professional</p><h1>${escapeText(worker.display_name||"Worker")}</h1><p>${escapeText(worker.bio||"Local service professional")}</p><div class="worker-profile-stats"><span>${worker.experience_years||0} years experience</span><span>${worker.average_rating?Number(worker.average_rating).toFixed(1)+" rating":"New professional"}</span><span>${worker.review_count||0} reviews</span></div></div><div class="worker-profile-actions"><button id="worker-favourite" class="btn" type="button">${favourite?"♥ Saved":"♡ Save"}</button><a id="worker-book" class="btn btn-primary" href="booking.html?worker=${encodeURIComponent(id)}&service=${encodeURIComponent(services?.[0]?.id||"")}">Book service</a></div></section><section class="worker-profile-section"><h2>Services offered</h2><div class="profile-service-list">${(services||[]).map((service)=>`<article><strong>${escapeText(service.service_categories?.name||"Service")}</strong><p>${escapeText(service.description||"")}</p><span>₹${Number(service.price||0).toLocaleString("en-IN")}</span></article>`).join("")||(services?"":"<p>No services listed.</p>")}</div></section><section class="worker-profile-section"><h2>Service areas</h2><p>${(areas||[]).map((area)=>escapeText([area.locality,area.city,area.pincode].filter(Boolean).join(", "))).join(" • ")||"No service areas listed."}</p></section><section class="worker-profile-section"><h2>Working hours</h2><p>${(availability||[]).length?(availability||[]).map((slot)=>escapeText(`${["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][slot.day_of_week]} ${slot.start_time}-${slot.end_time}`)).join("<br>"):"Working hours not listed."}</p></section><section class="worker-profile-section"><h2>Customer reviews</h2><div class="profile-reviews">${(reviews||[]).map((review)=>`<article><strong>${"★".repeat(review.rating)}${"☆".repeat(5-review.rating)}</strong><p>${escapeText(review.review_text||"")}</p><time>${new Date(review.created_at).toLocaleDateString("en-IN",{dateStyle:"medium"})}</time></article>`).join("")||(reviews&&reviews.length?"":"<p>No reviews yet.</p>")}</div></section>`;
  document.querySelector("#worker-favourite").addEventListener("click",async()=>{try{if(await isFavourite(auth.user.id,id)){await removeFavourite(auth.user.id,id);document.querySelector("#worker-favourite").textContent="♡ Save";showToast("Removed from favourites");}else{await addFavourite(auth.user.id,id);document.querySelector("#worker-favourite").textContent="♥ Saved";showToast("Saved to favourites");}}catch(_){showToast("Could not update favourites","error");}});
 }catch(_){host.innerHTML='<div class="worker-empty">Could not load this worker profile.</div>'; }
}
function escapeText(value){return String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]))}
