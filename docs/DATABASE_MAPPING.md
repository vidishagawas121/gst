# Phase 1: Database Mapping (`SARVAR.mdb` → MongoDB)

## 1. Design Principles
- **Do not blindly map 1:1:** Legacy scratch/temp/report-staging tables (`t`, `tt`, `temp`, `test`, `w`, `st`, `rsw`, `Paste Errors`, `so`, `so_temp`, `sod`, `P` vs `PRODUCT_MASTER` vs `item_master`, `LEDGER`, `BAL`, `SALE`, `sp`, `tran_tmp`) are consolidated into clean, normalized MongoDB collections.
- **Preserve Legacy IDs:** Every migrated document retains `legacyId` / `legacySourceTable` / `legacyOrderNo` for 100% traceability and idempotent re-runs.
- **Multi-Company & Financial Year Scoping:** Every operational collection carries `companyId` and `financialYearId` with compound unique indexes on document numbers.
- **Decimal-Safe Money:** Monetary amounts are stored as rounded 2-decimal numbers (computed via integer paise / `Decimal` math in backend services) to prevent IEEE-754 drift.

---

## 2. Table-by-Table Mapping

| Legacy Access Table(s) | Row Count | Target MongoDB Collection | Key Field Mapping & Transformation Rules |
|---|---:|---|---|
| `company` | 2 | `companies`, `financialYears` | Row 1 (`NAME`, `ADDRESS`, `ADDRESS2`, `BANK DETAIL`, `GST` stripped of `"GSTIN : "` prefix -> `gstin`, extracted state code `27`, `FOR` -> `signatoryLabel`). Ignore blank row 2. Seed `financialYears` covering `2023-24`, `2024-25`, `2025-26`, `2026-27`. |
| `TUSER` | 10 | `users`, `roles` | `T_USER` -> `username` (lowercased/trimmed), `T_PASS` -> hashed with `bcrypt` (`mustChangePassword: true`), `T_RIGHT == "ALL"` -> `Company Admin` role, `NULL` -> `Sales Executive` role. |
| `client_master` | 32 | `customers` | `client_no` -> `legacyCode` & `code`, `cl_name` -> `name`, `cl_address1/2` -> `addressLine1/2`, `cl_phone_no` -> `phone`, `vat_no` -> `gstin`, `cl_group` -> `partyGroup`, `dr_bal` -> `openingDebit`, `cr_bal` -> `openingCredit`, `credit_period` -> `creditPeriodDays`, `credit_limit` -> `creditLimit`, `state`, `state_code` -> `stateCode`. |
| `client_master_p` | 1 | `suppliers` | Same mapping as `client_master` into `suppliers` collection. |
| `brand` | 0 | `brands` | Distinct non-empty `brand` values extracted from `PRODUCT_MASTER`, `P`, and `brand` table -> `brands`. |
| `type` | 125 | `productTypes` | `ANO` -> `legacyId`, `type` -> `name`, `unit` -> `defaultUnit`. |
| `size_master`, `size` | 0 | `sizes` | `sizea`, `sizeb`, `sizec`, `type`, `product_code` -> `sizes` dimension presets. |
| `PRODUCT_MASTER`, `P`, `item_master`, `product_master_p` | 21 + 2583 | `products` | `PRODUCT_MASTER` mapped first with `product_code` (`ANO` as `legacyId`); `P` items where `product_code = "0"` get deterministic legacy SKU `P-{ANO}` so there is zero collision. `SIZEA`/`SIZEB`/`SIZEC` trimmed & parsed as numbers (preserving raw text if fractional inches like `1/2"` in `dimensionsText`), `SALE_RATE` -> `salesRate`, `p_rate` -> `purchaseRate`, `vat_per` -> `gstRate`, `hnscode` -> `hsnCode`, `OPQTY` -> `openingQty`, `MIN_LEVEL` -> `minStockLevel`. |
| *(Warehouse fields on `product_master_p`)* | 0 | `warehouses` | Seed default warehouses: `Showroom`, `Godown 1`, `Godown 2`, `Rack`, `Thappi`. |
| `sales_order` + `sales_order_details` | 454 + 1004 | `salesInvoices` (embedded `items[]` + `invoiceCounters`) | `order_no` -> `invoiceNumber` (with `legacyOrderNo`), `order_date` -> `invoiceDate`, `client_no` -> `customerId` (lookup), `CASH_CREDIT` -> `paymentMode` (`CASH`/`CREDIT`), `samount` -> `taxableTotal`, `VAT5`/`VAT12`/`VAT28`/`cgst`/`sgst`/`igst` -> normalized `cgstTotal`, `sgstTotal`, `igstTotal` (if `gst_type == "IGST"` assign tax to IGST, else split 50/50 into CGST+SGST), `amount` -> `grandTotal`, `rnd` -> `roundOff`, `cartage`, `advance`, `profit`, `c_*` -> `consignee`. Line items embedded from `sales_order_details` matched by `order_no`. |
| `sales_order_r` + `sales_order_details_r` | 0 | `salesReturns` | Same normalized header + `items[]` structure with `originalInvoiceId` reference and `creditNoteNumber`. |
| `purchase_order` + `purchase_order_details` | 0 | `purchaseInvoices` | Normalized header + `items[]` linked to `supplierId`. |
| `purchase_order_r` + `purchase_order_details_r` | 0 | `purchaseReturns` | Normalized header + `items[]` linked to `supplierId` & `originalPurchaseId`. |
| `chalan_order` + `chalan_order_details` | 1 + 1 | `deliveryChallans` | Normalized header + `items[]` (`dc_no`, `vehicle_no`, `delivery_at`, `site`, `convertedInvoiceId`). |
| `quotation_order` + `quotation_order_details` | 0 | `quotations` | Normalized header + `items[]` (`validUntil`, `status`, `convertedInvoiceId`). |
| `estimate_order` + `estimate_order_details` | 0 | `estimates` | Normalized header + `items[]` (`status`, `convertedInvoiceId`). |
| `tran_ac` | 455 | `customerLedgers`, `receipts`, `payments` | `type` (`Dr`/`Cr`), `amount`, `cr_amount`, `tran_date`, `order_no`, `chalan_no`, `site`, `narration1`/`2`, `CASH_CREDIT`, `bank_name`, `chq_no`, `chq_date`, `chq_dep_date`. Invoice-linked `Dr` entries map to `customerLedgers` linked to `salesInvoices`; standalone `Cr` receipts also populate `receipts` + `customerLedgers`. |
| `tran_ac_p` | 0 | `supplierLedgers`, `payments` | Same mapping for supplier accounting. |
| `order_no*`, `tran_no`, `status` | 1 each | `invoiceCounters`, `settings` | `status` (`sodno`, `podno`, `sodrno`, `podrno`, `backupdate`) and `order_no` counters seed `invoiceCounters` per company & FY. |
| `btob`, `hsn`, `LEDGER`, `BAL`, `pl`, `SALE`, `sp`, `item_details`, `tallydata`, `t`, `tt`, `temp`, `test`, `tran`, `tran_tmp`, `w`, `st`, `rsw`, `so`, `so_temp`, `sod`, `Paste Errors`, `chalan_ac`, `estimate_ac`, `quotation_ac` | Staging / Snapshot | **Not migrated as primary collections** (computed dynamically or archived in migration audit log) | `btob` (11), `hsn` (3), `LEDGER` (203), `BAL` (1), `pl` (1) are legacy report staging/cache tables; in MERN these reports are computed live from `salesInvoices`, `purchaseInvoices`, `customerLedgers`, and `supplierLedgers`, while pre-migration totals are cross-checked during reconciliation. |
