# Phase 1: Legacy Project Analysis (`Prj_shop`)

## 1. Executive Summary
The legacy system in `d:\GST AG PLY` is a compiled 32-bit Windows desktop ERP (`ProductName: Prj_shop`, `FileVersion: 1.00`) built with **Microsoft Visual Basic 6.0 (VB6)**, **Microsoft Access / Jet 4.0 (`SARVAR.mdb`)**, and **Crystal Reports (`.rpt`)**. It serves a plywood, timber, and hardware business (**DHANWANTARI PLYWOOD & HARDWARE**, GSTIN `27AIZPN6667P1ZS`, State Code `27` – Maharashtra).

**Critical Constraint:** No VB6 source files (`.vbp`, `.frm`, `.bas`, `.cls`) exist in the workspace. All analysis below is derived directly from binary PE/VB6 metadata inspection, read-only queries against `SARVAR.mdb`, `DB1`, and `user`, Crystal Reports file inventory, and runtime logs.

---

## 2. Inventory of Existing Assets (90 Original Files)

| Asset | Type / Size | Key Observations |
|---|---|---|
| `GST INVOICE.exe` | VB6 32-bit PE (7.21 MB) | Compiled `2024-02-23 UTC`. Internal title `GST 2023-24`. Original `.vbp`: `F:\EINV\gs\GST PUNJAB SAW MILL\Prj_shop.vbp`. |
| `GST 2024-25.exe` | VB6 32-bit PE (7.22 MB) | Compiled `2024-12-11 UTC`. Internal title `GST 2024-25`. Original `.vbp`: `I:\GS SEP 2024\gs sep 2024\GST PUNJAB SAW MILL\Prj_shop.vbp`. Adds `C:\PDF\` PDF export, `bill5.rpt`, `so`/`sod` usage, and WhatsApp notification via `\NOTIFICATION\NotificationApp.exe`. |
| `SARVAR.mdb` | Jet 4.0 Access DB (7.54 MB) | 65 tables; primary operational database (454 sales orders, 1,004 sales line items, 455 `tran_ac` ledger entries, 32 customers, 21 `PRODUCT_MASTER` items, 2,583 `P` items, 10 `TUSER` accounts). |
| `DB1`, `user` | Jet 4.0 Access DB (94 KB each) | Extensionless Jet databases containing 0 user tables (blank/template DBs). |
| `*.rpt` (82 files) | Crystal Reports OLE2 templates | Invoices, challans, quotations, estimates, sales/purchase registers, GST (GSTR-3B, B2B, B2C, HSN), ledgers, P&L, balance sheet, vouchers, cheques, envelopes, stock. |
| `LOGO.jpg` | Image (4.2 KB) | Company/invoice print logo. |
| `event.log` | Runtime log (5.5 KB) | Print job errors (`bill.rpt`, `bill2.rpt`) and a formula error (`purret.rpt`). |
| `logger_asserts.log` | Crystal log (30.1 KB) | `Crystal_crw32` registry permission warnings (`RegCreateKeyEx` Error 5). |

---

## 3. Reconstructed VB6 Modules & Forms
Extracted from the VB5/VB6 object metadata inside both executables:
- **MDI Shell:** `MDIForm`, `MDIformMenu`
- **Authentication & Company:** `frmLogin`, `frmpass`, `frmComp`, `frm_open`
- **Masters:** `frmClient_master` (Customers), `frmClient_Pur` (Suppliers), `frmtype` (Item Types/Units)
- **Transactions & Printing:** `frmBill` (Sales/Billing), `frm_purchase` (Purchases), `frm_print_bill`, `frm_prbill_d`
- **Reports & Utilities:** `frm_led_dt` (Ledger Date Range), `frm_del_date` (Date-based Deletion), `frm_prof` (Profit Report), `frmSaveDB` (Backup)
- **Helper Modules:** `modNumToFigure` (Amount in Words), `modOnlyNumeric` (Numeric Validation)
- **OCX Controls:** `Crystl32.OCX`, `comdlg32.ocx`, `mscomct2.ocx`, `mscomctl.ocx`, `mshflxgd.ocx`, `msinet.ocx`.

---

## 4. Verified Business Workflows & Calculations (From `SARVAR.mdb`)

### 4.1 Plywood & Dimension Calculation
Observed in `PRODUCT_MASTER` and `sales_order_details` (e.g., Order `507`, `506`, `505`):
- Products with `UNIT = "Sq.Mtr."` carry `SIZEA` (length in meters, e.g., `2.44`, `2.14`) and `SIZEB` (width in meters, e.g., `1.22`).
- **Verified Formula:** `SQMTR = SIZEA * SIZEB * quantity`
  - Example (Order `507`, Product `17`): `2.14 * 1.22 * 20 = 52.216`.
  - Example (Order `507`, Product `16`): `2.44 * 1.22 * 30 = 89.304`.
- **Line Taxable Amount:** `samount = SQMTR * rate` (when unit is `Sq.Mtr.`) or `quantity * rate` (for `nos`/piece items), minus line discounts (`disamt`, `disamt2`).
  - Example (Order `507`, Product `17`): `52.216 * 240 = 12531.84`.
- **Line Tax:** `vatamt = round(samount * (vatper / 100), 2)` -> `12531.84 * 18% = 2255.73`.
- **Line Total:** `amount = samount + vatamt` -> `12531.84 + 2255.73 = 14787.57`.

### 4.2 Legacy GST Storage Quirks (Important!)
1. In `sales_order`, 18% GST totals are stored in legacy VAT columns (`VAT12` = total GST tax e.g. `12669.38`, `VAT12AMT` = taxable value e.g. `70385.46`), while `cgst`, `sgst`, `igst` columns are `0` and `gst_type` is `"SGST"` (intra-state) or `"IGST"` (inter-state). The MERN system will store proper explicit `cgst`, `sgst`, and `igst` fields while migrating legacy `VAT5`/`VAT12`/`VAT28` buckets accurately based on `gst_type` and `state_code`.
2. Invoice `amount` on `sales_order` is rounded to the nearest rupee (`70385.46 + 12669.38 = 83054.84 -> 83055`), with `rnd` capturing the rounding difference.
3. `P` (2,583 rows) contains legacy hardware/pipe catalog items (`vat_per = 5`, `product_code = 0`), while `PRODUCT_MASTER` (21 rows) contains active GST plywood items (`hnscode = 44123190`, `vat_per = 18`). Both must be handled cleanly during migration without key collisions.

### 4.3 Ledger (`tran_ac`) Accounting Convention
Observed in `tran_ac` (455 rows):
- `CASH_CREDIT = "CREDIT"` -> `type = "Dr"` (398 rows): Debit entry for credit sales invoices.
- `CASH_CREDIT = "CASH"` -> `type = "Cr"` (57 rows): Credit entry for cash/receipt settlements.
- Tracks `bank_name`, `chq_no`, `chq_date`, `chq_dep_date`, `site`, `due_day`, `narration1`, `narration2`, `order_no`, `chalan_no`.

---

## 5. Documented Ambiguities / Unknown Rules (Not Invented)
Per migration policy, rules that cannot be definitively verified without the VB6 source code are documented here and made configurable in Settings:
1. **`TUSER.T_RIGHT` Granularity:** Only `"ALL"` and `NULL` exist in `SARVAR.mdb`. Exact per-screen restrictions for `NULL` users are unknown; mapped to a restricted standard operator role (`Sales Executive` / `Viewer` configurable in Role Management).
2. **`product_master_p` Location Formulas (`rack`, `thappi`, `showroom`, `godown1`, `godown2`):** Table currently has `0` rows; exact warehouse deduction priority is unknown, so multi-godown allocation is implemented explicitly per line item or default warehouse setting.
3. **Delivery Challan Stock Impact:** `chalan_order` has 1 row; whether challans deduct stock immediately upon dispatch or only upon conversion to invoice is unknown, so this is exposed as a configurable Company/Inventory setting (`deductStockOnChallan: boolean`, default `false` until confirmed).
4. **Legacy `T_PASS` Encoding:** Plaintext or simple obfuscated legacy passwords in `TUSER` will be migrated to `bcrypt` hashes with a forced password-reset flag on first login, without ever storing plaintext passwords in MongoDB.
5. **`company` Financial Year Dates:** Row 1 has `FROM_DATE = 2021-12-21` and `TO_DATE = 2021-12-20` while `sales_order` dates run up to `2026-03-31`. The MERN app supports explicit selectable Financial Years (`2023-24`, `2024-25`, `2025-26`, etc.) so all historical and current data remains accessible.
