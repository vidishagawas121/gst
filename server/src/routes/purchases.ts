import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { PurchaseInvoice, PurchaseReturn } from '../models/PurchaseInvoice.js';
import { Company } from '../models/Company.js';
import { Product } from '../models/Product.js';
import { Setting } from '../models/SystemModels.js';
import { Payment } from '../models/AccountingModels.js';
import { authenticate, requireContext, requirePermission } from '../middleware/auth.js';
import { runWithTransaction } from '../config/db.js';
import { getNextSequence } from '../services/counterService.js';
import { applyStockChanges } from '../services/stockService.js';
import { recordBalancedJournal, recordSupplierLedger } from '../services/ledgerService.js';
import { logAudit } from '../services/auditService.js';
import { generateDocumentPdfBuffer } from '../services/pdfService.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { calculateInvoiceTotals, round2 } from '../utils/gstCalculator.js';
import { numberToWordsINR } from '../utils/numberToWords.js';

const router = Router();
router.use(authenticate, requireContext);

const itemZod = z.object({
  productId: z.string().optional(),
  productCode: z.string().optional().default(''),
  barcode: z.string().optional().default(''),
  productName: z.string().min(1),
  hsnCode: z.string().optional().default(''),
  unit: z.string().optional().default('Sq.Mtr.'),
  mrp: z.coerce.number().optional().default(0),
  batchNo: z.string().optional().default(''),
  expiryDate: z.string().optional(),
  serialNumbers: z.array(z.string()).optional().default([]),
  sizeA: z.coerce.number().optional().default(0),
  sizeB: z.coerce.number().optional().default(0),
  sizeC: z.coerce.number().optional().default(0),
  sizeUnit: z.enum(['ft', 'm']).nullish().transform((v) => v ?? undefined),
  quantity: z.coerce.number().positive(),
  freeQuantity: z.coerce.number().optional().default(0),
  useSqMtr: z.boolean().optional(),
  rate: z.coerce.number().min(0),
  discountPercent: z.coerce.number().optional().default(0),
  discountAmount: z.coerce.number().optional().default(0),
  gstPercent: z.coerce.number().min(0).default(18),
  warehouseId: z.string().optional(),
});

const purchaseSchema = z.object({
  supplierInvoiceNo: z.string().optional().default(''),
  purchaseDate: z.string().optional(),
  supplierId: z.string().optional(),
  supplierName: z.string().min(1),
  supplierGstin: z.string().optional().default(''),
  supplierAddress: z.string().optional().default(''),
  state: z.string().optional().default('Maharashtra'),
  stateCode: z.string().optional().default('27'),
  paymentMode: z.enum(['CASH', 'CREDIT']).default('CREDIT'),
  transport: z.string().optional().default(''),
  cartage: z.coerce.number().optional().default(0),
  note: z.string().optional().default(''),
  items: z.array(itemZod).min(1),
});

router.get(
  '/',
  requirePermission('purchases', 'view'),
  asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim();
    const filter: Record<string, unknown> = {
      companyId: req.companyId,
      financialYearId: req.financialYearId,
    };
    if (search) {
      filter.$or = [
        { purchaseNumber: { $regex: search, $options: 'i' } },
        { supplierInvoiceNo: { $regex: search, $options: 'i' } },
        { supplierName: { $regex: search, $options: 'i' } },
      ];
    }
    const list = await PurchaseInvoice.find(filter).sort({ purchaseDate: -1 }).lean();
    res.json({ success: true, data: list });
  }),
);

router.get(
  '/:id',
  requirePermission('purchases', 'view'),
  asyncHandler(async (req, res) => {
    const doc = await PurchaseInvoice.findOne({ _id: req.params.id, companyId: req.companyId }).lean();
    if (!doc) throw new AppError('Purchase invoice not found', 404);
    res.json({ success: true, data: doc });
  }),
);

router.post(
  '/',
  requirePermission('purchases', 'create'),
  asyncHandler(async (req, res) => {
    const body = purchaseSchema.parse(req.body);
    const company = await Company.findById(req.companyId).lean();
    const setting = await Setting.findOne({ companyId: req.companyId }).lean();

    const calc = calculateInvoiceTotals({
      items: body.items,
      companyStateCode: company?.stateCode || '27',
      placeOfSupplyStateCode: body.stateCode || company?.stateCode || '27',
      cartage: body.cartage,
      autoRoundOff: setting?.invoiceSettings?.autoRoundOff ?? false,
    });

    const created = await runWithTransaction(async (session) => {
      const { formattedNumber } = await getNextSequence(
        req.companyId!,
        req.financialYearId!,
        'PURCHASE_INVOICE',
        'PUR',
        session,
      );

      const paidAmount = body.paymentMode === 'CASH' ? calc.grandTotal : 0;
      const [pur] = await PurchaseInvoice.create(
        [
          {
            companyId: req.companyId,
            financialYearId: req.financialYearId,
            purchaseNumber: formattedNumber,
            supplierInvoiceNo: body.supplierInvoiceNo,
            purchaseDate: body.purchaseDate ? new Date(body.purchaseDate) : new Date(),
            supplierId: body.supplierId && Types.ObjectId.isValid(body.supplierId) ? body.supplierId : undefined,
            supplierName: body.supplierName,
            supplierGstin: body.supplierGstin,
            supplierAddress: body.supplierAddress,
            state: body.state,
            stateCode: body.stateCode,
            supplyType: calc.supplyType,
            paymentMode: body.paymentMode,
            transport: body.transport,
            cartage: calc.cartage,
            note: body.note,
            items: calc.items,
            slabBreakdown: calc.slabBreakdown,
            grossTotal: calc.grossTotal,
            itemDiscountTotal: calc.itemDiscountTotal,
            headerDiscountAmount: calc.headerDiscountAmount,
            taxableTotal: calc.taxableTotal,
            cgstTotal: calc.cgstTotal,
            sgstTotal: calc.sgstTotal,
            igstTotal: calc.igstTotal,
            taxTotal: calc.taxTotal,
            roundOff: calc.roundOff,
            grandTotal: calc.grandTotal,
            paidAmount,
            balanceAmount: round2(calc.grandTotal - paidAmount),
            amountInWords: numberToWordsINR(calc.grandTotal),
            status: 'FINALIZED',
            createdBy: new Types.ObjectId(req.user!.userId),
          },
        ],
        session ? { session } : undefined,
      );

      if (company?.businessType !== 'SERVICES') {
        await applyStockChanges({
          companyId: req.companyId!,
          financialYearId: req.financialYearId!,
          items: calc.items.map((it) => ({
            productId: it.productId,
            warehouseId: it.warehouseId,
            quantity: (Number(it.quantity) || 0) + (Number(it.freeQuantity) || 0),
            sqMtr: it.sqMtr,
          })),
          direction: 'IN',
          transactionType: 'PURCHASE',
          referenceType: 'PURCHASE_INVOICE',
          referenceId: pur._id as Types.ObjectId,
          referenceNo: pur.purchaseNumber,
          date: pur.purchaseDate,
          userId: new Types.ObjectId(req.user!.userId),
          allowNegativeStock: true,
          session,
        });

        for (const it of calc.items) {
          if (!it.productId) continue;
          const upd: Record<string, any> = {};
          if (it.batchNo) upd.batchNo = it.batchNo;
          if (it.expiryDate) upd.expiryDate = new Date(it.expiryDate);
          if (it.mrp) upd.mrp = it.mrp;
          const op: Record<string, any> = {};
          if (Object.keys(upd).length > 0) op.$set = upd;
          if (it.serialNumbers?.length) op.$addToSet = { serialNumbers: { $each: it.serialNumbers } };
          if (Object.keys(op).length > 0) {
            await Product.updateOne({ _id: it.productId, companyId: req.companyId }, op, session ? { session } : undefined);
          }
        }
      }

      await recordSupplierLedger({
        companyId: req.companyId!,
        financialYearId: req.financialYearId!,
        supplierId: pur.supplierId,
        supplierName: pur.supplierName,
        date: pur.purchaseDate,
        entryType: 'Cr',
        amount: pur.grandTotal,
        referenceType: 'PURCHASE_INVOICE',
        referenceId: pur._id as Types.ObjectId,
        referenceNo: pur.purchaseNumber,
        paymentMode: pur.paymentMode,
        narration: `Purchase Invoice ${pur.purchaseNumber} (Supp Inv: ${pur.supplierInvoiceNo || '-'})`,
        userId: new Types.ObjectId(req.user!.userId),
        session,
      });

      if (paidAmount > 0) {
        const { formattedNumber: payNo } = await getNextSequence(
          req.companyId!,
          req.financialYearId!,
          'PAYMENT',
          'PAY',
          session,
        );
        await Payment.create(
          [
            {
              companyId: req.companyId,
              financialYearId: req.financialYearId,
              paymentNumber: payNo,
              paymentDate: pur.purchaseDate,
              partyType: 'SUPPLIER',
              supplierId: pur.supplierId,
              partyName: pur.supplierName,
              amount: paidAmount,
              paymentMode: 'CASH',
              purchaseInvoiceId: pur._id,
              narration: `Cash payment for ${pur.purchaseNumber}`,
              createdBy: new Types.ObjectId(req.user!.userId),
            },
          ],
          session ? { session } : undefined,
        );

        await recordSupplierLedger({
          companyId: req.companyId!,
          financialYearId: req.financialYearId!,
          supplierId: pur.supplierId,
          supplierName: pur.supplierName,
          date: pur.purchaseDate,
          entryType: 'Dr',
          amount: paidAmount,
          referenceType: 'PAYMENT',
          referenceId: pur._id as Types.ObjectId,
          referenceNo: payNo,
          paymentMode: 'CASH',
          narration: `Cash payment against ${pur.purchaseNumber}`,
          userId: new Types.ObjectId(req.user!.userId),
          session,
        });
      }

      const payableAcc = body.paymentMode === 'CASH' ? 'Cash-in-Hand' : `Supplier: ${pur.supplierName}`;
      await recordBalancedJournal({
        companyId: req.companyId!,
        financialYearId: req.financialYearId!,
        date: pur.purchaseDate,
        sourceModule: 'PURCHASE_INVOICE',
        sourceId: pur._id as Types.ObjectId,
        narration: `Purchase ${pur.purchaseNumber} - ${pur.supplierName}`,
        lines: [
          {
            accountName: 'Purchases / Inventory',
            accountType: 'EXPENSE',
            debit: round2(pur.taxableTotal + (pur.cartage || 0) + (pur.roundOff || 0)),
            credit: 0,
          },
          { accountName: 'Input CGST', accountType: 'TAX', debit: pur.cgstTotal, credit: 0 },
          { accountName: 'Input SGST', accountType: 'TAX', debit: pur.sgstTotal, credit: 0 },
          { accountName: 'Input IGST', accountType: 'TAX', debit: pur.igstTotal, credit: 0 },
          { accountName: payableAcc, accountType: 'LIABILITY', debit: 0, credit: pur.grandTotal },
        ],
        userId: new Types.ObjectId(req.user!.userId),
        session,
      });

      await logAudit({ req, action: 'CREATE', module: 'purchases', recordId: String(pur._id), session });
      return pur;
    });

    res.status(201).json({ success: true, data: created });
  }),
);

router.get(
  '/:id/pdf',
  requirePermission('purchases', 'print'),
  asyncHandler(async (req, res) => {
    const pur = await PurchaseInvoice.findOne({ _id: req.params.id, companyId: req.companyId }).lean();
    if (!pur) throw new AppError('Purchase not found', 404);
    const company = await Company.findById(req.companyId).lean();
    const pdf = await generateDocumentPdfBuffer(
      {
        title: 'Purchase Invoice',
        docNumber: pur.purchaseNumber,
        docDate: pur.purchaseDate,
        partyLabel: 'Supplier',
        partyName: pur.supplierName,
        partyGstin: pur.supplierGstin,
        partyAddress: pur.supplierAddress,
        partyState: pur.state,
        partyStateCode: pur.stateCode,
        paymentMode: pur.paymentMode,
        transport: pur.transport,
        items: pur.items,
        taxableTotal: pur.taxableTotal,
        cgstTotal: pur.cgstTotal,
        sgstTotal: pur.sgstTotal,
        igstTotal: pur.igstTotal,
        cartage: pur.cartage,
        roundOff: pur.roundOff,
        grandTotal: pur.grandTotal,
        amountInWords: pur.amountInWords || numberToWordsINR(pur.grandTotal),
        note: pur.note,
      },
      company,
      'A4',
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${pur.purchaseNumber}.pdf"`);
    res.send(pdf);
  }),
);

// Purchase Returns (Debit Notes)
router.get(
  '/returns/list',
  requirePermission('purchases', 'view'),
  asyncHandler(async (req, res) => {
    const list = await PurchaseReturn.find({
      companyId: req.companyId,
      financialYearId: req.financialYearId,
    })
      .sort({ returnDate: -1 })
      .lean();
    res.json({ success: true, data: list });
  }),
);

router.post(
  '/returns',
  requirePermission('purchases', 'create'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      returnDate: z.string().nullish().transform((v) => v || undefined),
      originalPurchaseId: z.string().nullish().transform((v) => v || undefined),
      originalPurchaseNumber: z.string().nullish().transform((v) => v || ''),
      supplierId: z.string().nullish().transform((v) => v || undefined),
      supplierName: z.string().min(1),
      supplierGstin: z.string().nullish().transform((v) => v || ''),
      state: z.string().nullish().transform((v) => v || 'Maharashtra'),
      stateCode: z.string().nullish().transform((v) => v || '27'),
      reason: z.string().nullish().transform((v) => v || ''),
      items: z.array(itemZod).min(1),
    });
    const body = schema.parse(req.body);
    const company = await Company.findById(req.companyId).lean();
    const setting = await Setting.findOne({ companyId: req.companyId }).lean();
    const calc = calculateInvoiceTotals({
      items: body.items,
      companyStateCode: company?.stateCode || '27',
      placeOfSupplyStateCode: body.stateCode || company?.stateCode || '27',
    });

    const created = await runWithTransaction(async (session) => {
      const { formattedNumber } = await getNextSequence(
        req.companyId!,
        req.financialYearId!,
        'PURCHASE_RETURN',
        'DN',
        session,
      );
      const [ret] = await PurchaseReturn.create(
        [
          {
            companyId: req.companyId,
            financialYearId: req.financialYearId,
            debitNoteNumber: formattedNumber,
            returnDate: body.returnDate ? new Date(body.returnDate) : new Date(),
            originalPurchaseId: body.originalPurchaseId || undefined,
            originalPurchaseNumber: body.originalPurchaseNumber,
            supplierId: body.supplierId || undefined,
            supplierName: body.supplierName,
            supplierGstin: body.supplierGstin,
            state: body.state,
            stateCode: body.stateCode,
            supplyType: calc.supplyType,
            reason: body.reason,
            items: calc.items,
            taxableTotal: calc.taxableTotal,
            cgstTotal: calc.cgstTotal,
            sgstTotal: calc.sgstTotal,
            igstTotal: calc.igstTotal,
            taxTotal: calc.taxTotal,
            roundOff: calc.roundOff,
            grandTotal: calc.grandTotal,
            amountInWords: numberToWordsINR(calc.grandTotal),
            createdBy: new Types.ObjectId(req.user!.userId),
          },
        ],
        session ? { session } : undefined,
      );

      await applyStockChanges({
        companyId: req.companyId!,
        financialYearId: req.financialYearId!,
        items: calc.items.map((it) => ({ productId: it.productId, quantity: it.quantity, sqMtr: it.sqMtr })),
        direction: 'OUT',
        transactionType: 'PURCHASE_RETURN',
        referenceType: 'PURCHASE_RETURN',
        referenceId: ret._id as Types.ObjectId,
        referenceNo: ret.debitNoteNumber,
        date: ret.returnDate,
        userId: new Types.ObjectId(req.user!.userId),
        allowNegativeStock: setting?.inventorySettings?.allowNegativeStock ?? true,
        session,
      });

      await recordSupplierLedger({
        companyId: req.companyId!,
        financialYearId: req.financialYearId!,
        supplierId: ret.supplierId,
        supplierName: ret.supplierName,
        date: ret.returnDate,
        entryType: 'Dr',
        amount: ret.grandTotal,
        referenceType: 'PURCHASE_RETURN',
        referenceId: ret._id as Types.ObjectId,
        referenceNo: ret.debitNoteNumber,
        narration: `Purchase Return / Debit Note ${ret.debitNoteNumber}`,
        userId: new Types.ObjectId(req.user!.userId),
        session,
      });

      await logAudit({ req, action: 'CREATE', module: 'purchase_returns', recordId: String(ret._id), session });
      return ret;
    });

    res.status(201).json({ success: true, data: created });
  }),
);

export default router;
