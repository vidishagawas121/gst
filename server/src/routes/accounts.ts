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
import { Company } from '../models/Company.js';
import { NotificationLog } from '../models/SystemModels.js';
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
    const custIds = Array.from(
      new Set(receivableBills.map((b) => (b.customerId ? String(b.customerId) : '')).filter(Boolean)),
    );
    const customers =
      custIds.length > 0
        ? await Customer.find({ _id: { $in: custIds }, companyId: req.companyId })
            .select('phone whatsappNo')
            .lean()
        : [];
    const custPhoneMap = new Map(
      customers.map((c) => [String(c._id), (c.whatsappNo || c.phone || '').trim()]),
    );

    const enrichedReceivables = receivableBills.map((b) => ({
      ...b,
      customerPhone: b.customerId ? custPhoneMap.get(String(b.customerId)) || '' : '',
    }));

    const partyMap = new Map<
      string,
      {
        customerId: string;
        customerName: string;
        customerPhone: string;
        billCount: number;
        totalDue: number;
        oldestInvoiceDate: Date;
        invoiceNumbers: string[];
      }
    >();

    for (const b of enrichedReceivables) {
      const key = b.customerId ? String(b.customerId) : `name:${(b.customerName || '').trim().toLowerCase()}`;
      const existing = partyMap.get(key);
      if (existing) {
        existing.billCount += 1;
        existing.totalDue = round2(existing.totalDue + (Number(b.balanceAmount) || 0));
        if (new Date(b.invoiceDate) < new Date(existing.oldestInvoiceDate)) {
          existing.oldestInvoiceDate = b.invoiceDate;
        }
        if (b.invoiceNumber) existing.invoiceNumbers.push(b.invoiceNumber);
        if (!existing.customerPhone && b.customerPhone) existing.customerPhone = b.customerPhone;
      } else {
        partyMap.set(key, {
          customerId: b.customerId ? String(b.customerId) : '',
          customerName: b.customerName,
          customerPhone: b.customerPhone || '',
          billCount: 1,
          totalDue: round2(Number(b.balanceAmount) || 0),
          oldestInvoiceDate: b.invoiceDate,
          invoiceNumbers: b.invoiceNumber ? [b.invoiceNumber] : [],
        });
      }
    }

    const customerSummary = Array.from(partyMap.values()).sort((a, b) => b.totalDue - a.totalDue);

    res.json({
      success: true,
      receivables: enrichedReceivables,
      payables: payableBills,
      customerSummary,
    });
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
      paymentMode: z.enum(['CASH', 'BANK', 'CHEQUE', 'UPI', 'NEFT_RTGS', 'CARD']).default('CASH'),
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
      paymentMode: z.enum(['CASH', 'BANK', 'CHEQUE', 'UPI', 'NEFT_RTGS', 'CARD']).default('CASH'),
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

// Simple Daily Expense Tracker (posts EXPENSE Voucher + balanced JournalEntry -> updates Cash-in-Hand & P&L)
router.get(
  '/expenses',
  requirePermission('accounts', 'view'),
  asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim();
    const category = String(req.query.category || '').trim();
    const from = String(req.query.from || '').trim();
    const to = String(req.query.to || '').trim();

    const baseMatch: Record<string, unknown> = {
      companyId: req.companyId,
      financialYearId: req.financialYearId,
      voucherType: 'EXPENSE',
    };

    const listFilter: Record<string, unknown> = { ...baseMatch };
    if (category) listFilter.debitAccount = category;
    if (search) {
      listFilter.$or = [
        { debitAccount: { $regex: search, $options: 'i' } },
        { narration: { $regex: search, $options: 'i' } },
        { voucherNumber: { $regex: search, $options: 'i' } },
      ];
    }
    if (from || to) {
      listFilter.voucherDate = {
        ...(from ? { $gte: new Date(from) } : {}),
        ...(to ? { $lte: new Date(`${to}T23:59:59.999Z`) } : {}),
      };
    }

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [items, allExpenses, cashAgg] = await Promise.all([
      Voucher.find(listFilter).sort({ voucherDate: -1, createdAt: -1 }).limit(300).lean(),
      Voucher.find(baseMatch).select('debitAccount amount voucherDate').lean(),
      JournalEntry.aggregate([
        { $match: { companyId: req.companyId, financialYearId: req.financialYearId } },
        { $unwind: '$lines' },
        { $match: { 'lines.accountName': { $in: ['Cash-in-Hand', 'Bank Account', 'Bank / UPI'] } } },
        {
          $group: {
            _id: '$lines.accountName',
            debit: { $sum: '$lines.debit' },
            credit: { $sum: '$lines.credit' },
          },
        },
      ]),
    ]);

    let todayExpenses = 0;
    let monthExpenses = 0;
    let totalExpenses = 0;
    const catMap = new Map<string, { category: string; amount: number; count: number }>();

    for (const e of allExpenses) {
      const amt = Number(e.amount) || 0;
      totalExpenses += amt;
      const d = new Date(e.voucherDate);
      if (d >= startOfToday) todayExpenses += amt;
      if (d >= startOfMonth) monthExpenses += amt;
      const cat = (e.debitAccount || 'Other').trim();
      const prev = catMap.get(cat);
      if (prev) {
        prev.amount = round2(prev.amount + amt);
        prev.count += 1;
      } else {
        catMap.set(cat, { category: cat, amount: round2(amt), count: 1 });
      }
    }

    let cashInHand = 0;
    let bankBalance = 0;
    for (const row of cashAgg) {
      const net = round2((row.debit || 0) - (row.credit || 0));
      if (row._id === 'Cash-in-Hand') cashInHand = round2(cashInHand + net);
      else bankBalance = round2(bankBalance + net);
    }

    const categoryBreakdown = Array.from(catMap.values()).sort((a, b) => b.amount - a.amount);

    res.json({
      success: true,
      data: items,
      summary: {
        todayExpenses: round2(todayExpenses),
        monthExpenses: round2(monthExpenses),
        totalExpenses: round2(totalExpenses),
        cashInHand,
        bankBalance,
      },
      categoryBreakdown,
    });
  }),
);

router.post(
  '/expenses',
  requirePermission('accounts', 'create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        expenseDate: z.string().optional(),
        category: z.string().trim().min(1, 'Expense category is required'),
        amount: z.coerce.number().positive('Amount must be greater than 0'),
        paymentMode: z.enum(['CASH', 'UPI', 'BANK']).default('CASH'),
        notes: z.string().trim().optional().default(''),
      })
      .parse(req.body);

    const creditAccount =
      body.paymentMode === 'CASH'
        ? 'Cash-in-Hand'
        : body.paymentMode === 'UPI'
          ? 'Bank / UPI'
          : 'Bank Account';

    const created = await runWithTransaction(async (session) => {
      const { formattedNumber } = await getNextSequence(
        req.companyId!,
        req.financialYearId!,
        'VOUCHER',
        'VCH',
        session,
      );
      const expenseDate = body.expenseDate ? new Date(body.expenseDate) : new Date();
      const [v] = await Voucher.create(
        [
          {
            companyId: req.companyId,
            financialYearId: req.financialYearId,
            voucherNumber: formattedNumber,
            voucherDate: expenseDate,
            voucherType: 'EXPENSE',
            debitAccount: body.category,
            creditAccount,
            amount: round2(body.amount),
            narration: body.notes,
            createdBy: new Types.ObjectId(req.user!.userId),
          },
        ],
        session ? { session } : undefined,
      );

      await recordBalancedJournal({
        companyId: req.companyId!,
        financialYearId: req.financialYearId!,
        date: expenseDate,
        sourceModule: 'VOUCHER',
        sourceId: v._id as Types.ObjectId,
        narration: body.notes ? `${body.category}: ${body.notes}` : `Expense ${v.voucherNumber} (${body.category})`,
        lines: [
          { accountName: body.category, accountType: 'EXPENSE', debit: v.amount, credit: 0 },
          { accountName: creditAccount, accountType: 'ASSET', debit: 0, credit: v.amount },
        ],
        userId: new Types.ObjectId(req.user!.userId),
        session,
      });

      await logAudit({ req, action: 'CREATE', module: 'expenses', recordId: String(v._id), session });
      return v;
    });

    res.status(201).json({ success: true, data: created });
  }),
);

router.delete(
  '/expenses/:id',
  requirePermission('accounts', 'delete'),
  asyncHandler(async (req, res) => {
    const existing = await Voucher.findOne({
      _id: req.params.id,
      companyId: req.companyId,
      voucherType: 'EXPENSE',
    });
    if (!existing) throw new AppError('Expense entry not found', 404);

    await runWithTransaction(async (session) => {
      await JournalEntry.deleteMany(
        { companyId: req.companyId, sourceModule: 'VOUCHER', sourceId: existing._id },
        session ? { session } : undefined,
      );
      await Voucher.deleteOne({ _id: existing._id }, session ? { session } : undefined);
      await logAudit({ req, action: 'DELETE', module: 'expenses', recordId: String(existing._id), session });
    });

    res.json({ success: true, message: 'Expense deleted and Cash-in-Hand / P&L updated' });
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

// One-Tap WhatsApp Payment Reminder (Khata / Udhaar Collect)
router.post(
  '/whatsapp-reminder',
  requirePermission('accounts', 'view'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        customerId: z.string().optional(),
        customerName: z.string().trim().min(1, 'Customer name is required'),
        phone: z.string().optional().default(''),
        amount: z.coerce.number().positive('Due amount must be greater than 0'),
        invoiceNumber: z.string().optional().default(''),
        billCount: z.coerce.number().optional(),
        customMessage: z.string().optional(),
      })
      .parse(req.body);

    const [company, customer] = await Promise.all([
      Company.findById(req.companyId).select('name upiId upiName').lean(),
      body.customerId && Types.ObjectId.isValid(body.customerId)
        ? Customer.findOne({ _id: body.customerId, companyId: req.companyId })
            .select('phone whatsappNo')
            .lean()
        : null,
    ]);

    let phone = String(body.phone || customer?.whatsappNo || customer?.phone || '').replace(/\D/g, '');
    if (!phone) {
      throw new AppError('Customer WhatsApp or mobile number is required to send reminder', 400);
    }
    if (phone.length === 10) phone = `91${phone}`;

    const sellerName = company?.name || 'our business';
    const upiLine = company?.upiId
      ? `\n\nPay easily via UPI ID: ${company.upiId}${company.upiName ? ` (${company.upiName})` : ''}`
      : '';
    const refText = body.invoiceNumber
      ? ` against Invoice ${body.invoiceNumber}`
      : body.billCount && body.billCount > 1
        ? ` across ${body.billCount} pending bills`
        : '';

    const message =
      (body.customMessage || '').trim() ||
      `Hello ${body.customerName},\n\nThis is a friendly payment reminder from ${sellerName}. An amount of INR ${round2(body.amount).toFixed(2)} is pending${refText}.\n\nKindly arrange payment at your earliest convenience.${upiLine}\n\nThank you!`;

    const whatsappUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

    await NotificationLog.create({
      companyId: req.companyId,
      channel: 'WHATSAPP_LINK',
      recipientName: body.customerName,
      recipientPhone: phone,
      documentType: 'PAYMENT_REMINDER',
      documentNo: body.invoiceNumber || 'KHATA_DUE',
      messagePreview: message.slice(0, 240),
      status: 'LINK_GENERATED',
      createdBy: req.user?.userId ? new Types.ObjectId(req.user.userId) : undefined,
    });

    res.json({ success: true, whatsappUrl, message, phone });
  }),
);

export default router;
