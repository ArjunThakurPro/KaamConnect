import { requireAuth } from "./auth-guard.js";
import { getCurrentUser, getUserRoles } from "./session.js";

const session = await requireAuth();
if (session) initialize();

async function initialize() {
  const user = await getCurrentUser();
  const roles = await getUserRoles(user.id);
  const options = document.querySelector("#role-options");
  const message = document.querySelector("#role-message");
  const labels = { customer: "Customer dashboard", worker: "Worker dashboard", admin: "Admin dashboard" };
  const paths = { customer: "/pages/customer/dashboard.html", worker: "/pages/worker/dashboard.html", admin: "/pages/admin/dashboard.html" };
  options.innerHTML = roles.map(role =>
    `<button type="button" class="role-option" data-role="${role}">${labels[role] || role}</button>`
  ).join("");
  options.querySelectorAll("[data-role]").forEach(button => {
    button.addEventListener("click", () => {
      sessionStorage.setItem("kaam-selected-role", button.dataset.role);
      window.location.replace(paths[button.dataset.role]);
    });
  });
  if (!roles.length) message.textContent = "No authorized dashboard role was found.";
}
