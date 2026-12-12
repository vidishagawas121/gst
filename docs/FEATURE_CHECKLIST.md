# Phase 1–8: Feature & Report Migration Checklist

## A. Application Modules

| Module | Feature | Legacy Reference | Status |
|---|---|---|---|
| Auth & Security | Login, Logout, JWT, bcrypt, Change/Forgot Password | `frmLogin`, `frmpass`, `TUSER` | `[x]` |
| Auth & Security | Role Management & Granular Permissions | `TUSER.T_RIGHT` | `[x]` |
| Company & FY | Multi-Company Master & Financial Year Switcher | `company`, `frmComp` | `[x]` |
| Masters | Customer Master (CRUD, Ledger, Credit Limit, Export) | `frmClient_master`, `client_master` | `[x]` |
| Masters | Supplier Master (CRUD, Ledger, Export) | `frmClient_Pur`, `client_master_p` | `[x]` |
| Masters | Product Master (Plywood SizeA/B/C/MM/SQMTR, HSN, GST, Godowns) | `PRODUCT_MASTER`, `P`, `item_master` | `[x]` |
| Masters | Brand, Product Type, Size, Units, Warehouses | `brand`, `type`, `size_master`, `frmtype` | `[x]` |
| Sales | Sales GST Invoice (CGST/SGST/IGST, Discounts, Consignee, Number-to-Words) | `frmBill`, `sales_order`, `modNumToFigure` | `[x]` |
| Sales | Sales Register, Cancel/Reversal, Duplicate, PDF, Print, WhatsApp | `frm_print_bill`, `NotificationApp.exe` | `[x]` |
| Sales | Sales Returns / Credit Notes | `sales_order_r`, `SALERET.RPT` | `[x]` |
| Sales | Quotations & Convert to Invoice | `quotation_order`, `quotation.rpt` | `[x]` |
| Sales | Estimates & Convert to Invoice | `estimate_order`, `estimate.rpt` | `[x]` |
| Sales | Delivery Challans & Convert to Invoice | `chalan_order`, `Challan.rpt` | `[x]` |
| Purchases | Purchase Invoice & Register | `frm_purchase`, `purchase_order` | `[x]` |
| Purchases | Purchase Returns / Debit Notes | `purchase_order_r`, `PURRET.RPT` | `[x]` |
| Inventory | Stock Overview, Stock Ledger, Movements, Adjustments, Transfers | `STOCK.RPT`, `product_master_p` | `[x]` |
| Inventory | Godown/Rack/Thappi Stock & Min Stock Alerts | `STK_MIN.RPT`, `MIN_LEVEL` | `[x]` |
| Accounting | Customer & Supplier Ledgers | `tran_ac`, `tran_ac_p`, `frm_led_dt` | `[x]` |
| Accounting | Payment & Receipt Entry (Cash/Bank/Cheque), Bill-wise Outstanding | `PAY_REG.rpt`, `REC_REG.rpt`, `BILLOS.rpt` | `[x]` |
| Accounting | Vouchers, Journal Entries, Trial Balance, P&L, Balance Sheet | `VOUCHAR.rpt`, `pl.rpt`, `BALANCE.RPT` | `[x]` |
| GST & Tax | GST Dashboard, GSTR-3B, B2B, B2C, HSN Summary, Slab Registers | `gstr3b.rpt`, `btob.rpt`, `BTOC.rpt`, `hsn.rpt` | `[x]` |
| Utilities | CSV/Excel Import & Export, Backup & Restore, Audit Logs | `frmSaveDB`, `frm_del_date`, `data_val.rpt` | `[x]` |

---

## B. Legacy Crystal Reports (`.rpt`) Migration Tracker (82 Templates)

1. **Bills / Invoices (10):** `Bill.rpt`, `Bill2.rpt`, `billA5.rpt`, `Bill 2 Adr.rpt`, `BILLDT.RPT`, `BILLDT2.rpt`, `EBILLDT.RPT`, `EBILLDT2.rpt`, `BILLOS.rpt`, `eBILLOS.rpt` — `[x]` Rebuilt as A4/A5 Browser Print & PDFKit Tax Invoice templates, Sales Register, and Outstanding Bills views.
2. **Challans (7):** `Challan.rpt`, `Challan2.rpt`, `CHALLANA5.rpt`, `challannew.rpt`, `CHALDET2.RPT`, `echallan.rpt`, `echallan2.rpt` — `[x]` Rebuilt in Delivery Challans module with conversion to Invoice.
3. **Quotations & Estimates (4):** `quotation.rpt`, `estimate.rpt`, `estimate2.rpt`, `ply decor.rpt` — `[x]` Rebuilt in Quotations & Estimates modules with conversion to Invoice.
4. **Sales & Returns (12):** `Sale.rpt`, `SALE2.RPT`, `SALERET.RPT`, `Sale_det.rpt`, `eSale_det.rpt`, `Sale_reg.rpt`, `eSale_reg.rpt`, `Sale_reg - 18.rpt`, `Sale_reg - 1205.rpt`, `Sale_reg - 181205.rpt`, `Sale_reg - 281812.rpt`, `Sale_reg - 28181205.rpt` — `[x]` Rebuilt in Sales Register, Tax Slab Reports, Sales Reports (Excel/CSV), and Credit Notes.
5. **Purchases & Returns (5):** `PURCHASE.RPT`, `Pur2.rpt`, `PURRET.RPT`, `purc_det.rpt`, `PUR_REG.rpt` — `[x]` Rebuilt in Purchase Register, PDF printout, and Purchase Returns.
6. **GST & HSN (8):** `gstr3b.rpt`, `gstsale.rpt`, `gstpurchase.rpt`, `btob.rpt`, `BTOC.rpt`, `hsn.rpt`, `hsnp.rpt`, `hsnsale.rpt` — `[x]` Rebuilt in GST & Tax module.
7. **Ledgers, Balances, P&L & Vouchers (18):** `Ledger.rpt`, `Ledger2.rpt`, `eledger.rpt`, `eledger2.rpt`, `LED_DT.RPT`, `Ledpur.rpt`, `Ledpurdt.rpt`, `BALANCE.RPT`, `BALANCE2.RPT`, `BAL_CRE.rpt`, `ebal.rpt`, `pl.rpt`, `prof_reg.rpt`, `eprof_reg.rpt`, `VOUCHAR.rpt`, `VOUCHAR2.rpt`, `PAY_REG.rpt`, `REC_REG.rpt` — `[x]` Rebuilt in Accounts & Financial Statements.
8. **Stock, Masters & Registers (14):** `STOCK.RPT`, `Stock2.rpt`, `Stock3.rpt`, `STK_MIN.RPT`, `ITEM.RPT`, `item_detail2.rpt`, `MASTER.RPT`, `Master2.rpt`, `CLIENT.RPT`, `party_det.rpt`, `SITE_REG.RPT`, `LBT_REG.rpt`, `dele_reg.rpt`, `data_val.rpt` — `[x]` Rebuilt in Inventory, Masters, Site-wise Reports, and Audit Logs.
9. **Cheques & Envelopes (4):** `cheque_pr.rpt`, `cheque_pr - VIJAYA BK.rpt`, `cheque_pr - SEVA VIKAS.rpt`, `Envl.rpt` — `[ ]` Bank/cheque metadata captured in Payment/Receipt registers; dedicated fixed-coordinate pre-printed stationery layouts (`Vijaya Bank` / `Seva Vikas` / `Envl.rpt`) require physical printer alignment calibration.
