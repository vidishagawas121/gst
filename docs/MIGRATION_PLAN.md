# Phase 1: Access-to-MongoDB Migration Plan

## 1. Safety & Non-Destructive Guarantees
1. **Read-Only Access:** `d:\GST AG PLY\SARVAR.mdb` is opened exclusively with `Mode=Read;` via 32-bit `Microsoft.Jet.OLEDB.4.0` during extraction.
2. **Two-Stage Pipeline:**
   - **Stage 1 (Extract):** `scripts/extract-access.ps1` reads all relevant tables from `SARVAR.mdb` into `scripts/extracted-legacy-data.json` without modifying `SARVAR.mdb`.
   - **Stage 2 (Transform & Load):** `scripts/migrate-legacy.ts` reads `extracted-legacy-data.json`, transforms records into normalized Mongoose documents, upserts idempotently using `legacyKey` / `legacyOrderNo`, and writes a reconciliation report (`scripts/migration-report.json`).
3. **Zero Duplicate Imports:** Every migrated record includes an indexed `legacyRef` (e.g., `SARVAR:sales_order:507`). Re-running the migration updates/skips existing records instead of duplicating them.

---

## 2. Migration Order (Dependency Sequence)
1. **Company & Financial Years** (`company` -> `companies` + `financialYears`: `2021-22` through `2026-27` so all historical `sales_order` dates up to `2026-03-31` land cleanly in matching FYs).
2. **Roles & Users** (`TUSER` -> `roles` + `users` with `bcrypt` hashed temporary password + `mustChangePassword: true`).
3. **Warehouses, Brands, Types, Sizes** (`type`, distinct brands -> `warehouses`, `brands`, `productTypes`).
4. **Customers & Suppliers** (`client_master` -> `customers`, `client_master_p` -> `suppliers`).
5. **Products** (`PRODUCT_MASTER` + `P` -> `products` with `legacyTable` & `legacyAno` preserved; `PRODUCT_MASTER` takes precedence for overlapping codes).
6. **Sales Invoices & Line Items** (`sales_order` + `sales_order_details` -> `salesInvoices`, splitting legacy `VAT5`/`VAT12`/`VAT28` into `cgst`/`sgst`/`igst` based on `gst_type`).
7. **Delivery Challans, Purchases, Returns, Quotations, Estimates** (`chalan_order` + details -> `deliveryChallans`, etc.).
8. **Customer & Supplier Ledgers / Receipts** (`tran_ac` -> `customerLedgers` & `receipts`).
9. **Counters & Opening Balances** (`status`, max `order_no` per FY -> `invoiceCounters`).

---

## 3. Reconciliation Verification
After loading, `scripts/reconcile-legacy.ts` compares `extracted-legacy-data.json` against MongoDB and prints a pass/fail table for:
- Customer count (`32`) and Supplier count (`1`)
- Product count (`21` from `PRODUCT_MASTER` + `2,583` from `P` = `2,604`)
- Sales Invoice count (`454`) and total Sales Invoice grand total sum (`SUM(amount)`)
- Sales Line Item count (`1,004`) and taxable sum (`SUM(samount)`)
- Delivery Challan count (`1`)
- `tran_ac` ledger count (`455`) and Dr/Cr sums (`SUM(amount)`, `SUM(cr_amount)`)
- User count (`10`) and Product Type count (`125`)
