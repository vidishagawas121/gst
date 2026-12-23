import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Company } from '../models/Company.js';
import { SubscriptionPlan } from '../models/SubscriptionPlan.js';
import { Coupon } from '../models/Coupon.js';
import { User } from '../models/User.js';
import { Role } from '../models/Role.js';
import { SalesInvoice } from '../models/SalesInvoice.js';
import { PurchaseInvoice } from '../models/PurchaseInvoice.js';
import { Customer } from '../models/Customer.js';
import { Product } from '../models/Product.js';
import { Warehouse } from '../models/CatalogMasters.js';
import { Setting } from '../models/SystemModels.js';
import { FinancialYear } from '../models/FinancialYear.js';
import { authenticate, requireSuperAdmin } from '../middleware/auth.js';
import { ensurePlatformDefaults } from '../services/platformService.js';
import { seedStarterCatalogForCompany } from '../services/starterCatalogService.js';
import { logAudit } from '../services/auditService.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { round2 } from '../utils/gstCalculator.js';

const router = Router();
router.use(
  asyncHandler(async (_req, _res, next) => {
    await ensurePlatformDefaults();
    next();
  }),
  authenticate,
  requireSuperAdmin,
);

const planUpdateSchema = z.object({
  name: z.string().trim().min(2).optional(),
  tagline: z.string().trim().optional(),
  monthlyPriceInr: z.number().min(0).optional(),
  yearlyPriceInr: z.number().min(0).optional(),
  trialDays: z.number().int().min(0).max(365).optional(),
  maxUsers: z.number().int().min(1).max(1000).optional(),
  maxInvoicesPerMonth: z.number().int().min(0).optional(),
  features: z.array(z.string().trim().min(1)).optional(),
  badge: z.string().trim().optional(),
  isPopular: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

const tenantSubscriptionSchema = z.object({
  planCode: z.string().trim().min(1).toUpperCase(),
  billingCycle: z.enum(['TRIAL', 'MONTHLY', 'YEARLY']),
  status: z.enum(['TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED']),
  priceInr: z.number().min(0).optional(),
  startedAt: z.string().optional(),
  expiresAt: z.string().optional(),
  autoRenew: z.boolean().optional(),
  notes: z.string().optional(),
  recordPayment: z.boolean().optional(),
  paymentAmount: z.number().min(0).optional(),
  paymentMode: z.enum(['UPI', 'BANK', 'CASH', 'CARD', 'CHEQUE']).optional(),
  referenceNo: z.string().optional(),
});

const enrollTenantSchema = z.object({
  businessName: z.string().trim().min(2),
  businessType: z
    .enum(['PLYWOOD_TIMBER', 'STATIONERY', 'RETAIL_POS', 'PHARMA_FMCG', 'ELECTRONICS', 'SERVICES'])
    .default('STATIONERY'),
  gstin: z.string().trim().optional().default(''),
  phone: z.string().trim().optional().default(''),
  email: z.string().trim().email().optional().or(z.literal('')),
  ownerName: z.string().trim().min(2),
  username: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(6),
  planCode: z.string().trim().toUpperCase().default('GROWTH'),
  billingCycle: z.enum(['TRIAL', 'MONTHLY', 'YEARLY']).default('MONTHLY'),
  status: z.enum(['TRIAL', 'ACTIVE']).default('ACTIVE'),
  paymentMode: z.enum(['UPI', 'BANK', 'CASH', 'CARD', 'CHEQUE']).optional().default('UPI'),
  referenceNo: z.string().trim().optional().default(''),
});

router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    await ensurePlatformDefaults();

    const superRole = await Role.findOne({ name: 'Super Admin' }).select('_id').lean();

    const [companies, plans, coupons, userStats, allNonSuperUsersCount, salesStats, purchaseStats, customerStats, productStats] =
      await Promise.all([
        Company.find({}).sort({ createdAt: -1 }).lean(),
        SubscriptionPlan.find({}).sort({ sortOrder: 1 }).lean(),
        Coupon.find({}).sort({ createdAt: -1 }).lean(),
        User.aggregate([
          ...(superRole ? [{ $match: { roleId: { $ne: superRole._id } } }] : []),
          { $unwind: '$companyIds' },
          { $sort: { createdAt: 1 } },
          {
            $group: {
              _id: '$companyIds',
              usersCount: { $sum: 1 },
              activeUsersCount: { $sum: { $cond: ['$isActive', 1, 0] } },
              lastLoginAt: { $max: '$lastLoginAt' },
              primaryAdmin: {
                $first: {
                  username: '$username',
                  fullName: '$fullName',
                  email: '$email',
                  phone: '$phone',
                },
              },
            },
          },
        ]),
        User.countDocuments(superRole ? { roleId: { $ne: superRole._id } } : {}),
        SalesInvoice.aggregate([
          { $match: { status: { $ne: 'CANCELLED' } } },
          {
            $group: {
              _id: '$companyId',
              salesCount: { $sum: 1 },
              gstSalesCount: { $sum: { $cond: [{ $eq: ['$billType', 'GST'] }, 1, 0] } },
              nonGstSalesCount: { $sum: { $cond: [{ $eq: ['$billType', 'NON_GST'] }, 1, 0] } },
              salesVolume: { $sum: { $ifNull: ['$grandTotal', 0] } },
              paidAmount: { $sum: { $ifNull: ['$paidAmount', 0] } },
              lastInvoiceAt: { $max: '$invoiceDate' },
            },
          },
        ]),
        PurchaseInvoice.aggregate([
          { $match: { status: { $ne: 'CANCELLED' } } },
          {
            $group: {
              _id: '$companyId',
              purchasesCount: { $sum: 1 },
              purchaseVolume: { $sum: { $ifNull: ['$grandTotal', 0] } },
            },
          },
        ]),
        Customer.aggregate([{ $group: { _id: '$companyId', count: { $sum: 1 } } }]),
        Product.aggregate([{ $group: { _id: '$companyId', count: { $sum: 1 } } }]),
      ]);

    const userMap = new Map(userStats.map((u: any) => [String(u._id), u]));
    const salesMap = new Map(salesStats.map((s: any) => [String(s._id), s]));
    const purchaseMap = new Map(purchaseStats.map((p: any) => [String(p._id), p]));
    const customerMap = new Map(customerStats.map((c: any) => [String(c._id), c.count]));
    const productMap = new Map(productStats.map((p: any) => [String(p._id), p.count]));

    const now = new Date();
    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const soonThreshold = new Date(now);
    soonThreshold.setDate(soonThreshold.getDate() + 7);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    let activeTenants = 0;
    let trialTenants = 0;
    let expiredTenants = 0;
    let suspendedTenants = 0;
    let monthlySubscribers = 0;
    let yearlySubscribers = 0;
    let expiringSoonCount = 0;
    let newTenants7d = 0;
    let mrrInr = 0;
    let collectedRevenueTotal = 0;
    let collectedThisMonth = 0;
    let totalSalesInvoices = 0;
    let totalSalesGmv = 0;
    let totalPurchaseInvoices = 0;
    let totalCustomers = 0;
    let totalProducts = 0;

    const industryMap = new Map<string, { businessType: string; count: number; gmv: number }>();
    const planMap = new Map<
      string,
      {
        planCode: string;
        planName: string;
        count: number;
        monthlyCount: number;
        yearlyCount: number;
        trialCount: number;
        revenueInr: number;
      }
    >();

    for (const p of plans) {
      planMap.set(p.code, {
        planCode: p.code,
        planName: p.name,
        count: 0,
        monthlyCount: 0,
        yearlyCount: 0,
        trialCount: 0,
        revenueInr: 0,
      });
    }

    const recentPayments: Array<{
      companyId: string;
      companyName: string;
      paidAt: Date;
      amountInr: number;
      billingCycle: string;
      planCode: string;
      planName: string;
      paymentMode: string;
      referenceNo: string;
    }> = [];

    // Prepare last 6 months trend buckets
    const trendBuckets: Array<{ key: string; label: string; signups: number; revenue: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      trendBuckets.push({ key, label, signups: 0, revenue: 0 });
    }
    const trendMap = new Map(trendBuckets.map((b) => [b.key, b]));

    const tenants = companies.map((comp: any) => {
      const idStr = String(comp._id);
      const uStat: any = userMap.get(idStr);
      const sStat: any = salesMap.get(idStr);
      const pStat: any = purchaseMap.get(idStr);
      const customersCount = Number(customerMap.get(idStr) || 0);
      const productsCount = Number(productMap.get(idStr) || 0);

      const sub = comp.subscription || {
        planCode: 'TRIAL',
        planName: '14-Day Free Trial',
        billingCycle: 'TRIAL',
        status: 'TRIAL',
        priceInr: 0,
        startedAt: comp.createdAt,
        expiresAt: null,
        paymentHistory: [],
      };

      const expiresAt = sub.expiresAt ? new Date(sub.expiresAt) : null;
      const isSuspended = !comp.isActive || sub.status === 'SUSPENDED' || sub.status === 'CANCELLED';
      const isExpired = !isSuspended && Boolean(expiresAt && expiresAt < now);
      const isExpiringSoon = !isSuspended && !isExpired && Boolean(expiresAt && expiresAt <= soonThreshold);

      if (isSuspended) {
        suspendedTenants += 1;
      } else if (sub.status === 'ACTIVE') {
        activeTenants += 1;
      } else if (sub.status === 'TRIAL') {
        trialTenants += 1;
      }

      if (isExpired) expiredTenants += 1;
      if (isExpiringSoon) expiringSoonCount += 1;

      if (!isSuspended && (sub.status === 'ACTIVE' || sub.status === 'TRIAL')) {
        if (sub.billingCycle === 'MONTHLY') monthlySubscribers += 1;
        if (sub.billingCycle === 'YEARLY') yearlySubscribers += 1;
      }

      if (!isSuspended && sub.status === 'ACTIVE') {
        if (sub.billingCycle === 'MONTHLY') {
          mrrInr += Number(sub.priceInr || 0);
        } else if (sub.billingCycle === 'YEARLY') {
          mrrInr += Number(sub.priceInr || 0) / 12;
        }
      }

      const history = Array.isArray(sub.paymentHistory) ? sub.paymentHistory : [];
      for (const h of history) {
        const amt = Number(h.amountInr || 0);
        collectedRevenueTotal += amt;
        const paidAt = new Date(h.paidAt);
        if (paidAt >= monthStart) {
          collectedThisMonth += amt;
        }
        const paidKey = `${paidAt.getFullYear()}-${String(paidAt.getMonth() + 1).padStart(2, '0')}`;
        const tBucket = trendMap.get(paidKey);
        if (tBucket) tBucket.revenue = round2(tBucket.revenue + amt);

        recentPayments.push({
          companyId: idStr,
          companyName: comp.name,
          paidAt,
          amountInr: amt,
          billingCycle: h.billingCycle || sub.billingCycle,
          planCode: h.planCode || sub.planCode,
          planName: h.planName || sub.planName,
          paymentMode: h.paymentMode || 'UPI',
          referenceNo: h.referenceNo || '',
        });
      }

      if (comp.createdAt) {
        const cDate = new Date(comp.createdAt);
        if (cDate >= sevenDaysAgo) newTenants7d += 1;
        const cKey = `${cDate.getFullYear()}-${String(cDate.getMonth() + 1).padStart(2, '0')}`;
        const cBucket = trendMap.get(cKey);
        if (cBucket) cBucket.signups += 1;
      }

      const salesCount = Number(sStat?.salesCount || 0);
      const salesVolume = round2(sStat?.salesVolume || 0);
      const purchasesCount = Number(pStat?.purchasesCount || 0);

      totalSalesInvoices += salesCount;
      totalSalesGmv += salesVolume;
      totalPurchaseInvoices += purchasesCount;
      totalCustomers += customersCount;
      totalProducts += productsCount;

      const indKey = comp.businessType || 'PLYWOOD_TIMBER';
      const indEntry = industryMap.get(indKey) || { businessType: indKey, count: 0, gmv: 0 };
      indEntry.count += 1;
      indEntry.gmv = round2(indEntry.gmv + salesVolume);
      industryMap.set(indKey, indEntry);

      const pCode = sub.planCode || 'TRIAL';
      const pEntry = planMap.get(pCode) || {
        planCode: pCode,
        planName: sub.planName || pCode,
        count: 0,
        monthlyCount: 0,
        yearlyCount: 0,
        trialCount: 0,
        revenueInr: 0,
      };
      pEntry.count += 1;
      if (sub.billingCycle === 'MONTHLY') pEntry.monthlyCount += 1;
      else if (sub.billingCycle === 'YEARLY') pEntry.yearlyCount += 1;
      else pEntry.trialCount += 1;
      pEntry.revenueInr = round2(
        pEntry.revenueInr + history.reduce((acc: number, item: any) => acc + Number(item.amountInr || 0), 0),
      );
      planMap.set(pCode, pEntry);

      return {
        _id: idStr,
        name: comp.name,
        businessType: comp.businessType || 'PLYWOOD_TIMBER',
        gstin: comp.gstin || '',
        phone: comp.phone || '',
        email: comp.email || '',
        state: comp.state || 'Maharashtra',
        isActive: comp.isActive,
        createdAt: comp.createdAt,
        updatedAt: comp.updatedAt,
        subscription: {
          ...sub,
          isExpired,
          isExpiringSoon,
        },
        metrics: {
          usersCount: Number(uStat?.usersCount || 0),
          activeUsersCount: Number(uStat?.activeUsersCount || 0),
          primaryAdmin: uStat?.primaryAdmin || null,
          lastLoginAt: uStat?.lastLoginAt || null,
          salesCount,
          gstSalesCount: Number(sStat?.gstSalesCount || 0),
          nonGstSalesCount: Number(sStat?.nonGstSalesCount || 0),
          salesVolume,
          paidAmount: round2(sStat?.paidAmount || 0),
          lastInvoiceAt: sStat?.lastInvoiceAt || null,
          purchasesCount,
          purchaseVolume: round2(pStat?.purchaseVolume || 0),
          customersCount,
          productsCount,
        },
      };
    });

    recentPayments.sort((a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime());

    res.json({
      success: true,
      data: {
        summary: {
          totalTenants: companies.length,
          activeTenants,
          trialTenants,
          expiredTenants,
          suspendedTenants,
          monthlySubscribers,
          yearlySubscribers,
          expiringSoonCount,
          newTenants7d,
          mrrInr: round2(mrrInr),
          arrInr: round2(mrrInr * 12),
          collectedRevenueTotal: round2(collectedRevenueTotal),
          collectedThisMonth: round2(collectedThisMonth),
          totalPlatformUsers: allNonSuperUsersCount,
          totalSalesInvoices,
          totalSalesGmv: round2(totalSalesGmv),
          totalPurchaseInvoices,
          totalCustomers,
          totalProducts,
        },
        plans,
        coupons,
        industryBreakdown: Array.from(industryMap.values()).sort((a, b) => b.count - a.count),
        planBreakdown: Array.from(planMap.values()),
        enrollmentTrend: trendBuckets,
        recentPayments: recentPayments.slice(0, 15),
        tenants,
      },
    });
  }),
);

router.get(
  '/plans',
  asyncHandler(async (_req, res) => {
    await ensurePlatformDefaults();
    const plans = await SubscriptionPlan.find({}).sort({ sortOrder: 1 }).lean();
    res.json({ success: true, data: plans });
  }),
);

router.put(
  '/plans/:code',
  asyncHandler(async (req, res) => {
    const code = String(req.params.code).toUpperCase().trim();
    const body = planUpdateSchema.parse(req.body);
    const updated = await SubscriptionPlan.findOneAndUpdate({ code }, { $set: body }, { new: true });
    if (!updated) throw new AppError('Subscription plan not found', 404);
    await logAudit({ req, action: 'UPDATE', module: 'superadmin_plans', recordId: code });
    res.json({ success: true, data: updated });
  }),
);

router.patch(
  '/tenants/:companyId/subscription',
  asyncHandler(async (req, res) => {
    const company = await Company.findById(req.params.companyId);
    if (!company) throw new AppError('Tenant company not found', 404);

    const body = tenantSubscriptionSchema.parse(req.body);
    const plan = await SubscriptionPlan.findOne({ code: body.planCode }).lean();
    const planName = plan?.name || body.planCode;

    const resolvedPrice =
      body.priceInr !== undefined
        ? body.priceInr
        : body.billingCycle === 'YEARLY'
          ? plan?.yearlyPriceInr || 0
          : body.billingCycle === 'MONTHLY'
            ? plan?.monthlyPriceInr || 0
            : 0;

    const startedAt = body.startedAt ? new Date(body.startedAt) : new Date();
    let expiresAt: Date;
    if (body.expiresAt) {
      expiresAt = new Date(body.expiresAt);
    } else {
      expiresAt = new Date(startedAt);
      if (body.billingCycle === 'YEARLY') {
        expiresAt.setFullYear(expiresAt.getFullYear() + 1);
      } else if (body.billingCycle === 'MONTHLY') {
        expiresAt.setMonth(expiresAt.getMonth() + 1);
      } else {
        expiresAt.setDate(expiresAt.getDate() + (plan?.trialDays || 14));
      }
    }

    const existingHistory = company.subscription?.paymentHistory || [];
    const nextHistory = [...existingHistory];
    let lastPaymentAt = company.subscription?.lastPaymentAt || null;

    if (body.recordPayment) {
      const paidAmount = body.paymentAmount !== undefined ? body.paymentAmount : resolvedPrice;
      const paidAt = new Date();
      lastPaymentAt = paidAt;
      nextHistory.push({
        paidAt,
        amountInr: paidAmount,
        billingCycle: body.billingCycle,
        planCode: body.planCode,
        planName,
        paymentMode: body.paymentMode || 'UPI',
        referenceNo: body.referenceNo || '',
        notes: body.notes || '',
      });
    }

    company.subscription = {
      planCode: body.planCode,
      planName,
      billingCycle: body.billingCycle,
      status: body.status,
      priceInr: resolvedPrice,
      startedAt,
      expiresAt,
      autoRenew: body.autoRenew ?? true,
      notes: body.notes ?? company.subscription?.notes ?? '',
      lastPaymentAt,
      paymentHistory: nextHistory,
    };
    company.isActive = body.status !== 'SUSPENDED' && body.status !== 'CANCELLED';

    await company.save();
    await logAudit({
      req,
      companyId: company._id as any,
      action: 'UPDATE_SUBSCRIPTION',
      module: 'superadmin_tenants',
      recordId: String(company._id),
      updatedValues: { planCode: body.planCode, billingCycle: body.billingCycle, status: body.status },
    });

    res.json({ success: true, data: company });
  }),
);

router.patch(
  '/tenants/:companyId/status',
  asyncHandler(async (req, res) => {
    const schema = z.object({ isActive: z.boolean() });
    const { isActive } = schema.parse(req.body);
    const company = await Company.findById(req.params.companyId);
    if (!company) throw new AppError('Tenant company not found', 404);

    company.isActive = isActive;
    if (company.subscription) {
      if (!isActive) {
        company.subscription.status = 'SUSPENDED';
      } else if (company.subscription.status === 'SUSPENDED' || company.subscription.status === 'CANCELLED') {
        company.subscription.status = company.subscription.billingCycle === 'TRIAL' ? 'TRIAL' : 'ACTIVE';
      }
    }
    await company.save();
    await logAudit({
      req,
      companyId: company._id as any,
      action: isActive ? 'ACTIVATE_TENANT' : 'SUSPEND_TENANT',
      module: 'superadmin_tenants',
      recordId: String(company._id),
    });
    res.json({ success: true, data: company });
  }),
);

router.post(
  '/tenants',
  asyncHandler(async (req, res) => {
    await ensurePlatformDefaults();
    const body = enrollTenantSchema.parse(req.body);
    const normalizedUsername = body.username.toLowerCase().trim();
    const existing = await User.findOne({ username: normalizedUsername }).lean();
    if (existing) {
      throw new AppError('Username is already taken', 409);
    }

    const existingRole = await Role.findOne({ name: 'Company Admin' }).select('_id').lean();
    let companyAdminRoleId = existingRole?._id;
    if (!companyAdminRoleId) {
      const createdRole = await Role.create({
        name: 'Company Admin',
        description: 'Full access within assigned companies',
        isSystem: true,
        permissions: [
          {
            module: '*',
            actions: ['view', 'create', 'edit', 'delete', 'print', 'export', 'approve', 'reports'],
          },
        ],
      });
      companyAdminRoleId = createdRole._id;
    }

    const plan =
      (await SubscriptionPlan.findOne({ code: body.planCode }).lean()) ||
      (await SubscriptionPlan.findOne({ code: 'TRIAL' }).lean());
    const now = new Date();
    const expiresAt = new Date(now);
    if (body.billingCycle === 'YEARLY') expiresAt.setFullYear(expiresAt.getFullYear() + 1);
    else if (body.billingCycle === 'MONTHLY') expiresAt.setMonth(expiresAt.getMonth() + 1);
    else expiresAt.setDate(expiresAt.getDate() + (plan?.trialDays || 14));

    const priceInr =
      body.billingCycle === 'YEARLY'
        ? plan?.yearlyPriceInr || 0
        : body.billingCycle === 'MONTHLY'
          ? plan?.monthlyPriceInr || 0
          : 0;

    const cleanGstin = (body.gstin || '').toUpperCase().trim();
    const stateCode = /^\d{2}/.test(cleanGstin) ? cleanGstin.slice(0, 2) : '27';

    const paymentHistory =
      body.status === 'ACTIVE' && priceInr > 0
        ? [
            {
              paidAt: now,
              amountInr: priceInr,
              billingCycle: body.billingCycle,
              planCode: plan?.code || body.planCode,
              planName: plan?.name || body.planCode,
              paymentMode: body.paymentMode || 'UPI',
              referenceNo: body.referenceNo || '',
              notes: 'Initial enrollment by Fourise Super Admin',
            },
          ]
        : [];

    const company = await Company.create({
      name: body.businessName,
      businessType: body.businessType,
      gstin: cleanGstin,
      phone: body.phone || '',
      email: body.email || '',
      state: 'Maharashtra',
      stateCode,
      invoicePrefix: 'INV',
      isActive: true,
      subscription: {
        planCode: plan?.code || body.planCode,
        planName: plan?.name || body.planCode,
        billingCycle: body.billingCycle,
        status: body.status,
        priceInr,
        startedAt: now,
        expiresAt,
        autoRenew: true,
        lastPaymentAt: paymentHistory.length > 0 ? now : null,
        notes: 'Onboarded by Fourise Super Admin',
        paymentHistory,
      },
    });

    const nowYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    await Promise.all([
      Warehouse.create({
        companyId: company._id,
        code: 'MAIN',
        name: 'Main Store',
        type: 'SHOWROOM',
        isDefault: true,
      }),
      Setting.create({ companyId: company._id }),
      FinancialYear.create({
        companyId: company._id,
        label: `${nowYear}-${String(nowYear + 1).slice(2)}`,
        startDate: new Date(`${nowYear}-04-01`),
        endDate: new Date(`${nowYear + 1}-03-31`),
        isCurrent: true,
      }),
      seedStarterCatalogForCompany(company._id, body.businessType),
    ]);

    const passwordHash = await bcrypt.hash(body.password, 10);
    const user = await User.create({
      username: normalizedUsername,
      fullName: body.ownerName,
      email: body.email || '',
      phone: body.phone || '',
      passwordHash,
      roleId: companyAdminRoleId,
      companyIds: [company._id],
      defaultCompanyId: company._id,
      isActive: true,
      mustChangePassword: false,
    });

    await logAudit({
      req,
      companyId: company._id as any,
      action: 'ENROLL_TENANT',
      module: 'superadmin_tenants',
      recordId: String(company._id),
      updatedValues: { username: user.username, planCode: company.subscription?.planCode },
    });

    res.status(201).json({ success: true, data: company });
  }),
);

// ================= COUPON MANAGEMENT =================
const couponCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Coupon code must be at least 2 characters')
    .max(40)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Coupon code can only use letters, numbers, underscores, or hyphens')
    .transform((v) => v.toUpperCase()),
  description: z.string().trim().optional().default(''),
  discountType: z.enum(['PERCENT', 'FLAT']).default('PERCENT'),
  discountValue: z.coerce.number().min(0),
  applicablePlans: z.array(z.string().trim().toUpperCase()).optional().default([]),
  applicableCycle: z.enum(['ALL', 'MONTHLY', 'YEARLY']).optional().default('ALL'),
  maxUses: z.coerce.number().int().min(0).optional().default(0),
  expiresAt: z.string().nullish().transform((v) => (v ? new Date(v) : null)),
  isActive: z.boolean().optional().default(true),
});

router.get(
  '/coupons',
  asyncHandler(async (_req, res) => {
    const coupons = await Coupon.find({}).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: coupons });
  }),
);

router.post(
  '/coupons',
  asyncHandler(async (req, res) => {
    const body = couponCreateSchema.parse(req.body);
    if (body.discountType === 'PERCENT' && body.discountValue > 100) {
      throw new AppError('Percentage discount cannot exceed 100%', 400);
    }
    const existing = await Coupon.findOne({ code: body.code }).lean();
    if (existing) {
      throw new AppError(`Coupon code "${body.code}" already exists`, 409);
    }
    const created = await Coupon.create({
      ...body,
      createdBy: req.user?.userId,
    });
    await logAudit({
      req,
      action: 'CREATE',
      module: 'superadmin_coupons',
      recordId: String(created._id),
      updatedValues: { code: created.code, discountType: created.discountType, discountValue: created.discountValue },
    });
    res.status(201).json({ success: true, data: created });
  }),
);

router.patch(
  '/coupons/:id',
  asyncHandler(async (req, res) => {
    const schema = z.object({
      isActive: z.boolean().optional(),
      maxUses: z.coerce.number().int().min(0).optional(),
      description: z.string().trim().optional(),
      expiresAt: z.string().nullish().transform((v) => (v === undefined ? undefined : v ? new Date(v) : null)),
    });
    const body = schema.parse(req.body);
    const updated = await Coupon.findByIdAndUpdate(req.params.id, { $set: body }, { new: true }).lean();
    if (!updated) throw new AppError('Coupon not found', 404);
    await logAudit({ req, action: 'UPDATE', module: 'superadmin_coupons', recordId: String(updated._id), updatedValues: body });
    res.json({ success: true, data: updated });
  }),
);

router.delete(
  '/coupons/:id',
  asyncHandler(async (req, res) => {
    const deleted = await Coupon.findByIdAndDelete(req.params.id).lean();
    if (!deleted) throw new AppError('Coupon not found', 404);
    await logAudit({ req, action: 'DELETE', module: 'superadmin_coupons', recordId: String(req.params.id) });
    res.json({ success: true, message: 'Coupon deleted' });
  }),
);

export default router;
