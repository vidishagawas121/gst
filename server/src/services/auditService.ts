import { Request } from 'express';
import { ClientSession, Types } from 'mongoose';
import { AuditLog } from '../models/SystemModels.js';

export interface AuditInput {
  req?: Request;
  companyId?: Types.ObjectId;
  userId?: string | Types.ObjectId;
  username?: string;
  action: string;
  module: string;
  recordId?: string;
  previousValues?: unknown;
  updatedValues?: unknown;
  session?: ClientSession;
}

export async function logAudit(input: AuditInput): Promise<void> {
  try {
    const doc = {
      companyId: input.companyId || input.req?.companyId,
      userId: input.userId || (input.req?.user?.userId ? new Types.ObjectId(input.req.user.userId) : undefined),
      username: input.username || input.req?.user?.username || 'system',
      action: input.action,
      module: input.module,
      recordId: input.recordId,
      previousValues: input.previousValues,
      updatedValues: input.updatedValues,
      ipAddress: input.req?.ip || input.req?.socket?.remoteAddress || '',
      timestamp: new Date(),
    };
    await AuditLog.create([doc], input.session ? { session: input.session } : undefined);
  } catch (err) {
    console.error('[AuditLog Error]', err);
  }
}
