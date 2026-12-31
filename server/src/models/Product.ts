import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IWarehouseStock {
  warehouseId: Types.ObjectId;
  warehouseName: string;
  quantity: number;
  rack?: string;
  thappi?: string;
}

export interface IProduct extends Document {
  companyId: Types.ObjectId;
  productCode: string;
  barcode?: string;
  name: string;
  brand?: string;
  productType?: string;
  description?: string;
  hsnCode?: string;
  isService: boolean;
  unit: string;
  purchaseRate: number;
  salesRate: number;
  mrp: number;
  discountPercent: number;
  gstPercent: number;
  marginPercent: number;
  sizeA: number;
  sizeB: number;
  sizeC: number;
  sizeUnit?: 'ft' | 'm';
  mm: number;
  dimensionsText?: string;
  batchNo?: string;
  mfgDate?: Date;
  expiryDate?: Date;
  warrantyMonths: number;
  serialNumbers: string[];
  openingQty: number;
  openingBalance: number;
  currentStock: number;
  currentSqMtr: number;
  minStockLevel: number;
  warehouseStocks: IWarehouseStock[];
  isActive: boolean;
  legacyTable?: string;
  legacyAno?: number;
  legacyRef?: string;
  createdAt: Date;
  updatedAt: Date;
}

const WarehouseStockSchema = new Schema<IWarehouseStock>(
  {
    warehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse', required: true },
    warehouseName: { type: String, required: true },
    quantity: { type: Number, default: 0 },
    rack: { type: String, default: '' },
    thappi: { type: String, default: '' },
  },
  { _id: false },
);

const ProductSchema = new Schema<IProduct>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    productCode: { type: String, required: true, trim: true },
    barcode: { type: String, default: '', trim: true, index: true },
    name: { type: String, required: true, trim: true },
    brand: { type: String, default: '', trim: true, index: true },
    productType: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
    hsnCode: { type: String, default: '', trim: true, index: true },
    isService: { type: Boolean, default: false },
    unit: { type: String, default: 'Sq.Mtr.', trim: true },
    purchaseRate: { type: Number, default: 0 },
    salesRate: { type: Number, default: 0 },
    mrp: { type: Number, default: 0 },
    discountPercent: { type: Number, default: 0 },
    gstPercent: { type: Number, default: 18 },
    marginPercent: { type: Number, default: 0 },
    sizeA: { type: Number, default: 0 },
    sizeB: { type: Number, default: 0 },
    sizeC: { type: Number, default: 0 },
    sizeUnit: { type: String, enum: ['ft', 'm'] },
    mm: { type: Number, default: 0 },
    dimensionsText: { type: String, default: '' },
    batchNo: { type: String, default: '', trim: true },
    mfgDate: { type: Date },
    expiryDate: { type: Date, index: true },
    warrantyMonths: { type: Number, default: 0 },
    serialNumbers: { type: [String], default: [] },
    openingQty: { type: Number, default: 0 },
    openingBalance: { type: Number, default: 0 },
    currentStock: { type: Number, default: 0 },
    currentSqMtr: { type: Number, default: 0 },
    minStockLevel: { type: Number, default: 0 },
    warehouseStocks: [WarehouseStockSchema],
    isActive: { type: Boolean, default: true },
    legacyTable: { type: String },
    legacyAno: { type: Number },
    legacyRef: { type: String, index: true },
  },
  { timestamps: true },
);

ProductSchema.index({ companyId: 1, productCode: 1 }, { unique: true });
ProductSchema.index({ companyId: 1, name: 1 });

export const Product = mongoose.model<IProduct>('Product', ProductSchema);
