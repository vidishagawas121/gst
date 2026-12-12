import { Router } from 'express';
import { SalesInvoice } from '../models/SalesInvoice.js';
import { SalesReturn } from '../models/SalesReturn.js';
import { PurchaseInvoice, PurchaseReturn } from '../models/PurchaseInvoice.js';
import { Product } from '../models/Product.js';
import { CustomerLedger, Payment, Receipt, SupplierLedger, Voucher } from '../models/AccountingModels.js';
import { AuditLog } from '../models/SystemModels.js';
import { authenticate, requireContext, requirePermission } from '../middleware/auth.js';
import { generateCsvString, generateExcelBuffer } from '../services/excelService.js';
import { asyncHandler } from '../utils/errors.js';
import { round2 } from '../utils/gstCalculator.js';

const router = Router();
router.use(authenticate, requireContext);

// ================= LIVE DASHBOARD =================
router.get(
  '/dashboard',
  requirePermission('dashboard', 'view'),
  asyncHandler(async (req, res) => {
    const matchFy = {
      companyId: req.companyId,
      financialYearId: req.financialYearId,
      status: 'FINALIZED',
    };
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [
      salesFacetRes,
      purchaseFacetRes,
      custLedAgg,
      supLedAgg,
      productFacetRes,
      recentSales,
      recentPurchases,
      recentActivities,
    ] = await Promise.all([
      SalesInvoice.aggregate([
        { $match: matchFy },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  total: { $sum: '$grandTotal' },
                  taxable: { $sum: '$taxableTotal' },
                  profit: { $sum: '$estimatedProfit' },
                  count: { $sum: 1 },
                },
              },
            ],
            today: [
              { $match: { invoiceDate: { $gte: todayStart } } },
              { $group: { _id: null, total: { $sum: '$grandTotal' } } },
            ],
            monthly: [
              {
                $group: {
                  _id: { year: { $year: '$invoiceDate' }, month: { $month: '$invoiceDate' } },
                  sales: { $sum: '$grandTotal' },
                },
              },
              { $sort: { '_id.year': 1, '_id.month': 1 } },
            ],
            topCustomers: [
              { $group: { _id: '$customerName', total: { $sum: '$grandTotal' }, count: { $sum: 1 } } },
              { $sort: { total: -1 } },
              { $limit: 5 },
            ],
            topProducts: [
              { $unwind: '$items' },
              { $group: { _id: '$items.productName', revenue: { $sum: '$items.totalAmount' }, qty: { $sum: '$items.quantity' } } },
              { $sort: { revenue: -1 } },
              { $limit: 5 },
            ],
            slabs: [
              { $unwind: '$items' },
              { $group: { _id: '$items.gstPercent', value: { $sum: '$items.taxableValue' } } },
              { $sort: { _id: 1 } },
            ],
          },
        },
      ]),
      PurchaseInvoice.aggregate([
        { $match: matchFy },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  total: { $sum: '$grandTotal' },
                  taxable: { $sum: '$taxableTotal' },
                  count: { $sum: 1 },
                },
              },
            ],
            today: [
              { $match: { purchaseDate: { $gte: todayStart } } },
              { $group: { _id: null, total: { $sum: '$grandTotal' } } },
            ],
            monthly: [
              {
                $group: {
                  _id: { year: { $year: '$purchaseDate' }, month: { $month: '$purchaseDate' } },
                  purchases: { $sum: '$grandTotal' },
                },
              },
              { $sort: { '_id.year': 1, '_id.month': 1 } },
            ],
          },
        },
      ]),
      CustomerLedger.aggregate([
        { $match: { companyId: req.companyId } },
        { $group: { _id: null, dr: { $sum: '$debit' }, cr: { $sum: '$credit' } } },
      ]),
      SupplierLedger.aggregate([
        { $match: { companyId: req.companyId } },
        { $group: { _id: null, dr: { $sum: '$debit' }, cr: { $sum: '$credit' } } },
      ]),
      Product.aggregate([
        { $match: { companyId: req.companyId, isActive: true } },
        {
          $facet: {
            stockValue: [
              {
                $group: {
                  _id: null,
                  value: {
                    $sum: {
                      $multiply: [
                        { $max: [{ $ifNull: ['$currentStock', 0] }, 0] },
                        { $cond: [{ $gt: ['$purchaseRate', 0] }, '$purchaseRate', { $ifNull: ['$salesRate', 0] }] },
                      ],
                    },
                  },
                },
              },
            ],
            lowStock: [
              { $match: { minStockLevel: { $gt: 0 }, $expr: { $lte: ['$currentStock', '$minStockLevel'] } } },
              { $limit: 8 },
              { $project: { _id: 1, name: 1, minStockLevel: 1, currentStock: 1 } },
            ],
          },
        },
      ]),
      SalesInvoice.find({
        companyId: req.companyId,
        financialYearId: req.financialYearId,
        status: { $in: ['FINALIZED', 'DRAFT'] },
      })
        .select('_id invoiceNumber invoiceDate customerName grandTotal billType status printConfig.customCompanyName')
        .sort({ createdAt: -1, invoiceDate: -1, invoiceSeq: -1 })
        .limit(8)
        .lean(),
      PurchaseInvoice.find(matchFy)
        .select('_id purchaseNumber purchaseDate supplierName grandTotal')
        .sort({ purchaseDate: -1 })
        .limit(6)
        .lean(),
      AuditLog.find({ companyId: req.companyId })
        .select('_id username action module timestamp')
        .sort({ timestamp: -1 })
        .limit(8)
        .lean(),
    ]);

    const sf = salesFacetRes[0] || {};
    const pf = purchaseFacetRes[0] || {};
    const prf = productFacetRes[0] || {};

    const salesTotals = sf.totals || [];
    const todaySalesAgg = sf.today || [];
    const monthlySales = sf.monthly || [];
    const topCustomers = sf.topCustomers || [];
    const topProducts = sf.topProducts || [];
    const categorySales = sf.slabs || [];

    const purchaseTotals = pf.totals || [];
    const todayPurchaseAgg = pf.today || [];
    const monthlyPurchases = pf.monthly || [];

    const currentStockValue = round2(prf.stockValue?.[0]?.value || 0);
    const lowStockProducts = prf.lowStock || [];

    // Merge monthly sales and purchases
    const monthMap = new Map<string, { month: string; sales: number; purchases: number }>();
    for (const m of monthlySales) {
      const key = `${m._id.year}-${String(m._id.month).padStart(2, '0')}`;
      monthMap.set(key, { month: key, sales: round2(m.sales), purchases: 0 });
    }
    for (const m of monthlyPurchases) {
      const key = `${m._id.year}-${String(m._id.month).padStart(2, '0')}`;
      const existing = monthMap.get(key) || { month: key, sales: 0, purchases: 0 };
      existing.purchases = round2(m.purchases);
      monthMap.set(key, existing);
    }

    res.json({
      success: true,
      summary: {
        totalSales: round2(salesTotals[0]?.total || 0),
        salesCount: salesTotals[0]?.count || 0,
        totalPurchases: round2(purchaseTotals[0]?.total || 0),
        purchaseCount: purchaseTotals[0]?.count || 0,
        todaySales: round2(todaySalesAgg[0]?.total || 0),
        todayPurchases: round2(todayPurchaseAgg[0]?.total || 0),
        totalReceivables: round2(Math.max(0, (custLedAgg[0]?.dr || 0) - (custLedAgg[0]?.cr || 0))),
        totalPayables: round2(Math.max(0, (supLedAgg[0]?.cr || 0) - (supLedAgg[0]?.dr || 0))),
        currentStockValue,
        estimatedProfit: round2(salesTotals[0]?.profit || 0),
      },
      charts: {
        monthly: Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
        topCustomers: topCustomers.map((c: any) => ({ name: c._id, total: round2(c.total), count: c.count })),
        topProducts: topProducts.map((p: any) => ({ name: p._id, revenue: round2(p.revenue), qty: p.qty })),
        salesByGstSlab: categorySales.map((s: any) => ({ name: `${s._id}% GST`, value: round2(s.value) })),
      },
      recentSales,
      recentPurchases,
      lowStockProducts,
      pendingPayments: [],
      pendingReceipts: [],
      recentActivities,
    });
  }),
);

// ================= GST REPORTS =================
function buildDateFilter(query: Record<string, unknown>, field: string) {
  if (!query.from && !query.to) return {};
  return {
    [field]: {
      ...(query.from ? { $gte: new Date(String(query.from)) } : {}),
      ...(query.to ? { $lte: new Date(String(query.to) + 'T23:59:59.999Z') } : {}),
    },
  };
}

router.get(
  '/gst/summary',
  requirePermission('gst', 'view'),
  asyncHandler(async (req, res) => {
    const saleMatch: Record<string, unknown> = {
      companyId: req.companyId,
      financialYearId: req.financialYearId,
      status: 'FINALIZED',
      billType: { $ne: 'NON_GST' },
      ...buildDateFilter(req.query, 'invoiceDate'),
    };
    const purMatch: Record<string, unknown> = {
      companyId: req.companyId,
      financialYearId: req.financialYearId,
      status: 'FINALIZED',
      ...buildDateFilter(req.query, 'purchaseDate'),
    };

    const [sales, salesReturns, purchases, purchaseReturns] = await Promise.all([
      SalesInvoice.find(saleMatch).lean(),
      SalesReturn.find({
        companyId: req.companyId,
        financialYearId: req.financialYearId,
        status: 'FINALIZED',
        ...buildDateFilter(req.query, 'returnDate'),
      }).lean(),
      PurchaseInvoice.find(purMatch).lean(),
      PurchaseReturn.find({
        companyId: req.companyId,
        financialYearId: req.financialYearId,
        status: 'FINALIZED',
        ...buildDateFilter(req.query, 'returnDate'),
      }).lean(),
    ]);

    const b2b = sales.filter((s) => (s.customerGstin || '').trim().length >= 15);
    const b2c = sales.filter((s) => (s.customerGstin || '').trim().length < 15);

    const sumTaxes = (docs: any[]) => ({
      count: docs.length,
      taxableValue: round2(docs.reduce((s, d) => s + (d.taxableTotal || 0), 0)),
      cgst: round2(docs.reduce((s, d) => s + (d.cgstTotal || 0), 0)),
      sgst: round2(docs.reduce((s, d) => s + (d.sgstTotal || 0), 0)),
      igst: round2(docs.reduce((s, d) => s + (d.igstTotal || 0), 0)),
      totalTax: round2(docs.reduce((s, d) => s + (d.taxTotal || 0), 0)),
      invoiceTotal: round2(docs.reduce((s, d) => s + (d.grandTotal || 0), 0)),
    });

    const outGross = sumTaxes(sales);
    const outRet = sumTaxes(salesReturns);
    const inGross = sumTaxes(purchases);
    const inRet = sumTaxes(purchaseReturns);

    // HSN Summary (Sales & Purchases)
    const buildHsn = (docs: any[]) => {
      const map = new Map<string, any>();
      for (const d of docs) {
        for (const it of d.items || []) {
          const hsn = (it.hsnCode || 'UNSPECIFIED').trim() || 'UNSPECIFIED';
          const key = `${hsn}|${it.gstPercent || 0}`;
          const cur = map.get(key) || {
            hsnCode: hsn,
            gstPercent: it.gstPercent || 0,
            unit: it.unit || 'Sq.Mtr.',
            totalQty: 0,
            totalSqMtr: 0,
            taxableValue: 0,
            cgstAmount: 0,
            sgstAmount: 0,
            igstAmount: 0,
            totalAmount: 0,
          };
          cur.totalQty = round2(cur.totalQty + (it.quantity || 0));
          cur.totalSqMtr = round2(cur.totalSqMtr + (it.sqMtr || 0));
          cur.taxableValue = round2(cur.taxableValue + (it.taxableValue || 0));
          cur.cgstAmount = round2(cur.cgstAmount + (it.cgstAmount || 0));
          cur.sgstAmount = round2(cur.sgstAmount + (it.sgstAmount || 0));
          cur.igstAmount = round2(cur.igstAmount + (it.igstAmount || 0));
          cur.totalAmount = round2(cur.totalAmount + (it.totalAmount || 0));
          map.set(key, cur);
        }
      }
      return Array.from(map.values()).sort((a, b) => a.hsnCode.localeCompare(b.hsnCode));
    };

    // Slab-wise breakdown
    const buildSlabs = (docs: any[]) => {
      const map = new Map<number, any>();
      for (const d of docs) {
        for (const it of d.items || []) {
          const slab = Number(it.gstPercent) || 0;
          const cur = map.get(slab) || { gstPercent: slab, taxableValue: 0, cgst: 0, sgst: 0, igst: 0, totalTax: 0, totalAmount: 0 };
          cur.taxableValue = round2(cur.taxableValue + (it.taxableValue || 0));
          cur.cgst = round2(cur.cgst + (it.cgstAmount || 0));
          cur.sgst = round2(cur.sgst + (it.sgstAmount || 0));
          cur.igst = round2(cur.igst + (it.igstAmount || 0));
          cur.totalTax = round2(cur.totalTax + (it.taxAmount || 0));
          cur.totalAmount = round2(cur.totalAmount + (it.totalAmount || 0));
          map.set(slab, cur);
        }
      }
      return Array.from(map.values()).sort((a, b) => a.gstPercent - b.gstPercent);
    };

    res.json({
      success: true,
      gstr3b: {
        outwardSupplies: {
          taxableValue: round2(outGross.taxableValue - outRet.taxableValue),
          cgst: round2(outGross.cgst - outRet.cgst),
          sgst: round2(outGross.sgst - outRet.sgst),
          igst: round2(outGross.igst - outRet.igst),
          totalTax: round2(outGross.totalTax - outRet.totalTax),
        },
        eligibleItc: {
          taxableValue: round2(inGross.taxableValue - inRet.taxableValue),
          cgst: round2(inGross.cgst - inRet.cgst),
          sgst: round2(inGross.sgst - inRet.sgst),
          igst: round2(inGross.igst - inRet.igst),
          totalTax: round2(inGross.totalTax - inRet.totalTax),
        },
        netTaxPayable: {
          cgst: round2(outGross.cgst - outRet.cgst - (inGross.cgst - inRet.cgst)),
          sgst: round2(outGross.sgst - outRet.sgst - (inGross.sgst - inRet.sgst)),
          igst: round2(outGross.igst - outRet.igst - (inGross.igst - inRet.igst)),
        },
      },
      b2b: { summary: sumTaxes(b2b), invoices: b2b },
      b2c: { summary: sumTaxes(b2c), invoices: b2c },
      hsnSales: buildHsn(sales),
      hsnPurchases: buildHsn(purchases),
      salesSlabs: buildSlabs(sales),
      purchaseSlabs: buildSlabs(purchases),
      gstSalesRegister: sales,
      gstPurchaseRegister: purchases,
    });
  }),
);

// ================= GENERAL & EXPORTABLE REPORTS =================
router.get(
  '/:reportType',
  requirePermission('reports', 'view'),
  asyncHandler(async (req, res) => {
    const reportType = String(req.params.reportType);
    const format = String(req.query.format || 'json').toLowerCase();
    const matchBase = { companyId: req.companyId, financialYearId: req.financialYearId };

    let columns: Array<{ header: string; key: string; width?: number }> = [];
    let rows: Record<string, unknown>[] = [];

    if (reportType === 'sales') {
      const docs = await SalesInvoice.find({ ...matchBase, ...buildDateFilter(req.query, 'invoiceDate') }).sort({ invoiceDate: -1 }).lean();
      columns = [
        { header: 'Invoice No', key: 'invoiceNumber', width: 14 },
        { header: 'Date', key: 'date', width: 14 },
        { header: 'Customer', key: 'customerName', width: 28 },
        { header: 'GSTIN', key: 'customerGstin', width: 18 },
        { header: 'Site', key: 'site', width: 16 },
        { header: 'Mode', key: 'paymentMode', width: 10 },
        { header: 'Taxable', key: 'taxableTotal', width: 14 },
        { header: 'CGST', key: 'cgstTotal', width: 12 },
        { header: 'SGST', key: 'sgstTotal', width: 12 },
        { header: 'IGST', key: 'igstTotal', width: 12 },
        { header: 'Grand Total', key: 'grandTotal', width: 14 },
        { header: 'Profit', key: 'estimatedProfit', width: 14 },
        { header: 'Status', key: 'status', width: 12 },
      ];
      rows = docs.map((d) => ({
        ...d,
        date: new Date(d.invoiceDate).toISOString().slice(0, 10),
      }));
    } else if (reportType === 'purchases') {
      const docs = await PurchaseInvoice.find({ ...matchBase, ...buildDateFilter(req.query, 'purchaseDate') }).sort({ purchaseDate: -1 }).lean();
      columns = [
        { header: 'Purchase No', key: 'purchaseNumber', width: 14 },
        { header: 'Supp Inv No', key: 'supplierInvoiceNo', width: 14 },
        { header: 'Date', key: 'date', width: 14 },
        { header: 'Supplier', key: 'supplierName', width: 28 },
        { header: 'GSTIN', key: 'supplierGstin', width: 18 },
        { header: 'Taxable', key: 'taxableTotal', width: 14 },
        { header: 'Tax Total', key: 'taxTotal', width: 12 },
        { header: 'Grand Total', key: 'grandTotal', width: 14 },
      ];
      rows = docs.map((d) => ({ ...d, date: new Date(d.purchaseDate).toISOString().slice(0, 10) }));
    } else if (reportType === 'stock') {
      const docs = await Product.find({ companyId: req.companyId, isActive: true }).sort({ name: 1 }).lean();
      columns = [
        { header: 'Code', key: 'productCode', width: 14 },
        { header: 'Name', key: 'name', width: 28 },
        { header: 'Brand', key: 'brand', width: 16 },
        { header: 'HSN', key: 'hsnCode', width: 12 },
        { header: 'Unit', key: 'unit', width: 10 },
        { header: 'Current Stock', key: 'currentStock', width: 14 },
        { header: 'Min Level', key: 'minStockLevel', width: 12 },
        { header: 'Purchase Rate', key: 'purchaseRate', width: 14 },
        { header: 'Sales Rate', key: 'salesRate', width: 14 },
        { header: 'Stock Value', key: 'stockValue', width: 14 },
      ];
      rows = docs.map((p) => ({
        ...p,
        stockValue: round2(Math.max(0, p.currentStock || 0) * (p.purchaseRate || p.salesRate || 0)),
      }));
    } else if (reportType === 'site-wise') {
      const docs = await SalesInvoice.aggregate([
        { $match: { ...matchBase, status: 'FINALIZED' } },
        {
          $group: {
            _id: { $ifNull: ['$site', 'Unspecified'] },
            invoices: { $sum: 1 },
            taxableTotal: { $sum: '$taxableTotal' },
            taxTotal: { $sum: '$taxTotal' },
            grandTotal: { $sum: '$grandTotal' },
          },
        },
        { $sort: { grandTotal: -1 } },
      ]);
      columns = [
        { header: 'Site', key: 'site', width: 24 },
        { header: 'Invoices', key: 'invoices', width: 12 },
        { header: 'Taxable Value', key: 'taxableTotal', width: 16 },
        { header: 'Tax Total', key: 'taxTotal', width: 14 },
        { header: 'Grand Total', key: 'grandTotal', width: 16 },
      ];
      rows = docs.map((d) => ({
        site: d._id || 'Unspecified',
        invoices: d.invoices,
        taxableTotal: round2(d.taxableTotal),
        taxTotal: round2(d.taxTotal),
        grandTotal: round2(d.grandTotal),
      }));
    } else if (reportType === 'vouchers') {
      const [vouchers, payments, receipts] = await Promise.all([
        Voucher.find(matchBase).sort({ voucherDate: -1 }).lean(),
        Payment.find(matchBase).sort({ paymentDate: -1 }).lean(),
        Receipt.find(matchBase).sort({ receiptDate: -1 }).lean(),
      ]);
      columns = [
        { header: 'Number', key: 'number', width: 16 },
        { header: 'Date', key: 'date', width: 14 },
        { header: 'Type', key: 'type', width: 14 },
        { header: 'Party / Accounts', key: 'party', width: 32 },
        { header: 'Mode', key: 'mode', width: 12 },
        { header: 'Amount', key: 'amount', width: 14 },
      ];
      rows = [
        ...vouchers.map((v) => ({
          number: v.voucherNumber,
          date: new Date(v.voucherDate).toISOString().slice(0, 10),
          type: v.voucherType,
          party: `${v.debitAccount} -> ${v.creditAccount}`,
          mode: 'JOURNAL',
          amount: v.amount,
        })),
        ...payments.map((p) => ({
          number: p.paymentNumber,
          date: new Date(p.paymentDate).toISOString().slice(0, 10),
          type: 'PAYMENT',
          party: p.partyName,
          mode: p.paymentMode,
          amount: p.amount,
        })),
        ...receipts.map((r) => ({
          number: r.receiptNumber,
          date: new Date(r.receiptDate).toISOString().slice(0, 10),
          type: 'RECEIPT',
          party: r.partyName,
          mode: r.paymentMode,
          amount: r.amount,
        })),
      ];
    } else {
      rows = [];
    }

    if (format === 'xlsx') {
      const buf = await generateExcelBuffer(reportType, columns, rows);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${reportType}-report.xlsx"`);
      return res.send(buf);
    }

    if (format === 'csv') {
      const csv = generateCsvString(columns, rows);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${reportType}-report.csv"`);
      return res.send(csv);
    }

    res.json({ success: true, columns, data: rows });
  }),
);

export default router;
