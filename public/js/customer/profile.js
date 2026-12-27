import { requireRole } from "../auth/auth-guard.js";
import { getOwnProfile, updateOwnProfile } from "../services/user-service.js";
import { requireSupabase } from "../auth/session.js";
import { renderCustomerSidebar } from "../components/customer-sidebar.js";
import { renderCustomerNavbar } from "../components/customer-navbar.js";
import { handleLogout } from "../auth/logout.js";
import { showToast } from "../components/toast.js";
import {
  isValidImageFile,
  isValidIndianMobile,
  normalizeIndianMobile,
  validationMessage
} from "../utils/validation.js";

const auth=await requireRole(["customer"]);if(auth)initialize(auth);
async function initialize(auth){const profile=await getOwnProfile(auth.user.id).catch(()=>null);renderCustomerSidebar("profile");renderCustomerNavbar(profile?.full_name||"Customer");document.querySelector("#customer-logout")?.addEventListener("click",handleLogout);document.querySelector("#profile-full-name").value=profile?.full_name||"";document.querySelector("#profile-phone").value=profile?.phone||"";document.querySelector("#profile-city").value=profile?.city||"";document.querySelector("#profile-state").value=profile?.state||"";document.querySelector("#profile-email").value=auth.user.email||"";document.querySelector("#profile-created").value=new Date(auth.user.created_at).toLocaleDateString("en-IN",{dateStyle:"long"});document.querySelector("#profile-name").textContent=profile?.full_name||"Customer";const avatar=document.querySelector("#profile-avatar");if(profile?.profile_image){avatar.innerHTML=`<img src="${escapeAttr(profile.profile_image)}" alt="">`;}else avatar.textContent=String(profile?.full_name||"C").charAt(0).toUpperCase();document.querySelector("#profile-form").addEventListener("submit",(event)=>saveProfile(event,auth));document.querySelector("#remove-avatar").addEventListener("click",()=>removeAvatar(auth));document.querySelector("#change-password").addEventListener("click",()=>window.location.href="../auth/forgot-password.html");}
document.querySelector("#profile-picture")?.addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  if (!isValidImageFile(file, 2 * 1024 * 1024)) {
    showToast(validationMessage("invalidImage"),"error");
    return;
  }
  try {
    const client = requireSupabase();
    const path = `${auth.user.id}/profile-${Date.now()}.${file.name.split(".").pop()}`;
    const { error } = await client.storage.from("avatars").upload(path, file, { upsert: true });
    if (error) throw error;
    const publicUrl = client.storage.from("avatars").getPublicUrl(path).data.publicUrl;
    await updateOwnProfile(auth.user.id, { profileImage: publicUrl });
    const avatar = document.querySelector("#profile-avatar");
    avatar.innerHTML = `<img src="${escapeAttr(publicUrl)}" alt="">`;
    showToast("Profile picture updated");
  } catch (_) {
    showToast("Could not upload profile picture","error");
  }
});

async function saveProfile(event,auth){event.preventDefault();const values=Object.fromEntries(new FormData(event.currentTarget));const phone=String(values.phone||"").trim();if(phone&&!isValidIndianMobile(phone)){showToast(validationMessage("invalidMobile"),"error");return;}if(String(values.fullName||"").trim().length<2){showToast("Enter your full name.","error");return;}try{await updateOwnProfile(auth.user.id,{fullName:String(values.fullName).trim(),phone:phone?normalizeIndianMobile(phone):null,city:values.city,state:values.state});showToast("Profile updated");}catch(_){showToast("Could not update profile","error");}}
async function removeAvatar(auth){try{await updateOwnProfile(auth.user.id,{profileImage:null});const avatar=document.querySelector("#profile-avatar");avatar.innerHTML="";avatar.textContent="C";showToast("Profile picture removed");}catch(_){showToast("Could not remove profile picture","error");}}
function escapeAttr(value){return String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]))}
