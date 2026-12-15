# InvoiceHub

InvoiceHub uses a React frontend and an Express API backed by PostgreSQL. The API keeps the existing account IDs, password hashes, JWT login and company permissions. Its Mongoose schemas handle validation and relationship loading. The application stores data in PostgreSQL, with a separate MongoDB client used only by the importer.

See [deployment and rollback instructions](DEPLOYMENT.md) for the root Vercel project, Supabase role and checks.

## Run locally

Use Node.js 24, and PostgreSQL 17 or a Supabase project. From the project root run `npm ci`, `npm ci --prefix backend` and `npm ci --prefix frontend`.

Copy `backend/.env.example` to `backend/.env` if needed. Configure a strong random `JWT_SECRET`, `DATABASE_URL`, and the permitted frontend origins in `FRONTEND_URL`. Keep database credentials in the backend only. For Supabase use the server connection from Connect, TLS verification and a CA file available on the machine running the server. Set `HOST` for the deployment platform when it requires an external interface. The local default is loopback.

Run `npm run db:migrate --prefix backend` once with schema-owner credentials, then `npm run dev`. The default frontend is http://localhost:5173 and the API health check is http://127.0.0.1:5000/api/health. For frontend and backend tests run `npm test` at the root with OpenSSL available. Tests start disposable local PostgreSQL instances. Use `npm run seed` only for a separate empty local demo database.

For a read-only migration preview set `MIGRATION_PREVIEW=true` on the server process. This permits login and reads, and blocks write requests including webhooks. The local API defaults to read-only for a remote database. Hosted deployments require an explicit mode. Set it to false only on the approved writer after cutover.

The API requires a configured Fast2SMS integration to deliver phone codes. Email delivery is unavailable. Only local, non-production databases can use `ALLOW_TEST_OTP=true`. See [billing configuration](backend/BILLING.md) for the merchant integration.

## Migrating from Atlas

1. Back up the source and pause writes, including webhooks, during the final transfer. Keep the original database intact for rollback. Use an expiring read-only MongoDB account scoped to the source database.
2. From `backend`, supply `MIGRATION_SOURCE_URI` and `MIGRATION_SOURCE_DB` via a secure shell environment and run `npm run db:import -- --inspect` to check the mapping and counts. Set `DATABASE_URL` to the intended destination and apply `npm run db:migrate`. The SQL files in `supabase/migrations` are tracked by this command. Do not apply them twice with a different migration runner.
3. Run `npm run db:import` followed by `npm run db:import -- --verify`. The importer is for small datasets that fit in memory. It compares each field after converting ObjectIds to text and dates to UTC. Unknown fields, differing existing rows, additional rows, or a changing source abort the transaction. The verify command checks without inserting records. Stop and reconcile any differences before switching traffic.
4. Configure the backend runtime with its own PostgreSQL connection, matching server-side environment variables and a trusted CA available on the host. Preserve the production JWT secret to keep existing sessions. Deploy the updated backend, verify the health check and application reads, then resume writes on only one system. Revoke the temporary source login and remove import credentials.
5. Before any new writes, rollback can use the previous release with the untouched MongoDB source. After new writes first reconcile the changes. No ongoing sync is enabled.

Tables are in the private `invoicehub` schema. Read-only deployments use the invoicehub_preview role. Writable deployments use invoicehub_api with separate permissions for the billing function. Browser clients only use the Express API. Never publish a database password or service key in Vite variables.
