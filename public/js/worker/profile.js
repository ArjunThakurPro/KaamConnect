import { requireRole } from "../auth/auth-guard.js";
import { handleLogout } from "../auth/logout.js";
import { getOwnProfile, updateOwnProfile } from "../services/user-service.js";
import { getNotifications } from "../services/notification-service.js";
import { getOwnWorkerProfile, updateWorkerProfile } from "../services/worker-service.js";
import { requireSupabase } from "../auth/session.js";
import { renderWorkerSidebar } from "../components/worker-sidebar.js";
import { renderWorkerNavbar } from "../components/worker-navbar.js";
import { showToast } from "../components/toast.js";
import {
  isValidExperience,
  isValidImageFile,
  isValidIndianMobile,
  isValidNonNegativeNumber,
  normalizeIndianMobile,
  validationMessage
} from "../utils/validation.js";

const auth = await requireRole(["worker"]);
if (auth) initialize(auth);
async function initialize(auth) {
  renderWorkerSidebar("profile");
  const [profile, worker, notifications] = await Promise.all([getOwnProfile(auth.user.id).catch(() => null), getOwnWorkerProfile(auth.user.id).catch(() => null), getNotifications(auth.user.id).catch(() => [])]);
  if (!worker) { window.location.replace("profile.html"); return; }
  renderWorkerNavbar(profile?.full_name || worker.display_name, worker, notifications.filter((item) => !item.is_read).length);
  document.querySelector("#worker-logout")?.addEventListener("click", handleLogout);
  document.querySelector("#profile-full-name").value = profile?.full_name || "";
  document.querySelector("#profile-phone").value = profile?.phone || "";
  document.querySelector("#profile-city").value = profile?.city || "";
  document.querySelector("#profile-state").value = profile?.state || "";
  document.querySelector("#profile-email").value = auth.user.email || "";
  document.querySelector("#worker-display-name").value = worker.display_name || "";
  document.querySelector("#worker-bio").value = worker.bio || "";
  document.querySelector("#worker-experience").value = worker.experience_years ?? 0;
  document.querySelector("#worker-visiting-charge").value = worker.visiting_charge ?? 0;
  document.querySelector("#worker-hourly-rate").value = worker.hourly_rate ?? 0;
  document.querySelector("#worker-radius").value = worker.service_radius_km ?? 10;
  document.querySelector("#profile-picture-input").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    if (!isValidImageFile(file, 2 * 1024 * 1024)) { showToast(validationMessage("invalidImage"), "error"); return; }
    try {
      const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${auth.user.id}/profile.${extension}`;
      const { error: uploadError } = await requireSupabase().storage.from("avatars").upload(path, file, { upsert: true, cacheControl: "3600" });
      if (uploadError) throw uploadError;
      const url = requireSupabase().storage.from("avatars").getPublicUrl(path).data.publicUrl;
      await updateOwnProfile(auth.user.id, { profileImage: url });
      showToast("Profile picture updated");
    } catch (error) { showToast(error.message || "Could not update profile picture", "error"); }
    finally { event.target.value = ""; }
  });
  document.querySelector("#worker-profile-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const experience = Number(document.querySelector("#worker-experience").value);
    const visiting = Number(document.querySelector("#worker-visiting-charge").value);
    const hourly = Number(document.querySelector("#worker-hourly-rate").value);
    const radius = Number(document.querySelector("#worker-radius").value);
    const phone = document.querySelector("#profile-phone").value.trim();
    if (!isValidExperience(experience)) { showToast(validationMessage("invalidExperience"), "error"); return; }
    if (!isValidNonNegativeNumber(visiting) || !isValidNonNegativeNumber(hourly)) { showToast(validationMessage("invalidPrice"), "error"); return; }
    if (!Number.isInteger(radius) || radius < 1 || radius > 50) { showToast("Service radius must be a whole number from 1 to 50 km.", "error"); return; }
    if (phone && !isValidIndianMobile(phone)) { showToast(validationMessage("invalidMobile"), "error"); return; }
    if (document.querySelector("#worker-display-name").value.trim().length < 2) { showToast("Enter a display name.", "error"); return; }
    try {
      await updateOwnProfile(auth.user.id, {
        fullName: document.querySelector("#profile-full-name").value.trim(),
        phone: phone ? normalizeIndianMobile(phone) : null,
        city: document.querySelector("#profile-city").value.trim(),
        state: document.querySelector("#profile-state").value.trim()
      });
      await updateWorkerProfile(worker.id, {
        display_name: document.querySelector("#worker-display-name").value.trim(),
        bio: document.querySelector("#worker-bio").value.trim(),
        experience_years: experience,
        visiting_charge: visiting,
        hourly_rate: hourly,
        service_radius_km: radius
      });
      showToast("Profile saved");
    } catch (error) { showToast(error.message || "Could not save profile", "error"); }
  });
}
