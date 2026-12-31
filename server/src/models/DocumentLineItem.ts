import { Schema, Types } from 'mongoose';

export interface IDocumentLineItem {
  productId?: Types.ObjectId;
  productCode?: string;
  barcode?: string;
  productName: string;
  hsnCode?: string;
  isService?: boolean;
  unit?: string;
  mrp?: number;
  batchNo?: string;
  expiryDate?: Date;
  serialNumbers?: string[];
  warrantyMonths?: number;
  sizeA: number;
  sizeB: number;
  sizeC: number;
  sizeUnit?: 'ft' | 'm';
  quantity: number;
  freeQuantity: number;
  sqFt?: number;
  sqMtr: number;
  billableQty: number;
  useSqMtr?: boolean;
  rate: number;
  purchaseRate?: number;
  discountPercent: number;
  discountAmount: number;
  additionalDiscountPercent: number;
  additionalDiscountAmount: number;
  grossAmount: number;
  taxableValue: number;
  gstPercent: number;
  cgstPercent: number;
  sgstPercent: number;
  igstPercent: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  taxAmount: number;
  totalAmount: number;
  lineProfit: number;
  warehouseId?: Types.ObjectId;
}

export const DocumentLineItemSchema = new Schema<IDocumentLineItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product' },
    productCode: { type: String, default: '' },
    barcode: { type: String, default: '' },
    productName: { type: String, required: true },
    hsnCode: { type: String, default: '' },
    isService: { type: Boolean, default: false },
    unit: { type: String, default: 'Sq.Mtr.' },
    mrp: { type: Number, default: 0 },
    batchNo: { type: String, default: '' },
    expiryDate: { type: Date },
    serialNumbers: { type: [String], default: [] },
    warrantyMonths: { type: Number, default: 0 },
    sizeA: { type: Number, default: 0 },
    sizeB: { type: Number, default: 0 },
    sizeC: { type: Number, default: 0 },
    sizeUnit: { type: String, enum: ['ft', 'm'] },
    quantity: { type: Number, required: true },
    freeQuantity: { type: Number, default: 0 },
    sqFt: { type: Number, default: 0 },
    sqMtr: { type: Number, default: 0 },
    billableQty: { type: Number, default: 0 },
    useSqMtr: { type: Boolean },
    rate: { type: Number, required: true },
    purchaseRate: { type: Number, default: 0 },
    discountPercent: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    additionalDiscountPercent: { type: Number, default: 0 },
    additionalDiscountAmount: { type: Number, default: 0 },
    grossAmount: { type: Number, default: 0 },
    taxableValue: { type: Number, default: 0 },
    gstPercent: { type: Number, default: 18 },
    cgstPercent: { type: Number, default: 9 },
    sgstPercent: { type: Number, default: 9 },
    igstPercent: { type: Number, default: 0 },
    cgstAmount: { type: Number, default: 0 },
    sgstAmount: { type: Number, default: 0 },
    igstAmount: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    lineProfit: { type: Number, default: 0 },
    warehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse' },
  },
  { _id: false },
);

export const TaxSlabSummarySchema = new Schema(
  {
    gstPercent: { type: Number, required: true },
    taxableValue: { type: Number, default: 0 },
    cgstAmount: { type: Number, default: 0 },
    sgstAmount: { type: Number, default: 0 },
    igstAmount: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
  },
  { _id: false },
);
