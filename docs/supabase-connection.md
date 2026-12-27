# Supabase connection

## Configure the project

Open `public/js/config/config.js` and set:

- `SUPABASE_URL` to the HTTPS Project URL shown in Supabase under **Project Settings → API**.
- `SUPABASE_PUBLISHABLE_KEY` to the project's publishable key from the same page. A legacy `anon` key is also supported.

The URL and publishable key are intended for browser use. Never put a service-role key, database password, or other secret in `public/` or in browser code. Keep Row Level Security enabled.

The shared browser client is initialized in `public/js/config/supabase.js`. It uses Supabase JavaScript SDK v2 as an ES module from esm.sh, so this static site does not need a framework or a bundled build step.

## Run locally

From the project root, run either:

```powershell
python tools/python/server.py
```

or:

```powershell
npm run dev
```

Then open <http://127.0.0.1:5500/>. The Python server serves files only from `public/` and supports the site's JavaScript modules, CSS, and images.

## Test the connection

Open <http://127.0.0.1:5500/test-connection.html>. The page checks client initialization, database access, active service categories, and Supabase authentication initialization. It loads real rows from `public.service_categories` and provides a retry button. No key is displayed.

An empty category list means the database responded but has no active rows; apply the seed data if categories are expected. The `service_categories` table must have the schema and public read policy defined by the project SQL. Do not disable RLS to make this check pass.

The same static files can be published by Netlify using the existing `netlify.toml`; no server-side secrets or deployment changes are required.

## Common errors

- **Configuration incomplete or invalid URL:** Check for typos and use the HTTPS Project URL, without a table path or trailing route.
- **Publishable key format or key rejected:** Copy the publishable key for the same project into `config.js`. Do not substitute a service-role key.
- **Could not reach Supabase:** Check internet access, project URL, and project availability.
- **Table not found:** Apply the project schema/migrations to the Supabase project.
- **Database access denied:** Confirm the `anon` role has SELECT privileges and the active-category SELECT policy is in place. Keep RLS enabled.
- **No active categories:** The connection is working, but the query returned no active rows. Check that categories exist and have `is_active = true`.

## Before production

The diagnostic page is not needed by the application. Before production, remove `public/test-connection.html` and `public/js/test-connection.js` (and any links you add to the diagnostic page). Keep `public/js/config/config.js`, `public/js/config/supabase.js`, and `public/js/services/category-service.js` if the app uses the shared Supabase connection or category service.
