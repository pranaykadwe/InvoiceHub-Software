# InvoiceHub deployment

## Developer showcase

Use the protected `codex/staging` preview for walkthroughs. Click **Explore demo**.
The default company is Deccan Pantry (Growth). Switch to Konkan Provisions
(Starter) to demonstrate company separation. Both companies, plan receipts
and payments are fictional. Invoice PDFs use **Sample invoice**. The demo is
a snapshot, so use the full date range when reviewing historical reports.

The staging API runs in Tokyo (Vercel hnd1) alongside the Supabase pooler.
Review the region before deploying against a different database.

The showcase requires all three settings at build and runtime.
- `VERCEL_ENV=preview` (set by Vercel)
- `MIGRATION_PREVIEW=true`
- A sensitive Preview-only `DATABASE_URL` using the `invoicehub_showcase` login
  and the same TLS verification as the API.

Only the boolean demo flag is compiled into the client. The API verifies the
PostgreSQL role, prevents writes, and binds the demo session to the single
fictional viewer. The regular account and production login paths are separate.
Keep the deployment protected. Do not promote this build to production.

For a fresh Supabase project, apply the normal migrations first. From a trusted
operator process call `installShowcase(connectedPgClient, randomHexSecret)`
in `backend/src/scripts/showcase.js` once with a dedicated owner connection
and a new 32-byte random secret encoded as hex. The transaction creates
`invoicehub_showcase` with an isolated reader, copies table definitions only
and inserts synthetic rows. Existing roles or schemas abort the installation.
Store only the restricted reader URL in Preview. Never run the local seed or
clear a business schema to reset this demo. Test with `npm test` before deploying.

## Release boundary

This repository builds the React frontend and the Express API together. The build never migrates or seeds a database. A release candidate is ready to promote only when the database, account, provider and traffic checks below pass.

The release reviewed on 15 December 2026 was based on `pranaykadwe/InvoiceHub-Software` commit `e032d2b`. The existing Vercel deployment for `invoicehub-software-zxlq` was built from `ss9899/invoicehub-software` commit `d98f523`. Both commits had the same Git tree at review time. The repositories have separate histories. Check for upstream changes before integrating this code. Pushing to the Desktop origin alone will not update that deployment.

## 1. Build and test

Use Node.js 24, npm and OpenSSL on the test machine. On Windows the test suite also detects the OpenSSL executable shipped with a standard Git for Windows installation. Tests start disposable local PostgreSQL instances. Run as a normal user.

```sh
npm ci
npm ci --prefix backend
npm ci --prefix frontend
npm test
npm run build
```

The GitHub workflow runs tests, builds the frontend and checks the three lockfiles for high severity advisories. Require these checks before merging. Keep shared database credentials out of CI.

## 2. Prepare the database separately

1. Use an isolated test database for write tests. If staging reads the existing database, restrict deployment access and use only the dedicated preview role. Obtain and verify a restorable backup before changing the shared database. Pause source writes and incoming billing webhooks before the final data comparison. Check `README.md` for the Atlas verification process. Stop on any mismatch.
2. Use a private operator shell with a verified TLS connection as the schema owner, through a direct or session connection. Run `npm run db:check --prefix backend`. Expect three matching migrations on an initialized database. Stop on an unknown migration or a checksum mismatch.
3. For pending migrations only, with authorization, run `npm run db:migrate --prefix backend` and repeat the check. Expect three matches. Review counts and old receipt values. Never run seed on a shared target.
4. For a new read-only deployment, apply [preview-role.sql](supabase/ops/preview-role.sql) once as the operator and set a strong random password privately for invoicehub_preview. This login can read the business tables, has no write privileges and cannot read OTP records or execute the billing counter function. For a separately approved writer use [runtime-role.sql](supabase/ops/runtime-role.sql) and a different password for invoicehub_api. Both roles depend on Express for company authorization. Keep owner credentials off Vercel and database credentials out of browsers. Never enable builds from untrusted branches in a project with shared database access.
5. Reconcile legacy stock ledger exceptions and confirm the starting invoice allowance policy before activating a paid plan. No plan is activated by these scripts. Decide which administrators should retain access. Hosted deployments reject the seeded demo administrator. Rotate previously shared passwords and update private operator connections.

## 3. Configure Vercel

Use a protected staging deployment first. Select the repository containing the reviewed changes, set the project Root Directory to the repository root and use Node.js 24. Remove dashboard command overrides that build only the frontend. The root [vercel.json](vercel.json) installs both packages and routes `/api/*` to the Node function. Other application URLs serve the React router. Leave `VITE_API_BASE_URL` unset. Never place secrets in variables starting with `VITE_`.

Set the following per environment, keeping Preview and Production separate.

| Setting | Value |
| --- | --- |
| NODE_ENV | production |
| DATABASE_URL | Server-only transaction pooler URI using the dedicated role, port 6543, database postgres and only the query parameter `sslmode=verify-full`. For the shared pooler use `invoicehub_preview.PROJECT_REF` for read-only mode and `invoicehub_api.PROJECT_REF` for a writer. URL-encode the password. |
| DATABASE_CA_PEM | Public CA certificate from the database provider when needed for verification. Use the PEM contents, not a Windows file path. |
| JWT_SECRET | Independent random secret of at least 32 characters. A new key signs out existing sessions. |
| FRONTEND_URL | Exact HTTPS origin of the app. Comma-separated origins are accepted. No paths or wildcards. |
| MIGRATION_PREVIEW | `true` for staging and while verifying production. Switch the login and mode together for an approved production writer. Vercel Preview always requires true. |
| ALLOW_TEST_OTP | false |
| FAST2SMS_API_KEY | Required to register accounts and send phone recovery codes. Email-only recovery is unavailable. |
| RAZORPAY_WEBHOOK_SECRET | Required to process real subscription events. Keep operator API keys in the offline quote environment. |

Run `npm run config:check --prefix backend` with the intended runtime configuration in a secure shell. Run `npm run db:check --prefix backend` separately as the operator because the preview login cannot read migration history. Resolve any failures. Confirm the project has access to the intended database and approved origins. Use [Supabase's connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres) and [Vercel's project configuration reference](https://vercel.com/docs/project-configuration/vercel-json).

## 4. Verify and promote

- Check dashboard refreshes, static assets and `/api/health` on the preview URL. Expect a PostgreSQL health response. Login with a designated non-demo user, inspect only assigned companies, confirm a PDF opens and check that writes return 503 in preview.
- Run write tests in an isolated staging database with the standalone API or a dedicated test project. Test stock receipt, invoice edit and cancellation, payment, report, reversal and subscription limits. Configure authentication request limits at the hosting edge. Confirm SMS delivery with an approved test account and verify signed test webhooks following [billing instructions](backend/BILLING.md).
- Adding or assigning users is temporarily disabled. Arrange a reviewed support process for accounts without phone recovery before inviting users. Confirm these limits with the business.
- After final reconciliation, enable exactly one writer. Keep the previous release and backup. Monitor errors, failed payment events and invoice counts. If needed, return to read-only mode, stop webhooks and reconcile writes made since cutover before restoring the previous deployment. Preserve the extra nullable columns and receipt history.

Local compatibility mode permits read-only viewing against the pre-reversal database. Hosted builds require the new columns and restricted login. The read-only mode blocks API mutations, including webhooks. It does not prevent an operator from using independent database administration commands.
