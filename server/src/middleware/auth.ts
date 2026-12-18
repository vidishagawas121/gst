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

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : queryToken;

  if (!token) {
    return next(new AppError('Authentication required', 401));
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret) as { userId: string };
    const user = await User.findById(payload.userId).lean();
    if (!user || !user.isActive) {
      return next(new AppError('Invalid or inactive user account', 401));
    }

    const role = await Role.findById(user.roleId).lean();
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

    // Resolve company and financial year context strictly within user's authorized companies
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

    let fyResolved = false;
    if (headerFy && Types.ObjectId.isValid(headerFy) && req.companyId) {
      const validFy = await FinancialYear.findOne({ _id: headerFy, companyId: req.companyId }).select('_id').lean();
      if (validFy) {
        req.financialYearId = validFy._id as Types.ObjectId;
        fyResolved = true;
      }
    }
    if (!fyResolved && req.companyId) {
      const currentFy =
        (await FinancialYear.findOne({ companyId: req.companyId, isCurrent: true }).select('_id').lean()) ||
        (await FinancialYear.findOne({ companyId: req.companyId }).sort({ startDate: -1 }).select('_id').lean());
      if (currentFy) req.financialYearId = currentFy._id as Types.ObjectId;
    }

    if (!isSuperAdmin && req.companyId) {
      const comp = await Company.findById(req.companyId).select('isActive subscription.status').lean();
      if (
        !comp ||
        !comp.isActive ||
        comp.subscription?.status === 'SUSPENDED' ||
        comp.subscription?.status === 'CANCELLED'
      ) {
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
