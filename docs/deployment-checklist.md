# Netlify Deployment Checklist

## Build and output

- [ ] Set the correct Git branch and confirm the repository root.
- [ ] Confirm the Netlify build command is `npm run build`.
- [ ] Confirm the publish directory is `dist` and functions directory is
  `netlify/functions`.
- [ ] Run the production build and verify `test-connection.html` and
  `js/test-connection.js` are absent from `dist`.
- [ ] Confirm `public/` remains the source tree; do not publish it directly.

## Supabase configuration

- [ ] Apply reviewed migrations in order after checking the coordinate
  preflight.
- [ ] Confirm RLS is enabled and role/actor policies are correct.
- [ ] Confirm Auth site URL, email templates, and deployed redirect URLs.
- [ ] Confirm all four Storage buckets, MIME/size limits, and access policies.
- [ ] Configure only the browser-safe project URL and publishable/legacy anon
  key in frontend configuration.
- [ ] Keep service-role keys and other private credentials server-side.

## Security and user experience

- [ ] Verify Netlify response headers on the deployment preview.
- [ ] Verify Supabase, Leaflet, map tile, and geocoding connections over HTTPS.
- [ ] Review CSP requirements before introducing a restrictive Content
  Security Policy.
- [ ] Test 320, 375, 425, 768, 1024, 1440, and 1920 pixel widths on key
  authenticated pages, not only the homepage.
- [ ] Complete the manual customer, worker, and admin workflows using isolated
  test accounts.
- [ ] Review legal, privacy, contact, English, and Hindi content.

## Release controls

- [ ] Review the Netlify preview and database permission test results.
- [ ] Confirm no payment gateway, wallet, commission, or payment collection
  path is enabled.
- [ ] Confirm this checklist is complete before deploying; this phase does not
  authorize or perform deployment.
