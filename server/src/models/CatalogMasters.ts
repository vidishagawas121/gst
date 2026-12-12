import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IBrand extends Document {
  companyId: Types.ObjectId;
  name: string;
  isActive: boolean;
}

const BrandSchema = new Schema<IBrand>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
BrandSchema.index({ companyId: 1, name: 1 }, { unique: true });
export const Brand = mongoose.model<IBrand>('Brand', BrandSchema);

export interface IProductType extends Document {
  companyId: Types.ObjectId;
  name: string;
  defaultUnit?: string;
  legacyAno?: number;
  isActive: boolean;
}

const ProductTypeSchema = new Schema<IProductType>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true },
    defaultUnit: { type: String, default: 'Sq.Mtr.', trim: true },
    legacyAno: { type: Number },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
ProductTypeSchema.index({ companyId: 1, name: 1 }, { unique: true });
export const ProductType = mongoose.model<IProductType>('ProductType', ProductTypeSchema);

export interface ISize extends Document {
  companyId: Types.ObjectId;
  label: string;
  sizeA: number;
  sizeB: number;
  sizeC: number;
  mm?: number;
  productType?: string;
}

const SizeSchema = new Schema<ISize>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    label: { type: String, required: true, trim: true },
    sizeA: { type: Number, default: 0 },
    sizeB: { type: Number, default: 0 },
    sizeC: { type: Number, default: 0 },
    mm: { type: Number, default: 0 },
    productType: { type: String, default: '' },
  },
  { timestamps: true },
);
SizeSchema.index({ companyId: 1, label: 1 }, { unique: true });
export const Size = mongoose.model<ISize>('Size', SizeSchema);

export interface IWarehouse extends Document {
  companyId: Types.ObjectId;
  code: string;
  name: string;
  type: 'SHOWROOM' | 'GODOWN' | 'RACK' | 'THAPPI';
  address?: string;
  isDefault: boolean;
  isActive: boolean;
}

const WarehouseSchema = new Schema<IWarehouse>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ['SHOWROOM', 'GODOWN', 'RACK', 'THAPPI'], default: 'GODOWN' },
    address: { type: String, default: '' },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
WarehouseSchema.index({ companyId: 1, code: 1 }, { unique: true });
export const Warehouse = mongoose.model<IWarehouse>('Warehouse', WarehouseSchema);
