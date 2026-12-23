import { Coupon, ICoupon } from '../models/Coupon.js';
import { AppError } from '../utils/errors.js';
import { round2 } from '../utils/gstCalculator.js';

export interface CouponEvaluationResult {
  coupon: ICoupon;
  basePriceInr: number;
  discountAmount: number;
  finalPriceInr: number;
  isFree: boolean;
}

export async function evaluateCouponForPlan(params: {
  code: string;
  planCode: string;
  billingCycle: 'MONTHLY' | 'YEARLY';
  basePriceInr: number;
}): Promise<CouponEvaluationResult> {
  const cleanCode = params.code.trim().toUpperCase();
  if (!cleanCode) {
    throw new AppError('Please enter a coupon code', 400);
  }

  const coupon = await Coupon.findOne({ code: cleanCode });
  if (!coupon) {
    throw new AppError('Invalid coupon code', 404);
  }
  if (!coupon.isActive) {
    throw new AppError('This coupon is inactive or disabled', 400);
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
    throw new AppError('This coupon has expired', 400);
  }
  if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) {
    throw new AppError('This coupon has reached its maximum usage limit', 400);
  }

  const planCode = params.planCode.trim().toUpperCase();
  if (Array.isArray(coupon.applicablePlans) && coupon.applicablePlans.length > 0) {
    const allowedPlans = coupon.applicablePlans.map((p) => String(p).trim().toUpperCase());
    if (!allowedPlans.includes(planCode)) {
      throw new AppError(`Coupon ${coupon.code} is not valid for the ${planCode} plan`, 400);
    }
  }

  if (coupon.applicableCycle && coupon.applicableCycle !== 'ALL' && coupon.applicableCycle !== params.billingCycle) {
    throw new AppError(
      `Coupon ${coupon.code} applies only to ${coupon.applicableCycle.toLowerCase()} billing`,
      400,
    );
  }

  const base = round2(Math.max(0, Number(params.basePriceInr) || 0));
  let discountAmount = 0;
  if (coupon.discountType === 'PERCENT') {
    const pct = Math.min(100, Math.max(0, Number(coupon.discountValue) || 0));
    discountAmount = round2((base * pct) / 100);
  } else {
    discountAmount = round2(Math.min(base, Math.max(0, Number(coupon.discountValue) || 0)));
  }

  const finalPriceInr = round2(Math.max(0, base - discountAmount));
  return {
    coupon,
    basePriceInr: base,
    discountAmount,
    finalPriceInr,
    isFree: finalPriceInr === 0,
  };
}
