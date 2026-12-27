import { logoutUser } from "./session.js";

export async function handleLogout(event) {
  event?.preventDefault();
  try {
    await logoutUser({ redirect: "/pages/auth/login.html" });
  } catch (_) {
    window.location.replace("/pages/auth/login.html");
  }
}
