import { getSession, getUserRoles, getCurrentUser, requireSupabase } from "./session.js";
import { resolveRoleHome } from "./navigation.js";

export { resolveRoleHome };

export async function requireAuth() {
  const session = await getSession();
  if (!session) {
    const redirect = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.replace(`/pages/auth/login.html?redirect=${redirect}`);
    return null;
  }
  const { data: active, error } = await requireSupabase().rpc("is_account_active");
  if (error) throw error;
  if (!active) {
    window.location.replace("/pages/auth/login.html?account=suspended");
    return null;
  }
  return session;
}

export async function requireRole(allowedRoles) {
  const session = await requireAuth();
  if (!session) return null;
  const user = await getCurrentUser();
  const roles = await getUserRoles(user.id);
  const allowed = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  if (!allowed.some((role) => roles.includes(role))) {
    window.location.replace(resolveRoleHome(roles));
    return null;
  }
  return { user, roles };
}

