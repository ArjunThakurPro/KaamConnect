import { requireAuth } from "./auth-guard.js";
import { getCurrentUser, requireSupabase } from "./session.js";
import { getAllCategories } from "../services/category-service.js";
import { updateOwnProfile, getOwnProfile } from "../services/user-service.js";
import { initLocationModal } from "../components/location-modal.js";
import { isValidCoordinate } from "../utils/coordinates.js";
import {
  isValidExperience,
  isValidImageFile,
  isValidIndianMobile,
  isValidIndianPincode,
  isValidNonNegativeNumber,
  normalizeIndianMobile,
  validationMessage
} from "../utils/validation.js";

const form = document.querySelector("#worker-registration-form");
const message = document.querySelector("#worker-message");
let currentStep = 1;
let submitting = false;

async function initialize() {
  const session = await requireAuth();
  if (!session) return;
  initLocationModal();
  document.addEventListener("kaam-location-picked", ({ detail }) => {
    form.elements.city.value = detail.city || "";
    form.elements.locality.value = detail.locality || "";
    form.elements.pincode.value = detail.pincode || "";
    form.elements.state.value = detail.state || "";
    form.elements.latitude.value = detail.latitude ?? "";
    form.elements.longitude.value = detail.longitude ?? "";
    saveDraft();
  });
  const user = await getCurrentUser();
  const profile = await getOwnProfile(user.id).catch(() => null);
  if (profile) {
    document.querySelector("#display-name").value = profile.full_name || "";
    document.querySelector("#worker-mobile").value = profile.phone || "";
    document.querySelector("#worker-city").value = profile.city || "Mathura";
  }
  try {
    const categories = await getAllCategories();
    const select = document.querySelector("#category");
    select.innerHTML = '<option value="">Select a service</option>';
    categories.forEach((category) => {
      const option = document.createElement("option");
      option.value = category.id;
      option.textContent = category.name;
      select.appendChild(option);
    });
  } catch (_) {
    document.querySelector("#category").innerHTML = '<option value="">Could not load categories</option>';
  }
  const draft = JSON.parse(localStorage.getItem("kaam-worker-draft") || "{}");
  Object.entries(draft).forEach(([name, value]) => {
    const field = form.elements[name];
    if (field) field.value = value;
  });
}

function showStep(step) {
  currentStep = step;
  document.querySelectorAll(".worker-step").forEach((section) => section.classList.toggle("active", Number(section.dataset.step) === step));
  document.querySelectorAll(".worker-progress span").forEach((item, index) => item.classList.toggle("active", index + 1 === step));
  document.querySelector("#worker-prev").hidden = step === 1;
  document.querySelector("#worker-next").hidden = step === 3;
  document.querySelector("#worker-submit").hidden = step !== 3;
  if (step === 3) renderReview();
}

function renderReview() {
  const values = Object.fromEntries(new FormData(form));
  const category = document.querySelector("#category");
  const categoryName = category?.selectedOptions[0]?.textContent || "";
  document.querySelector("#worker-review").innerHTML = "";
  const rows = [
    ["Display name", values.displayName],
    ["Mobile", values.mobile],
    ["City", values.city],
    ["Locality", values.locality],
    ["Service", categoryName],
    ["Experience", `${values.experience} years`],
    ["Visiting charge", `₹${values.visitingCharge}`],
    ["Service price", `₹${values.servicePrice}`],
    ["Service radius", `${values.radius} km`]
  ];
  rows.forEach(([label, value]) => {
    const row = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = `${label}: `;
    row.append(strong, document.createTextNode(String(value || "-")));
    document.querySelector("#worker-review").appendChild(row);
  });
}

function saveDraft() {
  const values = Object.fromEntries(new FormData(form));
  localStorage.setItem("kaam-worker-draft", JSON.stringify(values));
}

document.querySelector("#worker-next")?.addEventListener("click", () => {
  const step = document.querySelector(`.worker-step[data-step="${currentStep}"]`);
  const required = [...step.querySelectorAll("[required]")];
  if (required.some((field) => !field.value.trim())) {
    message.textContent = "Please complete all required fields.";
    return;
  }
  if (currentStep === 1) {
    const mobile = form.elements.mobile.value;
    const pincode = form.elements.pincode.value;
    const photo = document.querySelector("#profile-picture").files[0];
    if (!isValidIndianMobile(mobile)) {
      message.textContent = validationMessage("invalidMobile");
      return;
    }
    if (pincode && !isValidIndianPincode(pincode)) {
      message.textContent = validationMessage("invalidPincode");
      return;
    }
    if (photo && !isValidImageFile(photo, 2 * 1024 * 1024)) {
      message.textContent = validationMessage("invalidImage");
      return;
    }
  }
  if (currentStep === 2 && !validateProfessionalDetails()) return;
  message.textContent = "";
  saveDraft();
  showStep(currentStep + 1);
});
document.querySelector("#worker-prev")?.addEventListener("click", () => showStep(currentStep - 1));
form?.addEventListener("input", saveDraft);

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submitting) return;
  const values = Object.fromEntries(new FormData(form));
  if (!isValidIndianMobile(values.mobile)) {
    message.textContent = validationMessage("invalidMobile");
    showStep(1);
    return;
  }
  if (values.pincode && !isValidIndianPincode(values.pincode)) {
    message.textContent = validationMessage("invalidPincode");
    showStep(1);
    return;
  }
  if (!validateProfessionalDetails()) {
    showStep(2);
    return;
  }
  const profilePicture = document.querySelector("#profile-picture").files[0];
  if (profilePicture && !isValidImageFile(profilePicture, 2 * 1024 * 1024)) {
    message.textContent = validationMessage("invalidImage");
    showStep(1);
    return;
  }
  submitting = true;
  const submitButton = document.querySelector("#worker-submit");
  submitButton.disabled = true;
  submitButton.textContent = "Submitting...";
  message.textContent = "";
  try {
    const client = requireSupabase();
    const user = await getCurrentUser();
    const { data: workerId, error: rpcError } = await client.rpc("register_worker", {
      p_display_name: values.displayName,
      p_bio: values.description
    });
    if (rpcError) throw rpcError;

    await updateOwnProfile(user.id, {
      fullName: values.displayName,
      phone: normalizeIndianMobile(values.mobile),
      city: values.city,
      state: values.state || "Uttar Pradesh"
    });

    const { error: updateError } = await client
      .from("worker_profiles")
      .update({
        experience_years: Number(values.experience),
        visiting_charge: Number(values.visitingCharge),
        hourly_rate: Number(values.servicePrice),
        service_radius_km: Number(values.radius),
        availability_status: "offline"
      })
      .eq("id", workerId);
    if (updateError) throw updateError;

    const { error: serviceError } = await client.from("worker_services").upsert({
      worker_id: workerId,
      category_id: values.categoryId,
      price: Number(values.servicePrice),
      description: values.description
    }, { onConflict: "worker_id,category_id" });
    if (serviceError) throw serviceError;

    const area = {
      worker_id: workerId,
      city: values.city,
      locality: values.locality,
      pincode: values.pincode || null
    };
    if (isValidCoordinate(values.latitude, values.longitude)) {
      area.latitude = Number(values.latitude);
      area.longitude = Number(values.longitude);
    }
    let existingAreaQuery = client.from("worker_service_areas")
      .select("id")
      .eq("worker_id", workerId)
      .eq("city", area.city);
    existingAreaQuery = area.locality
      ? existingAreaQuery.eq("locality", area.locality)
      : existingAreaQuery.is("locality", null);
    existingAreaQuery = area.pincode
      ? existingAreaQuery.eq("pincode", area.pincode)
      : existingAreaQuery.is("pincode", null);
    const { data: existingAreas, error: existingAreaError } = await existingAreaQuery.limit(1);
    if (existingAreaError) throw existingAreaError;
    const areaWrite = existingAreas?.[0]
      ? client.from("worker_service_areas").update(area).eq("id", existingAreas[0].id)
      : client.from("worker_service_areas").insert(area);
    const { error: areaError } = await areaWrite;
    if (areaError) throw areaError;

    if (document.querySelector("#profile-picture").files[0]) {
      const file = document.querySelector("#profile-picture").files[0];
      const path = `${user.id}/profile-${Date.now()}.${file.name.split(".").pop()}`;
      const { error: uploadError } = await client.storage.from("avatars").upload(path, file, { upsert: true });
      if (uploadError) throw uploadError;
      const publicUrl = client.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      await updateOwnProfile(user.id, { profileImage: publicUrl });
    }
    localStorage.removeItem("kaam-worker-draft");
    sessionStorage.removeItem("kaam-pending-worker");
    message.textContent = "Worker registration submitted. Verification is pending.";
    message.className = "auth-message success";
    setTimeout(() => window.location.replace("/pages/worker/dashboard.html"), 1200);
  } catch (_) {
    message.textContent = "We could not submit your registration. Please review the details and try again.";
  } finally {
    submitting = false;
    submitButton.disabled = false;
    submitButton.textContent = "Submit registration";
  }
});

function validateProfessionalDetails() {
  const experience = form.elements.experience.value;
  const visitingCharge = form.elements.visitingCharge.value;
  const servicePrice = form.elements.servicePrice.value;
  const radius = Number(form.elements.radius.value);
  if (!isValidExperience(experience)) {
    message.textContent = validationMessage("invalidExperience");
    return false;
  }
  if (!isValidNonNegativeNumber(visitingCharge) || !isValidNonNegativeNumber(servicePrice)) {
    message.textContent = validationMessage("invalidPrice");
    return false;
  }
  if (!Number.isInteger(radius) || radius < 1 || radius > 50) {
    message.textContent = "Service radius must be a whole number from 1 to 50 km.";
    return false;
  }
  return true;
}

initialize().catch(() => {
  message.textContent = "Please log in before completing worker registration.";
});
