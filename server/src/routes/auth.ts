import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Role } from '../models/Role.js';
import { Company } from '../models/Company.js';
import { FinancialYear } from '../models/FinancialYear.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { logAudit } from '../services/auditService.js';
import { AppError, asyncHandler } from '../utils/errors.js';

const router = Router();

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

const registerSchema = z.object({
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
});

async function buildAuthSessionResponse(user: any, role: any) {
  const token = jwt.sign({ userId: String(user._id) }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });

  const companies = await Company.find({ isActive: true }).lean();
  const defaultCompanyId = user.defaultCompanyId || companies[0]?._id;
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

router.post(
  '/login',
  asyncHandler(async (req, res) => {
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
    const body = registerSchema.parse(req.body);
    const normalizedUsername = body.username.toLowerCase().trim();

    const existing = await User.findOne({ username: normalizedUsername }).lean();
    if (existing) {
      throw new AppError('Username is already taken. Please choose another or sign in.', 409);
    }

    // Grant full operational visibility so newly registered users can immediately view and work with company data
    let role: { _id: any; name: string; permissions: any[] } | null =
      (await Role.findOne({ name: 'Company Admin' }).lean()) ||
      (await Role.findOne({ name: 'Super Admin' }).lean()) ||
      (await Role.findOne({}).lean());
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

    const companies = await Company.find({ isActive: true }).lean();
    const adminUser = await User.findOne({ username: 'admin' }).select('defaultCompanyId').lean();
    const defaultCompanyId = adminUser?.defaultCompanyId || companies[0]?._id;
    const companyIds = companies.map((c) => c._id);

    const passwordHash = await bcrypt.hash(body.password, 10);
    const user = await User.create({
      username: normalizedUsername,
      fullName: body.fullName,
      email: body.email || '',
      phone: body.phone || '',
      passwordHash,
      roleId: role._id,
      companyIds,
      defaultCompanyId,
      isActive: true,
      mustChangePassword: false,
      lastLoginAt: new Date(),
    });

    await logAudit({
      req,
      userId: user._id,
      username: user.username,
      companyId: defaultCompanyId,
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
    const user = await User.findById(req.user!.userId).select('-passwordHash').lean();
    const companies = await Company.find({ isActive: true }).lean();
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

// User Management
router.get(
  '/users',
  authenticate,
  requirePermission('settings', 'view'),
  asyncHandler(async (_req, res) => {
    const users = await User.find({}).select('-passwordHash').populate('roleId', 'name').sort({ username: 1 }).lean();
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
    const passwordHash = await bcrypt.hash(body.password, 10);
    const created = await User.create({
      username: body.username.toLowerCase().trim(),
      fullName: body.fullName,
      email: body.email || '',
      phone: body.phone || '',
      passwordHash,
      roleId: body.roleId,
      companyIds: body.companyIds || (req.companyId ? [req.companyId] : []),
      defaultCompanyId: body.defaultCompanyId || req.companyId,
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

// Role Management
router.get(
  '/roles',
  authenticate,
  asyncHandler(async (_req, res) => {
    const roles = await Role.find({}).sort({ name: 1 }).lean();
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
