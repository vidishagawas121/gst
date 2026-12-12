import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IFinancialYear extends Document {
  companyId: Types.ObjectId;
  label: string;
  startDate: Date;
  endDate: Date;
  isCurrent: boolean;
  isClosed: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const FinancialYearSchema = new Schema<IFinancialYear>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    label: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    isCurrent: { type: Boolean, default: false },
    isClosed: { type: Boolean, default: false },
  },
  { timestamps: true },
);

FinancialYearSchema.index({ companyId: 1, label: 1 }, { unique: true });

export const FinancialYear = mongoose.model<IFinancialYear>('FinancialYear', FinancialYearSchema);
