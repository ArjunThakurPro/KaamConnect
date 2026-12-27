# Kaam Connect

Kaam Connect is a local-services marketplace that helps customers discover,
compare, and book skilled workers. It includes customer, worker, and
administrator experiences for profiles, availability, service areas, bookings,
notifications, reviews, and worker verification.

The platform does not collect or process payments. Workers record whether a
cash payment was received after a completed job.

## Features

- Customer registration and login
- Worker registration, profile, portfolio, availability, and service areas
- Worker discovery, location matching, categories, and recommendations
- Booking requests, status updates, and customer/worker dashboards
- Reviews, favourites, notifications, and address management
- Admin dashboards, user and worker management, verification, and audit logs
- English and Hindi interface localization
- Supabase authentication and PostgreSQL-backed data access

## Technology stack

- Frontend: HTML5, CSS3, JavaScript ES modules
- Backend/data: Supabase Auth, Postgres, Row Level Security, SQL migrations
- Serverless: Netlify Functions
- Static server/build: Python and Node.js
- Mapping: Leaflet
- Tests: Node.js test runner
- Supporting tools: Python and Java utilities

## Project structure

- `public/`: deployable HTML, CSS, JavaScript, localization, and static assets
- `netlify/functions/`: trusted server-side Netlify functions
- `supabase/`: schema, migrations, policies, fixes, and seed data
- `tools/`: production build, Python server, and Java/Python utilities
- `tests/`: frontend, service, location, booking, and database checks
- `docs/`: architecture and operational documentation
- `.vscode/`: VS Code workspace settings

## Installation

### Prerequisites

- Git
- Python 3.8 or later
- Node.js and npm for builds and the test runner

### Setup

```powershell
git clone <your-private-repository-url>
cd My_Converted
npm install
Copy-Item .env.example .env
```

`.env` is ignored by Git. It is optional local reference configuration; the
browser application must never receive private credentials.

## Supabase configuration

1. Create a Supabase project.
2. Copy the Project URL and browser-safe publishable (or legacy anon) key.
3. Place the browser-safe values in Netlify environment variables:

   ```text
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
   ```

4. Apply the reviewed migrations in `supabase/migrations/` through the Supabase
   SQL editor or CLI.
5. Confirm that Row Level Security is enabled for every table containing user data.

Never commit or expose a Supabase `service_role` key, secret key, database
password, or private token. Keep trusted credentials only in server-side
environment settings such as Netlify Functions. The `.env.example` file contains
placeholder values only.

## Local development

Start the included static server:

```powershell
python tools/python/server.py
```

Or use the npm convenience command:

```powershell
npm run dev
```

Open `http://127.0.0.1:8000/`. Use `Ctrl+C` to stop the server. Set `HOST` or
`PORT` environment variables to change the listening address.

Build the production output:

```powershell
npm run build
```

Run the test suite:

```powershell
npm test
```

The build copies `public/` into `dist/` and generates browser-safe Supabase
configuration. `dist/`, dependencies, logs, environment files, and local caches
are excluded from Git.

## Deployment

The repository includes a Netlify configuration in `netlify.toml`.

1. Create a private GitHub repository and push the reviewed initial commit.
2. Import the repository in Netlify.
3. Configure `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in Netlify environment
   variables.
4. Keep any Netlify server-only secrets in Netlify environment settings, not in
   source files or browser JavaScript.
5. Use the following build settings:

   ```text
   Build command: npm run build
   Publish directory: dist
   Functions directory: netlify/functions
   ```

Review `docs/deployment.md`, `docs/deployment-checklist.md`, and
`docs/security.md` before production deployment.

## Security and source control

- Keep `.env` and private environment variants out of Git.
- Never commit credentials, database backups, private API keys, or real user data.
- Never commit worker verification documents or customer information.
- Review `.gitignore` and run secret scans before every push.
- Use reviewed, timestamped SQL migrations for database changes.
