import { requireRole } from "../auth/auth-guard.js";
import { getOwnProfile } from "../services/user-service.js";
import { getFavourites, removeFavourite } from "../services/favourite-service.js";
import { renderCustomerSidebar } from "../components/customer-sidebar.js";
import { renderCustomerNavbar } from "../components/customer-navbar.js";
import { createWorkerCard } from "../components/worker-card.js";
import { handleLogout } from "../auth/logout.js";
import { showToast } from "../components/toast.js";

const auth=await requireRole(["customer"]);if(auth)initialize(auth);
async function initialize(auth){
 const profile=await getOwnProfile(auth.user.id).catch(()=>null);renderCustomerSidebar("favourites");renderCustomerNavbar(profile?.full_name||"Customer");document.querySelector("#customer-logout")?.addEventListener("click",handleLogout);await render(auth);
}
async function render(auth){const host=document.querySelector("#favourite-results");host.innerHTML='<div class="worker-loading">Loading favourites...</div>';try{const items=await getFavourites(auth.user.id);host.replaceChildren();if(!items.length){host.innerHTML='<div class="worker-empty"><strong>No saved workers yet.</strong><a class="btn btn-primary" href="search-workers.html">Find Workers</a></div>';return;}items.forEach((item)=>{const worker=item.worker_profiles;if(!worker)return;const card=createWorkerCard(worker,{onFavourite:async()=>{await removeFavourite(auth.user.id,worker.id);showToast("Removed from favourites");render(auth);}});card.querySelector(".worker-favourite").textContent="♥";host.appendChild(card);});}catch(_){host.innerHTML='<div class="worker-empty">Could not load favourites.</div>';}}
