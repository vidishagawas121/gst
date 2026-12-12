# Phase 1: MERN System Architecture

## 1. Repository & Directory Layout
Original assets remain untouched in `d:\GST AG PLY\`. The MERN application lives in `d:\GST AG PLY\mern-erp\`:

```text
d:\GST AG PLY\mern-erp\
├── client/                 # React + Vite + TypeScript + Tailwind + TanStack Query
├── server/                 # Node.js + Express + TypeScript + Mongoose + PDFKit + ExcelJS
├── docs/                   # Phase 1 analysis, mapping, architecture, migration, API docs
├── scripts/                # Read-only Access inspection, migration, reconciliation, backups
├── uploads/                # Uploaded company logos / import CSVs
└── exports/                # Generated PDFs, Excel exports, JSON database backups
```

---

## 2. Backend Architecture (`server/`)
- **Runtime:** Node.js v24 + Express + TypeScript (`tsx` for dev, `tsc` for build).
- **Database:** MongoDB 8.3 via Mongoose (`127.0.0.1:27017/gst_ply_erp`).
- **Transaction Helper:** `runWithTransaction` utility that uses Mongoose `ClientSession` transactions when running on a replica set and gracefully executes sequentially with compensation guards if MongoDB is running in standalone mode.
- **Core Services:**
  - `gstCalculator.ts`: Decimal-safe (integer paise) GST & plywood `SQMTR` calculator supporting `SIZEA × SIZEB × qty`, line discounts, additional discounts, intra-state CGST+SGST vs inter-state IGST, slab aggregation, and rupee rounding.
  - `numberToWords.ts`: Indian numbering system (Crores / Lakhs / Thousands / Paise) replacing `modNumToFigure`.
  - `stockService.ts`: Atomic stock mutation + `stockMovements` ledger writer (handles warehouse locations, min-level checks, and reversal on cancellation/return).
  - `ledgerService.ts`: Party ledger & accounting journal writer (`customerLedgers`, `supplierLedgers`, `journalEntries`/`journalLines`).
  - `counterService.ts`: Atomic `findOneAndUpdate` sequence generator per `(companyId, financialYearId, docType)`.
  - `pdfService.ts`: Server-side PDF generation (A4/A5 invoices, challans, quotations, ledgers) using `pdfkit`.
  - `excelService.ts`: `.xlsx` and `.csv` report exports using `exceljs`.
  - `auditService.ts`: Immutable audit trail for auth, CRUD, cancellations, stock adjustments, and backup/restore.
  - `backupService.ts`: JSON/archive export & verified restore across MongoDB collections.
- **Security:** `helmet`, `cors`, `express-rate-limit`, `bcrypt` password hashing, `jsonwebtoken` auth middleware, `requirePermission(module, action)` RBAC middleware, `zod` request validation, centralized error handler.

---

## 3. Frontend Architecture (`client/`)
- **Framework:** React 19 + Vite + TypeScript + Tailwind CSS.
- **State & Data:** TanStack Query v5 (server state, caching, invalidation) + React Context (`AuthContext` + `CompanyFYContext` for active Company and Financial Year headers `x-company-id`, `x-fy-id`).
- **Forms & Validation:** `react-hook-form` + `zod` schemas matching backend rules.
- **UI Components:** Custom ERP component suite (light navy/slate theme, collapsible sidebar, topbar with global search, company/FY switcher, notifications, breadcrumbs, responsive data tables, print-ready A4/A5 CSS `@media print` views, Recharts analytics).

---

## 4. Multi-Company & Financial Year Scoping
Every authenticated API request carries the active `companyId` and `financialYearId` (via `x-company-id` / `x-fy-id` headers or query params, defaulting to the user's primary company and active FY). All transactional queries, invoice counters, dashboards, and reports filter strictly by `{ companyId, financialYearId }`.
