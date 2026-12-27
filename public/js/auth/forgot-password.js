import { resetPassword } from "../services/auth-service.js";
import { isValidEmail, validationMessage } from "../utils/validation.js";

const form = document.querySelector("#forgot-form");
const message = document.querySelector("#forgot-message");
form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = form.querySelector('[type="submit"]');
  const email = document.querySelector("#email").value.trim();
  if (!isValidEmail(email)) {
    message.textContent = validationMessage("invalidEmail");
    return;
  }
  button.disabled = true;
  message.textContent = "";
  try {
    await resetPassword(email);
    message.textContent = "If an account exists for this email, password reset instructions have been sent.";
    message.className = "auth-message success";
  } catch (_) {
    message.textContent = "We could not send a reset link. Check your connection and try again.";
    message.className = "auth-message error";
  } finally {
    button.disabled = false;
  }
});
