export function renderAdminShell(activePage = "dashboard") {
  const items = [
    ["dashboard","Overview","dashboard.html"],["users","Customers","manage-users.html"],
    ["workers","Workers","manage-workers.html"],["verification","Worker Verification","verification.html"],
    ["bookings","Bookings","bookings.html"],["categories","Service Categories","categories.html"],
    ["complaints","Complaints","complaints.html"],["reviews","Reviews","reviews.html"],
    ["notifications","Notifications","notifications.html"],["analytics","Analytics","analytics.html"],
    ["audit","Audit Logs","audit-logs.html"],["settings","Settings","settings.html"]
  ];
  const icons = {
    dashboard: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="5" rx="1"/><rect x="13" y="10" width="8" height="11" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c.5-4 3-6 7-6s6.5 2 7 6m1-13a4 4 0 0 1 0 8m2 1c2 .8 3 2 3 4"/>',
    workers: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M17 11a4 4 0 1 0 0-8"/>',
    verification: '<path d="m12 22 1.8-1.1 2.1.1 1-1.9 1.9-1 .1-2.1L20 14l-.1-2.1 1-1.9-1.1-1.8.1-2.1-1.9-1-1-1.9-2.1.1L12 2l-1.8 1.1-2.1-.1-1 1.9-1.9 1-.1 2.1L4 10l.1 2.1-1 1.9 1.1 1.8-.1 2.1 1.9 1 1 1.9 2.1-.1L12 22Z"/><path d="m8.5 12 2.2 2.2 4.8-4.8"/>',
    bookings: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
    categories: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',
    complaints: '<path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.9-5.6A8.5 8.5 0 1 1 21 11.5Z"/><path d="M12 8v4m0 3h.01"/>',
    reviews: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
    notifications: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4"/>',
    analytics: '<path d="M3 3v18h18M8 15l4-4 3 3 6-7"/>',
    audit: '<path d="M4 4h16v16H4zM8 8h8m-8 4h8m-8 4h5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.6-1.4-2.4L7.3 15a8 8 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.6 1.4 2.4-1.4 1.1a8 8 0 0 1-.1 2Z"/>'
  };
  document.body.classList.add("admin-body");
  const sidebar = document.querySelector("#admin-sidebar");
  if (sidebar) {
    sidebar.innerHTML = `
      <div class="admin-brand"><span class="admin-brand-mark">KC</span><span class="admin-brand-text">Kaam Connect Admin</span></div>
      <div class="language-switcher sidebar-language-switcher"><button type="button" data-language="en">English</button><button type="button" data-language="hi">हिन्दी</button></div>
      <nav class="admin-nav" aria-label="Admin navigation">
        ${items.map(([key,label,file]) => `<a class="${activePage === key ? "active" : ""}" href="${file}"><svg class="admin-nav-icon" viewBox="0 0 24 24" aria-hidden="true">${icons[key]}</svg><span class="admin-nav-label">${label}</span></a>`).join("")}
        <a href="#" id="admin-sidebar-logout"><svg class="admin-nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5m5 5H3m9-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></svg><span class="admin-nav-label">Logout</span></a>
      </nav>`;
  }
  const navbar = document.querySelector("#admin-navbar");
  if (navbar) {
    navbar.innerHTML = `
      <button class="icon-button" id="admin-sidebar-toggle" type="button" aria-label="Toggle sidebar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>
      <div class="admin-search"><input id="admin-global-search" type="search" placeholder="Search administration" aria-label="Global search"></div>
      <div class="admin-nav-actions">
        <div class="language-switcher" aria-label="Language"><button type="button" data-language="en">English</button><button type="button" data-language="hi">हिन्दी</button></div>
        <button class="icon-button" type="button" aria-label="Notifications"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4"/></svg></button>
        <button class="icon-button" id="admin-profile-button" type="button">Admin</button>
      </div>`;
  }
  document.querySelector("#admin-sidebar-toggle")?.addEventListener("click", () => {
    if (window.matchMedia("(max-width: 700px)").matches) {
      document.querySelector("#admin-sidebar")?.classList.toggle("mobile-open");
      document.querySelector("#mobile-overlay")?.classList.toggle("open");
    } else {
      document.querySelector("#admin-sidebar")?.classList.toggle("collapsed");
      document.querySelector(".admin-main")?.classList.toggle("expanded");
    }
  });
  document.querySelector("#mobile-overlay")?.addEventListener("click", () => {
    document.querySelector("#admin-sidebar")?.classList.remove("mobile-open");
    document.querySelector("#mobile-overlay")?.classList.remove("open");
  });
}
