import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { SalesInvoice } from '../models/SalesInvoice.js';
import { SalesReturn } from '../models/SalesReturn.js';
import { DeliveryChallan, Estimate, Quotation } from '../models/Quotation.js';
import { Company } from '../models/Company.js';
import { Customer } from '../models/Customer.js';
import { Product } from '../models/Product.js';
import { NotificationLog, Setting } from '../models/SystemModels.js';
import { CustomerLedger, JournalEntry, Receipt } from '../models/AccountingModels.js';
import { authenticate, requireContext, requirePermission } from '../middleware/auth.js';
import { runWithTransaction } from '../config/db.js';
import { getNextSequence } from '../services/counterService.js';
import { applyStockChanges } from '../services/stockService.js';
import { recordBalancedJournal, recordCustomerLedger } from '../services/ledgerService.js';
import { logAudit } from '../services/auditService.js';
import { generateCombinedInvoicesPdfBuffer, generateDocumentPdfBuffer } from '../services/pdfService.js';
import { generateSaleRegisterExcelBuffer } from '../services/excelService.js';
import { assertCanCreateSalesInvoice, getCompanyPlanUsage } from '../services/planLimitsService.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { calculateInvoiceTotals, round2 } from '../utils/gstCalculator.js';
import { numberToWordsINR } from '../utils/numberToWords.js';

const router = Router();

// Public-capable PDF Download / Share Endpoint (supports ?share=<jwt> for WhatsApp recipients)
router.get(
  '/:id/pdf',
  asyncHandler(async (req, res, next) => {
    const shareToken = typeof req.query.share === 'string' ? req.query.share : '';
    if (shareToken) {
      try {
        const payload = jwt.verify(shareToken, env.jwtSecret) as {
          purpose?: string;
          invoiceId?: string;
          companyId?: string;
        };
        if (
          payload.purpose !== 'invoice_pdf' ||
          payload.invoiceId !== req.params.id ||
          !payload.companyId ||
          !Types.ObjectId.isValid(payload.companyId)
        ) {
          throw new AppError('Invalid or expired PDF share link', 401);
        }
        req.companyId = new Types.ObjectId(payload.companyId);
        return next();
      } catch {
        throw new AppError('Invalid or expired PDF share link', 401);
      }
    }
    return authenticate(req, res, (authErr) => {
      if (authErr) return next(authErr);
      return requireContext(req, res, (ctxErr) => {
        if (ctxErr) return next(ctxErr);
        return requirePermission('sales', 'print')(req, res, next);
      });
    });
  }),
  asyncHandler(async (req, res) => {
    const inv = await SalesInvoice.findOne({ _id: req.params.id, companyId: req.companyId }).lean();
    if (!inv) throw new AppError('Invoice not found', 404);
    const company = await Company.findById(req.companyId).lean();
    const { pdfBuffer } = await buildInvoicePdfForRequest(inv, company, req.query as Record<string, unknown>);
    const isDownload = req.query.download === '1' || req.query.download === 'true';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${inv.invoiceNumber}.pdf"`,
    );
    res.send(pdfBuffer);
  }),
);

// Public-capable PDF endpoint for Quotations & Estimates (?share=<jwt> for WhatsApp)
router.get(
  '/:docKind(quotations|estimates)/:id/pdf',
  asyncHandler(async (req, res, next) => {
    const shareToken = typeof req.query.share === 'string' ? req.query.share : '';
    const docKind = req.params.docKind as 'quotations' | 'estimates';
    if (shareToken) {
      try {
        const payload = jwt.verify(shareToken, env.jwtSecret) as {
          purpose?: string;
          docId?: string;
          docKind?: string;
          companyId?: string;
        };
        if (
          payload.purpose !== 'sales_doc_pdf' ||
          payload.docId !== req.params.id ||
          payload.docKind !== docKind ||
          !payload.companyId ||
          !Types.ObjectId.isValid(payload.companyId)
        ) {
          throw new AppError('Invalid or expired PDF share link', 401);
        }
        req.companyId = new Types.ObjectId(payload.companyId);
        return next();
      } catch {
        throw new AppError('Invalid or expired PDF share link', 401);
      }
    }
    return authenticate(req, res, (authErr) => {
      if (authErr) return next(authErr);
      return requireContext(req, res, (ctxErr) => {
        if (ctxErr) return next(ctxErr);
        return requirePermission('sales', 'print')(req, res, next);
      });
    });
  }),
  asyncHandler(async (req, res) => {
    const docKind = req.params.docKind as 'quotations' | 'estimates';
    const docModel: any = docKind === 'quotations' ? Quotation : Estimate;
    const docRecord: any = await docModel.findOne({ _id: req.params.id, companyId: req.companyId }).lean();
    if (!docRecord) throw new AppError(`${docKind === 'quotations' ? 'Quotation' : 'Estimate'} not found`, 404);
    const company = await Company.findById(req.companyId).lean();
    const docNumber = docKind === 'quotations' ? docRecord.quotationNumber : docRecord.estimateNumber;
    const docDate = docKind === 'quotations' ? docRecord.quotationDate : docRecord.estimateDate;
    const pseudoInv = {
      ...docRecord,
      invoiceNumber: docNumber,
      invoiceDate: docDate,
      paymentMode: docKind === 'quotations' ? 'QUOTATION' : 'ESTIMATE',
    };
    const { pdfBuffer } = await buildInvoicePdfForRequest(pseudoInv, company, {
      ...(req.query as Record<string, unknown>),
      docTitle: docKind === 'quotations' ? 'Quotation' : 'Estimate',
    });
    const isDownload = req.query.download === '1' || req.query.download === 'true';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${docNumber}.pdf"`,
    );
    res.send(pdfBuffer);
  }),
);

router.use(authenticate, requireContext);

const optStr = z.string().nullish().transform((v) => (typeof v === 'string' && v.trim() ? v : undefined));
const defStr = (fallback = '') =>
  z.string().nullish().transform((v) => (typeof v === 'string' ? v : fallback));

const lineItemZod = z.object({
  productId: optStr,
  productCode: defStr(''),
  barcode: defStr(''),
  productName: z.string().trim().min(1, 'Product / item name is required'),
  hsnCode: defStr(''),
  isService: z.boolean().nullish().transform((v) => Boolean(v)),
  unit: defStr('Sq.Mtr.'),
  mrp: z.coerce.number().nullish().transform((v) => v ?? 0),
  batchNo: defStr(''),
  expiryDate: z.union([z.string(), z.date()]).nullish().transform((v) => v || undefined),
  serialNumbers: z.array(z.string()).nullish().transform((v) => v ?? []),
  warrantyMonths: z.coerce.number().nullish().transform((v) => v ?? 0),
  sizeA: z.coerce.number().nullish().transform((v) => v ?? 0),
  sizeB: z.coerce.number().nullish().transform((v) => v ?? 0),
  sizeC: z.coerce.number().nullish().transform((v) => v ?? 0),
  sizeUnit: z.enum(['ft', 'm']).nullish().transform((v) => v ?? undefined),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  freeQuantity: z.coerce.number().nullish().transform((v) => v ?? 0),
  useSqMtr: z.boolean().nullish().transform((v) => v ?? undefined),
  rate: z.coerce.number().min(0),
  purchaseRate: z.coerce.number().nullish().transform((v) => v ?? 0),
  discountPercent: z.coerce.number().nullish().transform((v) => v ?? 0),
  discountAmount: z.coerce.number().nullish().transform((v) => v ?? 0),
  additionalDiscountPercent: z.coerce.number().nullish().transform((v) => v ?? 0),
  additionalDiscountAmount: z.coerce.number().nullish().transform((v) => v ?? 0),
  gstPercent: z.coerce.number().min(0).nullish().transform((v) => v ?? 18),
  warehouseId: optStr,
});

const printConfigZod = z.object({
  showGst: z.boolean(),
  showHsn: z.boolean(),
  showSize: z.boolean(),
  showConsignee: z.boolean(),
  showBank: z.boolean(),
  showCompany: z.boolean(),
  showQr: z.boolean().optional(),
  templateStyle: z
    .enum([
      'CLASSIC',
      'MODERN',
      'MINIMAL',
      'BOLD',
      'COMPACT',
      'ELEGANT',
      'FREIGHT_GRID',
      'DUAL_RIBBON',
      'TRADITIONAL_SLIP',
      'ANGULAR_PRO',
    ])
    .optional()
    .default('CLASSIC'),
  themeColor: z
    .enum(['NAVY', 'TEAL', 'INDIGO', 'BURGUNDY', 'AMBER', 'CHARCOAL', 'LEAF_GREEN', 'SAFFRON_DUAL'])
    .optional()
    .default('NAVY'),
  customCompanyName: z.string().nullable().optional().default(null),
  customCompanyAddress: z.string().nullable().optional().default(null),
  customLogo: z.string().max(1_000_000).nullable().optional().default(null),
});

async function persistCompanyNonGstHeader(
  companyId: Types.ObjectId,
  input: { companyName?: string | null; companyAddress?: string | null; logoUrl?: string | null },
  session?: any,
) {
  const companyName = (input.companyName || '').trim();
  if (!companyName) return null;
  const companyAddress = (input.companyAddress || '').trim();
  const logoUrl = typeof input.logoUrl === 'string' ? input.logoUrl : '';

  const companyDoc = await Company.findById(companyId).select('nonGstHeader').session(session || null).lean();
  const existingSaved = Array.isArray(companyDoc?.nonGstHeader?.savedHeaders)
    ? companyDoc!.nonGstHeader!.savedHeaders!
    : [];
  const nextSaved = [
    { name: companyName, address: companyAddress, logoUrl },
    ...existingSaved.filter((item) => (item.name || '').trim().toLowerCase() !== companyName.toLowerCase()),
  ].slice(0, 6);

  const nonGstHeader = {
    companyName,
    companyAddress,
    logoUrl,
    savedHeaders: nextSaved,
  };
  await Company.findByIdAndUpdate(
    companyId,
    { $set: { nonGstHeader } },
    session ? { session } : undefined,
  );
  return nonGstHeader;
}

function resolveNonGstPrintConfigForSave(params: {
  isNonGst: boolean;
  showGstInPrint?: boolean;
  consigneeName?: string;
  bodyPrintConfig?: Partial<z.infer<typeof printConfigZod>>;
  savedCompanyNonGst?: { companyName?: string; companyAddress?: string; logoUrl?: string } | null;
}) {
  if (!params.isNonGst) {
    return params.bodyPrintConfig;
  }
  const gstOn = Boolean(params.showGstInPrint);
  const cfg = params.bodyPrintConfig;
  if (cfg) {
    const customName = typeof cfg.customCompanyName === 'string' ? cfg.customCompanyName : '';
    const customAddress = typeof cfg.customCompanyAddress === 'string' ? cfg.customCompanyAddress : '';
    const customLogo = typeof cfg.customLogo === 'string' ? cfg.customLogo : null;
    const hasHeaderContent = Boolean(customName.trim() || customAddress.trim() || customLogo);
    return {
      showGst: typeof cfg.showGst === 'boolean' ? cfg.showGst : gstOn,
      showHsn: typeof cfg.showHsn === 'boolean' ? cfg.showHsn : gstOn,
      showSize: typeof cfg.showSize === 'boolean' ? cfg.showSize : true,
      showConsignee: typeof cfg.showConsignee === 'boolean' ? cfg.showConsignee : Boolean(params.consigneeName),
      showBank: typeof cfg.showBank === 'boolean' ? cfg.showBank : gstOn,
      showCompany: typeof cfg.showCompany === 'boolean' ? cfg.showCompany : hasHeaderContent,
      showQr: typeof cfg.showQr === 'boolean' ? cfg.showQr : undefined,
      templateStyle: cfg.templateStyle || 'CLASSIC',
      themeColor: cfg.themeColor || 'NAVY',
      customCompanyName: customName,
      customCompanyAddress: customAddress,
      customLogo,
    };
  }
  const savedName = (params.savedCompanyNonGst?.companyName || '').trim();
  const savedAddr = (params.savedCompanyNonGst?.companyAddress || '').trim();
  const savedLogo = params.savedCompanyNonGst?.logoUrl || '';
  if (savedName || savedAddr || savedLogo) {
    return {
      showGst: gstOn,
      showHsn: gstOn,
      showSize: true,
      showConsignee: Boolean(params.consigneeName),
      showBank: gstOn,
      showCompany: true,
      customCompanyName: savedName,
      customCompanyAddress: savedAddr,
      customLogo: savedLogo || null,
    };
  }
  return undefined;
}

const salesInvoiceZod = z.object({
  invoiceDate: optStr,
  customerId: optStr,
  customerCode: defStr(''),
  customerName: z.string().trim().min(1, 'Customer / Party name is required'),
  customerGstin: defStr(''),
  billingAddress: defStr(''),
  state: defStr('Maharashtra'),
  stateCode: defStr('27'),
  billType: z.enum(['GST', 'NON_GST']).optional().default('GST'),
  showGstInPrint: z.boolean().nullish().transform((v) => v ?? undefined),
  printConfig: printConfigZod.partial().nullish().transform((v) => v ?? undefined),
  rememberNonGstHeader: z.boolean().optional().default(true),
  paymentMode: z.enum(['CASH', 'CREDIT', 'UPI', 'CARD', 'BANK', 'CHEQUE', 'SPLIT']).default('CREDIT'),
  paymentReference: defStr(''),
  paymentSplits: z
    .array(
      z.object({
        mode: z.enum(['CASH', 'UPI', 'CARD', 'BANK', 'CHEQUE']),
        amount: z.coerce.number().min(0),
        referenceNo: defStr(''),
        bankName: defStr(''),
        chequeNo: defStr(''),
      }),
    )
    .nullish()
    .transform((v) => v ?? []),
  salesman: defStr(''),
  site: defStr(''),
  deliveryAddress: defStr(''),
  deliveryAt: defStr(''),
  vehicleNo: defStr(''),
  transport: defStr(''),
  cartage: z.coerce.number().nullish().transform((v) => v ?? 0),
  dcNo: defStr(''),
  dcDate: optStr,
  consigneeName: defStr(''),
  consigneeAddress: defStr(''),
  consigneeState: defStr(''),
  consigneeGstin: defStr(''),
  consigneePlace: defStr(''),
  insurancePolicy: defStr(''),
  note: defStr(''),
  headerDiscountPercent: z.coerce.number().nullish().transform((v) => v ?? 0),
  headerDiscountAmount: z.coerce.number().nullish().transform((v) => v ?? 0),
  advance: z.coerce.number().nullish().transform((v) => v ?? 0),
  status: z.enum(['DRAFT', 'FINALIZED']).optional().default('FINALIZED'),
  sourceDocType: z.enum(['QUOTATION', 'ESTIMATE', 'CHALLAN']).nullish().transform((v) => v ?? undefined),
  sourceDocId: optStr,
  isRecurring: z.boolean().nullish().transform((v) => Boolean(v)),
  recurrenceInterval: z.enum(['MONTHLY', 'QUARTERLY', 'YEARLY']).nullish().transform((v) => v ?? undefined),
  nextBillingDate: optStr,
  items: z.array(lineItemZod).min(1, 'At least one item is required'),
});

async function enrichLineItemsWithProductCost(companyId: Types.ObjectId, items: z.infer<typeof lineItemZod>[]) {
  const result = [];
  for (const item of items) {
    let purchaseRate = item.purchaseRate || 0;
    if (item.productId && Types.ObjectId.isValid(item.productId) && !purchaseRate) {
      const prod = await Product.findOne({ _id: item.productId, companyId }).select('purchaseRate').lean();
      if (prod) purchaseRate = prod.purchaseRate || 0;
    }
    result.push({ ...item, purchaseRate });
  }
  return result;
}

function getAssetAccountForMode(mode: string): string {
  if (mode === 'CASH') return 'Cash-in-Hand';
  if (mode === 'UPI') return 'Bank / UPI';
  return 'Bank Account';
}

function getImmediatePaymentsForInvoice(invoice: any): Array<{
  mode: 'CASH' | 'UPI' | 'CARD' | 'BANK' | 'CHEQUE';
  amount: number;
  referenceNo: string;
  bankName: string;
  chequeNo: string;
}> {
  const mode = invoice.paymentMode || 'CREDIT';
  if (mode === 'SPLIT') {
    return (invoice.paymentSplits || [])
      .filter((s: any) => Number(s.amount) > 0)
      .map((s: any) => ({
        mode: s.mode,
        amount: round2(Number(s.amount)),
        referenceNo: s.referenceNo || '',
        bankName: s.bankName || '',
        chequeNo: s.chequeNo || '',
      }));
  }
  if (mode === 'CASH' || mode === 'UPI' || mode === 'CARD' || mode === 'BANK' || mode === 'CHEQUE') {
    return [
      {
        mode,
        amount: round2(invoice.grandTotal || 0),
        referenceNo: invoice.paymentReference || '',
        bankName: '',
        chequeNo: mode === 'CHEQUE' ? invoice.paymentReference || '' : '',
      },
    ];
  }
  const adv = round2(Math.min(invoice.grandTotal || 0, invoice.advance || 0));
  if (adv > 0) {
    return [{ mode: 'CASH', amount: adv, referenceNo: invoice.paymentReference || '', bankName: '', chequeNo: '' }];
  }
  return [];
}

function buildSalesAssetLines(invoice: any, isReversal = false) {
  const mode = invoice.paymentMode || 'CREDIT';
  const accountAmounts = new Map<string, number>();
  const addAcc = (acc: string, amt: number) => {
    if (amt <= 0) return;
    accountAmounts.set(acc, round2((accountAmounts.get(acc) || 0) + amt));
  };

  if (mode === 'SPLIT') {
    const splits = getImmediatePaymentsForInvoice(invoice);
    let splitsSum = 0;
    for (const s of splits) {
      splitsSum = round2(splitsSum + s.amount);
      addAcc(getAssetAccountForMode(s.mode), s.amount);
    }
    const rem = round2(Math.max(0, (invoice.grandTotal || 0) - splitsSum));
    if (rem > 0) addAcc(`Customer: ${invoice.customerName}`, rem);
  } else if (mode === 'CASH' || mode === 'UPI' || mode === 'CARD' || mode === 'BANK' || mode === 'CHEQUE') {
    addAcc(getAssetAccountForMode(mode), round2(invoice.grandTotal || 0));
  } else {
    addAcc(`Customer: ${invoice.customerName}`, round2(invoice.grandTotal || 0));
  }

  return Array.from(accountAmounts.entries()).map(([accountName, amt]) => ({
    accountName,
    accountType: 'ASSET' as const,
    debit: isReversal ? 0 : amt,
    credit: isReversal ? amt : 0,
  }));
}

function resolvePaidAndSplitsForSave(params: {
  status: string;
  paymentMode: string;
  grandTotal: number;
  advance: number;
  paymentSplits?: Array<{
    mode: 'CASH' | 'UPI' | 'CARD' | 'BANK' | 'CHEQUE';
    amount: number;
    referenceNo?: string;
    bankName?: string;
    chequeNo?: string;
  }>;
}) {
  const normalizedSplits = (params.paymentSplits || [])
    .filter((s) => Number(s.amount) > 0)
    .map((s) => ({
      mode: s.mode,
      amount: round2(Number(s.amount)),
      referenceNo: s.referenceNo || '',
      bankName: s.bankName || '',
      chequeNo: s.chequeNo || '',
    }));

  if (params.paymentMode === 'SPLIT') {
    const splitsTotal = round2(normalizedSplits.reduce((s, r) => s + r.amount, 0));
    if (splitsTotal > params.grandTotal + 0.01) {
      throw new AppError('Split payment total cannot exceed the invoice Grand Total', 400);
    }
    const paidAmount = params.status === 'FINALIZED' ? Math.min(params.grandTotal, splitsTotal) : 0;
    return {
      normalizedSplits,
      paidAmount,
      balanceAmount: round2(Math.max(0, params.grandTotal - paidAmount)),
    };
  }

  const isImmediateFull =
    params.paymentMode === 'CASH' ||
    params.paymentMode === 'UPI' ||
    params.paymentMode === 'CARD' ||
    params.paymentMode === 'BANK' ||
    params.paymentMode === 'CHEQUE';
  const paidAmount =
    params.status === 'FINALIZED'
      ? isImmediateFull
        ? params.grandTotal
        : Math.min(params.grandTotal, params.advance || 0)
      : 0;
  return {
    normalizedSplits: [],
    paidAmount,
    balanceAmount: round2(Math.max(0, params.grandTotal - paidAmount)),
  };
}

async function finalizeSalesEffects(params: {
  invoice: any;
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  userId: Types.ObjectId;
  allowNegativeStock: boolean;
  trackInventory?: boolean;
  session?: any;
}) {
  const { invoice } = params;
  // 1. Deduct stock (skip services or if company profile disables inventory tracking or converted from challan)
  let skipStock = params.trackInventory === false;
  if (!skipStock && invoice.sourceDocType === 'CHALLAN' && invoice.sourceDocId) {
    const ch = await DeliveryChallan.findById(invoice.sourceDocId).session(params.session || null).lean();
    if (ch?.stockDeducted) skipStock = true;
  }

  if (!skipStock) {
    const stockItems = invoice.items.filter((it: any) => !it.isService);
    if (stockItems.length > 0) {
      await applyStockChanges({
        companyId: params.companyId,
        financialYearId: params.financialYearId,
        items: stockItems.map((it: any) => ({
          productId: it.productId,
          warehouseId: it.warehouseId,
          quantity: (Number(it.quantity) || 0) + (Number(it.freeQuantity) || 0),
          sqMtr: it.sqMtr,
        })),
        direction: 'OUT',
        transactionType: 'SALE',
        referenceType: 'SALES_INVOICE',
        referenceId: invoice._id,
        referenceNo: invoice.invoiceNumber,
        date: invoice.invoiceDate,
        userId: params.userId,
        allowNegativeStock: params.allowNegativeStock,
        session: params.session,
      });
    }
  }

  // Remove sold Serial/IMEI numbers from Product.serialNumbers if tracked
  for (const it of invoice.items) {
    if (it.productId && Array.isArray(it.serialNumbers) && it.serialNumbers.length > 0) {
      await Product.updateOne(
        { _id: it.productId, companyId: params.companyId },
        { $pull: { serialNumbers: { $in: it.serialNumbers } } },
        params.session ? { session: params.session } : undefined,
      );
    }
  }

  // 2. Customer ledger entry (Dr for invoice)
  await recordCustomerLedger({
    companyId: params.companyId,
    financialYearId: params.financialYearId,
    customerId: invoice.customerId,
    customerName: invoice.customerName,
    date: invoice.invoiceDate,
    entryType: 'Dr',
    amount: invoice.grandTotal,
    referenceType: 'SALES_INVOICE',
    referenceId: invoice._id,
    referenceNo: invoice.invoiceNumber,
    paymentMode: invoice.paymentMode,
    site: invoice.site,
    narration: `Sales Invoice ${invoice.invoiceNumber}`,
    userId: params.userId,
    session: params.session,
  });

  // Record immediate receipts (for Cash/UPI/Card/Bank/Cheque, Split modes, or Credit advance)
  const immediatePayments = getImmediatePaymentsForInvoice(invoice);
  for (const pm of immediatePayments) {
    const { formattedNumber: recNo } = await getNextSequence(
      params.companyId,
      params.financialYearId,
      'RECEIPT',
      'REC',
      params.session,
    );
    await Receipt.create(
      [
        {
          companyId: params.companyId,
          financialYearId: params.financialYearId,
          receiptNumber: recNo,
          receiptDate: invoice.invoiceDate,
          customerId: invoice.customerId,
          partyName: invoice.customerName,
          amount: pm.amount,
          paymentMode: pm.mode,
          bankName: pm.bankName,
          chequeNo: pm.chequeNo,
          referenceNo: pm.referenceNo,
          salesInvoiceId: invoice._id,
          site: invoice.site,
          narration: `Receipt (${pm.mode}) against ${invoice.invoiceNumber}`,
          createdBy: params.userId,
        },
      ],
      params.session ? { session: params.session } : undefined,
    );

    await recordCustomerLedger({
      companyId: params.companyId,
      financialYearId: params.financialYearId,
      customerId: invoice.customerId,
      customerName: invoice.customerName,
      date: invoice.invoiceDate,
      entryType: 'Cr',
      amount: pm.amount,
      referenceType: 'RECEIPT',
      referenceId: invoice._id,
      referenceNo: recNo,
      paymentMode: pm.mode,
      site: invoice.site,
      bankName: pm.bankName,
      chequeNo: pm.chequeNo,
      narration: `Payment (${pm.mode}) received against ${invoice.invoiceNumber}`,
      userId: params.userId,
      session: params.session,
    });
  }

  // 3. Balanced accounting journal entry
  const assetDebitLines = buildSalesAssetLines(invoice, false);
  await recordBalancedJournal({
    companyId: params.companyId,
    financialYearId: params.financialYearId,
    date: invoice.invoiceDate,
    sourceModule: 'SALES_INVOICE',
    sourceId: invoice._id,
    narration: `Sales Invoice ${invoice.invoiceNumber} - ${invoice.customerName}`,
    lines: [
      ...assetDebitLines,
      {
        accountName: 'Sales Revenue',
        accountType: 'INCOME',
        debit: 0,
        credit: round2(invoice.taxableTotal - (invoice.headerDiscountAmount || 0) + (invoice.cartage || 0) + (invoice.roundOff || 0)),
      },
      { accountName: 'Output CGST', accountType: 'TAX', debit: 0, credit: invoice.cgstTotal },
      { accountName: 'Output SGST', accountType: 'TAX', debit: 0, credit: invoice.sgstTotal },
      { accountName: 'Output IGST', accountType: 'TAX', debit: 0, credit: invoice.igstTotal },
    ],
    userId: params.userId,
    session: params.session,
  });
}

// Preview calculation
router.post(
  '/calculate',
  asyncHandler(async (req, res) => {
    const company = await Company.findById(req.companyId).lean();
    const setting = await Setting.findOne({ companyId: req.companyId }).lean();
    const isNonGst = req.body.billType === 'NON_GST';
    const rawItems = (req.body.items || []).map((it: any) => (isNonGst ? { ...it, gstPercent: 0 } : it));
    const calc = calculateInvoiceTotals({
      items: rawItems,
      companyStateCode: company?.stateCode || '27',
      placeOfSupplyStateCode: req.body.stateCode || company?.stateCode || '27',
      headerDiscountPercent: Number(req.body.headerDiscountPercent) || 0,
      headerDiscountAmount: Number(req.body.headerDiscountAmount) || 0,
      cartage: Number(req.body.cartage) || 0,
      advance: Number(req.body.advance) || 0,
      autoRoundOff: setting?.invoiceSettings?.autoRoundOff ?? false,
    });
    res.json({
      success: true,
      data: { ...calc, billType: isNonGst ? 'NON_GST' : 'GST', amountInWords: numberToWordsINR(calc.grandTotal) },
    });
  }),
);

// List Sales Invoices
router.get(
  '/',
  requirePermission('sales', 'view'),
  asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));

    const filter: Record<string, unknown> = {
      companyId: req.companyId,
      financialYearId: req.financialYearId,
    };
    if (status) filter.status = status;
    if (req.query.billType) filter.billType = req.query.billType;
    if (req.query.customerId) filter.customerId = req.query.customerId;
    if (req.query.from || req.query.to) {
      filter.invoiceDate = {
        ...(req.query.from ? { $gte: new Date(String(req.query.from)) } : {}),
        ...(req.query.to ? { $lte: new Date(String(req.query.to) + 'T23:59:59.999Z') } : {}),
      };
    }
    if (search) {
      filter.$or = [
        { invoiceNumber: { $regex: search, $options: 'i' } },
        { customerName: { $regex: search, $options: 'i' } },
        { customerGstin: { $regex: search, $options: 'i' } },
        { site: { $regex: search, $options: 'i' } },
        { 'printConfig.customCompanyName': { $regex: search, $options: 'i' } },
      ];
    }

    const [items, total] = await Promise.all([
      SalesInvoice.find(filter).sort({ invoiceDate: -1, invoiceSeq: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      SalesInvoice.countDocuments(filter),
    ]);
    res.json({ success: true, data: items, total, page, limit });
  }),
);

// Consolidated / Combined Multi-Invoice PDF & Sale Register Excel
const combinedExportSchema = z.object({
  invoiceIds: z.array(z.string()).optional(),
  customerId: z.string().optional(),
  status: z.string().optional(),
  billType: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  search: z.string().optional(),
  periodLabel: z.string().optional(),
  allYears: z.boolean().optional(),
});

async function querySalesInvoicesForExport(
  req: { companyId?: Types.ObjectId; financialYearId?: Types.ObjectId },
  body: z.infer<typeof combinedExportSchema>,
  limit = 100,
) {
  const filter: Record<string, unknown> = {
    companyId: req.companyId,
  };

  const validIds = (body.invoiceIds || []).filter((id) => Types.ObjectId.isValid(id));
  if (validIds.length > 0) {
    filter._id = { $in: validIds.map((id) => new Types.ObjectId(id)) };
  } else {
    if (!body.allYears && req.financialYearId) filter.financialYearId = req.financialYearId;
    if (body.status) {
      filter.status = body.status;
    } else {
      filter.status = { $ne: 'CANCELLED' };
    }
    if (body.billType) filter.billType = body.billType;
    if (body.customerId && Types.ObjectId.isValid(body.customerId)) {
      filter.customerId = body.customerId;
    }
    if (body.from || body.to) {
      filter.invoiceDate = {
        ...(body.from ? { $gte: new Date(String(body.from)) } : {}),
        ...(body.to ? { $lte: new Date(String(body.to) + 'T23:59:59.999Z') } : {}),
      };
    }
    const q = (body.search || '').trim();
    if (q) {
      filter.$or = [
        { invoiceNumber: { $regex: q, $options: 'i' } },
        { customerName: { $regex: q, $options: 'i' } },
        { customerGstin: { $regex: q, $options: 'i' } },
        { site: { $regex: q, $options: 'i' } },
        { 'printConfig.customCompanyName': { $regex: q, $options: 'i' } },
      ];
    }
  }

  const invoices = await SalesInvoice.find(filter)
    .sort({ invoiceDate: 1, invoiceSeq: 1 })
    .limit(limit)
    .lean();

  if (invoices.length === 0) {
    throw new AppError('No matching invoices found to export', 400);
  }

  const company = await Company.findById(req.companyId).lean();
  const custIds = Array.from(
    new Set(
      invoices
        .map((inv) => (inv.customerId ? String(inv.customerId) : ''))
        .filter((id) => Types.ObjectId.isValid(id)),
    ),
  );
  const customerDocs = custIds.length
    ? await Customer.find({ _id: { $in: custIds }, companyId: req.companyId })
        .select('name gstin addressLine1 addressLine2')
        .lean()
    : [];
  const customerById = new Map(customerDocs.map((c) => [String(c._id), c]));

  const singleCustomerId =
    body.customerId && Types.ObjectId.isValid(body.customerId)
      ? body.customerId
      : custIds.length === 1 && invoices.every((inv) => String(inv.customerId || '') === custIds[0])
        ? custIds[0]
        : '';
  const customerDoc = singleCustomerId ? customerById.get(singleCustomerId) || null : null;

  const enrichedInvoices = invoices
    .map((inv) => {
      const linkedCust = inv.customerId ? customerById.get(String(inv.customerId)) : undefined;
      return {
        ...inv,
        customerGstin: inv.customerGstin || linkedCust?.gstin || '',
        billingAddress:
          inv.billingAddress ||
          (linkedCust
            ? [linkedCust.addressLine1, linkedCust.addressLine2].filter(Boolean).join(', ')
            : ''),
      };
    })
    .sort((a, b) => {
      const nameCmp = (a.customerName || '')
        .trim()
        .toLowerCase()
        .localeCompare((b.customerName || '').trim().toLowerCase());
      if (nameCmp !== 0) return nameCmp;
      const dateDiff = new Date(a.invoiceDate).getTime() - new Date(b.invoiceDate).getTime();
      if (dateDiff !== 0) return dateDiff;
      return (a.invoiceNumber || '').localeCompare(b.invoiceNumber || '');
    });

  const uniqueNames = Array.from(new Set(enrichedInvoices.map((i) => i.customerName).filter(Boolean)));
  const customerName =
    customerDoc?.name || (uniqueNames.length === 1 ? uniqueNames[0] : 'All Selected Customers');
  const periodLabel =
    body.periodLabel ||
    (validIds.length > 0
      ? `Selected (${enrichedInvoices.length} Invoices)`
      : body.from || body.to
        ? `${body.from || 'Start'} to ${body.to || 'Today'}`
        : 'All Matching Invoices');

  return {
    invoices: enrichedInvoices,
    company,
    customerDoc,
    customerName,
    uniqueNames,
    periodLabel,
  };
}

router.post(
  '/combined-pdf',
  requirePermission('sales', 'print'),
  asyncHandler(async (req, res) => {
    const body = combinedExportSchema.parse(req.body || {});
    const { invoices, company, customerDoc, customerName, uniqueNames, periodLabel } =
      await querySalesInvoicesForExport(req, body, 500);

    const entries = invoices.map((inv) => {
      const resolved = resolveInvoicePdfPayload(inv, company, {});
      return {
        docData: resolved.docData,
        printOptions: resolved.printOpts,
      };
    });

    const pdfBuffer = await generateCombinedInvoicesPdfBuffer(entries, company, {
      customerName,
      customerGstin:
        customerDoc?.gstin || (uniqueNames.length === 1 ? invoices[0].customerGstin : ''),
      customerAddress:
        [customerDoc?.addressLine1, customerDoc?.addressLine2].filter(Boolean).join(', ') ||
        (uniqueNames.length === 1 ? invoices[0].billingAddress : ''),
      periodLabel,
    });

    const safeClientSlug = customerName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'Invoices';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeClientSlug}_Invoices_${invoices.length}.pdf"`,
    );
    res.send(pdfBuffer);
  }),
);

router.post(
  '/export-excel',
  requirePermission('sales', 'view'),
  asyncHandler(async (req, res) => {
    const body = combinedExportSchema.parse(req.body || {});
    const { invoices, company, customerName, periodLabel } = await querySalesInvoicesForExport(
      req,
      body,
      5000,
    );

    const excelBuffer = await generateSaleRegisterExcelBuffer(invoices, {
      companyName: company?.name || '',
      partyLabel: customerName,
      periodLabel,
    });

    const safeClientSlug =
      customerName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'Sale_Register';
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeClientSlug}_Sale_Register.xlsx"`,
    );
    res.send(excelBuffer);
  }),
);

// Warranty / Serial / IMEI Lookup
router.get(
  '/warranty-lookup',
  requirePermission('sales', 'view'),
  asyncHandler(async (req, res) => {
    const serial = String(req.query.serial || '').trim();
    if (!serial) throw new AppError('Serial or IMEI number is required', 400);
    const invoices = await SalesInvoice.find({
      companyId: req.companyId,
      status: 'FINALIZED',
      'items.serialNumbers': { $regex: serial, $options: 'i' },
    })
      .sort({ invoiceDate: -1 })
      .lean();
    res.json({ success: true, data: invoices });
  }),
);

// Recurring Invoices Due (Services Profile)
router.get(
  '/recurring/due',
  requirePermission('sales', 'view'),
  asyncHandler(async (req, res) => {
    const now = new Date();
    const list = await SalesInvoice.find({
      companyId: req.companyId,
      isRecurring: true,
      status: 'FINALIZED',
      nextBillingDate: { $lte: now },
    })
      .sort({ nextBillingDate: 1 })
      .lean();
    res.json({ success: true, data: list });
  }),
);

router.post(
  '/recurring/generate/:id',
  requirePermission('sales', 'create'),
  asyncHandler(async (req, res) => {
    const template = await SalesInvoice.findOne({ _id: req.params.id, companyId: req.companyId, isRecurring: true });
    if (!template) throw new AppError('Recurring invoice template not found', 404);
    await assertCanCreateSalesInvoice(req.companyId!, template.paymentMode);
    const company = await Company.findById(req.companyId).lean();
    const setting = await Setting.findOne({ companyId: req.companyId }).lean();

    const calcNextDate = (from: Date, interval?: string) => {
      const d = new Date(from);
      if (interval === 'YEARLY') d.setFullYear(d.getFullYear() + 1);
      else if (interval === 'QUARTERLY') d.setMonth(d.getMonth() + 3);
      else d.setMonth(d.getMonth() + 1);
      return d;
    };

    const created = await runWithTransaction(async (session) => {
      const prefix = setting?.invoiceSettings?.prefix || company?.invoicePrefix || 'INV';
      const { seq, formattedNumber } = await getNextSequence(req.companyId!, req.financialYearId!, 'SALES_INVOICE', prefix, session);
      const billDate = new Date();

      const [inv] = await SalesInvoice.create(
        [
          {
            companyId: req.companyId,
            financialYearId: req.financialYearId,
            invoiceNumber: formattedNumber,
            invoiceSeq: seq,
            invoiceDate: billDate,
            customerId: template.customerId,
            customerCode: template.customerCode,
            customerName: template.customerName,
            customerGstin: template.customerGstin,
            billingAddress: template.billingAddress,
            state: template.state,
            stateCode: template.stateCode,
            supplyType: template.supplyType,
            billType: template.billType,
            showGstInPrint: template.showGstInPrint,
            paymentMode: template.paymentMode,
            site: template.site,
            note: template.note,
            items: template.items,
            slabBreakdown: template.slabBreakdown,
            grossTotal: template.grossTotal,
            taxableTotal: template.taxableTotal,
            cgstTotal: template.cgstTotal,
            sgstTotal: template.sgstTotal,
            igstTotal: template.igstTotal,
            taxTotal: template.taxTotal,
            roundOff: template.roundOff,
            grandTotal: template.grandTotal,
            paidAmount: 0,
            balanceAmount: template.grandTotal,
            amountInWords: template.amountInWords,
            status: 'FINALIZED',
            isRecurring: false,
            createdBy: new Types.ObjectId(req.user!.userId),
          },
        ],
        session ? { session } : undefined,
      );

      template.nextBillingDate = calcNextDate(template.nextBillingDate || billDate, template.recurrenceInterval);
      await template.save({ session });

      await finalizeSalesEffects({
        invoice: inv,
        companyId: req.companyId!,
        financialYearId: req.financialYearId!,
        userId: new Types.ObjectId(req.user!.userId),
        allowNegativeStock: true,
        trackInventory: company?.businessType !== 'SERVICES',
        session,
      });

      return inv;
    });

    res.status(201).json({ success: true, data: created });
  }),
);

router.get(
  '/:id',
  requirePermission('sales', 'view'),
  asyncHandler(async (req, res) => {
    const doc = await SalesInvoice.findOne({ _id: req.params.id, companyId: req.companyId }).lean();
    if (!doc) throw new AppError('Sales invoice not found', 404);
    res.json({ success: true, data: doc });
  }),
);

router.post(
  '/',
  requirePermission('sales', 'create'),
  asyncHandler(async (req, res) => {
    const body = salesInvoiceZod.parse(req.body);
    await assertCanCreateSalesInvoice(req.companyId!, body.paymentMode);
    const company = await Company.findById(req.companyId).lean();
    const setting = await Setting.findOne({ companyId: req.companyId }).lean();

    const isNonGst = body.billType === 'NON_GST';
    const itemsWithCost = await enrichLineItemsWithProductCost(
      req.companyId!,
      body.items.map((it) => (isNonGst ? { ...it, gstPercent: 0 } : it)),
    );
    const calc = calculateInvoiceTotals({
      items: itemsWithCost,
      companyStateCode: company?.stateCode || '27',
      placeOfSupplyStateCode: body.stateCode || company?.stateCode || '27',
      headerDiscountPercent: body.headerDiscountPercent,
      headerDiscountAmount: body.headerDiscountAmount,
      cartage: body.cartage,
      advance: body.advance,
      autoRoundOff: setting?.invoiceSettings?.autoRoundOff ?? false,
    });

    const resolvedPrintConfig = resolveNonGstPrintConfigForSave({
      isNonGst,
      showGstInPrint: body.showGstInPrint,
      consigneeName: body.consigneeName,
      bodyPrintConfig: body.printConfig,
      savedCompanyNonGst: company?.nonGstHeader,
    });

    const result = await runWithTransaction(async (session) => {
      const prefix = setting?.invoiceSettings?.prefix || company?.invoicePrefix || 'INV';
      const { seq, formattedNumber } = await getNextSequence(
        req.companyId!,
        req.financialYearId!,
        'SALES_INVOICE',
        prefix,
        session,
      );

      const { normalizedSplits, paidAmount, balanceAmount } = resolvePaidAndSplitsForSave({
        status: body.status,
        paymentMode: body.paymentMode,
        grandTotal: calc.grandTotal,
        advance: body.advance || 0,
        paymentSplits: body.paymentSplits,
      });

      const [inv] = await SalesInvoice.create(
        [
          {
            companyId: req.companyId,
            financialYearId: req.financialYearId,
            invoiceNumber: formattedNumber,
            invoiceSeq: seq,
            invoiceDate: body.invoiceDate ? new Date(body.invoiceDate) : new Date(),
            customerId: body.customerId && Types.ObjectId.isValid(body.customerId) ? body.customerId : undefined,
            customerCode: body.customerCode,
            customerName: body.customerName,
            customerGstin: body.customerGstin,
            billingAddress: body.billingAddress,
            state: body.state,
            stateCode: body.stateCode,
            supplyType: calc.supplyType,
            billType: body.billType,
            showGstInPrint: body.showGstInPrint ?? !isNonGst,
            ...(resolvedPrintConfig ? { printConfig: resolvedPrintConfig } : {}),
            paymentMode: body.paymentMode,
            paymentReference: body.paymentReference,
            paymentSplits: normalizedSplits,
            salesman: body.salesman,
            site: body.site,
            deliveryAddress: body.deliveryAddress,
            deliveryAt: body.deliveryAt,
            vehicleNo: body.vehicleNo,
            transport: body.transport,
            cartage: calc.cartage,
            dcNo: body.dcNo,
            dcDate: body.dcDate ? new Date(body.dcDate) : undefined,
            consigneeName: body.consigneeName,
            consigneeAddress: body.consigneeAddress,
            consigneeState: body.consigneeState,
            consigneeGstin: body.consigneeGstin,
            consigneePlace: body.consigneePlace,
            insurancePolicy: body.insurancePolicy,
            note: body.note,
            items: calc.items,
            slabBreakdown: calc.slabBreakdown,
            grossTotal: calc.grossTotal,
            itemDiscountTotal: calc.itemDiscountTotal,
            headerDiscountPercent: body.headerDiscountPercent,
            headerDiscountAmount: calc.headerDiscountAmount,
            taxableTotal: calc.taxableTotal,
            cgstTotal: calc.cgstTotal,
            sgstTotal: calc.sgstTotal,
            igstTotal: calc.igstTotal,
            taxTotal: calc.taxTotal,
            roundOff: calc.roundOff,
            grandTotal: calc.grandTotal,
            advance: calc.advance,
            paidAmount,
            balanceAmount: round2(calc.grandTotal - paidAmount),
            estimatedProfit: calc.estimatedProfit,
            amountInWords: numberToWordsINR(calc.grandTotal),
            status: body.status,
            sourceDocType: body.sourceDocType,
            sourceDocId: body.sourceDocId && Types.ObjectId.isValid(body.sourceDocId) ? body.sourceDocId : undefined,
            isRecurring: body.isRecurring,
            recurrenceInterval: body.isRecurring ? body.recurrenceInterval || 'MONTHLY' : undefined,
            nextBillingDate: body.isRecurring
              ? body.nextBillingDate
                ? new Date(body.nextBillingDate)
                : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
              : undefined,
            createdBy: new Types.ObjectId(req.user!.userId),
          },
        ],
        session ? { session } : undefined,
      );

      if (body.status === 'FINALIZED') {
        await finalizeSalesEffects({
          invoice: inv,
          companyId: req.companyId!,
          financialYearId: req.financialYearId!,
          userId: new Types.ObjectId(req.user!.userId),
          allowNegativeStock: setting?.inventorySettings?.allowNegativeStock ?? true,
          trackInventory: company?.businessType !== 'SERVICES',
          session,
        });
      }

      if (body.sourceDocType === 'QUOTATION' && body.sourceDocId) {
        await Quotation.findByIdAndUpdate(
          body.sourceDocId,
          { status: 'CONVERTED', convertedInvoiceId: inv._id },
          { session },
        );
      } else if (body.sourceDocType === 'ESTIMATE' && body.sourceDocId) {
        await Estimate.findByIdAndUpdate(
          body.sourceDocId,
          { status: 'CONVERTED', convertedInvoiceId: inv._id },
          { session },
        );
      } else if (body.sourceDocType === 'CHALLAN' && body.sourceDocId) {
        await DeliveryChallan.findByIdAndUpdate(
          body.sourceDocId,
          { status: 'CONVERTED', convertedInvoiceId: inv._id },
          { session },
        );
      }

      await logAudit({
        req,
        action: 'CREATE',
        module: 'sales',
        recordId: String(inv._id),
        updatedValues: { invoiceNumber: inv.invoiceNumber, grandTotal: inv.grandTotal, status: inv.status },
        session,
      });

      let updatedNonGstHeader: any = null;
      if (isNonGst && body.rememberNonGstHeader && resolvedPrintConfig?.customCompanyName?.trim()) {
        updatedNonGstHeader = await persistCompanyNonGstHeader(
          req.companyId!,
          {
            companyName: resolvedPrintConfig.customCompanyName,
            companyAddress: resolvedPrintConfig.customCompanyAddress,
            logoUrl: resolvedPrintConfig.customLogo,
          },
          session,
        );
      }

      return { inv, nonGstHeader: updatedNonGstHeader };
    });

    res.status(201).json({ success: true, data: result.inv, nonGstHeader: result.nonGstHeader });
  }),
);

// Update Draft or Finalized Invoice (atomically reverses prior stock/ledger effects when finalized)
router.put(
  '/:id',
  requirePermission('sales', 'edit'),
  asyncHandler(async (req, res) => {
    const existing = await SalesInvoice.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!existing) throw new AppError('Invoice not found', 404);
    if (existing.status === 'CANCELLED') {
      throw new AppError('Cancelled invoices cannot be edited directly.', 400);
    }

    const body = salesInvoiceZod.parse(req.body);
    if (body.paymentMode === 'SPLIT' && existing.paymentMode !== 'SPLIT') {
      const usage = await getCompanyPlanUsage(req.companyId!);
      if (!usage.features.allowSplitPayment) {
        throw new AppError(
          `Split Payment is included in Business Growth and Enterprise Suite plans. Upgrade from ${usage.planName} to use Split Pay.`,
          403,
          { code: 'PLAN_FEATURE_LOCKED', requiredPlan: 'GROWTH', planCode: usage.planCode, planName: usage.planName },
        );
      }
    }
    const company = await Company.findById(req.companyId).lean();
    const setting = await Setting.findOne({ companyId: req.companyId }).lean();
    const isNonGst = body.billType === 'NON_GST';
    const itemsWithCost = await enrichLineItemsWithProductCost(
      req.companyId!,
      body.items.map((it) => (isNonGst ? { ...it, gstPercent: 0 } : it)),
    );
    const calc = calculateInvoiceTotals({
      items: itemsWithCost,
      companyStateCode: company?.stateCode || '27',
      placeOfSupplyStateCode: body.stateCode || company?.stateCode || '27',
      headerDiscountPercent: body.headerDiscountPercent,
      headerDiscountAmount: body.headerDiscountAmount,
      cartage: body.cartage,
      advance: body.advance,
      autoRoundOff: setting?.invoiceSettings?.autoRoundOff ?? false,
    });

    const resolvedPrintConfig = resolveNonGstPrintConfigForSave({
      isNonGst,
      showGstInPrint: body.showGstInPrint,
      consigneeName: body.consigneeName,
      bodyPrintConfig: body.printConfig,
      savedCompanyNonGst: company?.nonGstHeader,
    });

    const updateResult = await runWithTransaction(async (session) => {
      const wasFinalized = existing.status === 'FINALIZED';
      if (wasFinalized) {
        let skipStockRestore = false;
        if (existing.sourceDocType === 'CHALLAN' && existing.sourceDocId) {
          const ch = await DeliveryChallan.findById(existing.sourceDocId)
            .session(session || null)
            .lean();
          if (ch?.stockDeducted) skipStockRestore = true;
        }
        if (!skipStockRestore) {
          const prevStockItems = (existing.items || []).filter((it: any) => !it.isService);
          if (prevStockItems.length > 0) {
            await applyStockChanges({
              companyId: req.companyId!,
              financialYearId: req.financialYearId!,
              items: prevStockItems.map((it: any) => ({
                productId: it.productId,
                warehouseId: it.warehouseId,
                quantity: (Number(it.quantity) || 0) + (Number(it.freeQuantity) || 0),
                sqMtr: it.sqMtr,
              })),
              direction: 'IN',
              transactionType: 'SALE_CANCEL',
              referenceType: 'SALES_INVOICE_EDIT',
              referenceId: existing._id as Types.ObjectId,
              referenceNo: existing.invoiceNumber,
              remarks: `Reversal before editing ${existing.invoiceNumber}`,
              userId: new Types.ObjectId(req.user!.userId),
              allowNegativeStock: true,
              session,
            });
          }
        }
        await CustomerLedger.deleteMany(
          {
            companyId: req.companyId!,
            referenceId: existing._id,
            referenceType: { $in: ['SALES_INVOICE', 'RECEIPT'] },
          },
          session ? { session } : undefined,
        );
        await Receipt.deleteMany(
          { companyId: req.companyId!, salesInvoiceId: existing._id },
          session ? { session } : undefined,
        );
        await JournalEntry.deleteMany(
          { companyId: req.companyId!, sourceModule: 'SALES_INVOICE', sourceId: existing._id },
          session ? { session } : undefined,
        );
      }

      const { normalizedSplits, paidAmount, balanceAmount } = resolvePaidAndSplitsForSave({
        status: body.status,
        paymentMode: body.paymentMode,
        grandTotal: calc.grandTotal,
        advance: body.advance || 0,
        paymentSplits: body.paymentSplits,
      });

      Object.assign(existing, {
        ...body,
        paymentSplits: normalizedSplits,
        ...(resolvedPrintConfig ? { printConfig: resolvedPrintConfig } : {}),
        showGstInPrint: body.showGstInPrint ?? !isNonGst,
        invoiceDate: body.invoiceDate ? new Date(body.invoiceDate) : existing.invoiceDate,
        dcDate: body.dcDate ? new Date(body.dcDate) : undefined,
        supplyType: calc.supplyType,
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
        advance: calc.advance,
        paidAmount,
        balanceAmount,
        estimatedProfit: calc.estimatedProfit,
        amountInWords: numberToWordsINR(calc.grandTotal),
      });
      await existing.save({ session });

      if (body.status === 'FINALIZED') {
        await finalizeSalesEffects({
          invoice: existing,
          companyId: req.companyId!,
          financialYearId: req.financialYearId!,
          userId: new Types.ObjectId(req.user!.userId),
          allowNegativeStock: setting?.inventorySettings?.allowNegativeStock ?? true,
          session,
        });
      }

      let updatedNonGstHeader: any = null;
      if (isNonGst && body.rememberNonGstHeader && resolvedPrintConfig?.customCompanyName?.trim()) {
        updatedNonGstHeader = await persistCompanyNonGstHeader(
          req.companyId!,
          {
            companyName: resolvedPrintConfig.customCompanyName,
            companyAddress: resolvedPrintConfig.customCompanyAddress,
            logoUrl: resolvedPrintConfig.customLogo,
          },
          session,
        );
      }

      await logAudit({ req, action: 'UPDATE', module: 'sales', recordId: String(existing._id), session });
      return { inv: existing, nonGstHeader: updatedNonGstHeader };
    });

    res.json({ success: true, data: updateResult.inv, nonGstHeader: updateResult.nonGstHeader });
  }),
);

// Cancel Invoice with atomic Stock & Ledger Reversal
router.post(
  '/:id/cancel',
  requirePermission('sales', 'delete'),
  asyncHandler(async (req, res) => {
    const { reason } = z.object({ reason: z.string().min(2).default('Cancelled by user') }).parse(req.body || {});
    const invoice = await SalesInvoice.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!invoice) throw new AppError('Invoice not found', 404);
    if (invoice.status === 'CANCELLED') throw new AppError('Invoice is already cancelled', 400);

    await runWithTransaction(async (session) => {
      const wasFinalized = invoice.status === 'FINALIZED';
      invoice.status = 'CANCELLED';
      invoice.cancellationReason = reason;
      invoice.cancelledAt = new Date();
      invoice.cancelledBy = new Types.ObjectId(req.user!.userId);
      await invoice.save({ session });

      if (wasFinalized) {
        await applyStockChanges({
          companyId: req.companyId!,
          financialYearId: req.financialYearId!,
          items: invoice.items.map((it) => ({
            productId: it.productId,
            warehouseId: it.warehouseId,
            quantity: (Number(it.quantity) || 0) + (Number(it.freeQuantity) || 0),
            sqMtr: it.sqMtr,
          })),
          direction: 'IN',
          transactionType: 'SALE_CANCEL',
          referenceType: 'SALES_INVOICE_CANCEL',
          referenceId: invoice._id as Types.ObjectId,
          referenceNo: invoice.invoiceNumber,
          remarks: `Cancelled: ${reason}`,
          userId: new Types.ObjectId(req.user!.userId),
          allowNegativeStock: true,
          session,
        });

        await recordCustomerLedger({
          companyId: req.companyId!,
          financialYearId: req.financialYearId!,
          customerId: invoice.customerId,
          customerName: invoice.customerName,
          date: new Date(),
          entryType: 'Cr',
          amount: invoice.grandTotal,
          referenceType: 'CANCELLATION',
          referenceId: invoice._id as Types.ObjectId,
          referenceNo: invoice.invoiceNumber,
          narration: `Reversal of cancelled invoice ${invoice.invoiceNumber}: ${reason}`,
          userId: new Types.ObjectId(req.user!.userId),
          session,
        });

        const assetCreditLines = buildSalesAssetLines(invoice, true);
        await recordBalancedJournal({
          companyId: req.companyId!,
          financialYearId: req.financialYearId!,
          date: new Date(),
          sourceModule: 'SALES_CANCEL',
          sourceId: invoice._id as Types.ObjectId,
          narration: `Reversal of Sales Invoice ${invoice.invoiceNumber}`,
          lines: [
            {
              accountName: 'Sales Revenue',
              accountType: 'INCOME',
              debit: round2(invoice.taxableTotal - (invoice.headerDiscountAmount || 0) + (invoice.cartage || 0) + (invoice.roundOff || 0)),
              credit: 0,
            },
            { accountName: 'Output CGST', accountType: 'TAX', debit: invoice.cgstTotal, credit: 0 },
            { accountName: 'Output SGST', accountType: 'TAX', debit: invoice.sgstTotal, credit: 0 },
            { accountName: 'Output IGST', accountType: 'TAX', debit: invoice.igstTotal, credit: 0 },
            ...assetCreditLines,
          ],
          userId: new Types.ObjectId(req.user!.userId),
          session,
        });
      }

      await logAudit({
        req,
        action: 'CANCEL',
        module: 'sales',
        recordId: String(invoice._id),
        updatedValues: { reason },
        session,
      });
    });

    res.json({ success: true, data: invoice });
  }),
);

function parseBoolParam(v: unknown, def: boolean): boolean {
  if (v === true || v === 'true') return true;
  if (v === false || v === 'false') return false;
  return def;
}

function resolveInvoicePdfPayload(inv: any, company: any, params: Record<string, unknown>) {
  const rawSize = String(params.size || 'A4').toUpperCase();
  const size: 'A4' | 'A5' | '80MM' | '58MM' =
    rawSize === 'A5' || rawSize === '80MM' || rawSize === '58MM' ? rawSize : 'A4';
  const savedCfg = inv.printConfig || {};
  const defaultGstPrint =
    typeof savedCfg.showGst === 'boolean'
      ? savedCfg.showGst
      : inv.billType !== 'NON_GST' && inv.showGstInPrint !== false;
  const showGst = parseBoolParam(params.showGst, defaultGstPrint);
  const customCompanyName =
    typeof params.customCompanyName === 'string'
      ? params.customCompanyName.trim()
      : typeof savedCfg.customCompanyName === 'string'
        ? savedCfg.customCompanyName.trim()
        : undefined;
  const customCompanyAddress =
    typeof params.customCompanyAddress === 'string'
      ? params.customCompanyAddress.trim()
      : typeof savedCfg.customCompanyAddress === 'string'
        ? savedCfg.customCompanyAddress.trim()
        : undefined;
  const customLogo =
    typeof params.customLogo === 'string'
      ? params.customLogo
      : typeof savedCfg.customLogo === 'string'
        ? savedCfg.customLogo
        : undefined;
  const defaultShowCompany =
    typeof savedCfg.showCompany === 'boolean'
      ? savedCfg.showCompany
      : showGst || Boolean(customCompanyName) || Boolean(customLogo);
  const showCompany = parseBoolParam(params.showCompany, defaultShowCompany);

  const printOpts = {
    showGst,
    showHsn: parseBoolParam(params.showHsn, typeof savedCfg.showHsn === 'boolean' ? savedCfg.showHsn : showGst),
    showBank: parseBoolParam(params.showBank, typeof savedCfg.showBank === 'boolean' ? savedCfg.showBank : showGst),
    showConsignee: parseBoolParam(
      params.showConsignee,
      typeof savedCfg.showConsignee === 'boolean' ? savedCfg.showConsignee : true,
    ),
    showSize: parseBoolParam(params.showSize, typeof savedCfg.showSize === 'boolean' ? savedCfg.showSize : true),
    showCompany,
    showQr: parseBoolParam(
      params.showQr,
      typeof savedCfg.showQr === 'boolean' ? savedCfg.showQr : Boolean(company?.upiId),
    ),
    templateStyle:
      typeof params.templateStyle === 'string'
        ? (params.templateStyle.toUpperCase() as any)
        : savedCfg.templateStyle || 'CLASSIC',
    themeColor:
      typeof params.themeColor === 'string'
        ? (params.themeColor.toUpperCase() as any)
        : savedCfg.themeColor || 'NAVY',
    customCompanyName,
    customCompanyAddress,
    customLogo,
  };

  const explicitTitle = typeof params.docTitle === 'string' && params.docTitle.trim() ? params.docTitle.trim() : '';
  const docData = {
    title: explicitTitle || (showGst ? 'Tax Invoice' : 'Bill / Cash Memo'),
    billType: inv.billType || 'GST',
    docNumber: inv.invoiceNumber,
    docDate: inv.invoiceDate,
    partyLabel: 'Bill To',
    partyName: inv.customerName,
    partyGstin: inv.customerGstin,
    partyAddress: inv.billingAddress,
    partyState: inv.state,
    partyStateCode: inv.stateCode,
    paymentMode: inv.paymentMode,
    paymentReference: inv.paymentReference,
    paymentSplits: inv.paymentSplits,
    vehicleNo: inv.vehicleNo,
    transport: inv.transport,
    site: inv.site,
    consigneeName: inv.consigneeName,
    consigneeAddress: inv.consigneeAddress,
    consigneeGstin: inv.consigneeGstin,
    items: inv.items,
    slabBreakdown: inv.slabBreakdown,
    taxableTotal: inv.taxableTotal,
    cgstTotal: inv.cgstTotal,
    sgstTotal: inv.sgstTotal,
    igstTotal: inv.igstTotal,
    cartage: inv.cartage,
    roundOff: inv.roundOff,
    grandTotal: inv.grandTotal,
    paidAmount: inv.paidAmount,
    balanceAmount: inv.balanceAmount,
    amountInWords: inv.amountInWords || numberToWordsINR(inv.grandTotal),
    note: inv.note,
  };

  return { docData, printOpts, size, showGst, showCompany, customCompanyName };
}

async function buildInvoicePdfForRequest(inv: any, company: any, params: Record<string, unknown>) {
  const { docData, printOpts, size, showGst, showCompany, customCompanyName } = resolveInvoicePdfPayload(
    inv,
    company,
    params,
  );
  const pdfBuffer = await generateDocumentPdfBuffer(docData, company, size, printOpts);
  return { pdfBuffer, size, showGst, showCompany, customCompanyName };
}

// Auto-save Tally Print Configuration & Custom Header Name/Address per Invoice
router.patch(
  '/:id/print-config',
  requirePermission('sales', 'create'),
  asyncHandler(async (req, res) => {
    const body = printConfigZod.parse(req.body);
    const updated = await SalesInvoice.findOneAndUpdate(
      { _id: req.params.id, companyId: req.companyId },
      {
        $set: {
          printConfig: body,
          showGstInPrint: body.showGst,
        },
      },
      { new: true },
    ).lean();
    if (!updated) throw new AppError('Invoice not found', 404);

    let nonGstHeader: any = null;
    if (updated.billType === 'NON_GST' && (body.customCompanyName || '').trim()) {
      nonGstHeader = await persistCompanyNonGstHeader(req.companyId!, {
        companyName: body.customCompanyName,
        companyAddress: body.customCompanyAddress,
        logoUrl: body.customLogo,
      });
    }

    res.json({ success: true, data: updated, nonGstHeader });
  }),
);

// WhatsApp PDF Share & Cloud API Dispatch
router.post(
  '/:id/whatsapp',
  requirePermission('sales', 'view'),
  asyncHandler(async (req, res) => {
    const inv = await SalesInvoice.findOne({ _id: req.params.id, companyId: req.companyId }).lean();
    if (!inv) throw new AppError('Invoice not found', 404);
    const company = await Company.findById(req.companyId).lean();
    let phone = String(req.body.phone || '').replace(/\D/g, '');
    if (!phone && inv.customerId) {
      const cust = await Customer.findById(inv.customerId).lean();
      phone = String(cust?.whatsappNo || cust?.phone || '').replace(/\D/g, '');
    }
    if (!phone) throw new AppError('Customer WhatsApp/phone number is required', 400);
    if (phone.length === 10) phone = `91${phone}`;

    const { pdfBuffer, size } = await buildInvoicePdfForRequest(
      inv,
      company,
      (req.body || {}) as Record<string, unknown>,
    );

    const shareToken = jwt.sign(
      {
        purpose: 'invoice_pdf',
        invoiceId: String(inv._id),
        companyId: String(req.companyId),
      },
      env.jwtSecret,
      { expiresIn: '30d' },
    );
    const fwdProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const fwdHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const origin = env.publicUrl || (fwdHost ? `${fwdProto}://${fwdHost}` : env.clientUrl);
    const publicPdfUrl = `${origin}/api/sales/${inv._id}/pdf?share=${encodeURIComponent(shareToken)}&size=${size}`;

    const message = '';

    const fileName = `${inv.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
    try {
      const invoicesDir = path.join(env.uploadsDir, 'invoices');
      fs.mkdirSync(invoicesDir, { recursive: true });
      fs.writeFileSync(path.join(invoicesDir, fileName), pdfBuffer);
    } catch {
      // ignore ephemeral storage errors
    }
    const pdfPath = publicPdfUrl;

    // If WhatsApp Business Cloud API / Gateway is configured, send the PDF document directly
    if (env.whatsappApiUrl && env.whatsappApiToken) {
      try {
        const pdfBlob = new Blob([new Uint8Array(pdfBuffer)], { type: 'application/pdf' });
        if (env.whatsappApiUrl.includes('graph.facebook.com')) {
          const mediaUrl = env.whatsappApiUrl.replace(/\/messages\/?$/, '/media');
          const mediaForm = new FormData();
          mediaForm.append('messaging_product', 'whatsapp');
          mediaForm.append('type', 'application/pdf');
          mediaForm.append('file', pdfBlob, fileName);

          const mediaResp = await fetch(mediaUrl, {
            method: 'POST',
            headers: { Authorization: `Bearer ${env.whatsappApiToken}` },
            body: mediaForm,
          });
          const mediaJson = (await mediaResp.json()) as { id?: string; error?: { message?: string } };
          if (!mediaResp.ok || !mediaJson.id) {
            throw new Error(mediaJson.error?.message || 'WhatsApp media upload failed');
          }

          const sendResp = await fetch(env.whatsappApiUrl, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${env.whatsappApiToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: phone,
              type: 'document',
              document: { id: mediaJson.id, filename: fileName },
            }),
          });
          if (!sendResp.ok) {
            const errBody = await sendResp.text();
            throw new Error(errBody || 'WhatsApp API send failed');
          }
        } else {
          const gwForm = new FormData();
          gwForm.append('phone', phone);
          gwForm.append('message', message);
          gwForm.append('filename', fileName);
          gwForm.append('file', pdfBlob, fileName);
          const gwResp = await fetch(env.whatsappApiUrl, {
            method: 'POST',
            headers: { Authorization: `Bearer ${env.whatsappApiToken}` },
            body: gwForm,
          });
          if (!gwResp.ok) {
            const errBody = await gwResp.text();
            throw new Error(errBody || 'WhatsApp gateway send failed');
          }
        }

        await NotificationLog.create({
          companyId: req.companyId,
          channel: 'WHATSAPP_API',
          recipientName: inv.customerName,
          recipientPhone: phone,
          documentType: 'SALES_INVOICE',
          documentNo: inv.invoiceNumber,
          messagePreview: `[PDF: ${fileName}] ${message}`,
          status: 'SENT',
          createdBy: req.user?.userId,
        });

        res.json({ success: true, mode: 'CLOUD_API', fileName, pdfPath, message });
        return;
      } catch (err: any) {
        await NotificationLog.create({
          companyId: req.companyId,
          channel: 'WHATSAPP_API',
          recipientName: inv.customerName,
          recipientPhone: phone,
          documentType: 'SALES_INVOICE',
          documentNo: inv.invoiceNumber,
          messagePreview: `[PDF FAILED: ${err?.message || 'Unknown error'}] ${message}`,
          status: 'FAILED',
          createdBy: req.user?.userId,
        });
        throw new AppError(`WhatsApp PDF delivery failed: ${err?.message || 'Gateway error'}`, 502);
      }
    }

    const waUrl = `https://wa.me/${phone}`;
    await NotificationLog.create({
      companyId: req.companyId,
      channel: 'WHATSAPP_LINK',
      recipientName: inv.customerName,
      recipientPhone: phone,
      documentType: 'SALES_INVOICE',
      documentNo: inv.invoiceNumber,
      messagePreview: `[PDF ONLY: ${fileName}]`,
      status: 'LINK_GENERATED',
      createdBy: req.user?.userId,
    });

    res.json({ success: true, mode: 'SHARE_PDF', whatsappUrl: waUrl, message, fileName, pdfPath });
  }),
);

// ================= SALES RETURNS (CREDIT NOTES) =================
router.get(
  '/returns/list',
  requirePermission('sales', 'view'),
  asyncHandler(async (req, res) => {
    const list = await SalesReturn.find({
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
  requirePermission('sales', 'create'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      returnDate: z.string().nullish().transform((v) => v || undefined),
      originalInvoiceId: z.string().nullish().transform((v) => v || undefined),
      originalInvoiceNumber: z.string().nullish().transform((v) => v || ''),
      customerId: z.string().nullish().transform((v) => v || undefined),
      customerName: z.string().min(1),
      customerGstin: z.string().nullish().transform((v) => v || ''),
      state: z.string().nullish().transform((v) => v || 'Maharashtra'),
      stateCode: z.string().nullish().transform((v) => v || '27'),
      reason: z.string().nullish().transform((v) => v || ''),
      items: z.array(lineItemZod).min(1),
    });
    const body = schema.parse(req.body);
    const company = await Company.findById(req.companyId).lean();

    // Validate returned quantities against original invoice & previous returns
    if (body.originalInvoiceId && Types.ObjectId.isValid(body.originalInvoiceId)) {
      const orig = await SalesInvoice.findById(body.originalInvoiceId).lean();
      if (!orig) throw new AppError('Original sales invoice not found', 404);
      const prevReturns = await SalesReturn.find({
        originalInvoiceId: orig._id,
        status: 'FINALIZED',
      }).lean();

      for (const retItem of body.items) {
        const origLine = orig.items.find(
          (i) =>
            (retItem.productId && String(i.productId) === retItem.productId) ||
            i.productName === retItem.productName,
        );
        if (!origLine) {
          throw new AppError(`Item ${retItem.productName} was not on invoice ${orig.invoiceNumber}`, 400);
        }
        const alreadyReturned = prevReturns.reduce((sum, r) => {
          const match = r.items.find((ri) => ri.productName === retItem.productName);
          return sum + (match?.quantity || 0);
        }, 0);
        if (retItem.quantity + alreadyReturned > origLine.quantity) {
          throw new AppError(
            `Return qty (${retItem.quantity}) exceeds remaining invoiced qty (${origLine.quantity - alreadyReturned}) for ${retItem.productName}`,
            400,
          );
        }
      }
    }

    const calc = calculateInvoiceTotals({
      items: body.items,
      companyStateCode: company?.stateCode || '27',
      placeOfSupplyStateCode: body.stateCode || company?.stateCode || '27',
    });

    const created = await runWithTransaction(async (session) => {
      const { formattedNumber } = await getNextSequence(
        req.companyId!,
        req.financialYearId!,
        'SALES_RETURN',
        'CN',
        session,
      );

      const [ret] = await SalesReturn.create(
        [
          {
            companyId: req.companyId,
            financialYearId: req.financialYearId,
            creditNoteNumber: formattedNumber,
            returnDate: body.returnDate ? new Date(body.returnDate) : new Date(),
            originalInvoiceId: body.originalInvoiceId || undefined,
            originalInvoiceNumber: body.originalInvoiceNumber,
            customerId: body.customerId || undefined,
            customerName: body.customerName,
            customerGstin: body.customerGstin,
            state: body.state,
            stateCode: body.stateCode,
            supplyType: calc.supplyType,
            reason: body.reason,
            items: calc.items,
            slabBreakdown: calc.slabBreakdown,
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
        items: calc.items.map((it) => ({
          productId: it.productId,
          quantity: it.quantity,
          sqMtr: it.sqMtr,
        })),
        direction: 'IN',
        transactionType: 'SALES_RETURN',
        referenceType: 'SALES_RETURN',
        referenceId: ret._id as Types.ObjectId,
        referenceNo: ret.creditNoteNumber,
        date: ret.returnDate,
        userId: new Types.ObjectId(req.user!.userId),
        allowNegativeStock: true,
        session,
      });

      await recordCustomerLedger({
        companyId: req.companyId!,
        financialYearId: req.financialYearId!,
        customerId: ret.customerId,
        customerName: ret.customerName,
        date: ret.returnDate,
        entryType: 'Cr',
        amount: ret.grandTotal,
        referenceType: 'SALES_RETURN',
        referenceId: ret._id as Types.ObjectId,
        referenceNo: ret.creditNoteNumber,
        narration: `Sales Return / Credit Note ${ret.creditNoteNumber}`,
        userId: new Types.ObjectId(req.user!.userId),
        session,
      });

      await logAudit({ req, action: 'CREATE', module: 'sales_returns', recordId: String(ret._id), session });
      return ret;
    });

    res.status(201).json({ success: true, data: created });
  }),
);

// ================= QUOTATIONS, ESTIMATES, DELIVERY CHALLANS =================
const nonStockDocSchema = z.object({
  docDate: z.string().nullish().transform((v) => v || undefined),
  validUntil: z.string().nullish().transform((v) => v || undefined),
  customerId: z.string().nullish().transform((v) => v || undefined),
  customerName: z.string().min(1),
  customerGstin: z.string().optional().default(''),
  billingAddress: z.string().optional().default(''),
  deliveryAddress: z.string().optional().default(''),
  deliveryAt: z.string().optional().default(''),
  vehicleNo: z.string().optional().default(''),
  transport: z.string().optional().default(''),
  state: z.string().optional().default('Maharashtra'),
  stateCode: z.string().optional().default('27'),
  billType: z.enum(['GST', 'NON_GST']).optional().default('GST'),
  showGstInPrint: z.boolean().optional(),
  printConfig: printConfigZod.partial().nullish().transform((v) => v ?? undefined),
  rememberNonGstHeader: z.boolean().optional().default(true),
  cartage: z.coerce.number().optional().default(0),
  headerDiscountPercent: z.coerce.number().optional().default(0),
  site: z.string().optional().default(''),
  note: z.string().optional().default(''),
  items: z.array(lineItemZod).min(1),
});

router.get('/quotations/list', requirePermission('sales', 'view'), asyncHandler(async (req, res) => {
  const list = await Quotation.find({ companyId: req.companyId, financialYearId: req.financialYearId }).sort({ quotationDate: -1 }).lean();
  res.json({ success: true, data: list });
}));

router.get('/quotations/:id', requirePermission('sales', 'view'), asyncHandler(async (req, res) => {
  const doc = await Quotation.findOne({ _id: req.params.id, companyId: req.companyId }).lean();
  if (!doc) throw new AppError('Quotation not found', 404);
  res.json({ success: true, data: doc });
}));

router.post('/quotations', requirePermission('sales', 'create'), asyncHandler(async (req, res) => {
  const body = nonStockDocSchema.parse(req.body);
  const company = await Company.findById(req.companyId).lean();
  const isNonGst = body.billType === 'NON_GST';
  const showGstInPrint = typeof body.showGstInPrint === 'boolean' ? body.showGstInPrint : !isNonGst;
  const calc = calculateInvoiceTotals({
    items: isNonGst ? body.items.map((it) => ({ ...it, gstPercent: 0 })) : body.items,
    companyStateCode: company?.stateCode || '27',
    placeOfSupplyStateCode: body.stateCode,
    headerDiscountPercent: body.headerDiscountPercent,
    cartage: body.cartage,
  });
  const resolvedPrintConfig = resolveNonGstPrintConfigForSave({
    isNonGst,
    showGstInPrint,
    bodyPrintConfig: body.printConfig,
    savedCompanyNonGst: company?.nonGstHeader,
  });
  const { formattedNumber } = await getNextSequence(req.companyId!, req.financialYearId!, 'QUOTATION', 'QTN');
  const doc = await Quotation.create({
    companyId: req.companyId,
    financialYearId: req.financialYearId,
    quotationNumber: formattedNumber,
    quotationDate: body.docDate ? new Date(body.docDate) : new Date(),
    validUntil: body.validUntil ? new Date(body.validUntil) : undefined,
    customerId: body.customerId || undefined,
    customerName: body.customerName,
    customerGstin: body.customerGstin,
    billingAddress: body.billingAddress,
    state: body.state,
    stateCode: body.stateCode,
    billType: body.billType,
    showGstInPrint,
    printConfig: resolvedPrintConfig,
    vehicleNo: body.vehicleNo,
    transport: body.transport,
    cartage: body.cartage,
    headerDiscountPercent: body.headerDiscountPercent,
    site: body.site,
    note: body.note,
    items: calc.items,
    slabBreakdown: calc.slabBreakdown,
    taxableTotal: calc.taxableTotal,
    cgstTotal: calc.cgstTotal,
    sgstTotal: calc.sgstTotal,
    igstTotal: calc.igstTotal,
    taxTotal: calc.taxTotal,
    roundOff: calc.roundOff,
    grandTotal: calc.grandTotal,
    amountInWords: numberToWordsINR(calc.grandTotal),
    createdBy: req.user!.userId,
  });
  let nonGstHeader: any = null;
  if (isNonGst && body.rememberNonGstHeader && resolvedPrintConfig?.customCompanyName?.trim()) {
    nonGstHeader = await persistCompanyNonGstHeader(req.companyId!, {
      companyName: resolvedPrintConfig.customCompanyName,
      companyAddress: resolvedPrintConfig.customCompanyAddress,
      logoUrl: resolvedPrintConfig.customLogo,
    });
  }
  await logAudit({ req, action: 'CREATE', module: 'quotations', recordId: String(doc._id) });
  res.status(201).json({ success: true, data: doc, nonGstHeader });
}));

router.get('/estimates/list', requirePermission('sales', 'view'), asyncHandler(async (req, res) => {
  const list = await Estimate.find({ companyId: req.companyId, financialYearId: req.financialYearId }).sort({ estimateDate: -1 }).lean();
  res.json({ success: true, data: list });
}));

router.get('/estimates/:id', requirePermission('sales', 'view'), asyncHandler(async (req, res) => {
  const doc = await Estimate.findOne({ _id: req.params.id, companyId: req.companyId }).lean();
  if (!doc) throw new AppError('Estimate not found', 404);
  res.json({ success: true, data: doc });
}));

router.post('/estimates', requirePermission('sales', 'create'), asyncHandler(async (req, res) => {
  const body = nonStockDocSchema.parse(req.body);
  const company = await Company.findById(req.companyId).lean();
  const isNonGst = body.billType === 'NON_GST';
  const showGstInPrint = typeof body.showGstInPrint === 'boolean' ? body.showGstInPrint : !isNonGst;
  const calc = calculateInvoiceTotals({
    items: isNonGst ? body.items.map((it) => ({ ...it, gstPercent: 0 })) : body.items,
    companyStateCode: company?.stateCode || '27',
    placeOfSupplyStateCode: body.stateCode,
    headerDiscountPercent: body.headerDiscountPercent,
    cartage: body.cartage,
  });
  const resolvedPrintConfig = resolveNonGstPrintConfigForSave({
    isNonGst,
    showGstInPrint,
    bodyPrintConfig: body.printConfig,
    savedCompanyNonGst: company?.nonGstHeader,
  });
  const { formattedNumber } = await getNextSequence(req.companyId!, req.financialYearId!, 'ESTIMATE', 'EST');
  const doc = await Estimate.create({
    companyId: req.companyId,
    financialYearId: req.financialYearId,
    estimateNumber: formattedNumber,
    estimateDate: body.docDate ? new Date(body.docDate) : new Date(),
    customerId: body.customerId || undefined,
    customerName: body.customerName,
    customerGstin: body.customerGstin,
    billingAddress: body.billingAddress,
    state: body.state,
    stateCode: body.stateCode,
    billType: body.billType,
    showGstInPrint,
    printConfig: resolvedPrintConfig,
    vehicleNo: body.vehicleNo,
    transport: body.transport,
    cartage: body.cartage,
    headerDiscountPercent: body.headerDiscountPercent,
    site: body.site,
    note: body.note,
    items: calc.items,
    slabBreakdown: calc.slabBreakdown,
    taxableTotal: calc.taxableTotal,
    cgstTotal: calc.cgstTotal,
    sgstTotal: calc.sgstTotal,
    igstTotal: calc.igstTotal,
    taxTotal: calc.taxTotal,
    roundOff: calc.roundOff,
    grandTotal: calc.grandTotal,
    amountInWords: numberToWordsINR(calc.grandTotal),
    createdBy: req.user!.userId,
  });
  let nonGstHeader: any = null;
  if (isNonGst && body.rememberNonGstHeader && resolvedPrintConfig?.customCompanyName?.trim()) {
    nonGstHeader = await persistCompanyNonGstHeader(req.companyId!, {
      companyName: resolvedPrintConfig.customCompanyName,
      companyAddress: resolvedPrintConfig.customCompanyAddress,
      logoUrl: resolvedPrintConfig.customLogo,
    });
  }
  await logAudit({ req, action: 'CREATE', module: 'estimates', recordId: String(doc._id) });
  res.status(201).json({ success: true, data: doc, nonGstHeader });
}));

router.patch(
  '/:docKind(quotations|estimates)/:id/print-config',
  requirePermission('sales', 'create'),
  asyncHandler(async (req, res) => {
    const docKind = req.params.docKind as 'quotations' | 'estimates';
    const docModel: any = docKind === 'quotations' ? Quotation : Estimate;
    const body = printConfigZod.parse(req.body);
    const updated = await docModel
      .findOneAndUpdate(
        { _id: req.params.id, companyId: req.companyId },
        { $set: { printConfig: body, showGstInPrint: body.showGst } },
        { new: true },
      )
      .lean();
    if (!updated) throw new AppError(`${docKind === 'quotations' ? 'Quotation' : 'Estimate'} not found`, 404);
    let nonGstHeader: any = null;
    if (updated.billType === 'NON_GST' && (body.customCompanyName || '').trim()) {
      nonGstHeader = await persistCompanyNonGstHeader(req.companyId!, {
        companyName: body.customCompanyName,
        companyAddress: body.customCompanyAddress,
        logoUrl: body.customLogo,
      });
    }
    res.json({ success: true, data: updated, nonGstHeader });
  }),
);

router.post(
  '/:docKind(quotations|estimates)/:id/whatsapp',
  requirePermission('sales', 'view'),
  asyncHandler(async (req, res) => {
    const docKind = req.params.docKind as 'quotations' | 'estimates';
    const docModel: any = docKind === 'quotations' ? Quotation : Estimate;
    const docRecord: any = await docModel.findOne({ _id: req.params.id, companyId: req.companyId }).lean();
    if (!docRecord) throw new AppError(`${docKind === 'quotations' ? 'Quotation' : 'Estimate'} not found`, 404);
    const company = await Company.findById(req.companyId).lean();
    let phone = String(req.body.phone || '').replace(/\D/g, '');
    if (!phone && docRecord.customerId) {
      const cust = await Customer.findById(docRecord.customerId).lean();
      phone = String(cust?.whatsappNo || cust?.phone || '').replace(/\D/g, '');
    }
    if (!phone) throw new AppError('Customer WhatsApp/phone number is required', 400);
    if (phone.length === 10) phone = `91${phone}`;

    const docNumber = docKind === 'quotations' ? docRecord.quotationNumber : docRecord.estimateNumber;
    const docDate = docKind === 'quotations' ? docRecord.quotationDate : docRecord.estimateDate;
    const docTitle = docKind === 'quotations' ? 'Quotation' : 'Estimate';
    const pseudoInv = { ...docRecord, invoiceNumber: docNumber, invoiceDate: docDate, paymentMode: docTitle.toUpperCase() };
    const { size } = await buildInvoicePdfForRequest(pseudoInv, company, {
      ...((req.body || {}) as Record<string, unknown>),
      docTitle,
    });

    const shareToken = jwt.sign(
      { purpose: 'sales_doc_pdf', docId: String(docRecord._id), docKind, companyId: String(req.companyId) },
      env.jwtSecret,
      { expiresIn: '30d' },
    );
    const fwdProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const fwdHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const origin = env.publicUrl || (fwdHost ? `${fwdProto}://${fwdHost}` : env.clientUrl);
    const publicPdfUrl = `${origin}/api/sales/${docKind}/${docRecord._id}/pdf?share=${encodeURIComponent(shareToken)}&size=${size}`;

    res.json({
      success: true,
      mode: 'WHATSAPP_LINK',
      fileName: `${docNumber}.pdf`,
      pdfPath: publicPdfUrl,
      whatsappUrl: `https://wa.me/${phone}`,
      message: '',
    });
  }),
);

router.get('/challans/list', requirePermission('sales', 'view'), asyncHandler(async (req, res) => {
  const list = await DeliveryChallan.find({ companyId: req.companyId, financialYearId: req.financialYearId }).sort({ challanDate: -1 }).lean();
  res.json({ success: true, data: list });
}));

router.post('/challans', requirePermission('sales', 'create'), asyncHandler(async (req, res) => {
  const body = nonStockDocSchema.parse(req.body);
  const company = await Company.findById(req.companyId).lean();
  const setting = await Setting.findOne({ companyId: req.companyId }).lean();
  const calc = calculateInvoiceTotals({ items: body.items, companyStateCode: company?.stateCode || '27', placeOfSupplyStateCode: body.stateCode });
  const deductStock = setting?.inventorySettings?.deductStockOnChallan ?? false;

  const doc = await runWithTransaction(async (session) => {
    const { formattedNumber } = await getNextSequence(req.companyId!, req.financialYearId!, 'CHALLAN', 'DC', session);
    const [ch] = await DeliveryChallan.create(
      [
        {
          companyId: req.companyId,
          financialYearId: req.financialYearId,
          challanNumber: formattedNumber,
          challanDate: body.docDate ? new Date(body.docDate) : new Date(),
          customerId: body.customerId || undefined,
          customerName: body.customerName,
          customerGstin: body.customerGstin,
          deliveryAddress: body.deliveryAddress || body.billingAddress,
          deliveryAt: body.deliveryAt,
          vehicleNo: body.vehicleNo,
          transport: body.transport,
          site: body.site,
          state: body.state,
          stateCode: body.stateCode,
          note: body.note,
          items: calc.items,
          taxableTotal: calc.taxableTotal,
          cgstTotal: calc.cgstTotal,
          sgstTotal: calc.sgstTotal,
          igstTotal: calc.igstTotal,
          taxTotal: calc.taxTotal,
          roundOff: calc.roundOff,
          grandTotal: calc.grandTotal,
          stockDeducted: deductStock,
          createdBy: new Types.ObjectId(req.user!.userId),
        },
      ],
      session ? { session } : undefined,
    );

    if (deductStock) {
      await applyStockChanges({
        companyId: req.companyId!,
        financialYearId: req.financialYearId!,
        items: calc.items.map((it) => ({ productId: it.productId, quantity: it.quantity, sqMtr: it.sqMtr })),
        direction: 'OUT',
        transactionType: 'CHALLAN_OUT',
        referenceType: 'DELIVERY_CHALLAN',
        referenceId: ch._id as Types.ObjectId,
        referenceNo: ch.challanNumber,
        date: ch.challanDate,
        userId: new Types.ObjectId(req.user!.userId),
        allowNegativeStock: setting?.inventorySettings?.allowNegativeStock ?? true,
        session,
      });
    }

    await logAudit({ req, action: 'CREATE', module: 'challans', recordId: String(ch._id), session });
    return ch;
  });

  res.status(201).json({ success: true, data: doc });
}));

export default router;
