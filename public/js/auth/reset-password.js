import { updatePassword } from "../services/auth-service.js";
import { getSession } from "./session.js";
import { validationMessage } from "../utils/validation.js";

const form = document.querySelector("#reset-form");
const message = document.querySelector("#reset-message");

document.querySelectorAll("[data-password-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    const input = document.querySelector(`#${button.dataset.passwordToggle}`);
    const reveal = input.type === "password";
    input.type = reveal ? "text" : "password";
    button.textContent = reveal ? "Hide" : "Show";
  });
});

getSession().catch(() => null);

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = document.querySelector("#password").value;
  const confirmation = document.querySelector("#confirm-password").value;
  if (password.length < 8) {
    message.textContent = validationMessage("invalidPassword");
    return;
  }
  if (password !== confirmation) {
    message.textContent = validationMessage("passwordMismatch");
    return;
  }
  try {
    const session = await getSession();
    if (!session) throw new Error("expired");
    const { error } = await updatePassword(password);
    if (error) throw error;
    message.textContent = "Password updated successfully.";
    message.className = "auth-message success";
  } catch (_) {
    message.textContent = "This password reset link is invalid or has expired. Request a new link.";
  }
});
