import mongoose, { Schema, Document, Types } from 'mongoose';
import { DocumentLineItemSchema, IDocumentLineItem, TaxSlabSummarySchema } from './DocumentLineItem.js';

export interface IPurchaseInvoice extends Document {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  purchaseNumber: string;
  supplierInvoiceNo?: string;
  purchaseDate: Date;
  supplierId?: Types.ObjectId;
  supplierName: string;
  supplierGstin?: string;
  supplierAddress?: string;
  state: string;
  stateCode: string;
  supplyType: 'INTRA_STATE' | 'INTER_STATE';
  paymentMode: 'CASH' | 'CREDIT';
  transport?: string;
  cartage: number;
  note?: string;
  items: IDocumentLineItem[];
  slabBreakdown: Array<{
    gstPercent: number;
    taxableValue: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    taxAmount: number;
  }>;
  grossTotal: number;
  itemDiscountTotal: number;
  headerDiscountAmount: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  roundOff: number;
  grandTotal: number;
  paidAmount: number;
  balanceAmount: number;
  amountInWords: string;
  status: 'DRAFT' | 'FINALIZED' | 'CANCELLED';
  createdBy?: Types.ObjectId;
  legacyRef?: string;
  createdAt: Date;
  updatedAt: Date;
}

const PurchaseInvoiceSchema = new Schema<IPurchaseInvoice>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true, index: true },
    purchaseNumber: { type: String, required: true, trim: true },
    supplierInvoiceNo: { type: String, default: '' },
    purchaseDate: { type: Date, required: true, index: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', index: true },
    supplierName: { type: String, required: true },
    supplierGstin: { type: String, default: '', uppercase: true },
    supplierAddress: { type: String, default: '' },
    state: { type: String, default: 'Maharashtra' },
    stateCode: { type: String, default: '27' },
    supplyType: { type: String, enum: ['INTRA_STATE', 'INTER_STATE'], default: 'INTRA_STATE' },
    paymentMode: { type: String, enum: ['CASH', 'CREDIT'], default: 'CREDIT' },
    transport: { type: String, default: '' },
    cartage: { type: Number, default: 0 },
    note: { type: String, default: '' },
    items: [DocumentLineItemSchema],
    slabBreakdown: [TaxSlabSummarySchema],
    grossTotal: { type: Number, default: 0 },
    itemDiscountTotal: { type: Number, default: 0 },
    headerDiscountAmount: { type: Number, default: 0 },
    taxableTotal: { type: Number, default: 0 },
    cgstTotal: { type: Number, default: 0 },
    sgstTotal: { type: Number, default: 0 },
    igstTotal: { type: Number, default: 0 },
    taxTotal: { type: Number, default: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    paidAmount: { type: Number, default: 0 },
    balanceAmount: { type: Number, default: 0 },
    amountInWords: { type: String, default: '' },
    status: { type: String, enum: ['DRAFT', 'FINALIZED', 'CANCELLED'], default: 'FINALIZED' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    legacyRef: { type: String, index: true },
  },
  { timestamps: true },
);

PurchaseInvoiceSchema.index({ companyId: 1, financialYearId: 1, purchaseNumber: 1 }, { unique: true });
PurchaseInvoiceSchema.index({ companyId: 1, financialYearId: 1, status: 1, purchaseDate: -1 });

export const PurchaseInvoice = mongoose.model<IPurchaseInvoice>('PurchaseInvoice', PurchaseInvoiceSchema);

export interface IPurchaseReturn extends Document {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  debitNoteNumber: string;
  returnDate: Date;
  originalPurchaseId?: Types.ObjectId;
  originalPurchaseNumber?: string;
  supplierId?: Types.ObjectId;
  supplierName: string;
  supplierGstin?: string;
  state: string;
  stateCode: string;
  supplyType: 'INTRA_STATE' | 'INTER_STATE';
  reason?: string;
  items: IDocumentLineItem[];
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  roundOff: number;
  grandTotal: number;
  amountInWords: string;
  status: 'FINALIZED' | 'CANCELLED';
  createdBy?: Types.ObjectId;
  legacyRef?: string;
}

const PurchaseReturnSchema = new Schema<IPurchaseReturn>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true, index: true },
    debitNoteNumber: { type: String, required: true, trim: true },
    returnDate: { type: Date, required: true },
    originalPurchaseId: { type: Schema.Types.ObjectId, ref: 'PurchaseInvoice' },
    originalPurchaseNumber: { type: String, default: '' },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', index: true },
    supplierName: { type: String, required: true },
    supplierGstin: { type: String, default: '' },
    state: { type: String, default: 'Maharashtra' },
    stateCode: { type: String, default: '27' },
    supplyType: { type: String, enum: ['INTRA_STATE', 'INTER_STATE'], default: 'INTRA_STATE' },
    reason: { type: String, default: '' },
    items: [DocumentLineItemSchema],
    taxableTotal: { type: Number, default: 0 },
    cgstTotal: { type: Number, default: 0 },
    sgstTotal: { type: Number, default: 0 },
    igstTotal: { type: Number, default: 0 },
    taxTotal: { type: Number, default: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    amountInWords: { type: String, default: '' },
    status: { type: String, enum: ['FINALIZED', 'CANCELLED'], default: 'FINALIZED' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    legacyRef: { type: String, index: true },
  },
  { timestamps: true },
);

PurchaseReturnSchema.index({ companyId: 1, financialYearId: 1, debitNoteNumber: 1 }, { unique: true });

export const PurchaseReturn = mongoose.model<IPurchaseReturn>('PurchaseReturn', PurchaseReturnSchema);
