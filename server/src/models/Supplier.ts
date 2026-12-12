import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ISupplier extends Document {
  companyId: Types.ObjectId;
  code: string;
  name: string;
  addressLine1?: string;
  addressLine2?: string;
  phone?: string;
  whatsappNo?: string;
  email?: string;
  gstin?: string;
  state: string;
  stateCode: string;
  partyGroup?: string;
  openingDebit: number;
  openingCredit: number;
  creditPeriodDays: number;
  creditLimit: number;
  isActive: boolean;
  legacyCode?: string;
  legacyRef?: string;
  createdAt: Date;
  updatedAt: Date;
}

const SupplierSchema = new Schema<ISupplier>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    code: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    addressLine1: { type: String, default: '' },
    addressLine2: { type: String, default: '' },
    phone: { type: String, default: '' },
    whatsappNo: { type: String, default: '' },
    email: { type: String, default: '' },
    gstin: { type: String, default: '', uppercase: true, trim: true },
    state: { type: String, default: 'Maharashtra', trim: true },
    stateCode: { type: String, default: '27', trim: true },
    partyGroup: { type: String, default: 'Supplier' },
    openingDebit: { type: Number, default: 0 },
    openingCredit: { type: Number, default: 0 },
    creditPeriodDays: { type: Number, default: 0 },
    creditLimit: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    legacyCode: { type: String, index: true },
    legacyRef: { type: String, index: true },
  },
  { timestamps: true },
);

SupplierSchema.index({ companyId: 1, code: 1 }, { unique: true });
SupplierSchema.index({ companyId: 1, name: 1 });

export const Supplier = mongoose.model<ISupplier>('Supplier', SupplierSchema);
