import { requireSupabase } from "../auth/session.js";

function appOrigin() {
  return `${window.location.origin}${window.location.pathname.includes("/pages/auth/")
    ? "/"
    : ""}`;
}

export async function signUpCustomer({ fullName, email, mobile, password }) {
  const client = requireSupabase();
  return client.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: new URL("pages/auth/callback.html", appOrigin()).href,
      data: { full_name: fullName, phone: mobile }
    }
  });
}

export async function signIn(email, password) {
  return requireSupabase().auth.signInWithPassword({ email, password });
}

export async function resetPassword(email) {
  return requireSupabase().auth.resetPasswordForEmail(email, {
    redirectTo: new URL("pages/auth/reset-password.html", appOrigin()).href
  });
}

export async function updatePassword(password) {
  return requireSupabase().auth.updateUser({ password });
}
