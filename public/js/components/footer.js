export function renderFooter() {
  const footer = document.querySelector("#site-footer");
  if (!footer) return;
  footer.innerHTML = `
    <div class="container footer-grid">
      <div class="footer-brand"><a class="brand" href="index.html"><span class="brand-mark">KC</span><span><span class="brand-kaam">Kaam</span> <span class="brand-connect">Connect</span></span></a><p>Connecting local customers with skilled professionals.</p></div>
      <div class="footer-column"><h3 data-i18n="footer.company">Company</h3><a href="pages/about.html" data-i18n="footer.about">About Us</a><a href="pages/contact.html" data-i18n="footer.contact">Contact Us</a><a href="#how-it-works" data-i18n="nav.how">How It Works</a></div>
      <div class="footer-column"><h3 data-i18n="footer.customers">Customers</h3><a href="pages/customer/search-workers.html" data-i18n="footer.find">Find Workers</a><a href="pages/services.html" data-i18n="footer.services">Services</a><a href="pages/customer/my-bookings.html" data-i18n="footer.bookings">My Bookings</a></div>
      <div class="footer-column"><h3 data-i18n="footer.workers">Workers</h3><a href="pages/worker/registration.html" data-i18n="footer.register">Become a Worker</a><a href="pages/auth/login.html" data-i18n="footer.login">Worker Login</a></div>
      <div class="footer-column"><h3 data-i18n="footer.legal">Legal</h3><a href="pages/privacy-policy.html" data-i18n="footer.privacy">Privacy Policy</a><a href="pages/terms.html" data-i18n="footer.terms">Terms and Conditions</a></div>
    </div>
    <div class="container footer-bottom"><span data-i18n="footer.copyright">© 2026 Kaam Connect. All rights reserved.</span></div>`;
}
