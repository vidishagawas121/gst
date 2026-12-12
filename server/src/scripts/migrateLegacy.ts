import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'url';
import { connectDB } from '../config/db.js';
import { ensureSeedData } from './seed.js';
import { Company } from '../models/Company.js';
import { FinancialYear } from '../models/FinancialYear.js';
import { User } from '../models/User.js';
import { Customer } from '../models/Customer.js';
import { Supplier } from '../models/Supplier.js';
import { Brand, ProductType } from '../models/CatalogMasters.js';
import { Product } from '../models/Product.js';
import { SalesInvoice } from '../models/SalesInvoice.js';
import { DeliveryChallan } from '../models/Quotation.js';
import { CustomerLedger, Receipt } from '../models/AccountingModels.js';
import { InvoiceCounter } from '../models/StockMovement.js';
import { calculateSqMtr, round2 } from '../utils/gstCalculator.js';
import { numberToWordsINR } from '../utils/numberToWords.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXTRACTED_PATH = path.resolve(__dirname, '../../../scripts/extracted-legacy-data.json');
const REPORT_PATH = path.resolve(__dirname, '../../../scripts/migration-report.json');

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
const num = (v: unknown) => {
  if (v === null || v === undefined || v === '') return 0;
  const n = Number(String(v).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : 0;
};
const parseDateSafe = (v: unknown, fallback = new Date()) => {
  if (!v) return fallback;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? fallback : d;
};

async function runMigration() {
  if (!fs.existsSync(EXTRACTED_PATH)) {
    throw new Error(`Missing extracted file: ${EXTRACTED_PATH}. Run scripts/extract-access.ps1 first.`);
  }

  const raw = JSON.parse(fs.readFileSync(EXTRACTED_PATH, 'utf8').replace(/^\uFEFF/, ''));
  const tables = raw.tables as Record<string, any[]>;

  await connectDB();
  const { company, roleDocs } = await ensureSeedData();

  // 1. Update Company from legacy `company` row 1
  const legComp = (tables.company || []).find((c) => str(c.NAME));
  if (legComp) {
    const rawGst = str(legComp.GST).replace(/^GSTIN\s*:\s*/i, '').trim();
    const stateCode = rawGst.length >= 2 && /^\d{2}/.test(rawGst) ? rawGst.slice(0, 2) : '27';
    await Company.findByIdAndUpdate(company._id, {
      name: str(legComp.NAME),
      addressLine1: str(legComp.ADDRESS),
      addressLine2: str(legComp.ADDRESS2),
      bankDetails: str(legComp['BANK DETAIL']),
      gstin: rawGst,
      stateCode,
      signatoryLabel: str(legComp.FOR),
      legacyRef: 'SARVAR:company:1',
    });
  }

  // Ensure FYs exist for 2017-2027
  const fyDocs: any[] = [];
  for (let yr = 2017; yr <= 2026; yr++) {
    const label = `${yr}-${String(yr + 1).slice(2)}`;
    const fy = await FinancialYear.findOneAndUpdate(
      { companyId: company._id, label },
      {
        $setOnInsert: {
          companyId: company._id,
          label,
          startDate: new Date(`${yr}-04-01T00:00:00.000Z`),
          endDate: new Date(`${yr + 1}-03-31T23:59:59.999Z`),
          isCurrent: yr === 2025,
        },
      },
      { upsert: true, new: true },
    );
    fyDocs.push(fy);
  }

  const resolveFyForDate = (dt: Date) => {
    const m = dt.getUTCMonth(); // 0=Jan..11=Dec
    const y = dt.getUTCFullYear();
    const startYear = m >= 3 ? y : y - 1;
    const label = `${startYear}-${String(startYear + 1).slice(2)}`;
    return fyDocs.find((f) => f.label === label) || fyDocs[fyDocs.length - 1];
  };

  // 2. Migrate TUSER (never store plaintext password; hash & require password reset)
  let usersMigrated = 0;
  const tempHash = await bcrypt.hash('ChangeMe@123', 10);
  for (const u of tables.TUSER || []) {
    const uname = str(u.T_USER).toLowerCase();
    if (!uname || uname === 'admin') continue;
    const right = str(u.T_RIGHT).toUpperCase();
    const roleId = right === 'ALL' ? roleDocs['Company Admin']._id : roleDocs['Sales Executive']._id;
    await User.findOneAndUpdate(
      { username: uname },
      {
        $setOnInsert: {
          username: uname,
          fullName: str(u.T_USER),
          passwordHash: tempHash,
          roleId,
          companyIds: [company._id],
          defaultCompanyId: company._id,
          isActive: true,
          mustChangePassword: true,
          legacyRight: right || 'RESTRICTED',
        },
      },
      { upsert: true },
    );
    usersMigrated++;
  }

  // 3. Migrate Product Types
  let typesMigrated = 0;
  for (const t of tables.type || []) {
    const name = str(t.type);
    if (!name) continue;
    await ProductType.findOneAndUpdate(
      { companyId: company._id, name },
      {
        $setOnInsert: {
          companyId: company._id,
          name,
          defaultUnit: str(t.unit) || 'Sq.Mtr.',
          legacyAno: num(t.ANO),
        },
      },
      { upsert: true },
    );
    typesMigrated++;
  }

  // 4. Migrate Customers (client_master)
  const customerMap = new Map<string, any>();
  let customersMigrated = 0;
  for (const c of tables.client_master || []) {
    const code = str(c.client_no) || `C-${c.ano || customersMigrated + 1}`;
    const name = str(c.cl_name);
    if (!name) continue;
    const doc = await Customer.findOneAndUpdate(
      { companyId: company._id, legacyRef: `SARVAR:client_master:${code}` },
      {
        $set: {
          companyId: company._id,
          code,
          name,
          addressLine1: str(c.cl_address1),
          addressLine2: str(c.cl_address2),
          phone: str(c.cl_phone_no),
          gstin: str(c.vat_no).toUpperCase(),
          partyGroup: str(c.cl_group) || 'General',
          openingDebit: num(c.dr_bal),
          openingCredit: num(c.cr_bal),
          creditPeriodDays: num(c.credit_period),
          creditLimit: num(c.credit_limit),
          state: str(c.state) || 'Maharashtra',
          stateCode: str(c.state_code) || '27',
          legacyCode: code,
          legacyRef: `SARVAR:client_master:${code}`,
        },
      },
      { upsert: true, new: true },
    );
    customerMap.set(code, doc);
    customersMigrated++;
  }

  // 5. Migrate Suppliers (client_master_p)
  let suppliersMigrated = 0;
  for (const s of tables.client_master_p || []) {
    const code = str(s.client_no) || `S-${s.ano || suppliersMigrated + 1}`;
    const name = str(s.cl_name);
    if (!name) continue;
    await Supplier.findOneAndUpdate(
      { companyId: company._id, legacyRef: `SARVAR:client_master_p:${code}` },
      {
        $set: {
          companyId: company._id,
          code,
          name,
          addressLine1: str(s.cl_address1),
          addressLine2: str(s.cl_address2),
          phone: str(s.cl_phone_no),
          gstin: str(s.vat_no).toUpperCase(),
          partyGroup: str(s.cl_group) || 'Supplier',
          openingDebit: num(s.dr_bal),
          openingCredit: num(s.cr_bal),
          state: str(s.state) || 'Maharashtra',
          stateCode: str(s.state_code) || '27',
          legacyCode: code,
          legacyRef: `SARVAR:client_master_p:${code}`,
        },
      },
      { upsert: true, new: true },
    );
    suppliersMigrated++;
  }

  // 6. Migrate Products (PRODUCT_MASTER + P) & Brands
  const productMap = new Map<string, any>();
  const brandSet = new Set<string>();
  let pmMigrated = 0;
  let pMigrated = 0;

  for (const p of tables.PRODUCT_MASTER || []) {
    const pCode = str(p.product_code) || `PM-${p.ano}`;
    const brand = str(p.brand);
    if (brand) brandSet.add(brand);
    const openingQty = num(p.OPQTY);
    const sQty = num(p.s_qty);
    const pQty = num(p.p_qty);
    const sizeA = num(p.SIZEA);
    const sizeB = num(p.SIZEB);
    const currentStock = round2(openingQty + pQty - sQty);

    const doc = await Product.findOneAndUpdate(
      { companyId: company._id, productCode: pCode },
      {
        $set: {
          companyId: company._id,
          productCode: pCode,
          name: str(p.description) || str(p.details) || pCode,
          brand,
          description: str(p.details),
          hsnCode: str(p.hnscode),
          unit: str(p.UNIT) || 'Sq.Mtr.',
          purchaseRate: round2(num(p.p_rate)),
          salesRate: round2(num(p.SALE_RATE)),
          mrp: round2(num(p.mrp)),
          discountPercent: num(p.discount),
          gstPercent: num(p.vat_per) || 18,
          marginPercent: num(p.margin),
          sizeA,
          sizeB,
          sizeC: num(p.SIZEB ? p.SIZEC : 0),
          dimensionsText: `${str(p.SIZEA)} ${str(p.SIZEB)}`.trim(),
          openingQty,
          openingBalance: num(p.op_bal),
          currentStock,
          currentSqMtr: calculateSqMtr(sizeA, sizeB, currentStock),
          minStockLevel: num(p.MIN_LEVEL),
          legacyTable: 'PRODUCT_MASTER',
          legacyAno: num(p.ano),
          legacyRef: `SARVAR:PRODUCT_MASTER:${p.ano}`,
        },
      },
      { upsert: true, new: true },
    );
    productMap.set(pCode, doc);
    pmMigrated++;
  }

  // Batch migrate P (2,583 hardware/pipe rows)
  const pBulkOps: any[] = [];
  for (const p of tables.P || []) {
    const ano = num(p.ANO);
    const rawCode = str(p.product_code);
    const pCode = rawCode && rawCode !== '0' ? `P-${rawCode}-${ano}` : `P-${ano}`;
    const brand = str(p.brand);
    if (brand) brandSet.add(brand);
    const openingQty = num(p.OPQTY);
    const currentStock = round2(openingQty + num(p.p_qty) - num(p.s_qty));
    const dimText = [str(p.SIZEA), str(p.SIZEB), str(p.SIZEC)].filter(Boolean).join(' x ');

    pBulkOps.push({
      updateOne: {
        filter: { companyId: company._id, productCode: pCode },
        update: {
          $set: {
            companyId: company._id,
            productCode: pCode,
            name: str(p.description) || pCode,
            brand,
            description: str(p.details),
            unit: str(p.UNIT) || 'nos',
            purchaseRate: round2(num(p.p_rate)),
            salesRate: round2(num(p.SALE_RATE)),
            mrp: round2(num(p.mrp)),
            discountPercent: num(p.discount),
            gstPercent: num(p.vat_per) || 5,
            sizeA: num(p.SIZEA),
            sizeB: num(p.SIZEB),
            sizeC: num(p.SIZEC),
            dimensionsText: dimText,
            openingQty,
            openingBalance: num(p.op_bal),
            currentStock,
            minStockLevel: num(p.MIN_LEVEL),
            legacyTable: 'P',
            legacyAno: ano,
            legacyRef: `SARVAR:P:${ano}`,
          },
        },
        upsert: true,
      },
    });
    pMigrated++;
  }
  if (pBulkOps.length > 0) {
    await Product.bulkWrite(pBulkOps, { ordered: false });
  }

  for (const b of brandSet) {
    await Brand.findOneAndUpdate(
      { companyId: company._id, name: b },
      { $setOnInsert: { companyId: company._id, name: b } },
      { upsert: true },
    );
  }

  // 7. Migrate Sales Orders & Details (454 invoices + 1,004 lines)
  // Join by (order_no, tran_no) because legacy data has duplicate order_no values with distinct tran_no
  const sodByKey = new Map<string, any[]>();
  for (const d of tables.sales_order_details || []) {
    const key = `${num(d.order_no)}:${num(d.tran_no)}`;
    const arr = sodByKey.get(key) || [];
    arr.push(d);
    sodByKey.set(key, arr);
  }

  let legacySalesSum = 0;
  let legacyLinesCount = 0;
  let salesMigrated = 0;
  const maxSeqByFy = new Map<string, number>();
  const seenFyInvNum = new Set<string>();

  // Clean previous legacy-migrated invoices so updated legacyRef keys don't leave duplicates
  await SalesInvoice.deleteMany({ companyId: company._id, legacyRef: { $exists: true } });

  for (const so of tables.sales_order || []) {
    const orderNo = num(so.order_no);
    const tranNo = num(so.tran_no);
    const orderDate = parseDateSafe(so.order_date);
    const fy = resolveFyForDate(orderDate);
    const rawLines = sodByKey.get(`${orderNo}:${tranNo}`) || [];

    const stateCode = str(so.state_code) || '27';
    const gstTypeStr = str(so.gst_type).toUpperCase();
    const isInterState = gstTypeStr === 'IGST' || (stateCode !== '27' && stateCode !== '');

    const mappedItems = rawLines.map((l) => {
      const prodCode = str(l.product_code);
      const prodDoc = productMap.get(prodCode);
      const vatPct = num(l.vatper);
      const vatAmt = round2(num(l.vatamt));
      const cgstAmt = isInterState ? 0 : round2(vatAmt / 2);
      const sgstAmt = isInterState ? 0 : round2(vatAmt - cgstAmt);
      const igstAmt = isInterState ? vatAmt : 0;
      return {
        productId: prodDoc?._id,
        productCode: prodCode,
        productName: str(l.desc) || prodDoc?.name || `Item ${prodCode}`,
        hsnCode: str(l.hnscode),
        unit: str(l.unit2) || 'Sq.Mtr.',
        sizeA: num(l.SIZEA),
        sizeB: num(l.SIZEB),
        sizeC: num(l.SIZEC),
        quantity: num(l.quantity) || 1,
        freeQuantity: 0,
        sqMtr: num(l.SQMTR),
        billableQty: num(l.SQMTR) || num(l.quantity),
        rate: round2(num(l.rate)),
        purchaseRate: round2(num(l.prate)),
        discountPercent: num(l.disper),
        discountAmount: round2(num(l.disamt)),
        additionalDiscountPercent: num(l.disper2),
        additionalDiscountAmount: round2(num(l.disamt2)),
        grossAmount: round2(num(l.samount) + num(l.disamt)),
        taxableValue: round2(num(l.samount)),
        gstPercent: vatPct,
        cgstPercent: isInterState ? 0 : round2(vatPct / 2),
        sgstPercent: isInterState ? 0 : round2(vatPct / 2),
        igstPercent: isInterState ? vatPct : 0,
        cgstAmount: cgstAmt,
        sgstAmount: sgstAmt,
        igstAmount: igstAmt,
        taxAmount: vatAmt,
        totalAmount: round2(num(l.amount)),
        lineProfit: 0,
      };
    });

    legacyLinesCount += mappedItems.length;
    const grandTotal = round2(num(so.amount));
    legacySalesSum = round2(legacySalesSum + grandTotal);
    const taxableTotal = round2(num(so.samount));

    // Legacy puts 18% GST into VAT12, 5% into vat5, 28% into vat28
    const legacyTaxSum = round2(
      num(so.cgst) + num(so.sgst) + num(so.igst) ||
        num(so.VAT12) + num(so.vat5) + num(so.vat28) + num(so.VAT4),
    );
    const cgstTotal = isInterState ? 0 : round2(num(so.cgst) || legacyTaxSum / 2);
    const sgstTotal = isInterState ? 0 : round2(num(so.sgst) || legacyTaxSum - cgstTotal);
    const igstTotal = isInterState ? round2(num(so.igst) || legacyTaxSum) : 0;

    const custCode = str(so.client_no);
    const custDoc = customerMap.get(custCode);
    const paymentMode = str(so.CASH_CREDIT).toUpperCase() === 'CASH' ? 'CASH' : 'CREDIT';
    let invNum = `LEG-${orderNo}`;
    const fyInvKey = `${String(fy._id)}:${invNum}`;
    if (seenFyInvNum.has(fyInvKey)) {
      invNum = `LEG-${orderNo}-T${tranNo}`;
    }
    seenFyInvNum.add(`${String(fy._id)}:${invNum}`);
    const legacyRef = `SARVAR:sales_order:${orderNo}:${tranNo}`;

    await SalesInvoice.findOneAndUpdate(
      { companyId: company._id, legacyRef },
      {
        $set: {
          companyId: company._id,
          financialYearId: fy._id,
          invoiceNumber: invNum,
          invoiceSeq: orderNo,
          invoiceDate: orderDate,
          customerId: custDoc?._id,
          customerCode: custCode,
          customerName: str(so.cl_name) || custDoc?.name || 'Walk-in Customer',
          customerGstin: str(so.vat_no).toUpperCase(),
          billingAddress: [str(so.cl_address1), str(so.cl_address2)].filter(Boolean).join(', '),
          state: str(so.state) || 'Maharashtra',
          stateCode,
          supplyType: isInterState ? 'INTER_STATE' : 'INTRA_STATE',
          paymentMode,
          salesman: str(so.salesman),
          site: str(so.site),
          deliveryAt: str(so.delivery_at),
          vehicleNo: str(so.vehicle_no),
          transport: str(so.transport),
          cartage: round2(num(so.cartage)),
          dcNo: str(so.dc_no),
          consigneeName: str(so.c_name),
          consigneeAddress: [str(so.c_addr1), str(so.c_addr2)].filter(Boolean).join(', '),
          consigneeState: str(so.c_state),
          consigneeGstin: str(so.c_gstin),
          consigneePlace: str(so.c_place),
          insurancePolicy: str(so.insu_policy),
          note: str(so.note),
          items: mappedItems,
          grossTotal: taxableTotal,
          taxableTotal,
          cgstTotal,
          sgstTotal,
          igstTotal,
          taxTotal: round2(cgstTotal + sgstTotal + igstTotal),
          roundOff: round2(num(so.rnd)),
          grandTotal,
          advance: round2(num(so.advance)),
          paidAmount: paymentMode === 'CASH' ? grandTotal : round2(num(so.advance)),
          balanceAmount: paymentMode === 'CASH' ? 0 : round2(Math.max(0, grandTotal - num(so.advance))),
          estimatedProfit: round2(num(so.profit)),
          amountInWords: numberToWordsINR(grandTotal),
          status: 'FINALIZED',
          legacyOrderNo: orderNo,
          legacyRef,
        },
      },
      { upsert: true },
    );

    const prevMax = maxSeqByFy.get(String(fy._id)) || 0;
    if (orderNo > prevMax) maxSeqByFy.set(String(fy._id), orderNo);
    salesMigrated++;
  }

  for (const [fyId, maxSeq] of maxSeqByFy.entries()) {
    await InvoiceCounter.findOneAndUpdate(
      { companyId: company._id, financialYearId: fyId, docType: 'SALES_INVOICE' },
      { $max: { seq: maxSeq }, $setOnInsert: { prefix: 'INV' } },
      { upsert: true },
    );
  }

  // 8. Migrate Delivery Challans
  let challansMigrated = 0;
  for (const ch of tables.chalan_order || []) {
    const chNo = num(ch.order_no);
    const chDate = parseDateSafe(ch.order_date);
    const fy = resolveFyForDate(chDate);
    const details = (tables.chalan_order_details || []).filter((d) => num(d.order_no) === chNo);
    await DeliveryChallan.findOneAndUpdate(
      { companyId: company._id, legacyRef: `SARVAR:chalan_order:${chNo}` },
      {
        $set: {
          companyId: company._id,
          financialYearId: fy._id,
          challanNumber: `DC-LEG-${chNo}`,
          challanDate: chDate,
          customerId: customerMap.get(str(ch.client_no))?._id,
          customerName: str(ch.cl_name) || 'Customer',
          deliveryAddress: str(ch.delivery_at),
          vehicleNo: str(ch.vehicle_no),
          transport: str(ch.transport),
          site: str(ch.site),
          items: details.map((d) => ({
            productCode: str(d.product_code),
            productName: str(d.desc) || 'Challan Item',
            unit: str(d.unit2) || 'Sq.Mtr.',
            sizeA: num(d.SIZEA),
            sizeB: num(d.SIZEB),
            sizeC: num(d.SIZEC),
            quantity: num(d.quantity) || 1,
            freeQuantity: 0,
            sqMtr: num(d.SQMTR),
            billableQty: num(d.SQMTR) || num(d.quantity),
            rate: round2(num(d.rate)),
            discountPercent: 0,
            discountAmount: 0,
            additionalDiscountPercent: 0,
            additionalDiscountAmount: 0,
            grossAmount: round2(num(d.samount)),
            taxableValue: round2(num(d.samount)),
            gstPercent: num(d.vatper),
            cgstPercent: 0,
            sgstPercent: 0,
            igstPercent: 0,
            cgstAmount: 0,
            sgstAmount: 0,
            igstAmount: 0,
            taxAmount: round2(num(d.vatamt)),
            totalAmount: round2(num(d.amount)),
            lineProfit: 0,
          })),
          taxableTotal: round2(num(ch.samount)),
          grandTotal: round2(num(ch.amount)),
          status: 'DISPATCHED',
          legacyRef: `SARVAR:chalan_order:${chNo}`,
        },
      },
      { upsert: true },
    );
    challansMigrated++;
  }

  // 9. Migrate tran_ac (455 customer ledger & receipt entries)
  let ledgerMigrated = 0;
  let legacyDrSum = 0;
  let legacyCrSum = 0;
  for (let i = 0; i < (tables.tran_ac || []).length; i++) {
    const tr = tables.tran_ac[i];
    const tDate = parseDateSafe(tr.tran_date);
    const fy = resolveFyForDate(tDate);
    const entryType = str(tr.type).toLowerCase() === 'cr' ? 'Cr' : 'Dr';
    const dr = entryType === 'Dr' ? round2(num(tr.amount)) : 0;
    const cr = entryType === 'Cr' ? round2(num(tr.cr_amount) || num(tr.amount)) : 0;
    legacyDrSum = round2(legacyDrSum + dr);
    legacyCrSum = round2(legacyCrSum + cr);

    const custCode = str(tr.client_no);
    const custDoc = customerMap.get(custCode);
    const refNo = num(tr.order_no) > 0 ? `LEG-${num(tr.order_no)}` : `TRN-${num(tr.tran_no) || i + 1}`;
    const legacyRef = `SARVAR:tran_ac:${num(tr.id) || num(tr.tran_no) || i + 1}`;

    await CustomerLedger.findOneAndUpdate(
      { companyId: company._id, legacyRef },
      {
        $set: {
          companyId: company._id,
          financialYearId: fy._id,
          customerId: custDoc?._id,
          customerName: str(tr.client_name) || custDoc?.name || 'Customer',
          date: tDate,
          entryType,
          debit: dr,
          credit: cr,
          referenceType: entryType === 'Cr' ? 'RECEIPT' : 'SALES_INVOICE',
          referenceNo: refNo,
          paymentMode: str(tr.CASH_CREDIT) || 'CREDIT',
          site: str(tr.site),
          bankName: str(tr.bank_name),
          chequeNo: str(tr.chq_no),
          narration: [str(tr.narration1), str(tr.narration2)].filter(Boolean).join(' - '),
          legacyRef,
        },
      },
      { upsert: true },
    );

    if (entryType === 'Cr' && cr > 0) {
      await Receipt.findOneAndUpdate(
        { companyId: company._id, legacyRef },
        {
          $set: {
            companyId: company._id,
            financialYearId: fy._id,
            receiptNumber: `REC-LEG-${num(tr.tran_no) || i + 1}`,
            receiptDate: tDate,
            customerId: custDoc?._id,
            partyName: str(tr.client_name) || custDoc?.name || 'Customer',
            amount: cr,
            paymentMode: str(tr.chq_no) ? 'CHEQUE' : 'CASH',
            bankName: str(tr.bank_name),
            chequeNo: str(tr.chq_no),
            site: str(tr.site),
            narration: [str(tr.narration1), str(tr.narration2)].filter(Boolean).join(' - '),
            legacyRef,
          },
        },
        { upsert: true },
      );
    }
    ledgerMigrated++;
  }

  // Reconciliation check against MongoDB
  const [mongoCustomers, mongoSuppliers, mongoProducts, mongoInvoices, mongoLedgers] = await Promise.all([
    Customer.countDocuments({ companyId: company._id }),
    Supplier.countDocuments({ companyId: company._id }),
    Product.countDocuments({ companyId: company._id }),
    SalesInvoice.countDocuments({ companyId: company._id }),
    CustomerLedger.countDocuments({ companyId: company._id }),
  ]);

  const mongoSalesAgg = await SalesInvoice.aggregate([
    { $match: { companyId: company._id, legacyRef: { $exists: true } } },
    { $group: { _id: null, grandTotal: { $sum: '$grandTotal' } } },
  ]);

  const report = {
    migratedAt: new Date().toISOString(),
    sourceCounts: {
      users: (tables.TUSER || []).length,
      types: (tables.type || []).length,
      customers: (tables.client_master || []).length,
      suppliers: (tables.client_master_p || []).length,
      productMaster: (tables.PRODUCT_MASTER || []).length,
      legacyCatalogP: (tables.P || []).length,
      salesInvoices: (tables.sales_order || []).length,
      salesLineItems: (tables.sales_order_details || []).length,
      challans: (tables.chalan_order || []).length,
      customerLedgerEntries: (tables.tran_ac || []).length,
    },
    migratedCounts: {
      usersMigrated,
      typesMigrated,
      customersMigrated,
      suppliersMigrated,
      pmMigrated,
      pMigrated,
      salesMigrated,
      legacyLinesCount,
      challansMigrated,
      ledgerMigrated,
    },
    mongoTotals: {
      customers: mongoCustomers,
      suppliers: mongoSuppliers,
      products: mongoProducts,
      salesInvoices: mongoInvoices,
      customerLedgers: mongoLedgers,
    },
    reconciliation: {
      legacySalesGrandTotal: legacySalesSum,
      mongoMigratedSalesGrandTotal: round2(mongoSalesAgg[0]?.grandTotal || 0),
      salesTotalMatch: Math.abs(legacySalesSum - round2(mongoSalesAgg[0]?.grandTotal || 0)) < 1,
      legacyLedgerDebitSum: legacyDrSum,
      legacyLedgerCreditSum: legacyCrSum,
    },
  };

  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');
  console.log('Migration & Reconciliation Complete:', JSON.stringify(report, null, 2));
}

runMigration()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
