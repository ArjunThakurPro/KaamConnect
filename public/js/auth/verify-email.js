import { requireSupabase } from "./session.js";

const email = sessionStorage.getItem("kaam-verification-email");
const button = document.querySelector("#resend-button");
const message = document.querySelector("#verify-message");
let cooldown = 0;
let timer;

async function resend() {
  if (!email) {
    message.textContent = "Please register first to receive a confirmation email.";
    return;
  }
  if (cooldown > 0) return;
  button.disabled = true;
  try {
    const client = requireSupabase();
    const { error } = await client.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: new URL("/pages/auth/callback.html", window.location.origin).href }
    });
    if (error) throw error;
    message.textContent = "Confirmation email sent. Please check your inbox.";
    message.className = "auth-message success";
  } catch (_) {
    message.textContent = "Could not resend the email right now. Please try again later.";
  }
  cooldown = 60;
  timer = setInterval(() => {
    cooldown -= 1;
    button.textContent = cooldown > 0 ? `Resend in ${cooldown}s` : "Resend confirmation email";
    if (cooldown === 0) {
      clearInterval(timer);
      button.disabled = false;
    }
  }, 1000);
}
button?.addEventListener("click", resend);
