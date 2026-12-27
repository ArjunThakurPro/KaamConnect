import { signIn } from "../services/auth-service.js";
import { getUserRoles, getCurrentUser } from "./session.js";
import { resolvePostLoginRedirect } from "./navigation.js";
import { isValidEmail, validationMessage } from "../utils/validation.js";
import { translateText } from "../utils/i18n.js";

const form = document.querySelector("#login-form");
const message = document.querySelector("#login-message");
let submitting = false;
if (new URLSearchParams(window.location.search).get("account") === "suspended") {
  message.textContent = translateText("Your account is suspended. Contact support if you believe this is a mistake.");
}
document.querySelectorAll("[data-password-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    const input = document.querySelector(`#${button.dataset.passwordToggle}`);
    const reveal = input.type === "password";
    input.type = reveal ? "text" : "password";
    button.textContent = reveal ? "Hide" : "Show";
  });
});

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submitting) return;
  const values = Object.fromEntries(new FormData(form));
  const email = String(values.email || "").trim();
  const password = String(values.password || "");
  document.querySelector('[data-error="email"]').textContent = "";
  document.querySelector('[data-error="password"]').textContent = "";
  let valid = true;
  if (!isValidEmail(email)) {
    document.querySelector('[data-error="email"]').textContent = validationMessage("invalidEmail");
    valid = false;
  }
  if (!password) {
    document.querySelector('[data-error="password"]').textContent = "Enter your password.";
    valid = false;
  }
  if (!valid) return;
  submitting = true;
  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  submitButton.textContent = "Logging in...";
  message.textContent = "";
  try {
    const { data, error } = await signIn(email, password);
    if (error) throw error;
    const user = data.user || await getCurrentUser();
    const roles = await getUserRoles(user.id);
    const pendingParam = new URLSearchParams(window.location.search).get("redirect");
    const redirect = resolvePostLoginRedirect(
      pendingParam,
      roles,
      sessionStorage.getItem("kaam-pending-worker") === "true"
    );
    window.location.replace(redirect);
  } catch (_) {
    message.textContent = "Email or password is incorrect, or email confirmation is still required.";
  } finally {
    submitting = false;
    submitButton.disabled = false;
    submitButton.textContent = "Log in";
  }
});
