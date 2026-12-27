export function resolveRoleHome(roles) {
  const selectedRole = typeof sessionStorage === "undefined"
    ? null
    : sessionStorage.getItem("kaam-selected-role");
  if (selectedRole && roles.includes(selectedRole)) {
    if (selectedRole === "admin") return "/pages/admin/dashboard.html";
    if (selectedRole === "worker") return "/pages/worker/dashboard.html";
    return "/pages/customer/dashboard.html";
  }
  if (roles.includes("customer")) return "/pages/customer/dashboard.html";
  if (roles.includes("worker")) return "/pages/worker/dashboard.html";
  if (roles.includes("admin")) return "/pages/admin/dashboard.html";
  return "/pages/customer/dashboard.html";
}

export function resolvePostLoginRedirect(pendingParam, roles, pendingWorker = false) {
  if (pendingWorker) return "/pages/worker/registration.html";

  if (pendingParam) {
    const url = new URL(pendingParam, "https://kaam-connect.invalid");
    const route = url.pathname.match(/^\/pages\/(customer|worker|admin)\/[a-z0-9/_-]+\.html$/i);
    if (
      url.origin === "https://kaam-connect.invalid" &&
      route &&
      roles.includes(route[1].toLowerCase())
    ) {
      return `${url.pathname}${url.search}${url.hash}`;
    }
    return resolveRoleHome(roles);
  }

  if (roles.length > 1) return "/pages/auth/select-role.html";
  return resolveRoleHome(roles);
}
