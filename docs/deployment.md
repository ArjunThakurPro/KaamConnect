# Deployment

Netlify runs `npm run build`, publishes the generated `dist` directory, and
discovers functions in `netlify/functions`. The source site remains in
`public/`; the build omits `test-connection.html` and
`js/test-connection.js`. No deployment is performed by this repository setup.

1. Push the project to a private or public GitHub repository according to your
   intended source-code visibility.
2. Import the repository in Netlify and confirm the build command is
   `npm run build`, the publish directory is `dist`, and the functions
   directory is `netlify/functions`.
3. Configure only required environment variables in Netlify's site settings.
   Keep service-role keys and provider secrets server-side; do not add them to
   frontend files.
4. Configure Supabase Auth redirect URLs and Storage/database policies for the
   deployed domain before enabling user flows.
5. Review the deployment preview, security policies, and legal pages before
   publishing a production release.

Netlify security headers are configured in `netlify.toml`. The app deliberately
does not define a Content Security Policy until its required external origins
have been completely reviewed.

Some function files are scaffolds and return HTTP 501. The product does not
process payments; payment status is recorded only by the assigned worker through
the trusted Supabase RPC described in
[cash-payment-system.md](./cash-payment-system.md).
