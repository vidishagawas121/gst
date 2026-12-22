import bcrypt from 'bcryptjs';
import { Role } from '../models/Role.js';
import { User } from '../models/User.js';
import { Company } from '../models/Company.js';
import { DEFAULT_SUBSCRIPTION_PLANS, SubscriptionPlan } from '../models/SubscriptionPlan.js';

let platformDefaultsPromise: Promise<void> | null = null;

export async function ensureSubscriptionPlans(): Promise<void> {
  const existingCount = await SubscriptionPlan.countDocuments({
    code: { $in: DEFAULT_SUBSCRIPTION_PLANS.map((p) => p.code) },
  });
  if (existingCount >= DEFAULT_SUBSCRIPTION_PLANS.length) return;
  await Promise.all(
    DEFAULT_SUBSCRIPTION_PLANS.map((plan) =>
      SubscriptionPlan.findOneAndUpdate(
        { code: plan.code },
        { $setOnInsert: plan },
        { upsert: true, new: true },
      ),
    ),
  );
}

export async function ensureFouriseSuperAdmin(superAdminRoleId?: any): Promise<void> {
  let roleId = superAdminRoleId;
  if (!roleId) {
    const superRole = await Role.findOne({ name: 'Super Admin' }).select('_id').lean();
    if (superRole) {
      roleId = superRole._id;
    } else {
      const createdRole = await Role.create({
        name: 'Super Admin',
        description: 'Fourise Platform Super Admin — unrestricted SaaS & tenant controls',
        isSystem: true,
        permissions: [
          {
            module: '*',
            actions: ['view', 'create', 'edit', 'delete', 'print', 'export', 'approve', 'reports'],
          },
        ],
      });
      roleId = createdRole._id;
    }
  }

  const fouriseUsername = (process.env.FOURISE_ADMIN_USERNAME || 'fourise').toLowerCase().trim();
  const fourisePassword = process.env.FOURISE_ADMIN_PASSWORD || 'Fourise@2026';

  const existing = await User.findOne({ username: fouriseUsername }).lean();
  if (!existing) {
    const hash = await bcrypt.hash(fourisePassword, 10);
    await User.create({
      username: fouriseUsername,
      fullName: 'Fourise Platform Admin',
      email: 'superadmin@fourise.in',
      phone: '',
      passwordHash: hash,
      roleId,
      companyIds: [],
      isActive: true,
      mustChangePassword: false,
    });
  }
}

export async function backfillLegacyTenantSubscriptions(): Promise<void> {
  const missing = await Company.find({ 'subscription.planCode': { $exists: false } })
    .select('_id name createdAt')
    .lean();

  if (missing.length === 0) return;

  const now = new Date();
  for (const comp of missing) {
    const isAnchorClient = comp.name.toUpperCase().includes('DHANWANTARI');
    const startedAt = comp.createdAt ? new Date(comp.createdAt) : now;
    if (isAnchorClient) {
      const expiresAt = new Date(startedAt);
      expiresAt.setFullYear(expiresAt.getFullYear() + 1);
      await Company.updateOne(
        { _id: comp._id },
        {
          $set: {
            subscription: {
              planCode: 'GROWTH',
              planName: 'Business Growth',
              billingCycle: 'YEARLY',
              status: 'ACTIVE',
              priceInr: 9999,
              startedAt,
              expiresAt,
              autoRenew: true,
              lastPaymentAt: startedAt,
              notes: 'Anchor annual subscription',
              paymentHistory: [
                {
                  paidAt: startedAt,
                  amountInr: 9999,
                  billingCycle: 'YEARLY',
                  planCode: 'GROWTH',
                  planName: 'Business Growth',
                  paymentMode: 'BANK',
                  referenceNo: 'FOURISE-ANCHOR-001',
                  notes: 'Initial yearly subscription',
                },
              ],
            },
          },
        },
      );
    } else {
      const expiresAt = new Date(startedAt);
      expiresAt.setDate(expiresAt.getDate() + 14);
      await Company.updateOne(
        { _id: comp._id },
        {
          $set: {
            subscription: {
              planCode: 'TRIAL',
              planName: '14-Day Free Trial',
              billingCycle: 'TRIAL',
              status: 'TRIAL',
              priceInr: 0,
              startedAt,
              expiresAt,
              autoRenew: true,
              notes: 'Default 14-day free trial',
              paymentHistory: [],
            },
          },
        },
      );
    }
  }
}

export async function ensurePlatformDefaults(): Promise<void> {
  if (!platformDefaultsPromise) {
    platformDefaultsPromise = (async () => {
      try {
        await Promise.all([
          ensureSubscriptionPlans(),
          ensureFouriseSuperAdmin(),
          backfillLegacyTenantSubscriptions(),
        ]);
      } catch (err) {
        platformDefaultsPromise = null;
        throw err;
      }
    })();
  }
  return platformDefaultsPromise;
}
