import mongoose, { Schema, Document, Types } from 'mongoose';

export type StockTxType =
  | 'OPENING'
  | 'PURCHASE'
  | 'SALE'
  | 'SALE_CANCEL'
  | 'SALES_RETURN'
  | 'PURCHASE_RETURN'
  | 'CHALLAN_OUT'
  | 'ADJUSTMENT_IN'
  | 'ADJUSTMENT_OUT'
  | 'TRANSFER_IN'
  | 'TRANSFER_OUT';

export interface IStockMovement extends Document {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  productId: Types.ObjectId;
  warehouseId?: Types.ObjectId;
  warehouseName?: string;
  transactionType: StockTxType;
  referenceType: string;
  referenceId?: Types.ObjectId;
  referenceNo: string;
  quantityIn: number;
  quantityOut: number;
  sqMtrIn: number;
  sqMtrOut: number;
  previousStock: number;
  updatedStock: number;
  remarks?: string;
  date: Date;
  createdBy?: Types.ObjectId;
  createdAt: Date;
}

const StockMovementSchema = new Schema<IStockMovement>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    warehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse' },
    warehouseName: { type: String, default: 'Showroom' },
    transactionType: { type: String, required: true },
    referenceType: { type: String, required: true },
    referenceId: { type: Schema.Types.ObjectId },
    referenceNo: { type: String, required: true },
    quantityIn: { type: Number, default: 0 },
    quantityOut: { type: Number, default: 0 },
    sqMtrIn: { type: Number, default: 0 },
    sqMtrOut: { type: Number, default: 0 },
    previousStock: { type: Number, default: 0 },
    updatedStock: { type: Number, default: 0 },
    remarks: { type: String, default: '' },
    date: { type: Date, default: Date.now, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

export const StockMovement = mongoose.model<IStockMovement>('StockMovement', StockMovementSchema);

export interface IInvoiceCounter extends Document {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  docType:
    | 'SALES_INVOICE'
    | 'SALES_RETURN'
    | 'PURCHASE_INVOICE'
    | 'PURCHASE_RETURN'
    | 'QUOTATION'
    | 'ESTIMATE'
    | 'CHALLAN'
    | 'PAYMENT'
    | 'RECEIPT'
    | 'VOUCHER'
    | 'JOURNAL';
  prefix: string;
  seq: number;
}

const InvoiceCounterSchema = new Schema<IInvoiceCounter>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true },
    docType: { type: String, required: true },
    prefix: { type: String, default: '' },
    seq: { type: Number, default: 0 },
  },
  { timestamps: true },
);

InvoiceCounterSchema.index({ companyId: 1, financialYearId: 1, docType: 1 }, { unique: true });

export const InvoiceCounter = mongoose.model<IInvoiceCounter>('InvoiceCounter', InvoiceCounterSchema);
