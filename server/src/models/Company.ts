import mongoose, { Schema, Document } from 'mongoose';
import { BusinessType } from '../config/industryProfiles.js';

export interface NonGstHeaderPreset {
  name: string;
  address?: string;
  logoUrl?: string;
}

export interface NonGstHeaderConfig {
  companyName?: string;
  companyAddress?: string;
  logoUrl?: string;
  savedHeaders?: NonGstHeaderPreset[];
}

export type SubscriptionBillingCycle = 'TRIAL' | 'MONTHLY' | 'YEARLY';
export type SubscriptionStatus = 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';

export interface SubscriptionPaymentEntry {
  paidAt: Date;
  amountInr: number;
  billingCycle: SubscriptionBillingCycle;
  planCode: string;
  planName: string;
  paymentMode?: string;
  referenceNo?: string;
  notes?: string;
}

export interface CompanySubscription {
  planCode: string;
  planName: string;
  billingCycle: SubscriptionBillingCycle;
  status: SubscriptionStatus;
  priceInr: number;
  startedAt: Date;
  expiresAt?: Date | null;
  autoRenew?: boolean;
  notes?: string;
  lastPaymentAt?: Date | null;
  paymentHistory?: SubscriptionPaymentEntry[];
}

export interface ICompany extends Document {
  name: string;
  businessType: BusinessType;
  featureOverrides?: Record<string, boolean>;
  addressLine1: string;
  addressLine2?: string;
  state: string;
  stateCode: string;
  gstin: string;
  bankDetails?: string;
  phone?: string;
  email?: string;
  signatoryLabel?: string;
  logoUrl?: string;
  upiId?: string;
  upiName?: string;
  nonGstHeader?: NonGstHeaderConfig;
  subscription?: CompanySubscription;
  invoicePrefix?: string;
  isActive: boolean;
  legacyRef?: string;
  createdAt: Date;
  updatedAt: Date;
}

const CompanySchema = new Schema<ICompany>(
  {
    name: { type: String, required: true, trim: true },
    businessType: {
      type: String,
      enum: ['PLYWOOD_TIMBER', 'STATIONERY', 'RETAIL_POS', 'PHARMA_FMCG', 'ELECTRONICS', 'SERVICES'],
      default: 'PLYWOOD_TIMBER',
    },
    featureOverrides: { type: Schema.Types.Mixed, default: {} },
    addressLine1: { type: String, default: '', trim: true },
    addressLine2: { type: String, default: '', trim: true },
    state: { type: String, default: 'Maharashtra', trim: true },
    stateCode: { type: String, default: '27', trim: true },
    gstin: { type: String, default: '', trim: true, uppercase: true },
    bankDetails: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    signatoryLabel: { type: String, default: '' },
    logoUrl: { type: String, default: '' },
    upiId: { type: String, default: '', trim: true },
    upiName: { type: String, default: '', trim: true },
    nonGstHeader: {
      companyName: { type: String, default: '' },
      companyAddress: { type: String, default: '' },
      logoUrl: { type: String, default: '' },
      savedHeaders: [
        {
          _id: false,
          name: { type: String, trim: true },
          address: { type: String, default: '' },
          logoUrl: { type: String, default: '' },
        },
      ],
    },
    subscription: {
      planCode: { type: String, default: 'TRIAL', uppercase: true, trim: true },
      planName: { type: String, default: '14-Day Free Trial', trim: true },
      billingCycle: { type: String, enum: ['TRIAL', 'MONTHLY', 'YEARLY'], default: 'TRIAL' },
      status: {
        type: String,
        enum: ['TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED'],
        default: 'TRIAL',
      },
      priceInr: { type: Number, default: 0 },
      startedAt: { type: Date, default: Date.now },
      expiresAt: { type: Date, default: null },
      autoRenew: { type: Boolean, default: true },
      notes: { type: String, default: '' },
      lastPaymentAt: { type: Date, default: null },
      paymentHistory: [
        {
          _id: false,
          paidAt: { type: Date, default: Date.now },
          amountInr: { type: Number, required: true },
          billingCycle: { type: String, enum: ['TRIAL', 'MONTHLY', 'YEARLY'], default: 'MONTHLY' },
          planCode: { type: String, required: true },
          planName: { type: String, default: '' },
          paymentMode: { type: String, default: 'UPI' },
          referenceNo: { type: String, default: '' },
          notes: { type: String, default: '' },
        },
      ],
    },
    invoicePrefix: { type: String, default: 'INV' },
    isActive: { type: Boolean, default: true },
    legacyRef: { type: String, index: true },
  },
  { timestamps: true },
);

export const Company = mongoose.model<ICompany>('Company', CompanySchema);
