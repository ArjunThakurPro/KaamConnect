import { signUpCustomer } from "../services/auth-service.js";
import { updateOwnProfile } from "../services/user-service.js";
import { getCurrentUser } from "./session.js";
import {
  isValidEmail,
  isValidIndianMobile,
  normalizeIndianMobile,
  validationMessage
} from "../utils/validation.js";

let selectedRole = "customer";
let submitting = false;
const form = document.querySelector("#register-form");
const message = document.querySelector("#register-message");
const submitButton = form?.querySelector('[type="submit"]');

document.querySelectorAll(".role-option").forEach((button) => {
  button.addEventListener("click", () => {
    selectedRole = button.dataset.role;
    document.querySelectorAll(".role-option").forEach((option) => {
      const active = option === button;
      option.classList.toggle("active", active);
      option.setAttribute("aria-checked", String(active));
    });
  });
});

document.querySelectorAll("[data-password-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    const input = document.querySelector(`#${button.dataset.passwordToggle}`);
    const reveal = input.type === "password";
    input.type = reveal ? "text" : "password";
    button.textContent = reveal ? "Hide" : "Show";
  });
});

function setError(name, text) {
  const node = document.querySelector(`[data-error="${name}"]`);
  if (node) node.textContent = text || "";
}

function validate() {
  const values = Object.fromEntries(new FormData(form));
  const fullName = String(values.fullName || "").trim();
  const email = String(values.email || "").trim();
  const mobile = String(values.mobile || "").trim();
  const password = String(values.password || "");
  const confirmPassword = String(values.confirmPassword || "");
  ["fullName","email","mobile","password","confirmPassword","terms"].forEach((name) => setError(name, ""));
  let valid = true;
  if (fullName.length < 2) { setError("fullName", "Enter your full name."); valid = false; }
  if (!isValidEmail(email)) { setError("email", validationMessage("invalidEmail")); valid = false; }
  if (!isValidIndianMobile(mobile)) { setError("mobile", validationMessage("invalidMobile")); valid = false; }
  if (password.length < 8) { setError("password", validationMessage("invalidPassword")); valid = false; }
  if (password !== confirmPassword) { setError("confirmPassword", validationMessage("passwordMismatch")); valid = false; }
  if (!document.querySelector("#terms").checked) { setError("terms", "Please accept the Terms and Privacy Policy."); valid = false; }
  return { valid, fullName, email, mobile, password };
}

const passwordInput = document.querySelector("#password");
passwordInput?.addEventListener("input", () => {
  const value = passwordInput.value;
  const score = [value.length >= 8, /[A-Z]/.test(value), /[0-9]/.test(value), /[^A-Za-z0-9]/.test(value)].filter(Boolean).length;
  document.querySelectorAll("#password-strength span").forEach((bar, index) => {
    bar.className = index < score ? "active" : "";
  });
});

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submitting) return;
  const result = validate();
  if (!result.valid) return;
  submitting = true;
  submitButton.disabled = true;
  submitButton.textContent = "Creating account...";
  message.textContent = "";
  try {
    const normalizedMobile = normalizeIndianMobile(result.mobile);
    const { data, error } = await signUpCustomer({
      fullName: result.fullName,
      email: result.email,
      mobile: normalizedMobile,
      password: result.password
    });
    if (error) throw error;
    if (selectedRole === "worker") sessionStorage.setItem("kaam-pending-worker", "true");
    if (data?.session) {
      const user = data.user || await getCurrentUser();
      await updateOwnProfile(user.id, { fullName: result.fullName, phone: normalizedMobile, city: "Mathura" });
      window.location.replace(selectedRole === "worker"
        ? "/pages/worker/registration.html"
        : "/pages/customer/dashboard.html");
      return;
    }
    sessionStorage.setItem("kaam-verification-email", result.email);
    window.location.replace("verify-email.html");
  } catch (error) {
    const text = /already registered|already exists/i.test(error.message)
      ? "An account with this email already exists. Please log in."
      : "We could not create your account. Check your details and try again.";
    message.textContent = text;
  } finally {
    submitting = false;
    submitButton.disabled = false;
    submitButton.textContent = "Create account";
  }
});
