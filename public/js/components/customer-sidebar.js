export function renderCustomerSidebar(active) {
  const host = document.querySelector("#customer-sidebar");
  if (!host) return;
  const links = [
    ["dashboard","Dashboard","dashboard.html"],["search","Find Workers","search-workers.html"],["bookings","My Bookings","my-bookings.html"],["favourites","Favourites","favourites.html"],["addresses","My Addresses","addresses.html"],["reviews","My Reviews","reviews.html"],["notifications","Notifications","notifications.html"],["profile","My Profile","profile.html"]
  ];
  const icons = {
    dashboard: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10m-9 10v-6h4v6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    bookings: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
    favourites: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
    addresses: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    reviews: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
    notifications: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4"/>',
    profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>'
  };
  host.innerHTML = `<a class="customer-brand" href="../../index.html"><span class="brand-mark">KC</span><span><span class="brand-kaam">Kaam</span> <span class="brand-connect">Connect</span></span></a><div class="language-switcher sidebar-language-switcher"><button type="button" data-language="en">English</button><button type="button" data-language="hi">हिन्दी</button></div><nav class="customer-nav" aria-label="Customer navigation">${links.map(([key,label,href])=>`<a href="${href}" class="${active===key?"active":""}" data-page="${key}"><svg class="customer-nav-icon" viewBox="0 0 24 24" aria-hidden="true">${icons[key]}</svg><span>${label}</span></a>`).join("")}<a href="worker-profile.html" data-page="worker"><svg class="customer-nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14m-7-7h14"/></svg><span>Become a Worker</span></a><button type="button" id="customer-logout"><svg class="customer-nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5m5 5H3m9-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></svg><span>Logout</span></button></nav>`;
}
