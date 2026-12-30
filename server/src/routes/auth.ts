import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Role } from '../models/Role.js';
import { Company } from '../models/Company.js';
import { FinancialYear } from '../models/FinancialYear.js';
import { Customer } from '../models/Customer.js';
import { Supplier } from '../models/Supplier.js';
import { Product } from '../models/Product.js';
import { Brand, ProductType, Size, Warehouse } from '../models/CatalogMasters.js';
import { SalesInvoice } from '../models/SalesInvoice.js';
import { SalesReturn } from '../models/SalesReturn.js';
import { PurchaseInvoice, PurchaseReturn } from '../models/PurchaseInvoice.js';
import { DeliveryChallan, Estimate, Quotation } from '../models/Quotation.js';
import { InvoiceCounter, StockMovement } from '../models/StockMovement.js';
import {
  CustomerLedger,
  JournalEntry,
  Payment,
  Receipt,
  SupplierLedger,
  Voucher,
} from '../models/AccountingModels.js';
import { AuditLog, NotificationLog, Setting } from '../models/SystemModels.js';
import { SubscriptionPlan } from '../models/SubscriptionPlan.js';
import { seedStarterCatalogForCompany } from '../services/starterCatalogService.js';
import { ensurePlatformDefaults } from '../services/platformService.js';
import { assertCanAddActiveUser } from '../services/planLimitsService.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { logAudit } from '../services/auditService.js';
import { AppError, asyncHandler } from '../utils/errors.js';

const router = Router();

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

const registerSchema = z.object({
  businessName: z.string().trim().min(2, 'Business / Shop name must be at least 2 characters'),
  businessType: z
    .enum(['PLYWOOD_TIMBER', 'STATIONERY', 'RETAIL_POS', 'PHARMA_FMCG', 'ELECTRONICS', 'SERVICES'])
    .default('STATIONERY'),
  gstin: z.string().trim().optional().default(''),
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username can only use letters, numbers, dots, underscores, or hyphens'),
  email: z.string().trim().email('Please enter a valid email').optional().or(z.literal('')),
  phone: z.string().trim().optional().default(''),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  planCode: z.string().trim().toUpperCase().optional().default('TRIAL'),
  billingCycle: z.enum(['TRIAL', 'MONTHLY', 'YEARLY']).optional().default('TRIAL'),
});

async function buildAuthSessionResponse(user: any, role: any) {
  const token = jwt.sign({ userId: String(user._id) }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });

  const isSuperAdmin = role?.name === 'Super Admin';
  const companyFilter = isSuperAdmin
    ? { isActive: true }
    : { isActive: true, _id: { $in: user.companyIds || [] } };
  const companies = await Company.find(companyFilter).sort({ name: 1 }).lean();
  const defaultCompanyId =
    user.defaultCompanyId && companies.some((c) => String(c._id) === String(user.defaultCompanyId))
      ? user.defaultCompanyId
      : companies[0]?._id;
  const financialYears = defaultCompanyId
    ? await FinancialYear.find({ companyId: defaultCompanyId }).sort({ startDate: -1 }).lean()
    : [];

  return {
    success: true,
    token,
    user: {
      id: user._id,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      mustChangePassword: user.mustChangePassword,
      role: role ? { id: role._id, name: role.name, permissions: role.permissions } : null,
      defaultCompanyId,
    },
    companies,
    financialYears,
  };
}

router.get(
  '/plans',
  asyncHandler(async (_req, res) => {
    await ensurePlatformDefaults();
    const plans = await SubscriptionPlan.find({ isActive: true }).sort({ sortOrder: 1 }).lean();
    res.json({ success: true, data: plans });
  }),
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    await ensurePlatformDefaults();
    const { username, password } = loginSchema.parse(req.body);
    const user = await User.findOne({ username: username.toLowerCase().trim() });
    if (!user || !user.isActive) {
      throw new AppError('Invalid username or password', 401);
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new AppError('Invalid username or password', 401);
    }

    const role = await Role.findById(user.roleId).lean();
    if (role?.name !== 'Super Admin' && user.companyIds?.length) {
      const activeTenant = await Company.findOne({
        _id: { $in: user.companyIds },
        isActive: true,
        'subscription.status': { $nin: ['SUSPENDED', 'CANCELLED'] },
      })
        .select('_id')
        .lean();
      if (!activeTenant) {
        throw new AppError(
          'Your business subscription is suspended or inactive. Contact Fourise Support to reactivate.',
          403,
        );
      }
    }

    user.lastLoginAt = new Date();
    await user.save();

    await logAudit({
      req,
      userId: user._id,
      username: user.username,
      companyId: user.defaultCompanyId,
      action: 'LOGIN',
      module: 'auth',
      recordId: String(user._id),
    });

    res.json(await buildAuthSessionResponse(user, role));
  }),
);

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    await ensurePlatformDefaults();
    const body = registerSchema.parse(req.body);
    const normalizedUsername = body.username.toLowerCase().trim();

    const existing = await User.findOne({ username: normalizedUsername }).lean();
    if (existing) {
      throw new AppError('Username is already taken. Please choose another or sign in.', 409);
    }

    // Assign tenant-scoped Company Admin role (never Super Admin)
    let role: { _id: any; name: string; permissions: any[] } | null =
      (await Role.findOne({ name: 'Company Admin' }).lean()) || null;
    if (!role) {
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
      role = {
        _id: createdRole._id,
        name: createdRole.name,
        permissions: createdRole.permissions,
      };
    }

    const cleanGstin = (body.gstin || '').toUpperCase().trim();
    const stateCode = /^\d{2}/.test(cleanGstin) ? cleanGstin.slice(0, 2) : '27';

    const chosenPlan =
      (await SubscriptionPlan.findOne({ code: body.planCode, isActive: true }).lean()) ||
      (await SubscriptionPlan.findOne({ code: 'TRIAL' }).lean());
    const now = new Date();
    const trialDays = chosenPlan?.trialDays ?? 14;
    const trialEnds = new Date(now);
    trialEnds.setDate(trialEnds.getDate() + trialDays);
    const effectiveCycle =
      !chosenPlan || chosenPlan.code === 'TRIAL'
        ? 'TRIAL'
        : body.billingCycle === 'TRIAL'
          ? 'MONTHLY'
          : body.billingCycle;
    const plannedPrice =
      effectiveCycle === 'YEARLY'
        ? chosenPlan?.yearlyPriceInr || 0
        : effectiveCycle === 'MONTHLY'
          ? chosenPlan?.monthlyPriceInr || 0
          : 0;

    // Provision an isolated Company, Warehouse, Settings & Financial Year for this account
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
        planCode: chosenPlan?.code || 'TRIAL',
        planName: chosenPlan?.name || '14-Day Free Trial',
        billingCycle: effectiveCycle,
        status: 'TRIAL',
        priceInr: plannedPrice,
        startedAt: now,
        expiresAt: trialEnds,
        autoRenew: true,
        notes:
          chosenPlan && chosenPlan.code !== 'TRIAL'
            ? `Self-registered on ${chosenPlan.name} (${effectiveCycle}) — ${trialDays}-day free trial`
            : `Self-registered — ${trialDays}-day free trial`,
        paymentHistory: [],
      },
    });

    const nowYear = new Date().getMonth() >= 3 ? new Date().getFullYear() : new Date().getFullYear() - 1;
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
      fullName: body.fullName,
      email: body.email || '',
      phone: body.phone || '',
      passwordHash,
      roleId: role._id,
      companyIds: [company._id],
      defaultCompanyId: company._id,
      isActive: true,
      mustChangePassword: false,
      lastLoginAt: new Date(),
    });

    await logAudit({
      req,
      userId: user._id,
      username: user.username,
      companyId: company._id as any,
      action: 'REGISTER',
      module: 'auth',
      recordId: String(user._id),
    });

    res.status(201).json(await buildAuthSessionResponse(user, role));
  }),
);

router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    await logAudit({
      req,
      action: 'LOGOUT',
      module: 'auth',
      recordId: req.user?.userId,
    });
    res.json({ success: true, message: 'Logged out' });
  }),
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    await ensurePlatformDefaults();
    const user = await User.findById(req.user!.userId).select('-passwordHash').lean();
    const isSuperAdmin = req.user!.roleName === 'Super Admin';
    const companyFilter = isSuperAdmin
      ? { isActive: true }
      : { isActive: true, _id: { $in: req.user!.companyIds || [] }, 'subscription.status': { $nin: ['SUSPENDED', 'CANCELLED'] } };
    const companies = await Company.find(companyFilter).sort({ name: 1 }).lean();
    const activeCompanyId = req.companyId || companies[0]?._id;
    const financialYears = activeCompanyId
      ? await FinancialYear.find({ companyId: activeCompanyId }).sort({ startDate: -1 }).lean()
      : [];
    res.json({
      success: true,
      user: {
        ...user,
        role: { name: req.user!.roleName, permissions: req.user!.permissions },
      },
      companies,
      financialYears,
      activeCompanyId,
      activeFinancialYearId: req.financialYearId,
    });
  }),
);

router.put(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      username: z
        .string()
        .trim()
        .min(3, 'Username must be at least 3 characters')
        .max(40, 'Username must be 40 characters or fewer')
        .regex(/^[a-zA-Z0-9._-]+$/, 'Username can only use letters, numbers, dots, underscores, or hyphens')
        .optional(),
      fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').optional(),
      email: z.string().trim().optional(),
      phone: z.string().trim().optional(),
    });
    const body = schema.parse(req.body);
    const user = await User.findById(req.user!.userId);
    if (!user) throw new AppError('User not found', 404);

    if (body.username !== undefined) {
      const normalized = body.username.toLowerCase().trim();
      if (normalized !== user.username) {
        const conflict = await User.findOne({ username: normalized, _id: { $ne: user._id } }).lean();
        if (conflict) {
          throw new AppError('Username is already taken. Please choose another.', 409);
        }
        user.username = normalized;
      }
    }
    if (body.fullName !== undefined) user.fullName = body.fullName;
    if (body.email !== undefined) user.email = body.email;
    if (body.phone !== undefined) user.phone = body.phone;

    await user.save();

    await logAudit({
      req,
      userId: user._id,
      username: user.username,
      action: 'UPDATE_PROFILE',
      module: 'auth',
      recordId: String(user._id),
    });

    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        mustChangePassword: user.mustChangePassword,
        role: { name: req.user!.roleName, permissions: req.user!.permissions },
      },
    });
  }),
);

router.post(
  '/change-password',
  authenticate,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(6),
    });
    const { currentPassword, newPassword } = schema.parse(req.body);
    const user = await User.findById(req.user!.userId);
    if (!user) throw new AppError('User not found', 404);
    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) throw new AppError('Current password is incorrect', 400);

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    user.mustChangePassword = false;
    await user.save();

    await logAudit({
      req,
      action: 'CHANGE_PASSWORD',
      module: 'auth',
      recordId: String(user._id),
    });

    res.json({ success: true, message: 'Password updated successfully' });
  }),
);

router.post(
  '/forgot-password',
  asyncHandler(async (req, res) => {
    const { username } = z.object({ username: z.string().min(1) }).parse(req.body);
    const user = await User.findOne({ username: username.toLowerCase().trim() });
    // Avoid user enumeration; log administrative password reset request
    if (user) {
      await logAudit({
        req,
        userId: user._id,
        username: user.username,
        action: 'PASSWORD_RESET_REQUEST',
        module: 'auth',
        recordId: String(user._id),
      });
    }
    res.json({
      success: true,
      message: 'If the account exists, an administrator password-reset notification has been logged.',
    });
  }),
);

router.post(
  '/delete-account',
  authenticate,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      password: z.string().min(1, 'Current password is required'),
      confirmText: z.string().trim(),
      scope: z.enum(['USER_ONLY', 'WORKSPACE']).optional().default('USER_ONLY'),
      reason: z.string().trim().max(300).optional().default(''),
    });
    const { password, confirmText, scope, reason } = schema.parse(req.body);
    if (confirmText.toUpperCase() !== 'DELETE') {
      throw new AppError('Please type DELETE to confirm permanent account deletion', 400);
    }
    if (req.user!.roleName === 'Super Admin') {
      throw new AppError('Super Admin accounts cannot be deleted via self-service', 403);
    }

    const user = await User.findById(req.user!.userId);
    if (!user) throw new AppError('User not found', 404);
    const passwordOk = await bcrypt.compare(password, user.passwordHash);
    if (!passwordOk) {
      throw new AppError('Current password is incorrect', 400);
    }

    if (scope === 'WORKSPACE') {
      if (req.user!.roleName !== 'Company Admin') {
        throw new AppError('Only a Company Admin can delete an entire business workspace', 403);
      }
      const targetCompanyId =
        req.companyId || user.defaultCompanyId || (user.companyIds && user.companyIds[0]);
      if (!targetCompanyId) {
        throw new AppError('No active business workspace found to delete', 400);
      }
      const hasAccess = (user.companyIds || []).some(
        (cid) => String(cid) === String(targetCompanyId),
      );
      if (!hasAccess) {
        throw new AppError('You do not have access to delete this workspace', 403);
      }

      await Promise.all([
        Customer.deleteMany({ companyId: targetCompanyId }),
        Supplier.deleteMany({ companyId: targetCompanyId }),
        Product.deleteMany({ companyId: targetCompanyId }),
        Brand.deleteMany({ companyId: targetCompanyId }),
        ProductType.deleteMany({ companyId: targetCompanyId }),
        Size.deleteMany({ companyId: targetCompanyId }),
        Warehouse.deleteMany({ companyId: targetCompanyId }),
        SalesInvoice.deleteMany({ companyId: targetCompanyId }),
        SalesReturn.deleteMany({ companyId: targetCompanyId }),
        PurchaseInvoice.deleteMany({ companyId: targetCompanyId }),
        PurchaseReturn.deleteMany({ companyId: targetCompanyId }),
        Quotation.deleteMany({ companyId: targetCompanyId }),
        Estimate.deleteMany({ companyId: targetCompanyId }),
        DeliveryChallan.deleteMany({ companyId: targetCompanyId }),
        StockMovement.deleteMany({ companyId: targetCompanyId }),
        InvoiceCounter.deleteMany({ companyId: targetCompanyId }),
        CustomerLedger.deleteMany({ companyId: targetCompanyId }),
        SupplierLedger.deleteMany({ companyId: targetCompanyId }),
        Payment.deleteMany({ companyId: targetCompanyId }),
        Receipt.deleteMany({ companyId: targetCompanyId }),
        Voucher.deleteMany({ companyId: targetCompanyId }),
        JournalEntry.deleteMany({ companyId: targetCompanyId }),
        AuditLog.deleteMany({ companyId: targetCompanyId }),
        NotificationLog.deleteMany({ companyId: targetCompanyId }),
        Setting.deleteMany({ companyId: targetCompanyId }),
        FinancialYear.deleteMany({ companyId: targetCompanyId }),
      ]);

      // Remove users tied only to this company, or detach this company from multi-company users
      const linkedUsers = await User.find({ companyIds: targetCompanyId });
      for (const u of linkedUsers) {
        const remaining = (u.companyIds || []).filter(
          (cid) => String(cid) !== String(targetCompanyId),
        );
        if (remaining.length === 0) {
          await User.deleteOne({ _id: u._id });
        } else {
          u.companyIds = remaining;
          if (String(u.defaultCompanyId) === String(targetCompanyId)) {
            u.defaultCompanyId = remaining[0];
          }
          await u.save();
        }
      }
      await Company.deleteOne({ _id: targetCompanyId });
      await User.deleteOne({ _id: user._id });

      return res.json({
        success: true,
        scope: 'WORKSPACE',
        message: 'Business workspace and account deleted permanently.',
      });
    }

    await logAudit({
      req,
      action: 'DELETE_ACCOUNT',
      module: 'auth',
      recordId: String(user._id),
      updatedValues: reason ? { reason } : undefined,
    });
    await User.deleteOne({ _id: user._id });

    res.json({
      success: true,
      scope: 'USER_ONLY',
      message: 'Your user account has been permanently deleted.',
    });
  }),
);

// User Management
router.get(
  '/users',
  authenticate,
  requirePermission('settings', 'view'),
  asyncHandler(async (req, res) => {
    const isSuperAdmin = req.user!.roleName === 'Super Admin';
    const filter = isSuperAdmin ? {} : { companyIds: { $in: req.user!.companyIds || [] } };
    const users = await User.find(filter).select('-passwordHash').populate('roleId', 'name').sort({ username: 1 }).lean();
    res.json({ success: true, data: users });
  }),
);

router.post(
  '/users',
  authenticate,
  requirePermission('settings', 'create'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      username: z.string().min(2),
      fullName: z.string().min(2),
      email: z.string().optional(),
      phone: z.string().optional(),
      password: z.string().min(6),
      roleId: z.string(),
      companyIds: z.array(z.string()).optional(),
      defaultCompanyId: z.string().optional(),
    });
    const body = schema.parse(req.body);
    const isSuperAdmin = req.user!.roleName === 'Super Admin';
    if (!isSuperAdmin) {
      const targetRole = await Role.findById(body.roleId).lean();
      if (targetRole?.name === 'Super Admin') {
        throw new AppError('Only Super Admin can assign Super Admin role', 403);
      }
    }
    const allowedSet = new Set(req.user!.companyIds);
    const requestedComps = body.companyIds?.length
      ? body.companyIds.filter((cid) => isSuperAdmin || allowedSet.has(String(cid)))
      : req.companyId
        ? [String(req.companyId)]
        : [];
    const defaultComp =
      body.defaultCompanyId && (isSuperAdmin || allowedSet.has(String(body.defaultCompanyId)))
        ? body.defaultCompanyId
        : requestedComps[0] || req.companyId;
    if (!isSuperAdmin && defaultComp) {
      await assertCanAddActiveUser(String(defaultComp));
    }
    const passwordHash = await bcrypt.hash(body.password, 10);
    const created = await User.create({
      username: body.username.toLowerCase().trim(),
      fullName: body.fullName,
      email: body.email || '',
      phone: body.phone || '',
      passwordHash,
      roleId: body.roleId,
      companyIds: requestedComps,
      defaultCompanyId: defaultComp,
      isActive: true,
    });
    await logAudit({ req, action: 'CREATE', module: 'users', recordId: String(created._id) });
    res.status(201).json({ success: true, data: { ...created.toObject(), passwordHash: undefined } });
  }),
);

router.put(
  '/users/:id',
  authenticate,
  requirePermission('settings', 'edit'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      username: z
        .string()
        .trim()
        .min(3)
        .max(40)
        .regex(/^[a-zA-Z0-9._-]+$/)
        .optional(),
      fullName: z.string().optional(),
      email: z.string().optional(),
      phone: z.string().optional(),
      roleId: z.string().optional(),
      isActive: z.boolean().optional(),
      resetPassword: z.string().min(6).optional(),
    });
    const body = schema.parse(req.body);
    const user = await User.findById(req.params.id);
    if (!user) throw new AppError('User not found', 404);
    const isSuperAdmin = req.user!.roleName === 'Super Admin';
    if (!isSuperAdmin) {
      const sharesCompany = (user.companyIds || []).some((cid) => req.user!.companyIds.includes(String(cid)));
      if (!sharesCompany) throw new AppError('Access denied to user outside your company', 403);
      if (body.roleId) {
        const targetRole = await Role.findById(body.roleId).lean();
        if (targetRole?.name === 'Super Admin') {
          throw new AppError('Only Super Admin can assign Super Admin role', 403);
        }
      }
    }
    if (body.username !== undefined) {
      const normalized = body.username.toLowerCase().trim();
      if (normalized !== user.username) {
        const conflict = await User.findOne({ username: normalized, _id: { $ne: user._id } }).lean();
        if (conflict) throw new AppError('Username is already taken', 409);
        user.username = normalized;
      }
    }
    if (body.isActive === true && !user.isActive && !isSuperAdmin) {
      const targetComp = user.defaultCompanyId || user.companyIds?.[0] || req.companyId;
      if (targetComp) await assertCanAddActiveUser(String(targetComp));
    }
    if (body.fullName !== undefined) user.fullName = body.fullName;
    if (body.email !== undefined) user.email = body.email;
    if (body.phone !== undefined) user.phone = body.phone;
    if (body.roleId !== undefined) user.roleId = body.roleId as any;
    if (body.isActive !== undefined) user.isActive = body.isActive;
    if (body.resetPassword) {
      user.passwordHash = await bcrypt.hash(body.resetPassword, 10);
      user.mustChangePassword = true;
    }
    await user.save();
    await logAudit({ req, action: 'UPDATE', module: 'users', recordId: String(user._id) });
    res.json({ success: true, data: { ...user.toObject(), passwordHash: undefined } });
  }),
);

router.delete(
  '/users/:id',
  authenticate,
  requirePermission('settings', 'delete'),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) throw new AppError('User not found', 404);
    if (String(user._id) === String(req.user!.userId)) {
      throw new AppError('You cannot delete your own active login account', 400);
    }
    const targetRole = await Role.findById(user.roleId).select('name').lean();
    if (targetRole?.name === 'Super Admin') {
      throw new AppError('Super Admin accounts cannot be deleted', 403);
    }
    const isSuperAdmin = req.user!.roleName === 'Super Admin';
    if (!isSuperAdmin) {
      const sharesCompany = (user.companyIds || []).some((cid) => req.user!.companyIds.includes(String(cid)));
      if (!sharesCompany) throw new AppError('Access denied to user outside your company', 403);
    }
    await User.deleteOne({ _id: user._id });
    await logAudit({ req, action: 'DELETE', module: 'users', recordId: String(user._id) });
    res.json({ success: true, message: 'User removed' });
  }),
);

// Role Management
router.get(
  '/roles',
  authenticate,
  asyncHandler(async (req, res) => {
    const filter = req.user?.roleName === 'Super Admin' ? {} : { name: { $ne: 'Super Admin' } };
    const roles = await Role.find(filter).sort({ name: 1 }).lean();
    res.json({ success: true, data: roles });
  }),
);

router.post(
  '/roles',
  authenticate,
  requirePermission('settings', 'create'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      name: z.string().min(2),
      description: z.string().optional(),
      permissions: z.array(
        z.object({
          module: z.string(),
          actions: z.array(z.enum(['view', 'create', 'edit', 'delete', 'print', 'export', 'approve', 'reports'])),
        }),
      ),
    });
    const body = schema.parse(req.body);
    const role = await Role.create({ ...body, isSystem: false });
    await logAudit({ req, action: 'CREATE', module: 'roles', recordId: String(role._id) });
    res.status(201).json({ success: true, data: role });
  }),
);

router.put(
  '/roles/:id',
  authenticate,
  requirePermission('settings', 'edit'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      name: z.string().optional(),
      description: z.string().optional(),
      permissions: z
        .array(
          z.object({
            module: z.string(),
            actions: z.array(z.enum(['view', 'create', 'edit', 'delete', 'print', 'export', 'approve', 'reports'])),
          }),
        )
        .optional(),
    });
    const body = schema.parse(req.body);
    const role = await Role.findByIdAndUpdate(req.params.id, body, { new: true });
    if (!role) throw new AppError('Role not found', 404);
    await logAudit({ req, action: 'UPDATE', module: 'roles', recordId: String(role._id) });
    res.json({ success: true, data: role });
  }),
);

export default router;
