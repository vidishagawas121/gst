import mongoose, { Schema, Document, Types } from 'mongoose';
import { DocumentLineItemSchema, IDocumentLineItem, TaxSlabSummarySchema } from './DocumentLineItem.js';

export interface ISalesReturn extends Document {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  creditNoteNumber: string;
  returnDate: Date;
  originalInvoiceId?: Types.ObjectId;
  originalInvoiceNumber?: string;
  customerId?: Types.ObjectId;
  customerName: string;
  customerGstin?: string;
  state: string;
  stateCode: string;
  supplyType: 'INTRA_STATE' | 'INTER_STATE';
  reason?: string;
  items: IDocumentLineItem[];
  slabBreakdown: Array<{
    gstPercent: number;
    taxableValue: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    taxAmount: number;
  }>;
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

const SalesReturnSchema = new Schema<ISalesReturn>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true, index: true },
    creditNoteNumber: { type: String, required: true, trim: true },
    returnDate: { type: Date, required: true, index: true },
    originalInvoiceId: { type: Schema.Types.ObjectId, ref: 'SalesInvoice' },
    originalInvoiceNumber: { type: String, default: '' },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', index: true },
    customerName: { type: String, required: true },
    customerGstin: { type: String, default: '' },
    state: { type: String, default: 'Maharashtra' },
    stateCode: { type: String, default: '27' },
    supplyType: { type: String, enum: ['INTRA_STATE', 'INTER_STATE'], default: 'INTRA_STATE' },
    reason: { type: String, default: '' },
    items: [DocumentLineItemSchema],
    slabBreakdown: [TaxSlabSummarySchema],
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

SalesReturnSchema.index({ companyId: 1, financialYearId: 1, creditNoteNumber: 1 }, { unique: true });

export const SalesReturn = mongoose.model<ISalesReturn>('SalesReturn', SalesReturnSchema);
