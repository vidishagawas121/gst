# Prj_shop — Modern MERN GST Billing & Inventory ERP

Complete full-stack MERN migration of the legacy Visual Basic 6.0 + Microsoft Access (`SARVAR.mdb`) + Crystal Reports GST Billing, Inventory, and Accounting ERP for plywood, timber, laminate, and hardware businesses.

> **Original Legacy Assets:** All original files in `d:\GST AG PLY\` (`SARVAR.mdb`, `DB1`, `user`, `GST INVOICE.exe`, `GST 2024-25.exe`, 82 `.rpt` files, `LOGO.jpg`, logs) remain untouched and preserved as a read-only source.

---

## Project Structure

```text
mern-erp/
├── client/     # React 19 + Vite + TypeScript + Tailwind CSS + TanStack Query + Recharts
├── server/     # Node.js + Express + TypeScript + Mongoose + PDFKit + ExcelJS + Vitest
├── docs/       # Phase 1 analysis, DB mapping, feature checklist, architecture, API docs
├── scripts/    # Read-only Access extraction script & migration summary reports
├── uploads/    # Uploaded company logos & temporary CSV imports
└── exports/    # Generated database JSON backups
```

---

## Prerequisites
- **Node.js** v20+ (verified on v24.15.0)
- **MongoDB** 7+ / 8+ running locally on `127.0.0.1:27017`
- **Windows 32-bit Jet OLEDB** (`Microsoft.Jet.OLEDB.4.0`) only if re-running `scripts/extract-access.ps1` against `SARVAR.mdb`.

---

## Installation & Setup

### 1. Configure Environment
Copy `server/.env.example` to `server/.env` and customize `JWT_SECRET` for production:
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/gst_ply_erp
JWT_SECRET=change_this_to_a_strong_random_secret_in_production
JWT_EXPIRES_IN=12h
CLIENT_URL=http://localhost:5173
```

### 2. Install Dependencies
```powershell
cd "d:\GST AG PLY\mern-erp\server"; npm install
cd "d:\GST AG PLY\mern-erp\client"; npm install
```

### 3. Seed Default Roles, Admin & Warehouses
```powershell
cd "d:\GST AG PLY\mern-erp\server"
npm run seed
```
Default login created by seed:
- **Username:** `admin`
- **Password:** `Admin@123` (change immediately in production)

### 4. Migrate Legacy Access Data (`SARVAR.mdb` → MongoDB)
1. Extract read-only from `SARVAR.mdb` to JSON:
   ```powershell
   & "d:\GST AG PLY\mern-erp\scripts\extract-access.ps1"
   ```
2. Import & reconcile into MongoDB (safe & idempotent via `legacyRef`):
   ```powershell
   cd "d:\GST AG PLY\mern-erp\server"
   npm run migrate
   ```
   Check `scripts/migration-report.json` for reconciliation counts and totals.

---

## Running the Application

### Development
In terminal 1 (Backend API on `:5000`):
```powershell
cd "d:\GST AG PLY\mern-erp\server"
npm run dev
```
In terminal 2 (Frontend Vite on `:5173`, proxies `/api` to `:5000`):
```powershell
cd "d:\GST AG PLY\mern-erp\client"
npm run dev
```
Open `http://localhost:5173` in your browser.

### Production Build
```powershell
cd "d:\GST AG PLY\mern-erp\server"; npm run build; npm start
cd "d:\GST AG PLY\mern-erp\client"; npm run build
```

---

## Running Automated Tests
Tests run against an isolated `gst_ply_erp_test` database and automatically clean up:
```powershell
cd "d:\GST AG PLY\mern-erp\server"
npm test
```

---

## Backup & Restore
- Navigate to **UTILITIES → Database Backup** or **Restore Database**.
- Backups export full MongoDB collections as JSON into `exports/`.
- Restoring requires explicit `RESTORE` confirmation and admin approval permission, and replaces existing database collections.
