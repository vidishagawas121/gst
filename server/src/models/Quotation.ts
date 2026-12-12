import mongoose, { Schema, Document, Types } from 'mongoose';
import { DocumentLineItemSchema, IDocumentLineItem } from './DocumentLineItem.js';

export interface IQuotation extends Document {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  quotationNumber: string;
  quotationDate: Date;
  validUntil?: Date;
  customerId?: Types.ObjectId;
  customerName: string;
  customerGstin?: string;
  billingAddress?: string;
  state: string;
  stateCode: string;
  site?: string;
  note?: string;
  items: IDocumentLineItem[];
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  roundOff: number;
  grandTotal: number;
  amountInWords: string;
  status: 'OPEN' | 'ACCEPTED' | 'CONVERTED' | 'EXPIRED' | 'CANCELLED';
  convertedInvoiceId?: Types.ObjectId;
  createdBy?: Types.ObjectId;
  legacyRef?: string;
}

const QuotationSchema = new Schema<IQuotation>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true, index: true },
    quotationNumber: { type: String, required: true, trim: true },
    quotationDate: { type: Date, required: true },
    validUntil: { type: Date },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer' },
    customerName: { type: String, required: true },
    customerGstin: { type: String, default: '' },
    billingAddress: { type: String, default: '' },
    state: { type: String, default: 'Maharashtra' },
    stateCode: { type: String, default: '27' },
    site: { type: String, default: '' },
    note: { type: String, default: '' },
    items: [DocumentLineItemSchema],
    taxableTotal: { type: Number, default: 0 },
    cgstTotal: { type: Number, default: 0 },
    sgstTotal: { type: Number, default: 0 },
    igstTotal: { type: Number, default: 0 },
    taxTotal: { type: Number, default: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    amountInWords: { type: String, default: '' },
    status: { type: String, enum: ['OPEN', 'ACCEPTED', 'CONVERTED', 'EXPIRED', 'CANCELLED'], default: 'OPEN' },
    convertedInvoiceId: { type: Schema.Types.ObjectId, ref: 'SalesInvoice' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    legacyRef: { type: String, index: true },
  },
  { timestamps: true },
);
QuotationSchema.index({ companyId: 1, financialYearId: 1, quotationNumber: 1 }, { unique: true });
export const Quotation = mongoose.model<IQuotation>('Quotation', QuotationSchema);

export interface IEstimate extends Document {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  estimateNumber: string;
  estimateDate: Date;
  customerId?: Types.ObjectId;
  customerName: string;
  billingAddress?: string;
  state: string;
  stateCode: string;
  site?: string;
  note?: string;
  items: IDocumentLineItem[];
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  roundOff: number;
  grandTotal: number;
  amountInWords: string;
  status: 'OPEN' | 'CONVERTED' | 'CANCELLED';
  convertedInvoiceId?: Types.ObjectId;
  createdBy?: Types.ObjectId;
  legacyRef?: string;
}

const EstimateSchema = new Schema<IEstimate>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true, index: true },
    estimateNumber: { type: String, required: true, trim: true },
    estimateDate: { type: Date, required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer' },
    customerName: { type: String, required: true },
    billingAddress: { type: String, default: '' },
    state: { type: String, default: 'Maharashtra' },
    stateCode: { type: String, default: '27' },
    site: { type: String, default: '' },
    note: { type: String, default: '' },
    items: [DocumentLineItemSchema],
    taxableTotal: { type: Number, default: 0 },
    cgstTotal: { type: Number, default: 0 },
    sgstTotal: { type: Number, default: 0 },
    igstTotal: { type: Number, default: 0 },
    taxTotal: { type: Number, default: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    amountInWords: { type: String, default: '' },
    status: { type: String, enum: ['OPEN', 'CONVERTED', 'CANCELLED'], default: 'OPEN' },
    convertedInvoiceId: { type: Schema.Types.ObjectId, ref: 'SalesInvoice' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    legacyRef: { type: String, index: true },
  },
  { timestamps: true },
);
EstimateSchema.index({ companyId: 1, financialYearId: 1, estimateNumber: 1 }, { unique: true });
export const Estimate = mongoose.model<IEstimate>('Estimate', EstimateSchema);

export interface IDeliveryChallan extends Document {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  challanNumber: string;
  challanDate: Date;
  customerId?: Types.ObjectId;
  customerName: string;
  customerGstin?: string;
  deliveryAddress?: string;
  deliveryAt?: string;
  vehicleNo?: string;
  transport?: string;
  site?: string;
  state: string;
  stateCode: string;
  note?: string;
  items: IDocumentLineItem[];
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  roundOff: number;
  grandTotal: number;
  stockDeducted: boolean;
  status: 'PENDING' | 'DISPATCHED' | 'DELIVERED' | 'CONVERTED' | 'CANCELLED';
  convertedInvoiceId?: Types.ObjectId;
  createdBy?: Types.ObjectId;
  legacyRef?: string;
}

const DeliveryChallanSchema = new Schema<IDeliveryChallan>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true, index: true },
    challanNumber: { type: String, required: true, trim: true },
    challanDate: { type: Date, required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer' },
    customerName: { type: String, required: true },
    customerGstin: { type: String, default: '' },
    deliveryAddress: { type: String, default: '' },
    deliveryAt: { type: String, default: '' },
    vehicleNo: { type: String, default: '' },
    transport: { type: String, default: '' },
    site: { type: String, default: '' },
    state: { type: String, default: 'Maharashtra' },
    stateCode: { type: String, default: '27' },
    note: { type: String, default: '' },
    items: [DocumentLineItemSchema],
    taxableTotal: { type: Number, default: 0 },
    cgstTotal: { type: Number, default: 0 },
    sgstTotal: { type: Number, default: 0 },
    igstTotal: { type: Number, default: 0 },
    taxTotal: { type: Number, default: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    stockDeducted: { type: Boolean, default: false },
    status: { type: String, enum: ['PENDING', 'DISPATCHED', 'DELIVERED', 'CONVERTED', 'CANCELLED'], default: 'DISPATCHED' },
    convertedInvoiceId: { type: Schema.Types.ObjectId, ref: 'SalesInvoice' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    legacyRef: { type: String, index: true },
  },
  { timestamps: true },
);
DeliveryChallanSchema.index({ companyId: 1, financialYearId: 1, challanNumber: 1 }, { unique: true });
export const DeliveryChallan = mongoose.model<IDeliveryChallan>('DeliveryChallan', DeliveryChallanSchema);
