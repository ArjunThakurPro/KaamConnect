import { getSession, getCurrentUser, getUserRoles, onAuthStateChange, logoutUser } from "../auth/session.js";
import { getOwnProfile } from "../services/user-service.js";
import { resolveRoleHome } from "../auth/auth-guard.js";

export async function renderNavbar() {
  const header = document.querySelector("#site-header");
  if (!header) return;
  header.innerHTML = `
    <div class="container navbar">
      <a class="brand" href="index.html" aria-label="Kaam Connect home"><span class="brand-mark">KC</span><span><span class="brand-kaam">Kaam</span> <span class="brand-connect">Connect</span></span></a>
      <nav class="nav-center" aria-label="Main navigation">
        <a class="active" href="index.html" data-i18n="nav.home">Home</a><a href="pages/services.html" data-i18n="nav.services">Services</a><a href="#how-it-works" data-i18n="nav.how">How It Works</a><a href="pages/worker/registration.html" data-i18n="nav.worker">Become a Worker</a>
      </nav>
      <div class="nav-actions">
        <button class="nav-location" id="nav-location-trigger" type="button" aria-haspopup="dialog"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg><span id="nav-location-label">Mathura</span></button>
        <div class="language-switcher" aria-label="Language"><button type="button" data-language="en">English</button><button type="button" data-language="hi">हिन्दी</button></div>
        <a class="nav-login" href="pages/auth/login.html" data-i18n="nav.login">Login</a><a class="nav-signup" href="pages/auth/register.html" data-i18n="nav.signup">Sign Up</a>
      </div>
      <button class="nav-hamburger" type="button" aria-expanded="false" aria-controls="mobile-menu" aria-label="Open menu"><span></span><span></span><span></span></button>
    </div>`;
  const mobileMenu = document.createElement("div");
  mobileMenu.id = "mobile-menu";
  mobileMenu.className = "mobile-menu";
  mobileMenu.innerHTML = `<a href="index.html" data-i18n="nav.home">Home</a><a href="pages/services.html" data-i18n="nav.services">Services</a><a href="#how-it-works" data-i18n="nav.how">How It Works</a><a href="pages/worker/registration.html" data-i18n="nav.worker">Become a Worker</a><div class="language-switcher"><button type="button" data-language="en">English</button><button type="button" data-language="hi">हिन्दी</button></div>`;
  header.appendChild(mobileMenu);
  header.querySelector(".nav-hamburger").addEventListener("click", (event) => {
    const open = mobileMenu.classList.toggle("open");
    event.currentTarget.setAttribute("aria-expanded", String(open));
  });
  await refreshNavbarAuth();
  onAuthStateChange(() => refreshNavbarAuth());
}

async function refreshNavbarAuth() {
  const navActions = document.querySelector(".nav-actions");
  if (!navActions) return;
  const languageSwitcher = navActions.querySelector(".language-switcher")?.outerHTML || "";
  try {
    const session = await getSession();
    if (!session) return;
    const user = await getCurrentUser();
    const roles = await getUserRoles(user.id);
    const profile = await getOwnProfile(user.id).catch(() => null);
    const name = profile?.full_name || user.user_metadata?.full_name || user.email?.split("@")[0] || "User";
    const image = profile?.profile_image;
    const avatar = image
      ? `<img src="${image}" alt="" width="36" height="36">`
      : `<span>${String(name).charAt(0).toUpperCase()}</span>`;
    let workerLink = "";
    if (roles.includes("worker") && roles.includes("customer")) {
      workerLink = `<a class="nav-login" href="/pages/customer/dashboard.html">Switch to Customer</a><a class="nav-login" href="/pages/worker/dashboard.html">Switch to Worker</a>`;
    } else if (roles.includes("worker")) {
      workerLink = `<a class="nav-login" href="/pages/worker/dashboard.html">Switch to Worker</a>`;
    } else if (roles.includes("customer")) {
      workerLink = `<a class="nav-login" href="/pages/worker/registration.html">Become a Worker</a>`;
    }
    const adminLink = roles.includes("admin") ? `<a class="nav-login" href="/pages/admin/dashboard.html">Admin</a>` : "";
    navActions.innerHTML = `
      ${languageSwitcher}${workerLink}${adminLink}
      <a class="profile-menu" href="${resolveRoleHome(roles)}" aria-label="Open dashboard"><span class="profile-avatar">${avatar}</span><span class="profile-name">${escapeHtml(name)}</span></a>
      <button type="button" class="nav-login nav-logout">Logout</button>`;
    navActions.querySelector(".nav-logout")?.addEventListener("click", () => logoutUser({ redirect: "/pages/auth/login.html" }));
  } catch (_) {}
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[char]));
}
