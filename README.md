# InvoiceHub — Multi-Company GST Distribution & Invoicing Portal (MERN)

Full-stack MERN application (`MongoDB`, `Express.js`, `React`, `Tailwind CSS`, `Node.js`) for multi-company GST billing, field sales order management, credit tracking, warehouse stock control, and GSTR-1 / GSTR-3B reporting.

## Quick Start (Local)

1. **Install dependencies:**
   ```bash
   npm install
   npm install --prefix backend
   npm install --prefix frontend
   ```
2. **Environment:**
   - Configure `backend/.env` (`MONGO_URI`, `JWT_SECRET`, `PORT=5000`).
   - If a local MongoDB daemon is not running, the backend falls back to `mongodb-memory-server` in development and seeds demo data on startup.
3. **Seed database manually (optional):**
   ```bash
   npm run seed
   ```
4. **Run full-stack development server:**
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:5000`

## Deploying to Vercel (2 Projects: `backend/` + `frontend/`)

1. **Deploy Backend (`backend/`):**
   - Import the repo in Vercel and set **Root Directory** to `backend`.
   - Set environment variables:
     - `MONGO_URI`: MongoDB Atlas connection string
     - `JWT_SECRET`: strong random secret
     - `FRONTEND_URL`: deployed frontend URL (e.g. `https://invoicehub.vercel.app`)
     - `AUTO_SEED_FALLBACK`: `true` (auto-seeds `Demo Company` if database is empty)
   - `backend/vercel.json` routes all requests to `backend/api/index.js` (`export default app`).

2. **Deploy Frontend (`frontend/`):**
   - Import the repo in Vercel and set **Root Directory** to `frontend`.
   - Set environment variable:
     - `VITE_API_URL`: `https://<your-backend-project>.vercel.app/api`
   - `frontend/vercel.json` handles SPA rewrites so React Router paths never 404 on refresh.

## Demo Credentials
- **Email:** `admin@invoicehub.in`
- **Password:** `password123`
- **Pre-seeded Companies:** `Demo Company` (State 27 - Maharashtra) & `Apex FMCG Distributors` (State 29 - Karnataka)
