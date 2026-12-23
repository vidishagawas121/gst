import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { z } from 'zod';
import { Company } from '../models/Company.js';
import { FinancialYear } from '../models/FinancialYear.js';
import { Warehouse } from '../models/CatalogMasters.js';
import { Setting } from '../models/SystemModels.js';
import { User } from '../models/User.js';
import { SubscriptionPlan } from '../models/SubscriptionPlan.js';
import { Coupon } from '../models/Coupon.js';
import { seedStarterCatalogForCompany } from '../services/starterCatalogService.js';
import { ensurePlatformDefaults } from '../services/platformService.js';
import { evaluateCouponForPlan } from '../services/couponService.js';
import { assertCanCreateCompany, getCompanyPlanUsage } from '../services/planLimitsService.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { logAudit } from '../services/auditService.js';
import { env } from '../config/env.js';
import { INDUSTRY_PROFILES } from '../config/industryProfiles.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { round2 } from '../utils/gstCalculator.js';

const router = Router();
router.use(authenticate);

fs.mkdirSync(env.uploadsDir, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, env.uploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      cb(null, `logo-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/image\/(png|jpeg|jpg|webp)/.test(file.mimetype)) cb(null, true);
    else cb(new AppError('Only PNG/JPG/WEBP images are allowed', 400));
  },
});

const companySchema = z.object({
  name: z.string().min(2),
  businessType: z
    .enum(['PLYWOOD_TIMBER', 'STATIONERY', 'RETAIL_POS', 'PHARMA_FMCG', 'ELECTRONICS', 'SERVICES'])
    .optional()
    .default('PLYWOOD_TIMBER'),
  featureOverrides: z.record(z.boolean()).optional(),
  addressLine1: z.string().optional().default(''),
  addressLine2: z.string().optional().default(''),
  state: z.string().optional().default('Maharashtra'),
  stateCode: z.string().optional().default('27'),
  gstin: z.string().optional().default(''),
  bankDetails: z.string().optional().default(''),
  phone: z.string().optional().default(''),
  email: z.string().optional().default(''),
  signatoryLabel: z.string().optional().default(''),
  logoUrl: z.string().max(1_000_000).optional(),
  upiId: z.string().trim().optional().default(''),
  upiName: z.string().trim().optional().default(''),
  invoicePrefix: z.string().optional().default('INV'),
  isActive: z.boolean().optional().default(true),
});

function assertCompanyAccess(req: any, targetCompanyId: string) {
  if (req.user?.roleName === 'Super Admin') return;
  if (!req.user?.companyIds?.includes(String(targetCompanyId))) {
    throw new AppError('Access denied to this company', 403);
  }
}

router.get('/profiles', (_req, res) => {
  res.json({ success: true, data: Object.values(INDUSTRY_PROFILES) });
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const isSuperAdmin = req.user?.roleName === 'Super Admin';
    const filter = isSuperAdmin ? {} : { _id: { $in: req.user?.companyIds || [] } };
    const companies = await Company.find(filter).sort({ name: 1 }).lean();
    res.json({ success: true, data: companies });
  }),
);

router.post(
  '/',
  requirePermission('settings', 'create'),
  asyncHandler(async (req, res) => {
    const body = companySchema.parse(req.body);
    if (req.user?.roleName !== 'Super Admin') {
      await assertCanCreateCompany(
        req.companyId || req.user?.defaultCompanyId || req.user?.companyIds?.[0],
        req.user?.companyIds?.length || 0,
      );
    }
    const company = await Company.create(body);
    if (req.user?.roleName !== 'Super Admin' && req.user?.userId) {
      await User.findByIdAndUpdate(req.user.userId, { $addToSet: { companyIds: company._id } });
    }
    await Warehouse.create({
      companyId: company._id,
      code: 'SHOWROOM',
      name: 'Showroom',
      type: 'SHOWROOM',
      isDefault: true,
    });
    await Setting.create({ companyId: company._id });
    const nowYear = new Date().getMonth() >= 3 ? new Date().getFullYear() : new Date().getFullYear() - 1;
    await FinancialYear.create({
      companyId: company._id,
      label: `${nowYear}-${String(nowYear + 1).slice(2)}`,
      startDate: new Date(`${nowYear}-04-01`),
      endDate: new Date(`${nowYear + 1}-03-31`),
      isCurrent: true,
    });
    await seedStarterCatalogForCompany(company._id, body.businessType);
    await logAudit({ req, action: 'CREATE', module: 'companies', recordId: String(company._id) });
    res.status(201).json({ success: true, data: company });
  }),
);

router.put(
  '/:id',
  requirePermission('settings', 'edit'),
  asyncHandler(async (req, res) => {
    assertCompanyAccess(req, String(req.params.id));
    const body = companySchema.partial().parse(req.body);
    const updated = await Company.findByIdAndUpdate(req.params.id, body, { new: true });
    if (!updated) throw new AppError('Company not found', 404);
    await logAudit({ req, action: 'UPDATE', module: 'companies', recordId: String(updated._id) });
    res.json({ success: true, data: updated });
  }),
);

router.post(
  '/:id/logo',
  requirePermission('settings', 'edit'),
  upload.single('logo'),
  asyncHandler(async (req, res) => {
    assertCompanyAccess(req, String(req.params.id));
    if (!req.file) throw new AppError('Logo file is required', 400);
    const logoUrl = `/uploads/${req.file.filename}`;
    const updated = await Company.findByIdAndUpdate(req.params.id, { logoUrl }, { new: true });
    if (!updated) throw new AppError('Company not found', 404);
    res.json({ success: true, data: updated });
  }),
);

// Financial Years
router.get(
  '/:companyId/financial-years',
  asyncHandler(async (req, res) => {
    assertCompanyAccess(req, String(req.params.companyId));
    const list = await FinancialYear.find({ companyId: req.params.companyId }).sort({ startDate: -1 }).lean();
    res.json({ success: true, data: list });
  }),
);

router.post(
  '/:companyId/financial-years',
  requirePermission('settings', 'create'),
  asyncHandler(async (req, res) => {
    assertCompanyAccess(req, String(req.params.companyId));
    const schema = z.object({
      label: z.string().min(4),
      startDate: z.string(),
      endDate: z.string(),
      isCurrent: z.boolean().optional(),
    });
    const body = schema.parse(req.body);
    if (body.isCurrent) {
      await FinancialYear.updateMany({ companyId: req.params.companyId }, { isCurrent: false });
    }
    const fy = await FinancialYear.create({
      companyId: req.params.companyId,
      label: body.label,
      startDate: new Date(body.startDate),
      endDate: new Date(body.endDate),
      isCurrent: Boolean(body.isCurrent),
    });
    res.status(201).json({ success: true, data: fy });
  }),
);

// Settings
router.get(
  '/settings/active',
  asyncHandler(async (req, res) => {
    const companyId = req.companyId;
    if (!companyId) throw new AppError('No active company selected', 400);
    const setting = await Setting.findOneAndUpdate(
      { companyId },
      { $setOnInsert: { companyId } },
      { upsert: true, new: true },
    ).lean();
    res.json({ success: true, data: setting });
  }),
);

router.put(
  '/settings/active',
  requirePermission('settings', 'edit'),
  asyncHandler(async (req, res) => {
    const companyId = req.companyId;
    if (!companyId) throw new AppError('No active company selected', 400);
    const updated = await Setting.findOneAndUpdate(
      { companyId },
      { $set: req.body },
      { upsert: true, new: true },
    );
    await logAudit({ req, action: 'UPDATE', module: 'settings', recordId: String(updated._id) });
    res.json({ success: true, data: updated });
  }),
);

router.delete(
  '/active/non-gst-header',
  asyncHandler(async (req, res) => {
    const companyId = req.companyId;
    if (!companyId) throw new AppError('No active company selected', 400);
    const name = String(req.query.name || '').trim();
    const companyDoc = await Company.findById(companyId).select('nonGstHeader').lean();
    const current = companyDoc?.nonGstHeader || {};
    const existingSaved = Array.isArray(current.savedHeaders) ? current.savedHeaders : [];

    const nextSaved = name
      ? existingSaved.filter((item) => (item.name || '').trim().toLowerCase() !== name.toLowerCase())
      : [];
    const activeWasRemoved = !name || (current.companyName || '').trim().toLowerCase() === name.toLowerCase();
    const nextPrimary = activeWasRemoved ? nextSaved[0] : undefined;

    const nextNonGstHeader = {
      companyName: activeWasRemoved ? nextPrimary?.name || '' : current.companyName || '',
      companyAddress: activeWasRemoved ? nextPrimary?.address || '' : current.companyAddress || '',
      logoUrl: activeWasRemoved ? nextPrimary?.logoUrl || '' : current.logoUrl || '',
      savedHeaders: nextSaved,
    };

    await Company.findByIdAndUpdate(companyId, { $set: { nonGstHeader: nextNonGstHeader } });
    res.json({ success: true, nonGstHeader: nextNonGstHeader });
  }),
);

router.put(
  '/active/upi',
  requirePermission('settings', 'edit'),
  asyncHandler(async (req, res) => {
    const companyId = req.companyId;
    if (!companyId) throw new AppError('No active company selected', 400);
    const body = z
      .object({
        upiId: z.string().trim().max(120).optional().default(''),
        upiName: z.string().trim().max(120).optional().default(''),
      })
      .parse(req.body);
    const cleanedUpiId = body.upiId.replace(/\s+/g, '').trim();
    if (cleanedUpiId && !/^[\w.\-_]{2,}@[a-zA-Z0-9.\-]{2,}$/.test(cleanedUpiId)) {
      throw new AppError('Invalid UPI ID format. Example: yourname@okaxis or 9876543210@ybl', 400);
    }
    const updated = await Company.findByIdAndUpdate(
      companyId,
      { $set: { upiId: cleanedUpiId, upiName: body.upiName } },
      { new: true },
    ).lean();
    if (!updated) throw new AppError('Company not found', 404);
    await logAudit({ req, action: 'UPDATE', module: 'companies', recordId: String(updated._id) });
    res.json({ success: true, data: updated });
  }),
);

// Tenant Self-Service Subscription & Coupon Upgrade
router.get(
  '/active/subscription',
  asyncHandler(async (req, res) => {
    await ensurePlatformDefaults();
    const companyId = req.companyId || req.user?.defaultCompanyId || req.user?.companyIds?.[0];
    if (!companyId) throw new AppError('No active company selected', 400);
    assertCompanyAccess(req, String(companyId));

    const [company, plans, usage] = await Promise.all([
      Company.findById(companyId).select('name subscription isActive').lean(),
      SubscriptionPlan.find({ isActive: true }).sort({ sortOrder: 1 }).lean(),
      getCompanyPlanUsage(companyId),
    ]);
    if (!company) throw new AppError('Company not found', 404);
    res.json({ success: true, data: { company, plans, usage } });
  }),
);

router.post(
  '/active/subscription/validate-coupon',
  asyncHandler(async (req, res) => {
    await ensurePlatformDefaults();
    const companyId = req.companyId || req.user?.defaultCompanyId || req.user?.companyIds?.[0];
    if (!companyId) throw new AppError('No active company selected', 400);
    assertCompanyAccess(req, String(companyId));

    const schema = z.object({
      code: z.string().trim().min(1, 'Please enter a coupon code'),
      planCode: z.string().trim().min(1).toUpperCase(),
      billingCycle: z.enum(['MONTHLY', 'YEARLY']),
    });
    const body = schema.parse(req.body);
    const plan = await SubscriptionPlan.findOne({ code: body.planCode, isActive: true }).lean();
    if (!plan) throw new AppError('Selected subscription plan not found or inactive', 404);

    const basePriceInr = body.billingCycle === 'YEARLY' ? plan.yearlyPriceInr : plan.monthlyPriceInr;
    const evalRes = await evaluateCouponForPlan({
      code: body.code,
      planCode: plan.code,
      billingCycle: body.billingCycle,
      basePriceInr,
    });

    res.json({
      success: true,
      data: {
        code: evalRes.coupon.code,
        description: evalRes.coupon.description || '',
        discountType: evalRes.coupon.discountType,
        discountValue: evalRes.coupon.discountValue,
        basePriceInr: evalRes.basePriceInr,
        discountAmount: evalRes.discountAmount,
        finalPriceInr: evalRes.finalPriceInr,
        isFree: evalRes.isFree,
      },
    });
  }),
);

router.post(
  '/active/subscription/upgrade',
  requirePermission('settings', 'edit'),
  asyncHandler(async (req, res) => {
    await ensurePlatformDefaults();
    const companyId = req.companyId || req.user?.defaultCompanyId || req.user?.companyIds?.[0];
    if (!companyId) throw new AppError('No active company selected', 400);
    assertCompanyAccess(req, String(companyId));

    const schema = z.object({
      planCode: z.string().trim().min(1).toUpperCase(),
      billingCycle: z.enum(['MONTHLY', 'YEARLY']),
      couponCode: z.string().trim().optional().default(''),
      paymentMode: z.enum(['UPI', 'CARD', 'BANK', 'CASH', 'COUPON']).optional().default('UPI'),
      referenceNo: z.string().trim().optional().default(''),
    });
    const body = schema.parse(req.body);

    const [company, plan] = await Promise.all([
      Company.findById(companyId),
      SubscriptionPlan.findOne({ code: body.planCode, isActive: true }).lean(),
    ]);
    if (!company) throw new AppError('Company not found', 404);
    if (!plan) throw new AppError('Selected subscription plan not found or inactive', 404);
    if (plan.code === 'TRIAL') {
      throw new AppError('Please choose a paid subscription plan to upgrade', 400);
    }

    const basePriceInr = round2(body.billingCycle === 'YEARLY' ? plan.yearlyPriceInr : plan.monthlyPriceInr);
    let finalPriceInr = basePriceInr;
    let discountAmount = 0;
    let redeemedCouponCode = '';

    if (body.couponCode.trim()) {
      const evalRes = await evaluateCouponForPlan({
        code: body.couponCode,
        planCode: plan.code,
        billingCycle: body.billingCycle,
        basePriceInr,
      });
      const usageFilter: Record<string, any> = {
        _id: evalRes.coupon._id,
        isActive: true,
      };
      if (evalRes.coupon.maxUses > 0) {
        usageFilter.usedCount = { $lt: evalRes.coupon.maxUses };
      }
      const incremented = await Coupon.findOneAndUpdate(usageFilter, { $inc: { usedCount: 1 } }, { new: true });
      if (!incremented) {
        throw new AppError('This coupon has reached its maximum usage limit', 409);
      }
      finalPriceInr = evalRes.finalPriceInr;
      discountAmount = evalRes.discountAmount;
      redeemedCouponCode = incremented.code;
    }

    const now = new Date();
    const expiresAt = new Date(now);
    if (body.billingCycle === 'YEARLY') {
      expiresAt.setFullYear(expiresAt.getFullYear() + 1);
    } else {
      expiresAt.setMonth(expiresAt.getMonth() + 1);
    }

    const existingHistory = company.subscription?.paymentHistory || [];
    const paymentEntry = {
      paidAt: now,
      amountInr: finalPriceInr,
      billingCycle: body.billingCycle,
      planCode: plan.code,
      planName: plan.name,
      paymentMode: finalPriceInr === 0 ? 'COUPON' : body.paymentMode || 'UPI',
      referenceNo: redeemedCouponCode || body.referenceNo || '',
      notes: redeemedCouponCode
        ? `Self-service upgrade (${redeemedCouponCode}: -₹${discountAmount}, Payable ₹${finalPriceInr})`
        : 'Self-service plan upgrade',
    };

    company.subscription = {
      planCode: plan.code,
      planName: plan.name,
      billingCycle: body.billingCycle,
      status: 'ACTIVE',
      priceInr: finalPriceInr,
      startedAt: now,
      expiresAt,
      autoRenew: true,
      notes: paymentEntry.notes,
      lastPaymentAt: now,
      paymentHistory: [...existingHistory, paymentEntry],
    };
    company.isActive = true;
    await company.save();

    await logAudit({
      req,
      companyId: company._id as any,
      action: 'UPGRADE_SUBSCRIPTION',
      module: 'companies',
      recordId: String(company._id),
      updatedValues: {
        planCode: plan.code,
        billingCycle: body.billingCycle,
        couponCode: redeemedCouponCode || undefined,
        finalPriceInr,
      },
    });

    res.json({
      success: true,
      data: company,
      appliedCoupon: redeemedCouponCode
        ? { code: redeemedCouponCode, basePriceInr, discountAmount, finalPriceInr, isFree: finalPriceInr === 0 }
        : null,
    });
  }),
);

export default router;
