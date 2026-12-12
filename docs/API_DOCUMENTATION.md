# REST API Documentation

All endpoints (except `/api/health`, `/api/auth/login`, `/api/auth/forgot-password`) require `Authorization: Bearer <token>`.
Scoped operational endpoints also read `x-company-id` and `x-fy-id` headers.

## Auth & RBAC (`/api/auth`)
- `POST /api/auth/login` — Authenticate user, return JWT + accessible companies & FYs.
- `POST /api/auth/logout` — Audit log logout event.
- `GET /api/auth/me` — Current user, active company & FY context.
- `POST /api/auth/change-password` — Update authenticated user password.
- `POST /api/auth/forgot-password` — Log password reset request.
- `GET/POST/PUT /api/auth/users` — Manage ERP users.
- `GET/POST/PUT /api/auth/roles` — Manage RBAC roles & permissions.

## Companies, Financial Years & Settings (`/api/companies`)
- `GET/POST/PUT /api/companies` — Multi-company master.
- `POST /api/companies/:id/logo` — Upload company logo (`multipart/form-data`).
- `GET/POST /api/companies/:companyId/financial-years` — Financial year management.
- `GET/PUT /api/companies/settings/active` — Invoice, GST, Inventory, Print & Notification settings.

## Masters (`/api`)
- `GET/POST/PUT/DELETE /api/customers` & `GET /api/customers/export`
- `GET/POST/PUT /api/suppliers` & `GET /api/suppliers/export`
- `GET/POST/PUT/DELETE /api/products`
- `GET/POST/DELETE /api/brands`, `/api/product-types`, `/api/sizes`
- `GET/POST /api/warehouses`

## Sales, Returns, Quotations, Estimates & Challans (`/api/sales`)
- `POST /api/sales/calculate` — Decimal-safe GST & plywood `SQMTR` preview.
- `GET/POST/PUT /api/sales` & `GET /api/sales/:id`
- `POST /api/sales/:id/cancel` — Atomic stock & ledger reversal.
- `GET /api/sales/:id/pdf?size=A4|A5` — PDFKit invoice printout.
- `POST /api/sales/:id/whatsapp` — Generate & log `wa.me` share link.
- `GET/POST /api/sales/returns` (Credit Notes with qty validation).
- `GET/POST /api/sales/quotations`, `/api/sales/estimates`, `/api/sales/challans`.

## Purchases & Purchase Returns (`/api/purchases`)
- `GET/POST /api/purchases` & `GET /api/purchases/:id` & `GET /api/purchases/:id/pdf`
- `GET/POST /api/purchases/returns` (Debit Notes).

## Inventory (`/api/inventory`)
- `GET /api/inventory` — Stock overview & valuation.
- `GET /api/inventory/low-stock` — Minimum stock alerts.
- `GET /api/inventory/ledger` — Stock movement ledger.
- `POST /api/inventory/adjustment` — Physical stock adjustment.
- `POST /api/inventory/transfer` — Inter-warehouse stock transfer.

## Accounts (`/api/accounts`)
- `GET /api/accounts/customer-ledger/:customerId`
- `GET /api/accounts/supplier-ledger/:supplierId`
- `GET /api/accounts/outstanding`
- `GET/POST /api/accounts/receipts` & `/api/accounts/payments` & `/api/accounts/vouchers`
- `GET /api/accounts/trial-balance` & `/api/accounts/financial-statements`

## Reports & Utilities (`/api/reports`, `/api/utilities`)
- `GET /api/reports/dashboard` — Live MongoDB KPIs & charts.
- `GET /api/reports/gst/summary` — GSTR-3B, B2B, B2C, HSN, Slabs.
- `GET /api/reports/:reportType?format=json|xlsx|csv` — Sales, Purchases, Stock, Site-wise, Vouchers.
- `GET /api/utilities/search?q=` — Global search.
- `POST /api/utilities/import/:entity` — CSV bulk import.
- `GET/POST /api/utilities/backups`, `GET /api/utilities/backups/:id/download`, `POST /api/utilities/backups/:id/restore`.
- `GET /api/utilities/audit-logs`, `GET /api/utilities/notifications`.
