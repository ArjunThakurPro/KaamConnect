import { getSession, getUserRoles, getCurrentUser } from "./session.js";
import { resolveRoleHome } from "./auth-guard.js";

async function handleCallback() {
  const title = document.querySelector("#callback-title");
  const message = document.querySelector("#callback-message");
  const params = new URLSearchParams(window.location.search);
  if (params.get("error")) {
    title.textContent = "Verification link expired";
    message.textContent = "This verification link is invalid or has expired. Request a new email.";
    message.className = "auth-message";
    return;
  }
  try {
    const session = await getSession();
    if (!session) {
      title.textContent = "Email verified";
      message.textContent = "Your account has been verified. Please log in.";
      message.className = "auth-message success";
      return;
    }
    const user = await getCurrentUser();
    const roles = await getUserRoles(user.id);
    title.textContent = "Verification successful";
    message.textContent = "Your account is ready.";
    message.className = "auth-message success";
  } catch (_) {
    title.textContent = "Could not verify account";
    message.textContent = "The link may be invalid or expired. Please request a new email.";
  }
}
handleCallback();
