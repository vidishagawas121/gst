import mongoose, { Schema, Document, Types } from 'mongoose';

export type CouponDiscountType = 'PERCENT' | 'FLAT';
export type CouponCycleScope = 'ALL' | 'MONTHLY' | 'YEARLY';

export interface ICoupon extends Document {
  code: string;
  description?: string;
  discountType: CouponDiscountType;
  discountValue: number;
  applicablePlans: string[];
  applicableCycle: CouponCycleScope;
  maxUses: number;
  usedCount: number;
  expiresAt?: Date | null;
  isActive: boolean;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CouponSchema = new Schema<ICoupon>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, default: '', trim: true },
    discountType: { type: String, enum: ['PERCENT', 'FLAT'], default: 'PERCENT' },
    discountValue: { type: Number, required: true, min: 0, default: 100 },
    applicablePlans: { type: [String], default: [] },
    applicableCycle: { type: String, enum: ['ALL', 'MONTHLY', 'YEARLY'], default: 'ALL' },
    maxUses: { type: Number, default: 0, min: 0 }, // 0 = unlimited
    usedCount: { type: Number, default: 0, min: 0 },
    expiresAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

export const Coupon = mongoose.model<ICoupon>('Coupon', CouponSchema);
