import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { PermissionAction, Role } from '../models/Role.js';
import { Company } from '../models/Company.js';
import { FinancialYear } from '../models/FinancialYear.js';
import { AppError } from '../utils/errors.js';

export interface AuthUser {
  userId: string;
  username: string;
  fullName: string;
  roleName: string;
  permissions: Array<{ module: string; actions: PermissionAction[] }>;
  companyIds: string[];
  defaultCompanyId?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      companyId?: Types.ObjectId;
      financialYearId?: Types.ObjectId;
    }
  }
}

const AUTH_CACHE_TTL_MS = 30_000;
const roleCache = new Map<string, { value: any; expiresAt: number }>();
const fyCache = new Map<string, { value: Types.ObjectId | null; expiresAt: number }>();
const companyStatusCache = new Map<string, { ok: boolean; expiresAt: number }>();

function getCached<T>(map: Map<string, { value: T; expiresAt: number }>, key: string): T | undefined {
  const entry = map.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    map.delete(key);
    return undefined;
  }
  return entry.value;
}

async function resolveRoleCached(roleId: any) {
  const key = String(roleId);
  const cached = getCached(roleCache, key);
  if (cached !== undefined) return cached;
  const role = await Role.findById(roleId).select('name permissions').lean();
  if (role) roleCache.set(key, { value: role, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
  return role;
}

async function resolveFinancialYearCached(companyId: Types.ObjectId, headerFy?: string): Promise<Types.ObjectId | null> {
  const key = `${String(companyId)}:${headerFy || 'current'}`;
  const cached = getCached(fyCache, key);
  if (cached !== undefined) return cached;

  let resolved: Types.ObjectId | null = null;
  if (headerFy && Types.ObjectId.isValid(headerFy)) {
    const validFy = await FinancialYear.findOne({ _id: headerFy, companyId }).select('_id').lean();
    if (validFy) resolved = validFy._id as Types.ObjectId;
  }
  if (!resolved) {
    const currentFy =
      (await FinancialYear.findOne({ companyId, isCurrent: true }).select('_id').lean()) ||
      (await FinancialYear.findOne({ companyId }).sort({ startDate: -1 }).select('_id').lean());
    if (currentFy) resolved = currentFy._id as Types.ObjectId;
  }
  fyCache.set(key, { value: resolved, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
  return resolved;
}

async function isCompanyActiveCached(companyId: Types.ObjectId): Promise<boolean> {
  const key = String(companyId);
  const entry = companyStatusCache.get(key);
  if (entry && Date.now() <= entry.expiresAt) return entry.ok;
  const comp = await Company.findById(companyId).select('isActive subscription.status').lean();
  const ok = Boolean(
    comp &&
      comp.isActive &&
      comp.subscription?.status !== 'SUSPENDED' &&
      comp.subscription?.status !== 'CANCELLED',
  );
  companyStatusCache.set(key, { ok, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });
  return ok;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : queryToken;

  if (!token) {
    return next(new AppError('Authentication required', 401));
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret) as { userId: string };
    const user = await User.findById(payload.userId)
      .select('username fullName roleId companyIds defaultCompanyId isActive')
      .lean();
    if (!user || !user.isActive) {
      return next(new AppError('Invalid or inactive user account', 401));
    }

    const role = await resolveRoleCached(user.roleId);
    if (!role) {
      return next(new AppError('User role not found', 403));
    }

    req.user = {
      userId: String(user._id),
      username: user.username,
      fullName: user.fullName,
      roleName: role.name,
      permissions: role.permissions || [],
      companyIds: (user.companyIds || []).map(String),
      defaultCompanyId: user.defaultCompanyId ? String(user.defaultCompanyId) : undefined,
    };

    const headerComp = req.headers['x-company-id'] as string | undefined;
    const headerFy = req.headers['x-fy-id'] as string | undefined;
    const isSuperAdmin = role.name === 'Super Admin';
    const allowedCompanyIds = req.user.companyIds;

    if (
      headerComp &&
      Types.ObjectId.isValid(headerComp) &&
      (isSuperAdmin || allowedCompanyIds.includes(headerComp))
    ) {
      req.companyId = new Types.ObjectId(headerComp);
    } else if (
      req.user.defaultCompanyId &&
      Types.ObjectId.isValid(req.user.defaultCompanyId) &&
      (isSuperAdmin || allowedCompanyIds.includes(req.user.defaultCompanyId))
    ) {
      req.companyId = new Types.ObjectId(req.user.defaultCompanyId);
    } else if (allowedCompanyIds.length > 0 && Types.ObjectId.isValid(allowedCompanyIds[0])) {
      req.companyId = new Types.ObjectId(allowedCompanyIds[0]);
    } else if (isSuperAdmin) {
      const firstComp = await Company.findOne({ isActive: true }).select('_id').lean();
      if (firstComp) req.companyId = firstComp._id as Types.ObjectId;
    }

    if (req.companyId) {
      const [fyId, companyOk] = await Promise.all([
        resolveFinancialYearCached(req.companyId, headerFy),
        isSuperAdmin ? Promise.resolve(true) : isCompanyActiveCached(req.companyId),
      ]);
      if (fyId) req.financialYearId = fyId;
      if (!companyOk) {
        return next(
          new AppError('Your business subscription is suspended or inactive. Contact Fourise Support.', 403),
        );
      }
    }

    next();
  } catch {
    next(new AppError('Invalid or expired token', 401));
  }
}

export function requireSuperAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    return next(new AppError('Authentication required', 401));
  }
  if (req.user.roleName !== 'Super Admin') {
    return next(new AppError('Restricted to Fourise Super Admin only', 403));
  }
  next();
}

export function requirePermission(moduleName: string, action: PermissionAction) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }
    if (req.user.roleName === 'Super Admin') {
      return next();
    }
    const mod = req.user.permissions.find(
      (p) => p.module === '*' || p.module.toLowerCase() === moduleName.toLowerCase(),
    );
    if (!mod || !mod.actions.includes(action)) {
      return next(
        new AppError(`Permission denied: requires ${moduleName}:${action}`, 403),
      );
    }
    next();
  };
}

export function requireContext(req: Request, _res: Response, next: NextFunction): void {
  if (!req.companyId) {
    return next(new AppError('No active Company selected', 400));
  }
  if (!req.financialYearId) {
    return next(new AppError('No active Financial Year selected', 400));
  }
  next();
}
