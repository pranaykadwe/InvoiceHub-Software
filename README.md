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

## Demo Credentials
- **Email:** `admin@invoicehub.in`
- **Password:** `password123`
- **Pre-seeded Companies:** `Demo Company` (State 27 - Maharashtra) & `Apex FMCG Distributors` (State 29 - Karnataka)
