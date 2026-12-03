# V11 Estimate

Workspace app for RFQs, estimation sheets, approvals, and reporting built with Next.js (App Router), React, and TypeScript.

## Local development

```bash
cd v1-evaluate
npm install
cp .env.example .env.local   # then set DATABASE_URL, SESSION_SECRET, JWT_SECRET
npm run db:migrate
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Useful commands:

- `npm run db:migrate` — apply pending SQL migrations from `db/migrations/` (tracked in `schema_migrations`)
- `npm run lint` — run ESLint
- `npm run build` — production build
- `npm start` — run the production server after build

## Environment variables

Copy `.env.example` and set values before deploying:

- `DATABASE_URL` — Postgres connection string (required; use SSL in production/Supabase)
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` — Supabase Auth configuration (required)
- `SESSION_SECRET` — signs the web session cookie (required in production)
- `JWT_SECRET` — signs `/api/v1` access/refresh tokens (required in production)

Use long, random values and keep them private. **Never commit `.env.local` or share credentials.**

## Database & migrations

- Schema changes are managed as ordered SQL files in `db/migrations/` and applied with `npm run db:migrate` (idempotent per migration, recorded in `schema_migrations`).
- The app expects migrations to be applied (it verifies `schema_migrations` on DB access) rather than mutating schema at runtime.
- Initial migration (`0001_init`) creates core tables, indexes, default exchange rates, and counters. `0002_production_auth_hardening` adds auth/reset/throttle tables and removes any legacy seeded demo users from existing databases.

Migration `0008_estimate_ownership` stores the creator’s workspace profile ID on new estimates. Legacy estimates stored only a display name. The migration leaves their owner ID empty. For each legacy RFQ (`owner_user_id IS NULL`), confirm the creator against your records before assigning their workspace profile ID from the same organization. Organization admins can still manage those estimates. Historical submissions recorded under a role retain that attribution.

Run `npm run test:db` with `TEST_DATABASE_URL` pointing to a migrated test database to check submission concurrency and approval rollback.

Run `npm run test:e2e` for unsigned browser checks. Set `PLAYWRIGHT_BASE_URL`, `E2E_ADMIN_EMAIL`, and `E2E_ADMIN_PASSWORD` to test a completed admin account against staging, including sign-in and access to user administration. The staging account test is skipped without those credentials. On a machine with Chrome already installed, set `PLAYWRIGHT_CHANNEL=chrome`.

## Estimation sheet

Representatives use the standard cost sheet. Line managers open **Estimation sheet** and get the BRD columns (manufacturer, model, part number, specification, sourcing, freight method, and the NGN totals). The sheet scrolls sideways; a swipe cue stays up until the table moves. Local items do not receive foreign sourcing charges.

The quote analysis calculation supports the workbook's two local layouts, courier air, airport air, and sea lines. Organization admins set percentage and fixed charge defaults in **Pricing rules**. A quote line can supply freight, other charges, bank 1, delivery, installation, and rate overrides, plus applicable VAT or SONCAP. The same pricing function drives the displayed and saved NGN total. Migration `0009_quote_analysis` adds the mode rules and stores the rules and exchange rates used when a sheet is saved so subsequent rule edits do not recalculate that sheet.

## Authentication & API notes

- Web sign-in (`/login`) authenticates against Supabase Auth, then resolves the active organization-scoped workspace profile. Login throttling and lockout state are stored in Postgres. Turning off **Remember me** uses browser-session cookies. Organization users sign in with the password assigned by their Super Admin; only that Super Admin can create or reset their accounts through the app. The Super Admin can change their own password at `/change-password`.
- The app disables its self-service recovery routes. Supabase Auth also exposes recovery and password-update APIs directly to clients, so app routes alone cannot enforce a provider-wide ban on user-initiated changes. Enforce that policy in the Auth provider or move password authentication behind a server-controlled identity service before treating it as a security guarantee.
- No demo accounts are seeded. Provision the first/admin user with `node scripts/create-admin.mjs --email admin@example.com --name "Admin"` (or use the admin UI at `/admin/users` once an Admin exists).
- Password reset: `/forgot-password` requests Supabase Auth recovery email and `/reset-password` consumes the provider recovery session. Organization admins can invite colleagues by email from `/admin/users`; invited users set a password from the invitation link. Configure Supabase Auth invitation/recovery templates, redirect URLs, and SMTP before using email invitations in production. The temporary-password option remains available when email delivery is not configured.
- Exchange rates: each organization must set positive NGN-per-USD/EUR/GBP rates in **Exchange rates** before saving estimates that use those currencies. No sample foreign exchange values are supplied to new organizations.
- Bearer-token API: `/api/v1/*`. Interactive docs: [http://localhost:3000/api/docs](http://localhost:3000/api/docs). OpenAPI 1.2.0: [http://localhost:3000/api/v1/openapi.json](http://localhost:3000/api/v1/openapi.json). v1 auth/refresh tokens are DB-backed with throttling/lockout and role checks for privileged operations. Decisions support `approved`, `returned` (requires comment; reverse hierarchy), and `rejected` (total rework; locks the sheet). Sheet PUT accepts optional `preferredCurrency`.
- Health check: `GET /api/health` (returns unhealthy unless Postgres and Supabase Auth are configured).

## Provisioning, backups, and operations

- **User provisioning/role admin**: Admin-only APIs `GET/POST /api/admin/users` and `PATCH /api/admin/users/:id` plus UI `/admin/users`. CLI bootstrap: `node scripts/create-admin.mjs ...`.
- **Secrets**: rotate `SESSION_SECRET`, `JWT_SECRET`, and any exposed `DATABASE_URL`/DB passwords before production use. Keep secrets out of source control.
- **Pooling/runtimes**: the app uses Postgres.js. Its default query pipelining can hang against Supabase's shared transaction pooler, so the runtime changes a shared pooler `:6543` URL to its session-pooler `:5432` endpoint. It limits each function instance to one connection and releases idle connections within five seconds. Keep `DB_PREPARE=false` for transaction-pooler connections used by other scripts. `DB_QUERY_TIMEOUT_MS` defaults to 10000 as a client-side backstop.
- **Backup/restore**: enable automated backups (e.g. Supabase PITR/backups), test restore regularly to a staging DB, document RPO/RTO, and run `npm run db:migrate` after restore before serving traffic.
- **Observability**: auth/admin/security events emit structured JSON logs; forward logs to your platform/SIEM and alert on repeated auth failures, 429s, DB health degradation, and migration failures.

## Production readiness notes

Implemented in-repo: Postgres-backed workspace persistence with explicit migrations, signed/expiring web sessions, DB-backed users and v1 refresh tokens, login/reset throttling and account lockout, Admin user provisioning/role management APIs and UI, password reset token flow (hash stored, single-use/expiry), baseline security headers, DB-aware health check, and a self-hosted API docs page without third-party script dependencies.

Still required for real production deployments:

- **`/api/v1` data parity**: v1 estimate/sheet/workflow/rates/audit/report/dashboard operations now use the same organization-scoped Postgres repository as the workspace.
- **Password reset delivery**: configure and verify Supabase Auth email templates and SMTP in the Supabase project.
- **CSP & defense-in-depth**: add a tailored Content-Security-Policy, CSRF protections where appropriate for cookie-auth flows, and full authorization review of all workspace mutations by role/business ownership.
- **Ops**: configure log aggregation/metrics/alerting, automated backups and tested restores, and CI secrets/DB for the migration+build pipeline (`.github/workflows/ci.yml` expects `DATABASE_URL`, `SESSION_SECRET`, `JWT_SECRET`).
- **Security hygiene**: rotate any credentials/secrets ever exposed outside secure secret stores and restrict database/network access.



- run migrate : **npm run db:migrate** to sync database changes 
