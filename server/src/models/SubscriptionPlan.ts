import mongoose, { Schema, Document } from 'mongoose';

export interface ISubscriptionPlan extends Document {
  code: string;
  name: string;
  tagline?: string;
  monthlyPriceInr: number;
  yearlyPriceInr: number;
  trialDays: number;
  maxUsers: number;
  maxInvoicesPerMonth: number;
  features: string[];
  badge?: string;
  isPopular: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const SubscriptionPlanSchema = new Schema<ISubscriptionPlan>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    tagline: { type: String, default: '' },
    monthlyPriceInr: { type: Number, required: true, default: 0, min: 0 },
    yearlyPriceInr: { type: Number, required: true, default: 0, min: 0 },
    trialDays: { type: Number, default: 14, min: 0 },
    maxUsers: { type: Number, default: 3, min: 1 },
    maxInvoicesPerMonth: { type: Number, default: 500, min: 0 }, // 0 = unlimited
    features: { type: [String], default: [] },
    badge: { type: String, default: '' },
    isPopular: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const SubscriptionPlan = mongoose.model<ISubscriptionPlan>('SubscriptionPlan', SubscriptionPlanSchema);

export const DEFAULT_SUBSCRIPTION_PLANS = [
  {
    code: 'TRIAL',
    name: '14-Day Free Trial',
    tagline: 'Try full GST billing, inventory & WhatsApp invoicing free',
    monthlyPriceInr: 0,
    yearlyPriceInr: 0,
    trialDays: 14,
    maxUsers: 2,
    maxInvoicesPerMonth: 150,
    badge: 'FREE TRIAL',
    isPopular: false,
    isActive: true,
    sortOrder: 0,
    features: [
      'GST & Non-GST Billing + PDF Export',
      'Dynamic UPI QR Code on Invoices',
      'WhatsApp Invoice & Khata Reminders',
      'Up to 2 Staff Logins',
    ],
  },
  {
    code: 'STARTER',
    name: 'Vyapar Starter',
    tagline: 'Essential billing & khata for small shops & traders',
    monthlyPriceInr: 499,
    yearlyPriceInr: 4999,
    trialDays: 14,
    maxUsers: 3,
    maxInvoicesPerMonth: 1000,
    badge: 'BUDGET',
    isPopular: false,
    isActive: true,
    sortOrder: 1,
    features: [
      'Unlimited Customers & Products',
      'GST & Non-GST Bills + A4 / Thermal Print',
      'UPI QR + WhatsApp Payment Reminders',
      'Daily Expense Tracker & Party Ledgers',
      'Up to 3 Users (Save ₹989 on Yearly)',
    ],
  },
  {
    code: 'GROWTH',
    name: 'Business Growth',
    tagline: 'Complete GST ERP, godown inventory, P&L & multi-staff',
    monthlyPriceInr: 999,
    yearlyPriceInr: 9999,
    trialDays: 14,
    maxUsers: 10,
    maxInvoicesPerMonth: 0,
    badge: 'MOST POPULAR',
    isPopular: true,
    isActive: true,
    sortOrder: 2,
    features: [
      'Unlimited Bills, Quotations & Returns',
      'Multi-Godown / Warehouse Inventory',
      'GSTR-1, GSTR-3B, HSN & Profit/Loss Reports',
      'Payment Split (Cash/UPI/Card/Bank/Cheque)',
      'Up to 10 Users (Save ₹1,989 on Yearly)',
    ],
  },
  {
    code: 'ENTERPRISE',
    name: 'Enterprise Suite',
    tagline: 'Multi-branch scale, audit logs, priority support & unlimited users',
    monthlyPriceInr: 1999,
    yearlyPriceInr: 19999,
    trialDays: 14,
    maxUsers: 50,
    maxInvoicesPerMonth: 0,
    badge: 'UNLIMITED',
    isPopular: false,
    isActive: true,
    sortOrder: 3,
    features: [
      'Everything in Business Growth',
      'Up to 50 Users & Role-Based Permissions',
      'Dedicated Account Onboarding by Fourise',
      'Full Audit Logs & Data Import/Export Backups',
      'Priority Support (Save ₹3,989 on Yearly)',
    ],
  },
];
