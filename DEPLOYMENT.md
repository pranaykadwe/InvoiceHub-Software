# InvoiceHub deployment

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

1. Test in a separate staging project first. Obtain and verify a restorable backup before changing the shared database. Pause source writes and incoming billing webhooks before the final data comparison. Check `README.md` for the Atlas verification process. Stop on any mismatch.
2. Use a private operator shell with a verified TLS connection as the schema owner, through a direct or session connection. Run `npm run db:check --prefix backend`. On the reviewed database, migrations 1 and 2 matched and only `202612120003_stock_inward_reversal.sql` was pending. It adds nullable reversal time and actor fields to stock receipts. Stop if the migration list differs.
3. With authorization, run `npm run db:migrate --prefix backend` and repeat the check. Expect three matches. Review counts and old receipt values. Never run seed on a shared target.
4. With authorization, run [runtime-role.sql](supabase/ops/runtime-role.sql) once as the operator. It creates a dedicated login without a password. Set a new random password separately using a secure administrator tool such as the interactive psql command `\password invoicehub_api`. Keep schema-owner credentials off Vercel. The role has backend-wide business table permissions. The API enforces company boundaries. Do not expose this role to browsers or grant it to Supabase client roles.
5. Reconcile legacy stock ledger exceptions and confirm the starting invoice allowance policy before activating a paid plan. No plan is activated by these scripts. Decide which administrators should retain access. Hosted deployments reject the seeded demo administrator. Rotate previously shared passwords and update private operator connections.

## 3. Configure Vercel

Use a protected staging deployment first. Select the repository containing the reviewed changes, set the project Root Directory to the repository root and use Node.js 24. Remove dashboard command overrides that build only the frontend. The root [vercel.json](vercel.json) installs both packages and routes `/api/*` to the Node function. Other application URLs serve the React router. Leave `VITE_API_BASE_URL` unset. Never place secrets in variables starting with `VITE_`.

Set the following per environment, keeping Preview and Production separate.

| Setting | Value |
| --- | --- |
| NODE_ENV | production |
| DATABASE_URL | Server-only transaction pooler URI using the dedicated role, port 6543, database postgres and only the query parameter `sslmode=verify-full`. For the shared pooler the username is `invoicehub_api.PROJECT_REF`. URL-encode the password. |
| DATABASE_CA_PEM | Public CA certificate from the database provider when needed for verification. Use the PEM contents, not a Windows file path. |
| JWT_SECRET | Independent random secret of at least 32 characters. A new key signs out existing sessions. |
| FRONTEND_URL | Exact HTTPS origin of the app. Comma-separated origins are accepted. No paths or wildcards. |
| MIGRATION_PREVIEW | `true` for staging and while verifying production. Set `false` only after write cutover approval on production. |
| ALLOW_TEST_OTP | false |
| FAST2SMS_API_KEY | Required to register accounts and send phone recovery codes. Email-only recovery is unavailable. |
| RAZORPAY_WEBHOOK_SECRET | Required to process real subscription events. Keep operator API keys in the offline quote environment. |

Run `npm run config:check --prefix backend` and `npm run db:check --prefix backend` with the intended runtime configuration in a secure shell. Resolve any failures. Confirm the project has access to the intended database and approved origins. Use [Supabase's connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres) and [Vercel's project configuration reference](https://vercel.com/docs/project-configuration/vercel-json).

## 4. Verify and promote

- Check dashboard refreshes, static assets and `/api/health` on the preview URL. Expect a PostgreSQL health response. Login with a designated non-demo user, inspect only assigned companies, confirm a PDF opens and check that writes return 503 in preview.
- Run write tests in an isolated staging database with the standalone API or a dedicated test project. Test stock receipt, invoice edit and cancellation, payment, report, reversal and subscription limits. Configure authentication request limits at the hosting edge. Confirm SMS delivery with an approved test account and verify signed test webhooks following [billing instructions](backend/BILLING.md).
- Adding or assigning users is temporarily disabled. Arrange a reviewed support process for accounts without phone recovery before inviting users. Confirm these limits with the business.
- After final reconciliation, enable exactly one writer. Keep the previous release and backup. Monitor errors, failed payment events and invoice counts. If needed, return to read-only mode, stop webhooks and reconcile writes made since cutover before restoring the previous deployment. Preserve the extra nullable columns and receipt history.

Local compatibility mode permits read-only viewing against the pre-reversal database. Hosted builds require the new columns and restricted login. The read-only mode blocks API mutations, including webhooks. It does not prevent an operator from using independent database administration commands.
