import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import {
  CustomerLedger,
  JournalEntry,
  Payment,
  Receipt,
  SupplierLedger,
  Voucher,
} from '../models/AccountingModels.js';
import { Customer } from '../models/Customer.js';
import { Supplier } from '../models/Supplier.js';
import { SalesInvoice } from '../models/SalesInvoice.js';
import { PurchaseInvoice } from '../models/PurchaseInvoice.js';
import { Product } from '../models/Product.js';
import { authenticate, requireContext, requirePermission } from '../middleware/auth.js';
import { runWithTransaction } from '../config/db.js';
import { getNextSequence } from '../services/counterService.js';
import {
  recordBalancedJournal,
  recordCustomerLedger,
  recordSupplierLedger,
} from '../services/ledgerService.js';
import { logAudit } from '../services/auditService.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { round2 } from '../utils/gstCalculator.js';

const router = Router();
router.use(authenticate, requireContext);

// Customer Ledger with Running Balance
router.get(
  '/customer-ledger/:customerId',
  requirePermission('accounts', 'view'),
  asyncHandler(async (req, res) => {
    const customer = await Customer.findOne({ _id: req.params.customerId, companyId: req.companyId }).lean();
    if (!customer) throw new AppError('Customer not found', 404);

    const filter: Record<string, unknown> = {
      companyId: req.companyId,
      customerId: customer._id,
    };
    if (req.query.allYears !== 'true') {
      filter.financialYearId = req.financialYearId;
    }
    if (req.query.from || req.query.to) {
      filter.date = {
        ...(req.query.from ? { $gte: new Date(String(req.query.from)) } : {}),
        ...(req.query.to ? { $lte: new Date(String(req.query.to) + 'T23:59:59.999Z') } : {}),
      };
    }

    const entries = await CustomerLedger.find(filter).sort({ date: 1, createdAt: 1 }).lean();
    let running = round2((customer.openingDebit || 0) - (customer.openingCredit || 0));
    const openingBalance = running;

    const rows = entries.map((e) => {
      running = round2(running + (e.debit || 0) - (e.credit || 0));
      return { ...e, runningBalance: running };
    });

    res.json({
      success: true,
      customer,
      openingBalance,
      closingBalance: running,
      totalDebit: round2(entries.reduce((s, e) => s + (e.debit || 0), 0)),
      totalCredit: round2(entries.reduce((s, e) => s + (e.credit || 0), 0)),
      data: rows,
    });
  }),
);

// Supplier Ledger with Running Balance
router.get(
  '/supplier-ledger/:supplierId',
  requirePermission('accounts', 'view'),
  asyncHandler(async (req, res) => {
    const supplier = await Supplier.findOne({ _id: req.params.supplierId, companyId: req.companyId }).lean();
    if (!supplier) throw new AppError('Supplier not found', 404);

    const filter: Record<string, unknown> = {
      companyId: req.companyId,
      supplierId: supplier._id,
    };
    if (req.query.allYears !== 'true') {
      filter.financialYearId = req.financialYearId;
    }
    const entries = await SupplierLedger.find(filter).sort({ date: 1, createdAt: 1 }).lean();
    let running = round2((supplier.openingCredit || 0) - (supplier.openingDebit || 0));
    const openingBalance = running;

    const rows = entries.map((e) => {
      running = round2(running + (e.credit || 0) - (e.debit || 0));
      return { ...e, runningBalance: running };
    });

    res.json({
      success: true,
      supplier,
      openingBalance,
      closingBalance: running,
      totalDebit: round2(entries.reduce((s, e) => s + (e.debit || 0), 0)),
      totalCredit: round2(entries.reduce((s, e) => s + (e.credit || 0), 0)),
      data: rows,
    });
  }),
);

// Outstanding Bills (Receivables & Payables)
router.get(
  '/outstanding',
  requirePermission('accounts', 'view'),
  asyncHandler(async (req, res) => {
    const [receivableBills, payableBills] = await Promise.all([
      SalesInvoice.find({
        companyId: req.companyId,
        financialYearId: req.financialYearId,
        status: 'FINALIZED',
        balanceAmount: { $gt: 0.01 },
      })
        .sort({ invoiceDate: 1 })
        .lean(),
      PurchaseInvoice.find({
        companyId: req.companyId,
        financialYearId: req.financialYearId,
        status: 'FINALIZED',
        balanceAmount: { $gt: 0.01 },
      })
        .sort({ purchaseDate: 1 })
        .lean(),
    ]);
    res.json({ success: true, receivables: receivableBills, payables: payableBills });
  }),
);

// Receipts (from Customers)
router.get(
  '/receipts',
  requirePermission('accounts', 'view'),
  asyncHandler(async (req, res) => {
    const list = await Receipt.find({
      companyId: req.companyId,
      financialYearId: req.financialYearId,
    })
      .sort({ receiptDate: -1 })
      .lean();
    res.json({ success: true, data: list });
  }),
);

router.post(
  '/receipts',
  requirePermission('accounts', 'create'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      receiptDate: z.string().optional(),
      customerId: z.string(),
      amount: z.coerce.number().positive(),
      paymentMode: z.enum(['CASH', 'BANK', 'CHEQUE', 'UPI', 'NEFT_RTGS']).default('CASH'),
      bankName: z.string().optional().default(''),
      chequeNo: z.string().optional().default(''),
      chequeDate: z.string().optional(),
      chequeDepositDate: z.string().optional(),
      referenceNo: z.string().optional().default(''),
      salesInvoiceId: z.string().optional(),
      site: z.string().optional().default(''),
      narration: z.string().optional().default(''),
    });
    const body = schema.parse(req.body);
    const customer = await Customer.findOne({ _id: body.customerId, companyId: req.companyId }).lean();
    if (!customer) throw new AppError('Customer not found', 404);

    const created = await runWithTransaction(async (session) => {
      const { formattedNumber } = await getNextSequence(
        req.companyId!,
        req.financialYearId!,
        'RECEIPT',
        'REC',
        session,
      );

      const [rec] = await Receipt.create(
        [
          {
            companyId: req.companyId,
            financialYearId: req.financialYearId,
            receiptNumber: formattedNumber,
            receiptDate: body.receiptDate ? new Date(body.receiptDate) : new Date(),
            customerId: customer._id,
            partyName: customer.name,
            amount: round2(body.amount),
            paymentMode: body.paymentMode,
            bankName: body.bankName,
            chequeNo: body.chequeNo,
            chequeDate: body.chequeDate ? new Date(body.chequeDate) : undefined,
            chequeDepositDate: body.chequeDepositDate ? new Date(body.chequeDepositDate) : undefined,
            referenceNo: body.referenceNo,
            salesInvoiceId: body.salesInvoiceId && Types.ObjectId.isValid(body.salesInvoiceId) ? body.salesInvoiceId : undefined,
            site: body.site,
            narration: body.narration,
            createdBy: new Types.ObjectId(req.user!.userId),
          },
        ],
        session ? { session } : undefined,
      );

      // Update bill-wise outstanding if linked to an invoice
      if (rec.salesInvoiceId) {
        const inv = await SalesInvoice.findById(rec.salesInvoiceId).session(session || null);
        if (inv) {
          inv.paidAmount = round2((inv.paidAmount || 0) + rec.amount);
          inv.balanceAmount = round2(Math.max(0, inv.grandTotal - inv.paidAmount));
          await inv.save({ session });
        }
      }

      await recordCustomerLedger({
        companyId: req.companyId!,
        financialYearId: req.financialYearId!,
        customerId: customer._id as Types.ObjectId,
        customerName: customer.name,
        date: rec.receiptDate,
        entryType: 'Cr',
        amount: rec.amount,
        referenceType: 'RECEIPT',
        referenceId: rec._id as Types.ObjectId,
        referenceNo: rec.receiptNumber,
        paymentMode: rec.paymentMode,
        site: rec.site,
        bankName: rec.bankName,
        chequeNo: rec.chequeNo,
        chequeDate: rec.chequeDate,
        chequeDepositDate: rec.chequeDepositDate,
        narration: rec.narration || `Receipt ${rec.receiptNumber}`,
        userId: new Types.ObjectId(req.user!.userId),
        session,
      });

      const cashOrBank = body.paymentMode === 'CASH' ? 'Cash-in-Hand' : body.bankName || 'Bank Account';
      await recordBalancedJournal({
        companyId: req.companyId!,
        financialYearId: req.financialYearId!,
        date: rec.receiptDate,
        sourceModule: 'RECEIPT',
        sourceId: rec._id as Types.ObjectId,
        narration: `Receipt ${rec.receiptNumber} from ${customer.name}`,
        lines: [
          { accountName: cashOrBank, accountType: 'ASSET', debit: rec.amount, credit: 0 },
          { accountName: `Customer: ${customer.name}`, accountType: 'ASSET', debit: 0, credit: rec.amount },
        ],
        userId: new Types.ObjectId(req.user!.userId),
        session,
      });

      await logAudit({ req, action: 'CREATE', module: 'receipts', recordId: String(rec._id), session });
      return rec;
    });

    res.status(201).json({ success: true, data: created });
  }),
);

// Payments (to Suppliers / Expenses)
router.get(
  '/payments',
  requirePermission('accounts', 'view'),
  asyncHandler(async (req, res) => {
    const list = await Payment.find({
      companyId: req.companyId,
      financialYearId: req.financialYearId,
    })
      .sort({ paymentDate: -1 })
      .lean();
    res.json({ success: true, data: list });
  }),
);

router.post(
  '/payments',
  requirePermission('accounts', 'create'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      paymentDate: z.string().optional(),
      partyType: z.enum(['SUPPLIER', 'CUSTOMER', 'EXPENSE']).default('SUPPLIER'),
      supplierId: z.string().optional(),
      partyName: z.string().min(1),
      amount: z.coerce.number().positive(),
      paymentMode: z.enum(['CASH', 'BANK', 'CHEQUE', 'UPI', 'NEFT_RTGS']).default('CASH'),
      bankName: z.string().optional().default(''),
      chequeNo: z.string().optional().default(''),
      chequeDate: z.string().optional(),
      chequeDepositDate: z.string().optional(),
      referenceNo: z.string().optional().default(''),
      purchaseInvoiceId: z.string().optional(),
      narration: z.string().optional().default(''),
    });
    const body = schema.parse(req.body);

    const created = await runWithTransaction(async (session) => {
      const { formattedNumber } = await getNextSequence(
        req.companyId!,
        req.financialYearId!,
        'PAYMENT',
        'PAY',
        session,
      );
      const [pay] = await Payment.create(
        [
          {
            companyId: req.companyId,
            financialYearId: req.financialYearId,
            paymentNumber: formattedNumber,
            paymentDate: body.paymentDate ? new Date(body.paymentDate) : new Date(),
            partyType: body.partyType,
            supplierId: body.supplierId && Types.ObjectId.isValid(body.supplierId) ? body.supplierId : undefined,
            partyName: body.partyName,
            amount: round2(body.amount),
            paymentMode: body.paymentMode,
            bankName: body.bankName,
            chequeNo: body.chequeNo,
            chequeDate: body.chequeDate ? new Date(body.chequeDate) : undefined,
            chequeDepositDate: body.chequeDepositDate ? new Date(body.chequeDepositDate) : undefined,
            referenceNo: body.referenceNo,
            purchaseInvoiceId:
              body.purchaseInvoiceId && Types.ObjectId.isValid(body.purchaseInvoiceId)
                ? body.purchaseInvoiceId
                : undefined,
            narration: body.narration,
            createdBy: new Types.ObjectId(req.user!.userId),
          },
        ],
        session ? { session } : undefined,
      );

      if (pay.purchaseInvoiceId) {
        const pur = await PurchaseInvoice.findById(pay.purchaseInvoiceId).session(session || null);
        if (pur) {
          pur.paidAmount = round2((pur.paidAmount || 0) + pay.amount);
          pur.balanceAmount = round2(Math.max(0, pur.grandTotal - pur.paidAmount));
          await pur.save({ session });
        }
      }

      if (pay.supplierId) {
        await recordSupplierLedger({
          companyId: req.companyId!,
          financialYearId: req.financialYearId!,
          supplierId: pay.supplierId,
          supplierName: pay.partyName,
          date: pay.paymentDate,
          entryType: 'Dr',
          amount: pay.amount,
          referenceType: 'PAYMENT',
          referenceId: pay._id as Types.ObjectId,
          referenceNo: pay.paymentNumber,
          paymentMode: pay.paymentMode,
          bankName: pay.bankName,
          chequeNo: pay.chequeNo,
          chequeDate: pay.chequeDate,
          narration: pay.narration || `Payment ${pay.paymentNumber}`,
          userId: new Types.ObjectId(req.user!.userId),
          session,
        });
      }

      const cashOrBank = body.paymentMode === 'CASH' ? 'Cash-in-Hand' : body.bankName || 'Bank Account';
      await recordBalancedJournal({
        companyId: req.companyId!,
        financialYearId: req.financialYearId!,
        date: pay.paymentDate,
        sourceModule: 'PAYMENT',
        sourceId: pay._id as Types.ObjectId,
        narration: `Payment ${pay.paymentNumber} to ${pay.partyName}`,
        lines: [
          {
            accountName: body.partyType === 'EXPENSE' ? `Expense: ${pay.partyName}` : `Supplier: ${pay.partyName}`,
            accountType: body.partyType === 'EXPENSE' ? 'EXPENSE' : 'LIABILITY',
            debit: pay.amount,
            credit: 0,
          },
          { accountName: cashOrBank, accountType: 'ASSET', debit: 0, credit: pay.amount },
        ],
        userId: new Types.ObjectId(req.user!.userId),
        session,
      });

      await logAudit({ req, action: 'CREATE', module: 'payments', recordId: String(pay._id), session });
      return pay;
    });

    res.status(201).json({ success: true, data: created });
  }),
);

// Vouchers
router.get(
  '/vouchers',
  requirePermission('accounts', 'view'),
  asyncHandler(async (req, res) => {
    const list = await Voucher.find({
      companyId: req.companyId,
      financialYearId: req.financialYearId,
    })
      .sort({ voucherDate: -1 })
      .lean();
    res.json({ success: true, data: list });
  }),
);

router.post(
  '/vouchers',
  requirePermission('accounts', 'create'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      voucherDate: z.string().optional(),
      voucherType: z.enum(['PAYMENT', 'RECEIPT', 'CONTRA', 'JOURNAL', 'EXPENSE']).default('JOURNAL'),
      debitAccount: z.string().min(1),
      creditAccount: z.string().min(1),
      amount: z.coerce.number().positive(),
      narration: z.string().optional().default(''),
    });
    const body = schema.parse(req.body);
    const created = await runWithTransaction(async (session) => {
      const { formattedNumber } = await getNextSequence(
        req.companyId!,
        req.financialYearId!,
        'VOUCHER',
        'VCH',
        session,
      );
      const [v] = await Voucher.create(
        [
          {
            companyId: req.companyId,
            financialYearId: req.financialYearId,
            voucherNumber: formattedNumber,
            voucherDate: body.voucherDate ? new Date(body.voucherDate) : new Date(),
            voucherType: body.voucherType,
            debitAccount: body.debitAccount,
            creditAccount: body.creditAccount,
            amount: round2(body.amount),
            narration: body.narration,
            createdBy: new Types.ObjectId(req.user!.userId),
          },
        ],
        session ? { session } : undefined,
      );

      await recordBalancedJournal({
        companyId: req.companyId!,
        financialYearId: req.financialYearId!,
        date: v.voucherDate,
        sourceModule: 'VOUCHER',
        sourceId: v._id as Types.ObjectId,
        narration: v.narration || `${v.voucherType} Voucher ${v.voucherNumber}`,
        lines: [
          {
            accountName: v.debitAccount,
            accountType: v.voucherType === 'EXPENSE' ? 'EXPENSE' : 'ASSET',
            debit: v.amount,
            credit: 0,
          },
          { accountName: v.creditAccount, accountType: 'ASSET', debit: 0, credit: v.amount },
        ],
        userId: new Types.ObjectId(req.user!.userId),
        session,
      });

      await logAudit({ req, action: 'CREATE', module: 'vouchers', recordId: String(v._id), session });
      return v;
    });
    res.status(201).json({ success: true, data: created });
  }),
);

// Trial Balance, Profit & Loss, Balance Sheet
router.get(
  '/trial-balance',
  requirePermission('accounts', 'view'),
  asyncHandler(async (req, res) => {
    const agg = await JournalEntry.aggregate([
      { $match: { companyId: req.companyId, financialYearId: req.financialYearId } },
      { $unwind: '$lines' },
      {
        $group: {
          _id: { accountName: '$lines.accountName', accountType: '$lines.accountType' },
          debit: { $sum: '$lines.debit' },
          credit: { $sum: '$lines.credit' },
        },
      },
      { $sort: { '_id.accountType': 1, '_id.accountName': 1 } },
    ]);

    const rows = agg.map((r) => ({
      accountName: r._id.accountName,
      accountType: r._id.accountType,
      debit: round2(r.debit),
      credit: round2(r.credit),
      netBalance: round2(r.debit - r.credit),
    }));

    const totalDebit = round2(rows.reduce((s, r) => s + r.debit, 0));
    const totalCredit = round2(rows.reduce((s, r) => s + r.credit, 0));
    res.json({ success: true, totalDebit, totalCredit, data: rows });
  }),
);

router.get(
  '/financial-statements',
  requirePermission('accounts', 'view'),
  asyncHandler(async (req, res) => {
    const match = { companyId: req.companyId, financialYearId: req.financialYearId, status: 'FINALIZED' };
    const [salesAgg, purAgg, expAgg, custBalAgg, supBalAgg, products] = await Promise.all([
      SalesInvoice.aggregate([{ $match: match }, { $group: { _id: null, taxable: { $sum: '$taxableTotal' }, tax: { $sum: '$taxTotal' }, grand: { $sum: '$grandTotal' } } }]),
      PurchaseInvoice.aggregate([{ $match: match }, { $group: { _id: null, taxable: { $sum: '$taxableTotal' }, tax: { $sum: '$taxTotal' }, grand: { $sum: '$grandTotal' } } }]),
      Voucher.aggregate([{ $match: { companyId: req.companyId, financialYearId: req.financialYearId, voucherType: 'EXPENSE' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      CustomerLedger.aggregate([{ $match: { companyId: req.companyId } }, { $group: { _id: null, dr: { $sum: '$debit' }, cr: { $sum: '$credit' } } }]),
      SupplierLedger.aggregate([{ $match: { companyId: req.companyId } }, { $group: { _id: null, dr: { $sum: '$debit' }, cr: { $sum: '$credit' } } }]),
      Product.find({ companyId: req.companyId, isActive: true }).select('currentStock purchaseRate salesRate').lean(),
    ]);

    const totalSales = round2(salesAgg[0]?.taxable || 0);
    const totalPurchases = round2(purAgg[0]?.taxable || 0);
    const totalExpenses = round2(expAgg[0]?.total || 0);
    const closingStockValue = round2(
      products.reduce((s, p) => s + Math.max(0, p.currentStock || 0) * (p.purchaseRate || p.salesRate || 0), 0),
    );
    const grossProfit = round2(totalSales + closingStockValue - totalPurchases);
    const netProfit = round2(grossProfit - totalExpenses);

    const receivables = round2(Math.max(0, (custBalAgg[0]?.dr || 0) - (custBalAgg[0]?.cr || 0)));
    const payables = round2(Math.max(0, (supBalAgg[0]?.cr || 0) - (supBalAgg[0]?.dr || 0)));
    const outputGst = round2(salesAgg[0]?.tax || 0);
    const inputGst = round2(purAgg[0]?.tax || 0);

    res.json({
      success: true,
      profitAndLoss: {
        totalSales,
        totalPurchases,
        closingStockValue,
        grossProfit,
        totalExpenses,
        netProfit,
      },
      balanceSheet: {
        assets: {
          closingStockValue,
          accountsReceivable: receivables,
          inputGstCredit: inputGst,
          totalAssets: round2(closingStockValue + receivables + inputGst),
        },
        liabilitiesAndEquity: {
          accountsPayable: payables,
          outputGstPayable: outputGst,
          retainedProfit: netProfit,
          totalLiabilitiesAndEquity: round2(payables + outputGst + netProfit),
        },
      },
    });
  }),
);

export default router;
