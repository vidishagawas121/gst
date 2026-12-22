import mongoose, { Schema, Document, Types } from 'mongoose';
import { DocumentLineItemSchema, IDocumentLineItem, TaxSlabSummarySchema } from './DocumentLineItem.js';

export interface ISalesInvoice extends Document {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  invoiceNumber: string;
  invoiceSeq: number;
  invoiceDate: Date;
  customerId?: Types.ObjectId;
  customerCode?: string;
  customerName: string;
  customerGstin?: string;
  billingAddress?: string;
  state: string;
  stateCode: string;
  supplyType: 'INTRA_STATE' | 'INTER_STATE';
  billType: 'GST' | 'NON_GST';
  showGstInPrint: boolean;
  printConfig?: {
    showGst?: boolean;
    showHsn?: boolean;
    showSize?: boolean;
    showConsignee?: boolean;
    showBank?: boolean;
    showCompany?: boolean;
    showQr?: boolean;
    templateStyle?:
      | 'CLASSIC'
      | 'MODERN'
      | 'MINIMAL'
      | 'BOLD'
      | 'COMPACT'
      | 'ELEGANT'
      | 'FREIGHT_GRID'
      | 'DUAL_RIBBON'
      | 'TRADITIONAL_SLIP'
      | 'ANGULAR_PRO';
    themeColor?: 'NAVY' | 'TEAL' | 'INDIGO' | 'BURGUNDY' | 'AMBER' | 'CHARCOAL' | 'LEAF_GREEN' | 'SAFFRON_DUAL';
    customCompanyName?: string | null;
    customCompanyAddress?: string | null;
    customLogo?: string | null;
  };
  paymentMode: 'CASH' | 'CREDIT' | 'UPI' | 'CARD' | 'BANK' | 'CHEQUE' | 'SPLIT';
  paymentReference?: string;
  paymentSplits?: Array<{
    mode: 'CASH' | 'UPI' | 'CARD' | 'BANK' | 'CHEQUE';
    amount: number;
    referenceNo?: string;
    bankName?: string;
    chequeNo?: string;
  }>;
  salesman?: string;
  site?: string;
  deliveryAddress?: string;
  deliveryAt?: string;
  vehicleNo?: string;
  transport?: string;
  cartage: number;
  dcNo?: string;
  dcDate?: Date;
  consigneeName?: string;
  consigneeAddress?: string;
  consigneeState?: string;
  consigneeGstin?: string;
  consigneePlace?: string;
  insurancePolicy?: string;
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
  headerDiscountPercent: number;
  headerDiscountAmount: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  roundOff: number;
  grandTotal: number;
  advance: number;
  paidAmount: number;
  balanceAmount: number;
  estimatedProfit: number;
  amountInWords: string;
  status: 'DRAFT' | 'FINALIZED' | 'CANCELLED';
  cancellationReason?: string;
  cancelledAt?: Date;
  cancelledBy?: Types.ObjectId;
  sourceDocType?: 'QUOTATION' | 'ESTIMATE' | 'CHALLAN';
  sourceDocId?: Types.ObjectId;
  isRecurring?: boolean;
  recurrenceInterval?: 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
  nextBillingDate?: Date;
  createdBy?: Types.ObjectId;
  legacyOrderNo?: number;
  legacyRef?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SalesInvoiceSchema = new Schema<ISalesInvoice>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true, index: true },
    invoiceNumber: { type: String, required: true, trim: true },
    invoiceSeq: { type: Number, default: 0 },
    invoiceDate: { type: Date, required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', index: true },
    customerCode: { type: String, default: '' },
    customerName: { type: String, required: true, trim: true },
    customerGstin: { type: String, default: '', uppercase: true, trim: true },
    billingAddress: { type: String, default: '' },
    state: { type: String, default: 'Maharashtra' },
    stateCode: { type: String, default: '27' },
    supplyType: { type: String, enum: ['INTRA_STATE', 'INTER_STATE'], default: 'INTRA_STATE' },
    billType: { type: String, enum: ['GST', 'NON_GST'], default: 'GST', index: true },
    showGstInPrint: { type: Boolean, default: true },
    printConfig: {
      showGst: { type: Boolean },
      showHsn: { type: Boolean },
      showSize: { type: Boolean },
      showConsignee: { type: Boolean },
      showBank: { type: Boolean },
      showCompany: { type: Boolean },
      showQr: { type: Boolean },
      templateStyle: {
        type: String,
        enum: [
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
        ],
        default: 'CLASSIC',
      },
      themeColor: {
        type: String,
        enum: ['NAVY', 'TEAL', 'INDIGO', 'BURGUNDY', 'AMBER', 'CHARCOAL', 'LEAF_GREEN', 'SAFFRON_DUAL'],
        default: 'NAVY',
      },
      customCompanyName: { type: String, default: null },
      customCompanyAddress: { type: String, default: null },
      customLogo: { type: String, default: null },
    },
    paymentMode: {
      type: String,
      enum: ['CASH', 'CREDIT', 'UPI', 'CARD', 'BANK', 'CHEQUE', 'SPLIT'],
      default: 'CREDIT',
    },
    paymentReference: { type: String, default: '' },
    paymentSplits: [
      {
        _id: false,
        mode: { type: String, enum: ['CASH', 'UPI', 'CARD', 'BANK', 'CHEQUE'], required: true },
        amount: { type: Number, required: true },
        referenceNo: { type: String, default: '' },
        bankName: { type: String, default: '' },
        chequeNo: { type: String, default: '' },
      },
    ],
    salesman: { type: String, default: '' },
    site: { type: String, default: '' },
    deliveryAddress: { type: String, default: '' },
    deliveryAt: { type: String, default: '' },
    vehicleNo: { type: String, default: '' },
    transport: { type: String, default: '' },
    cartage: { type: Number, default: 0 },
    dcNo: { type: String, default: '' },
    dcDate: { type: Date },
    consigneeName: { type: String, default: '' },
    consigneeAddress: { type: String, default: '' },
    consigneeState: { type: String, default: '' },
    consigneeGstin: { type: String, default: '' },
    consigneePlace: { type: String, default: '' },
    insurancePolicy: { type: String, default: '' },
    note: { type: String, default: '' },
    items: [DocumentLineItemSchema],
    slabBreakdown: [TaxSlabSummarySchema],
    grossTotal: { type: Number, default: 0 },
    itemDiscountTotal: { type: Number, default: 0 },
    headerDiscountPercent: { type: Number, default: 0 },
    headerDiscountAmount: { type: Number, default: 0 },
    taxableTotal: { type: Number, default: 0 },
    cgstTotal: { type: Number, default: 0 },
    sgstTotal: { type: Number, default: 0 },
    igstTotal: { type: Number, default: 0 },
    taxTotal: { type: Number, default: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    advance: { type: Number, default: 0 },
    paidAmount: { type: Number, default: 0 },
    balanceAmount: { type: Number, default: 0 },
    estimatedProfit: { type: Number, default: 0 },
    amountInWords: { type: String, default: '' },
    status: { type: String, enum: ['DRAFT', 'FINALIZED', 'CANCELLED'], default: 'FINALIZED', index: true },
    cancellationReason: { type: String },
    cancelledAt: { type: Date },
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    sourceDocType: { type: String, enum: ['QUOTATION', 'ESTIMATE', 'CHALLAN'] },
    sourceDocId: { type: Schema.Types.ObjectId },
    isRecurring: { type: Boolean, default: false },
    recurrenceInterval: { type: String, enum: ['MONTHLY', 'QUARTERLY', 'YEARLY'] },
    nextBillingDate: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    legacyOrderNo: { type: Number, index: true },
    legacyRef: { type: String, index: true },
  },
  { timestamps: true },
);

SalesInvoiceSchema.index({ companyId: 1, financialYearId: 1, invoiceNumber: 1 }, { unique: true });
SalesInvoiceSchema.index({ companyId: 1, financialYearId: 1, status: 1, createdAt: -1, invoiceDate: -1 });

export const SalesInvoice = mongoose.model<ISalesInvoice>('SalesInvoice', SalesInvoiceSchema);
