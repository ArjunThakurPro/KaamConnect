export function renderWorkerSidebar(active) {
  const host = document.querySelector("#worker-sidebar");
  if (!host) return;
  const links = [
    ["dashboard", "Dashboard", "dashboard.html"],
    ["requests", "Job Requests", "job-requests.html"],
    ["jobs", "My Jobs", "my-jobs.html"],
    ["services", "My Services", "services.html"],
    ["areas", "Service Areas", "service-areas.html"],
    ["availability", "Availability", "availability.html"],
    ["portfolio", "Portfolio", "portfolio.html"],
    ["reviews", "Reviews", "reviews.html"],
    ["verification", "Verification", "verification.html"],
    ["notifications", "Notifications", "notifications.html"],
    ["profile", "My Profile", "profile.html"]
  ];
  const icons = {
    dashboard: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="5" rx="1"/><rect x="13" y="10" width="8" height="11" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/>',
    requests: '<path d="M4 5h16M4 12h16M4 19h16"/><circle cx="8" cy="5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="10" cy="19" r="1"/>',
    jobs: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3m-13 5h18m-11 0v2h4v-2"/>',
    services: '<path d="m14 6 4 4M4 20l4-.8L19 8a2.8 2.8 0 0 0-4-4L4 15l0 5Z"/>',
    areas: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    availability: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m4 4-3 3-2-2"/>',
    portfolio: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    reviews: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
    verification: '<path d="m12 22 1.8-1.1 2.1.1 1-1.9 1.9-1 .1-2.1L20 14l-.1-2.1 1-1.9-1.1-1.8.1-2.1-1.9-1-1-1.9-2.1.1L12 2l-1.8 1.1-2.1-.1-1 1.9-1.9 1-.1 2.1L4 10l.1 2.1-1 1.9 1.1 1.8-.1 2.1 1.9 1 1 1.9 2.1-.1L12 22Z"/><path d="m8.5 12 2.2 2.2 4.8-4.8"/>',
    notifications: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4"/>',
    profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>'
  };
  host.innerHTML = `<a class="customer-brand" href="../../index.html"><span class="brand-mark">KC</span><span><span class="brand-kaam">Kaam</span> <span class="brand-connect">Connect</span></span></a><div class="language-switcher sidebar-language-switcher"><button type="button" data-language="en">English</button><button type="button" data-language="hi">हिन्दी</button></div><nav class="worker-nav" aria-label="Worker navigation">${links.map(([key, label, href]) => `<a href="${href}" class="${active === key ? "active" : ""}" data-page="${key}"><svg class="worker-nav-icon" viewBox="0 0 24 24" aria-hidden="true">${icons[key]}</svg><span class="worker-nav-label">${label}</span><span class="nav-count" data-nav-count="${key}" hidden>0</span></a>`).join("")}<a href="../customer/dashboard.html" id="switch-to-customer"><svg class="worker-nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg><span class="worker-nav-label">Switch to Customer</span></a><button type="button" id="worker-logout"><svg class="worker-nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5m5 5H3m9-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></svg><span class="worker-nav-label">Logout</span></button></nav>`;
}
