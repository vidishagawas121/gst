import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  FileText,
  Gauge,
  LogOut,
  Plus,
  ReceiptIndianRupee,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Star,
  Tag,
  Ticket,
  Trash2,
  User as UserIcon,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { BusinessType, INDUSTRY_PROFILES } from '../lib/industryProfiles';
import { formatDateIN, formatINR, toInputDate } from '../lib/format';
import { Button, InputField, Modal, SelectField } from '../components/UI';

interface SubscriptionPayment {
  paidAt: string;
  amountInr: number;
  billingCycle: string;
  planCode: string;
  planName: string;
  paymentMode?: string;
  referenceNo?: string;
  notes?: string;
}

interface TenantRecord {
  _id: string;
  name: string;
  businessType: BusinessType;
  gstin: string;
  phone: string;
  email: string;
  state: string;
  isActive: boolean;
  createdAt: string;
  subscription: {
    planCode: string;
    planName: string;
    billingCycle: 'TRIAL' | 'MONTHLY' | 'YEARLY';
    status: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';
    priceInr: number;
    startedAt?: string;
    expiresAt?: string | null;
    autoRenew?: boolean;
    notes?: string;
    lastPaymentAt?: string | null;
    paymentHistory?: SubscriptionPayment[];
    isExpired?: boolean;
    isExpiringSoon?: boolean;
  };
  metrics: {
    usersCount: number;
    activeUsersCount: number;
    primaryAdmin?: {
      username: string;
      fullName: string;
      email?: string;
      phone?: string;
    } | null;
    lastLoginAt?: string | null;
    salesCount: number;
    gstSalesCount: number;
    nonGstSalesCount: number;
    salesVolume: number;
    paidAmount: number;
    lastInvoiceAt?: string | null;
    purchasesCount: number;
    purchaseVolume: number;
    customersCount: number;
    productsCount: number;
  };
}

interface PlanRecord {
  _id: string;
  code: string;
  name: string;
  tagline: string;
  monthlyPriceInr: number;
  yearlyPriceInr: number;
  trialDays: number;
  maxUsers: number;
  maxInvoicesPerMonth: number;
  features: string[];
  badge?: string;
  isPopular: boolean;
  isActive: boolean;
}

interface CouponRecord {
  _id: string;
  code: string;
  description?: string;
  discountType: 'PERCENT' | 'FLAT';
  discountValue: number;
  applicablePlans: string[];
  applicableCycle: 'ALL' | 'MONTHLY' | 'YEARLY';
  maxUses: number;
  usedCount: number;
  expiresAt?: string | null;
  isActive: boolean;
  createdAt: string;
}

interface SuperAdminOverview {
  summary: {
    totalTenants: number;
    activeTenants: number;
    trialTenants: number;
    expiredTenants: number;
    suspendedTenants: number;
    monthlySubscribers: number;
    yearlySubscribers: number;
    expiringSoonCount: number;
    newTenants7d: number;
    mrrInr: number;
    arrInr: number;
    collectedRevenueTotal: number;
    collectedThisMonth: number;
    totalPlatformUsers: number;
    totalSalesInvoices: number;
    totalSalesGmv: number;
    totalPurchaseInvoices: number;
    totalCustomers: number;
    totalProducts: number;
  };
  plans: PlanRecord[];
  coupons: CouponRecord[];
  industryBreakdown: Array<{ businessType: string; count: number; gmv: number }>;
  planBreakdown: Array<{
    planCode: string;
    planName: string;
    count: number;
    monthlyCount: number;
    yearlyCount: number;
    trialCount: number;
    revenueInr: number;
  }>;
  enrollmentTrend: Array<{ key: string; label: string; signups: number; revenue: number }>;
  recentPayments: Array<
    SubscriptionPayment & {
      companyId: string;
      companyName: string;
    }
  >;
  tenants: TenantRecord[];
}

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getDaysDeltaText(expiresAt?: string | null): string {
  if (!expiresAt) return '';
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (days < 0) return `${Math.abs(days)}d ago`;
  if (days === 0) return 'today';
  return `in ${days} days`;
}

const InlinePlanCard: React.FC<{
  plan: PlanRecord;
  enrolledCount: number;
  onSave: (code: string, body: any) => Promise<void>;
}> = ({ plan, enrolledCount, onSave }) => {
  const isFreeTier = plan.code === 'TRIAL';
  const [name, setName] = useState(plan.name);
  const [monthlyPriceInr, setMonthlyPriceInr] = useState(plan.monthlyPriceInr);
  const [yearlyPriceInr, setYearlyPriceInr] = useState(plan.yearlyPriceInr);
  const [unlimitedUsers, setUnlimitedUsers] = useState(plan.maxUsers >= 50);
  const [maxUsers, setMaxUsers] = useState(plan.maxUsers);
  const [unlimitedBills, setUnlimitedBills] = useState(plan.maxInvoicesPerMonth === 0);
  const [maxInvoicesPerMonth, setMaxInvoicesPerMonth] = useState(
    plan.maxInvoicesPerMonth === 0 ? 1000 : plan.maxInvoicesPerMonth,
  );
  const [isActive, setIsActive] = useState(plan.isActive);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(plan.name);
    setMonthlyPriceInr(plan.monthlyPriceInr);
    setYearlyPriceInr(plan.yearlyPriceInr);
    setUnlimitedUsers(plan.maxUsers >= 50);
    setMaxUsers(plan.maxUsers);
    setUnlimitedBills(plan.maxInvoicesPerMonth === 0);
    setMaxInvoicesPerMonth(plan.maxInvoicesPerMonth === 0 ? 1000 : plan.maxInvoicesPerMonth);
    setIsActive(plan.isActive);
  }, [plan]);

  const isDirty =
    name !== plan.name ||
    Number(monthlyPriceInr) !== plan.monthlyPriceInr ||
    Number(yearlyPriceInr) !== plan.yearlyPriceInr ||
    (unlimitedUsers ? 50 : Number(maxUsers)) !== plan.maxUsers ||
    (unlimitedBills ? 0 : Number(maxInvoicesPerMonth)) !== plan.maxInvoicesPerMonth ||
    isActive !== plan.isActive;

  const annualizedMonthly = Number(monthlyPriceInr || 0) * 12;
  const savePct =
    !isFreeTier && annualizedMonthly > 0 && Number(yearlyPriceInr) < annualizedMonthly
      ? Math.round(((annualizedMonthly - Number(yearlyPriceInr)) / annualizedMonthly) * 100)
      : 0;

  const tagTone =
    plan.code === 'ENTERPRISE'
      ? 'bg-purple-50 text-purple-700'
      : plan.code === 'GROWTH'
        ? 'bg-teal-50 text-teal-700'
        : plan.code === 'STARTER'
          ? 'bg-sky-50 text-sky-700'
          : 'bg-slate-100 text-slate-600';

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(plan.code, {
        name: name.trim() || plan.name,
        monthlyPriceInr: isFreeTier ? 0 : Math.max(0, Number(monthlyPriceInr) || 0),
        yearlyPriceInr: isFreeTier ? 0 : Math.max(0, Number(yearlyPriceInr) || 0),
        maxUsers: unlimitedUsers ? 50 : Math.max(1, Number(maxUsers) || 1),
        maxInvoicesPerMonth: unlimitedBills ? 0 : Math.max(1, Number(maxInvoicesPerMonth) || 100),
        isActive,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between gap-4">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{plan.name}</h3>
            <p className="text-[11px] text-slate-400">{enrolledCount} enrolled shopkeepers</p>
          </div>
          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold lowercase ${tagTone}`}>
            {plan.code}
          </span>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Plan Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-[#0d6e66]"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Monthly Price (₹)</label>
            <input
              type="number"
              min={0}
              disabled={isFreeTier}
              value={isFreeTier ? 0 : monthlyPriceInr}
              onChange={(e) => setMonthlyPriceInr(Number(e.target.value))}
              className={`w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/20 ${
                isFreeTier ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-white text-slate-900'
              }`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Yearly Price (₹)</label>
            <input
              type="number"
              min={0}
              disabled={isFreeTier}
              value={isFreeTier ? 0 : yearlyPriceInr}
              onChange={(e) => setYearlyPriceInr(Number(e.target.value))}
              className={`w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/20 ${
                isFreeTier ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-white text-slate-900'
              }`}
            />
          </div>
        </div>

        <div className="text-xs min-h-[1rem]">
          {isFreeTier ? (
            <span className="text-slate-500">Free trial prices stay ₹0 ({plan.trialDays} days)</span>
          ) : savePct > 0 ? (
            <span className="inline-flex items-center gap-1 text-[#0d6e66] font-medium">
              <Tag className="w-3 h-3" /> Saves {savePct}% vs monthly (₹{annualizedMonthly.toLocaleString('en-IN')}/yr)
            </span>
          ) : (
            <span className="text-slate-400">Set yearly lower than 12× monthly to offer discount</span>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium text-slate-700">Max Users</label>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={unlimitedUsers}
                onChange={(e) => setUnlimitedUsers(e.target.checked)}
                className="accent-[#0d6e66] rounded"
              />
              Unlimited (50)
            </label>
          </div>
          <input
            type="text"
            disabled={unlimitedUsers}
            value={unlimitedUsers ? 'Unlimited' : maxUsers}
            onChange={(e) => setMaxUsers(Number(e.target.value.replace(/\D/g, '')) || 1)}
            className={`w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/20 ${
              unlimitedUsers ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-white text-slate-900'
            }`}
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium text-slate-700">Max Invoices / Month</label>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={unlimitedBills}
                onChange={(e) => setUnlimitedBills(e.target.checked)}
                className="accent-[#0d6e66] rounded"
              />
              Unlimited
            </label>
          </div>
          <input
            type="text"
            disabled={unlimitedBills}
            value={unlimitedBills ? 'Unlimited' : maxInvoicesPerMonth}
            onChange={(e) => setMaxInvoicesPerMonth(Number(e.target.value.replace(/\D/g, '')) || 100)}
            className={`w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/20 ${
              unlimitedBills ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-white text-slate-900'
            }`}
          />
        </div>
      </div>

      <div className="space-y-3 pt-1">
        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
          <button
            type="button"
            role="switch"
            aria-checked={isActive}
            onClick={() => setIsActive((v) => !v)}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition cursor-pointer ${
              isActive ? 'bg-[#0d6e66]' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                isActive ? 'translate-x-4.5' : 'translate-x-1'
              }`}
            />
          </button>
          <span className="text-xs font-medium text-slate-700">Active</span>
        </label>

        <button
          type="button"
          disabled={saving || !isDirty}
          onClick={handleSave}
          className={`w-full py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
            isDirty
              ? 'bg-[#0d6e66] hover:bg-[#09544e] text-white shadow-xs'
              : 'bg-[#a4cbc6] text-white cursor-default'
          }`}
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
    </div>
  );
};

export const SuperAdminPage: React.FC = () => {
  const { user, isSuperAdmin, setActiveCompany, refreshSession, logout } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [tab, setTab] = useState<'dashboard' | 'shopkeepers' | 'plans' | 'coupons' | 'payments'>('dashboard');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [actionMsg, setActionMsg] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date>(() => new Date());

  // Coupon creation state
  const [couponForm, setCouponForm] = useState({
    code: '',
    description: '',
    discountType: 'PERCENT' as 'PERCENT' | 'FLAT',
    discountValue: '100',
    applicableCycle: 'ALL' as 'ALL' | 'MONTHLY' | 'YEARLY',
    applicablePlans: [] as string[],
    maxUses: '0',
    expiresAt: '',
  });
  const [couponErr, setCouponErr] = useState('');
  const [copiedCode, setCopiedCode] = useState('');

  // Manage Membership Modal (Screenshot 4 pattern)
  const [managingTenant, setManagingTenant] = useState<TenantRecord | null>(null);
  const [grantPlanCode, setGrantPlanCode] = useState('GROWTH');
  const [grantPeriod, setGrantPeriod] = useState<'MONTHLY' | 'YEARLY' | 'TRIAL' | 'CUSTOM'>('MONTHLY');
  const [customExpiry, setCustomExpiry] = useState('');
  const [grantPrice, setGrantPrice] = useState(999);
  const [recordPayment, setRecordPayment] = useState(true);
  const [paymentMode, setPaymentMode] = useState<'UPI' | 'BANK' | 'CASH' | 'CARD' | 'CHEQUE'>('UPI');
  const [paymentRef, setPaymentRef] = useState('');

  // Onboard New Shopkeeper Modal
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [enrollForm, setEnrollForm] = useState({
    businessName: '',
    businessType: 'STATIONERY' as BusinessType,
    gstin: '',
    phone: '',
    email: '',
    ownerName: '',
    username: '',
    password: '',
    planCode: 'GROWTH',
    billingCycle: 'MONTHLY' as 'TRIAL' | 'MONTHLY' | 'YEARLY',
    status: 'ACTIVE' as 'TRIAL' | 'ACTIVE',
    paymentMode: 'UPI' as 'UPI' | 'BANK' | 'CASH' | 'CARD' | 'CHEQUE',
    referenceNo: '',
  });
  const [enrollError, setEnrollError] = useState('');

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['superadmin-overview'],
    queryFn: async () => {
      const res = await api.get('/superadmin/overview');
      setLastUpdated(new Date());
      return res.data.data as SuperAdminOverview;
    },
    enabled: isSuperAdmin,
  });

  const subscriptionMutation = useMutation({
    mutationFn: async (payload: { companyId: string; body: any }) =>
      (await api.patch(`/superadmin/tenants/${payload.companyId}/subscription`, payload.body)).data,
    onSuccess: async () => {
      setManagingTenant(null);
      setActionMsg('Membership updated successfully.');
      await qc.invalidateQueries({ queryKey: ['superadmin-overview'] });
      await refreshSession();
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async (payload: { companyId: string; isActive: boolean }) =>
      (await api.patch(`/superadmin/tenants/${payload.companyId}/status`, { isActive: payload.isActive })).data,
    onSuccess: async () => {
      setManagingTenant(null);
      setActionMsg('Shopkeeper account status updated.');
      await qc.invalidateQueries({ queryKey: ['superadmin-overview'] });
      await refreshSession();
    },
  });

  const planMutation = useMutation({
    mutationFn: async (payload: { code: string; body: any }) =>
      (await api.put(`/superadmin/plans/${payload.code}`, payload.body)).data,
    onSuccess: async () => {
      setActionMsg('Plan settings saved and applied immediately.');
      await qc.invalidateQueries({ queryKey: ['superadmin-overview'] });
      await qc.invalidateQueries({ queryKey: ['public-plans'] });
    },
  });

  const enrollMutation = useMutation({
    mutationFn: async (payload: typeof enrollForm) => (await api.post('/superadmin/tenants', payload)).data,
    onSuccess: async () => {
      setEnrollOpen(false);
      setEnrollError('');
      setEnrollForm({
        businessName: '',
        businessType: 'STATIONERY',
        gstin: '',
        phone: '',
        email: '',
        ownerName: '',
        username: '',
        password: '',
        planCode: 'GROWTH',
        billingCycle: 'MONTHLY',
        status: 'ACTIVE',
        paymentMode: 'UPI',
        referenceNo: '',
      });
      setActionMsg('New shopkeeper onboarded successfully.');
      await qc.invalidateQueries({ queryKey: ['superadmin-overview'] });
      await refreshSession();
    },
    onError: (err: any) => {
      setEnrollError(err?.response?.data?.message || 'Failed to enroll shopkeeper');
    },
  });

  const createCouponMutation = useMutation({
    mutationFn: async () => {
      setCouponErr('');
      return (
        await api.post('/superadmin/coupons', {
          code: couponForm.code.trim().toUpperCase(),
          description: couponForm.description.trim(),
          discountType: couponForm.discountType,
          discountValue: Number(couponForm.discountValue) || 0,
          applicableCycle: couponForm.applicableCycle,
          applicablePlans: couponForm.applicablePlans,
          maxUses: Number(couponForm.maxUses) || 0,
          expiresAt: couponForm.expiresAt || null,
          isActive: true,
        })
      ).data;
    },
    onSuccess: async (res) => {
      setCouponForm({
        code: '',
        description: '',
        discountType: 'PERCENT',
        discountValue: '100',
        applicableCycle: 'ALL',
        applicablePlans: [],
        maxUses: '0',
        expiresAt: '',
      });
      setActionMsg(`Coupon ${res?.data?.code || ''} created successfully.`);
      await qc.invalidateQueries({ queryKey: ['superadmin-overview'] });
    },
    onError: (err: any) => {
      setCouponErr(err?.response?.data?.message || err?.message || 'Failed to create coupon');
    },
  });

  const toggleCouponMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) =>
      (await api.patch(`/superadmin/coupons/${id}`, { isActive })).data,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['superadmin-overview'] });
    },
  });

  const deleteCouponMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/superadmin/coupons/${id}`)).data,
    onSuccess: async () => {
      setActionMsg('Coupon deleted.');
      await qc.invalidateQueries({ queryKey: ['superadmin-overview'] });
    },
  });

  const openManageModal = (tenant: TenantRecord) => {
    const sub = tenant.subscription;
    const defaultPlan = sub.planCode === 'TRIAL' ? 'STARTER' : sub.planCode || 'GROWTH';
    const planObj = data?.plans.find((p) => p.code === defaultPlan);
    const nextPeriod: 'MONTHLY' | 'YEARLY' | 'TRIAL' =
      sub.billingCycle === 'YEARLY' ? 'YEARLY' : sub.billingCycle === 'TRIAL' ? 'MONTHLY' : 'MONTHLY';
    const resolvedFee =
      nextPeriod === 'YEARLY' ? planObj?.yearlyPriceInr || sub.priceInr : planObj?.monthlyPriceInr || sub.priceInr;

    setManagingTenant(tenant);
    setGrantPlanCode(defaultPlan);
    setGrantPeriod(nextPeriod);
    setGrantPrice(Number(resolvedFee || 0));
    const exp = new Date();
    if (nextPeriod === 'YEARLY') exp.setFullYear(exp.getFullYear() + 1);
    else exp.setMonth(exp.getMonth() + 1);
    setCustomExpiry(toInputDate(sub.expiresAt || exp));
    setRecordPayment(defaultPlan !== 'TRIAL');
    setPaymentMode('UPI');
    setPaymentRef('');
  };

  const syncGrantPlanPeriod = (nextCode: string, nextPeriod: 'MONTHLY' | 'YEARLY' | 'TRIAL' | 'CUSTOM') => {
    setGrantPlanCode(nextCode);
    setGrantPeriod(nextPeriod);
    const planObj = data?.plans.find((p) => p.code === nextCode);
    if (nextCode === 'TRIAL' || nextPeriod === 'TRIAL') {
      setGrantPrice(0);
      setRecordPayment(false);
    } else if (planObj) {
      setGrantPrice(nextPeriod === 'YEARLY' ? planObj.yearlyPriceInr : planObj.monthlyPriceInr);
      setRecordPayment(true);
    }
    if (nextPeriod !== 'CUSTOM') {
      const exp = new Date();
      if (nextPeriod === 'YEARLY') exp.setFullYear(exp.getFullYear() + 1);
      else if (nextPeriod === 'MONTHLY') exp.setMonth(exp.getMonth() + 1);
      else exp.setDate(exp.getDate() + (planObj?.trialDays || 14));
      setCustomExpiry(toInputDate(exp));
    }
  };

  const filteredTenants = useMemo(() => {
    const tenants = data?.tenants || [];
    const q = search.trim().toLowerCase();
    return tenants.filter((t) => {
      if (statusFilter === 'PAID' && (t.subscription.status !== 'ACTIVE' || !t.isActive)) return false;
      if (statusFilter === 'TRIAL' && t.subscription.status !== 'TRIAL') return false;
      if (statusFilter === 'EXPIRING' && !t.subscription.isExpiringSoon) return false;
      if (statusFilter === 'SUSPENDED' && t.isActive && t.subscription.status !== 'SUSPENDED') return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        (t.phone || '').toLowerCase().includes(q) ||
        (t.gstin || '').toLowerCase().includes(q) ||
        (t.metrics.primaryAdmin?.fullName || '').toLowerCase().includes(q) ||
        (t.metrics.primaryAdmin?.username || '').toLowerCase().includes(q)
      );
    });
  }, [data?.tenants, search, statusFilter]);

  if (!isSuperAdmin) {
    return (
      <div className="min-h-screen bg-[#f6f8f7] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-red-200 p-8 text-center max-w-md shadow-xs">
          <ShieldAlert className="w-10 h-10 text-red-500 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-900">Restricted Access</h2>
          <p className="text-sm text-slate-600 mt-1">
            This portal is reserved exclusively for Fourise Platform Super Administrators.
          </p>
          <Button className="mt-4" onClick={() => navigate('/')}>
            Back to App
          </Button>
        </div>
      </div>
    );
  }

  const summary = data?.summary;
  const totalCount = summary?.totalTenants || 0;
  const activePaidPct = totalCount > 0 ? Math.round(((summary?.activeTenants || 0) / totalCount) * 100) : 0;
  const trialPct = totalCount > 0 ? Math.round(((summary?.trialTenants || 0) / totalCount) * 100) : 0;
  const suspendedPct = Math.max(0, 100 - activePaidPct - trialPct);

  return (
    <div className="min-h-screen bg-[#f7f9f8] text-slate-900">
      {/* Top Teal Admin Bar (matching reference header) */}
      <header className="bg-[#0d6e66] text-white sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-base sm:text-lg leading-tight truncate">Fourise Admin</div>
              <div className="text-xs text-teal-100/90 truncate">
                Signed in as {user?.fullName || 'Fourise Platform Admin'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-xs sm:text-sm font-medium text-white transition cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back to app</span>
              <span className="sm:hidden">ERP</span>
            </button>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-teal-50 text-[#0d6e66] text-xs sm:text-sm font-semibold transition cursor-pointer shadow-xs"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Sub-navigation bar */}
      <div className="bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <nav className="flex items-center gap-1 sm:gap-2 overflow-x-auto">
            {[
              { id: 'dashboard' as const, label: 'Dashboard', icon: Gauge },
              { id: 'shopkeepers' as const, label: 'Shopkeepers', icon: Users },
              { id: 'plans' as const, label: 'Plans', icon: CreditCard },
              { id: 'coupons' as const, label: 'Coupons', icon: Ticket },
              { id: 'payments' as const, label: 'Payments', icon: ReceiptIndianRupee },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-[#e7f3f1] text-[#0d6e66] font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setEnrollOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0d6e66] hover:bg-[#09544e] text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Enroll Shopkeeper
          </button>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {actionMsg && (
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-teal-50 border border-teal-200 text-xs sm:text-sm text-teal-900">
            <span className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 text-[#0d6e66] shrink-0" /> {actionMsg}
            </span>
            <button onClick={() => setActionMsg('')} className="text-[#0d6e66] font-bold cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {isLoading || !summary ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-sm text-slate-500">
            Loading Fourise platform analytics...
          </div>
        ) : (
          <>
            {/* TAB 1: DASHBOARD */}
            {tab === 'dashboard' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Overview</h1>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Last updated {lastUpdated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => refetch()}
                    disabled={isFetching}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs sm:text-sm font-medium text-slate-700 transition cursor-pointer shadow-2xs"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>

                {/* 4x2 Clean Metric Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                    <div className="flex items-start justify-between">
                      <span className="text-xs font-medium text-slate-600">Total Shopkeepers</span>
                      <div className="w-9 h-9 rounded-xl bg-teal-50 text-[#0d6e66] flex items-center justify-center">
                        <Users className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="text-3xl font-bold text-slate-900 mt-3">{summary.totalTenants}</div>
                    <div className="text-xs text-slate-500 mt-1">
                      Registered business accounts ({summary.totalPlatformUsers} users)
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                    <div className="flex items-start justify-between">
                      <span className="text-xs font-medium text-slate-600">Paid Active Plans</span>
                      <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
                        <Briefcase className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="text-3xl font-bold text-slate-900 mt-3">{summary.activeTenants}</div>
                    <div className="text-xs text-slate-500 mt-1">{activePaidPct}% of all shopkeepers</div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                    <div className="flex items-start justify-between">
                      <span className="text-xs font-medium text-slate-600">Monthly / Yearly Split</span>
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                        <Award className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="text-3xl font-bold text-slate-900 mt-3">
                      {summary.monthlySubscribers}M / {summary.yearlySubscribers}Y
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {summary.expiringSoonCount > 0
                        ? `${summary.expiringSoonCount} expiring within 7 days`
                        : 'Monthly vs Yearly plans'}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                    <div className="flex items-start justify-between">
                      <span className="text-xs font-medium text-slate-600">Free Trial Accounts</span>
                      <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
                        <UserIcon className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="text-3xl font-bold text-slate-900 mt-3">{summary.trialTenants}</div>
                    <div className="text-xs text-slate-500 mt-1">{trialPct}% of all shopkeepers</div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                    <div className="flex items-start justify-between">
                      <span className="text-xs font-medium text-slate-600">Total Invoices</span>
                      <div className="w-9 h-9 rounded-xl bg-teal-50 text-[#0d6e66] flex items-center justify-center">
                        <FileText className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="text-3xl font-bold text-slate-900 mt-3">{summary.totalSalesInvoices}</div>
                    <div className="text-xs text-slate-500 mt-1">
                      GST &amp; Non-GST bills created
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                    <div className="flex items-start justify-between">
                      <span className="text-xs font-medium text-slate-600">Platform Sales GMV</span>
                      <div className="w-9 h-9 rounded-xl bg-teal-50 text-[#0d6e66] flex items-center justify-center">
                        <ReceiptIndianRupee className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-bold text-slate-900 mt-3">
                      {formatINR(summary.totalSalesGmv)}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {summary.totalCustomers} parties • {summary.totalProducts} products
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                    <div className="flex items-start justify-between">
                      <span className="text-xs font-medium text-slate-600">Recurring Revenue (MRR)</span>
                      <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center">
                        <Star className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-bold text-slate-900 mt-3">
                      {formatINR(summary.mrrInr)}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      ARR {formatINR(summary.arrInr)} • Collected {formatINR(summary.collectedRevenueTotal)}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                    <div className="flex items-start justify-between">
                      <span className="text-xs font-medium text-slate-600">New Shopkeepers (7 days)</span>
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                        <UserPlus className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="text-3xl font-bold text-slate-900 mt-3">{summary.newTenants7d}</div>
                    <div className="text-xs text-slate-500 mt-1">Joined in the last 7 days</div>
                  </div>
                </div>

                {/* Membership split card (exact clean style from screenshot) */}
                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">Membership split</h2>
                      <p className="text-xs text-slate-500">
                        Active paid monthly &amp; yearly subscribers vs free trial accounts
                      </p>
                    </div>
                    <span className="text-xs font-medium text-slate-500">
                      {summary.totalTenants} total shopkeepers
                    </span>
                  </div>

                  <div className="h-3 w-full rounded-full bg-slate-200 overflow-hidden flex">
                    {activePaidPct > 0 && (
                      <div style={{ width: `${activePaidPct}%` }} className="bg-[#0d6e66] h-full transition-all" />
                    )}
                    {summary.suspendedTenants > 0 && suspendedPct > 0 && (
                      <div style={{ width: `${suspendedPct}%` }} className="bg-amber-400 h-full transition-all" />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#0d6e66]" />
                      Paid Active: <strong className="text-slate-900">{summary.activeTenants}</strong> ({activePaidPct}%)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                      Free Trial: <strong className="text-slate-900">{summary.trialTenants}</strong> ({trialPct}%)
                    </span>
                    {summary.suspendedTenants > 0 && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                        Suspended: <strong className="text-slate-900">{summary.suspendedTenants}</strong> ({suspendedPct}%)
                      </span>
                    )}
                  </div>
                </div>

                {/* Enrollment Trend & Industry Split */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)] lg:col-span-2">
                    <div className="mb-3">
                      <h2 className="text-sm font-bold text-slate-900">6-Month Growth &amp; Subscription Revenue</h2>
                      <p className="text-xs text-slate-500">Monthly shopkeeper enrollments and collected fees</p>
                    </div>
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.enrollmentTrend}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                          <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                          <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} allowDecimals={false} />
                          <Tooltip
                            formatter={(value: any, name: any) =>
                              name === 'Revenue (₹)' ? formatINR(Number(value)) : `${value} shops`
                            }
                          />
                          <Bar yAxisId="left" dataKey="revenue" name="Revenue (₹)" fill="#0d6e66" radius={[4, 4, 0, 0]} />
                          <Bar yAxisId="right" dataKey="signups" name="New Shops" fill="#6ee7b7" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                    <h2 className="text-sm font-bold text-slate-900 mb-3">Shopkeepers by Industry</h2>
                    <div className="space-y-2.5">
                      {data.industryBreakdown.map((item) => {
                        const prof = INDUSTRY_PROFILES[item.businessType as BusinessType];
                        return (
                          <div
                            key={item.businessType}
                            className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0"
                          >
                            <div>
                              <div className="font-semibold text-slate-800">{prof?.label || item.businessType}</div>
                              <div className="text-[11px] text-slate-400">GMV: {formatINR(item.gmv)}</div>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-[#0d6e66] font-semibold">
                              {item.count}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: SHOPKEEPERS (matching Screenshot 2) */}
            {tab === 'shopkeepers' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Shopkeepers</h1>
                    <p className="text-xs text-slate-500 mt-0.5">{data.tenants.length} total accounts</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-full sm:w-72">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search by name, mobile or GSTIN..."
                        className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-[#0d6e66]"
                      />
                    </div>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:border-[#0d6e66]"
                    >
                      <option value="ALL">All Status</option>
                      <option value="PAID">Paid Active</option>
                      <option value="TRIAL">Free Trial</option>
                      <option value="EXPIRING">Expiring Soon</option>
                      <option value="SUSPENDED">Suspended</option>
                    </select>
                  </div>
                </div>

                {/* Desktop Table matching Screenshot 2 */}
                <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="text-left px-5 py-3.5 font-semibold">Shopkeeper</th>
                          <th className="text-left px-4 py-3.5 font-semibold">Mobile</th>
                          <th className="text-left px-4 py-3.5 font-semibold">Industry</th>
                          <th className="text-left px-4 py-3.5 font-semibold">Plan</th>
                          <th className="text-left px-4 py-3.5 font-semibold">Expiry</th>
                          <th className="text-left px-4 py-3.5 font-semibold">Joined</th>
                          <th className="text-right px-5 py-3.5 font-semibold">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredTenants.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                              No shopkeeper accounts match your search.
                            </td>
                          </tr>
                        ) : (
                          filteredTenants.map((t) => {
                            const sub = t.subscription;
                            const indLabel = INDUSTRY_PROFILES[t.businessType]?.label || t.businessType;
                            const delta = getDaysDeltaText(sub.expiresAt);
                            const isPaid = sub.status === 'ACTIVE' && t.isActive;
                            const isSuspended = !t.isActive || sub.status === 'SUSPENDED';

                            return (
                              <tr key={t._id} className="hover:bg-slate-50/70 transition">
                                <td className="px-5 py-3.5">
                                  <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-full bg-teal-50 text-[#0d6e66] font-bold text-xs flex items-center justify-center shrink-0">
                                      {getInitials(t.name)}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="font-semibold text-slate-900 truncate max-w-[230px]">
                                        {t.name}
                                      </div>
                                      <div className="text-xs text-slate-400">
                                        @{t.metrics.primaryAdmin?.username || 'owner'} • {t.metrics.salesCount} bills (
                                        {formatINR(t.metrics.salesVolume)})
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 text-slate-600 text-xs sm:text-sm">
                                  <div>{t.phone || t.metrics.primaryAdmin?.phone || '-'}</div>
                                  {t.gstin && <div className="text-[11px] font-mono text-slate-400">{t.gstin}</div>}
                                </td>
                                <td className="px-4 py-3.5">
                                  <span
                                    className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                      t.businessType === 'PLYWOOD_TIMBER'
                                        ? 'bg-violet-50 text-violet-700'
                                        : t.businessType === 'STATIONERY'
                                          ? 'bg-sky-50 text-sky-700'
                                          : 'bg-slate-100 text-slate-700'
                                    }`}
                                  >
                                    {indLabel}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5">
                                  <span
                                    className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                      isSuspended
                                        ? 'bg-red-50 text-red-700'
                                        : isPaid
                                          ? 'bg-teal-50 text-[#0d6e66]'
                                          : 'bg-slate-100 text-slate-600'
                                    }`}
                                  >
                                    {isSuspended
                                      ? 'Suspended'
                                      : sub.planCode === 'TRIAL'
                                        ? 'Trial'
                                        : `${sub.planName} • ${sub.billingCycle === 'YEARLY' ? 'Yearly' : 'Monthly'}`}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 text-xs">
                                  {sub.expiresAt ? (
                                    <div>
                                      <div className="font-medium text-slate-800">{formatDateIN(sub.expiresAt)}</div>
                                      <div className={sub.isExpired ? 'text-red-500' : 'text-slate-400'}>{delta}</div>
                                    </div>
                                  ) : (
                                    <span className="text-slate-400">-</span>
                                  )}
                                </td>
                                <td className="px-4 py-3.5 text-xs sm:text-sm text-slate-600">
                                  {formatDateIN(t.createdAt)}
                                </td>
                                <td className="px-5 py-3.5 text-right">
                                  <div className="inline-flex items-center gap-2">
                                    {t.isActive && (
                                      <button
                                        type="button"
                                        title="Inspect shopkeeper ERP"
                                        onClick={async () => {
                                          await setActiveCompany(t._id);
                                          navigate('/');
                                        }}
                                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 hover:text-slate-800 cursor-pointer"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => openManageModal(t)}
                                      className="px-3.5 py-1.5 rounded-lg border border-[#0d6e66]/50 hover:bg-teal-50 text-[#0d6e66] text-xs font-semibold transition cursor-pointer"
                                    >
                                      Manage
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Mobile Cards */}
                <div className="grid grid-cols-1 gap-3 md:hidden">
                  {filteredTenants.map((t) => {
                    const sub = t.subscription;
                    const indLabel = INDUSTRY_PROFILES[t.businessType]?.label || t.businessType;
                    return (
                      <div key={t._id} className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-teal-50 text-[#0d6e66] font-bold text-xs flex items-center justify-center shrink-0">
                              {getInitials(t.name)}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">{t.name}</div>
                              <div className="text-xs text-slate-400">{indLabel}</div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openManageModal(t)}
                            className="px-3 py-1.5 rounded-lg border border-[#0d6e66]/50 text-[#0d6e66] text-xs font-semibold cursor-pointer"
                          >
                            Manage
                          </button>
                        </div>
                        <div className="flex items-center justify-between text-xs text-slate-600 pt-1 border-t border-slate-100">
                          <span>
                            {sub.planName} ({sub.billingCycle})
                          </span>
                          <span>Exp: {formatDateIN(sub.expiresAt)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: PLANS (matching Screenshot 3) */}
            {tab === 'plans' && (
              <div className="space-y-4">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Plans</h1>
                  <p className="text-xs text-slate-500 mt-0.5">Changes apply to the app immediately.</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
                  {data.plans.map((plan) => {
                    const b = data.planBreakdown.find((x) => x.planCode === plan.code);
                    return (
                      <InlinePlanCard
                        key={plan.code}
                        plan={plan}
                        enrolledCount={b?.count || 0}
                        onSave={async (code, body) => {
                          await planMutation.mutateAsync({ code, body });
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 4: COUPONS */}
            {tab === 'coupons' && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Promo &amp; Free Upgrade Coupons</h1>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Create 100% Free (₹0) or discount coupon codes that shopkeepers can apply while upgrading plans.
                    </p>
                  </div>
                </div>

                {/* Create Coupon Form */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <Ticket className="w-4 h-4 text-[#0d6e66]" />
                      <h2 className="text-sm font-bold text-slate-900">Create New Coupon</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCouponForm((f) => ({
                          ...f,
                          code: f.code || 'FREE100',
                          description: f.description || '100% Free Upgrade (₹0)',
                          discountType: 'PERCENT',
                          discountValue: '100',
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold cursor-pointer transition"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> 100% Free (₹0) Preset
                    </button>
                  </div>

                  {couponErr && (
                    <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{couponErr}</div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      createCouponMutation.mutate();
                    }}
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
                  >
                    <InputField
                      label="Coupon Code *"
                      required
                      placeholder="e.g. FREE100"
                      value={couponForm.code}
                      onChange={(e) => setCouponForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                    />
                    <SelectField
                      label="Discount Type"
                      value={couponForm.discountType}
                      onChange={(e) => setCouponForm((f) => ({ ...f, discountType: e.target.value as 'PERCENT' | 'FLAT' }))}
                    >
                      <option value="PERCENT">Percentage Off (%)</option>
                      <option value="FLAT">Flat Discount (₹)</option>
                    </SelectField>
                    <InputField
                      label={couponForm.discountType === 'PERCENT' ? 'Discount % (100 = ₹0 Free) *' : 'Discount Amount (₹) *'}
                      type="number"
                      min={0}
                      max={couponForm.discountType === 'PERCENT' ? 100 : undefined}
                      required
                      value={couponForm.discountValue}
                      onChange={(e) => setCouponForm((f) => ({ ...f, discountValue: e.target.value }))}
                    />
                    <SelectField
                      label="Billing Cycle Scope"
                      value={couponForm.applicableCycle}
                      onChange={(e) =>
                        setCouponForm((f) => ({ ...f, applicableCycle: e.target.value as 'ALL' | 'MONTHLY' | 'YEARLY' }))
                      }
                    >
                      <option value="ALL">All Cycles (Monthly &amp; Yearly)</option>
                      <option value="MONTHLY">Monthly Only</option>
                      <option value="YEARLY">Yearly Only</option>
                    </SelectField>

                    <InputField
                      label="Max Uses (0 = Unlimited)"
                      type="number"
                      min={0}
                      value={couponForm.maxUses}
                      onChange={(e) => setCouponForm((f) => ({ ...f, maxUses: e.target.value }))}
                    />
                    <InputField
                      label="Expiry Date (Optional)"
                      type="date"
                      value={couponForm.expiresAt}
                      onChange={(e) => setCouponForm((f) => ({ ...f, expiresAt: e.target.value }))}
                    />
                    <div className="sm:col-span-2">
                      <InputField
                        label="Description / Note"
                        placeholder="e.g. Zero rupee free upgrade for launch partners"
                        value={couponForm.description}
                        onChange={(e) => setCouponForm((f) => ({ ...f, description: e.target.value }))}
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-3 text-xs pt-1">
                      <span className="font-semibold text-slate-600">Applicable Plans:</span>
                      {data.plans
                        .filter((p) => p.code !== 'TRIAL')
                        .map((p) => {
                          const checked = couponForm.applicablePlans.includes(p.code);
                          return (
                            <label key={p.code} className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setCouponForm((f) => ({
                                    ...f,
                                    applicablePlans: e.target.checked
                                      ? [...f.applicablePlans, p.code]
                                      : f.applicablePlans.filter((x) => x !== p.code),
                                  }))
                                }
                              />
                              <span>{p.name}</span>
                            </label>
                          );
                        })}
                      <span className="text-[11px] text-slate-400">(Leave unchecked for all plans)</span>
                    </div>

                    <div className="lg:col-span-1 flex justify-end">
                      <Button type="submit" className="w-full sm:w-auto justify-center" disabled={createCouponMutation.isPending}>
                        <Plus className="w-4 h-4" />
                        {createCouponMutation.isPending ? 'Creating...' : 'Create Coupon'}
                      </Button>
                    </div>
                  </form>
                </div>

                {/* Coupons Table */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="text-left px-5 py-3.5 font-semibold">Coupon Code</th>
                          <th className="text-left px-4 py-3.5 font-semibold">Discount</th>
                          <th className="text-left px-4 py-3.5 font-semibold">Plans &amp; Cycle</th>
                          <th className="text-left px-4 py-3.5 font-semibold">Uses</th>
                          <th className="text-left px-4 py-3.5 font-semibold">Expiry</th>
                          <th className="text-left px-4 py-3.5 font-semibold">Status</th>
                          <th className="text-right px-5 py-3.5 font-semibold">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(!data.coupons || data.coupons.length === 0) ? (
                          <tr>
                            <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                              No coupons created yet. Use the form above to create a 100% Free (₹0) or discount coupon.
                            </td>
                          </tr>
                        ) : (
                          data.coupons.map((c) => {
                            const isZeroFree = c.discountType === 'PERCENT' && c.discountValue >= 100;
                            return (
                              <tr key={c._id} className="hover:bg-slate-50/70">
                                <td className="px-5 py-3.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono font-bold text-[#0f2942] bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
                                      {c.code}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard?.writeText(c.code);
                                        setCopiedCode(c.code);
                                        setTimeout(() => setCopiedCode(''), 1500);
                                      }}
                                      title="Copy coupon code"
                                      className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                                    >
                                      {copiedCode === c.code ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </div>
                                  {c.description && <div className="text-[11px] text-slate-500 mt-0.5">{c.description}</div>}
                                </td>
                                <td className="px-4 py-3.5">
                                  <span
                                    className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                      isZeroFree ? 'bg-emerald-50 text-emerald-700' : 'bg-teal-50 text-[#0d6e66]'
                                    }`}
                                  >
                                    {c.discountType === 'PERCENT'
                                      ? isZeroFree
                                        ? '100% OFF (₹0 Free)'
                                        : `${c.discountValue}% OFF`
                                      : `${formatINR(c.discountValue)} OFF`}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 text-xs text-slate-600">
                                  <div>{c.applicablePlans?.length ? c.applicablePlans.join(', ') : 'All Plans'}</div>
                                  <div className="text-[11px] text-slate-400">{c.applicableCycle}</div>
                                </td>
                                <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                                  {c.usedCount} / {c.maxUses > 0 ? c.maxUses : 'Unlimited'}
                                </td>
                                <td className="px-4 py-3.5 text-xs text-slate-600">
                                  {c.expiresAt ? formatDateIN(c.expiresAt) : 'No Expiry'}
                                </td>
                                <td className="px-4 py-3.5">
                                  <button
                                    type="button"
                                    onClick={() => toggleCouponMutation.mutate({ id: c._id, isActive: !c.isActive })}
                                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold cursor-pointer ${
                                      c.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                                    }`}
                                  >
                                    {c.isActive ? 'Active' : 'Disabled'}
                                  </button>
                                </td>
                                <td className="px-5 py-3.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => deleteCouponMutation.mutate(c._id)}
                                    title="Delete coupon"
                                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: PAYMENTS LEDGER */}
            {tab === 'payments' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Subscription Payments</h1>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Total collected: {formatINR(summary.collectedRevenueTotal)} • This month:{' '}
                      {formatINR(summary.collectedThisMonth)}
                    </p>
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="text-left px-5 py-3.5 font-semibold">Date</th>
                          <th className="text-left px-4 py-3.5 font-semibold">Shopkeeper</th>
                          <th className="text-left px-4 py-3.5 font-semibold">Plan</th>
                          <th className="text-left px-4 py-3.5 font-semibold">Cycle</th>
                          <th className="text-left px-4 py-3.5 font-semibold">Mode / Ref</th>
                          <th className="text-right px-5 py-3.5 font-semibold">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.recentPayments.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                              No subscription payments recorded yet.
                            </td>
                          </tr>
                        ) : (
                          data.recentPayments.map((p, idx) => (
                            <tr key={`${p.companyId}-${idx}`} className="hover:bg-slate-50/70">
                              <td className="px-5 py-3.5 text-xs text-slate-600">{formatDateIN(p.paidAt)}</td>
                              <td className="px-4 py-3.5 font-semibold text-slate-900">{p.companyName}</td>
                              <td className="px-4 py-3.5 text-xs text-slate-700">{p.planName || p.planCode}</td>
                              <td className="px-4 py-3.5">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                    p.billingCycle === 'YEARLY'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-teal-50 text-[#0d6e66]'
                                  }`}
                                >
                                  {p.billingCycle}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 text-xs text-slate-600">
                                {p.paymentMode || 'UPI'} {p.referenceNo ? `• ${p.referenceNo}` : ''}
                              </td>
                              <td className="px-5 py-3.5 text-right font-bold text-[#0d6e66]">
                                {formatINR(p.amountInr)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Manage Membership Modal (matching Screenshot 4) */}
      <Modal
        open={Boolean(managingTenant)}
        onClose={() => setManagingTenant(null)}
        title={`Manage Membership • ${managingTenant?.name || ''}`}
        maxWidth="max-w-md"
      >
        {managingTenant && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
              <div className="w-10 h-10 rounded-full bg-teal-50 text-[#0d6e66] font-bold text-sm flex items-center justify-center shrink-0">
                {getInitials(managingTenant.name)}
              </div>
              <div className="min-w-0 text-xs">
                <div className="font-bold text-slate-900 text-sm truncate">{managingTenant.name}</div>
                <div className="text-slate-500 mt-0.5">
                  {managingTenant.phone || `@${managingTenant.metrics.primaryAdmin?.username || 'owner'}`} •{' '}
                  {INDUSTRY_PROFILES[managingTenant.businessType]?.label || managingTenant.businessType} • Current:{' '}
                  {managingTenant.subscription.planName}
                </div>
              </div>
            </div>

            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                const cycle = grantPeriod === 'CUSTOM' ? 'MONTHLY' : grantPeriod;
                subscriptionMutation.mutate({
                  companyId: managingTenant._id,
                  body: {
                    planCode: grantPlanCode,
                    billingCycle: cycle,
                    status: grantPlanCode === 'TRIAL' || cycle === 'TRIAL' ? 'TRIAL' : 'ACTIVE',
                    priceInr: Number(grantPrice) || 0,
                    expiresAt: customExpiry || undefined,
                    recordPayment: recordPayment && grantPlanCode !== 'TRIAL',
                    paymentAmount: Number(grantPrice) || 0,
                    paymentMode,
                    referenceNo: paymentRef,
                  },
                });
              }}
            >
              <div className="text-sm font-bold text-slate-900">Grant membership</div>

              <SelectField
                label="Plan"
                value={grantPlanCode}
                onChange={(e) => syncGrantPlanPeriod(e.target.value, grantPeriod)}
              >
                {(data?.plans || []).map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </SelectField>

              <SelectField
                label="Period"
                value={grantPeriod}
                onChange={(e) => syncGrantPlanPeriod(grantPlanCode, e.target.value as any)}
              >
                <option value="MONTHLY">Monthly (30 days)</option>
                <option value="YEARLY">Yearly (365 days)</option>
                <option value="TRIAL">14-Day Trial</option>
                <option value="CUSTOM">Custom Expiry Date</option>
              </SelectField>

              {grantPeriod === 'CUSTOM' && (
                <InputField
                  label="Custom Expiry Date"
                  type="date"
                  value={customExpiry}
                  onChange={(e) => setCustomExpiry(e.target.value)}
                />
              )}

              {grantPlanCode !== 'TRIAL' && grantPeriod !== 'TRIAL' && (
                <div className="p-3 rounded-xl bg-teal-50/50 border border-teal-100 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recordPayment}
                      onChange={(e) => setRecordPayment(e.target.checked)}
                      className="accent-[#0d6e66]"
                    />
                    Record ₹{Number(grantPrice || 0).toLocaleString('en-IN')} payment
                  </label>
                  {recordPayment && (
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={paymentMode}
                        onChange={(e) => setPaymentMode(e.target.value as any)}
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                      >
                        <option value="UPI">UPI</option>
                        <option value="BANK">Bank Transfer</option>
                        <option value="CASH">Cash</option>
                        <option value="CARD">Card</option>
                      </select>
                      <input
                        placeholder="Ref / UTR #"
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={subscriptionMutation.isPending}
                className="w-full py-2.5 rounded-xl bg-[#0d6e66] hover:bg-[#09544e] text-white text-sm font-semibold transition cursor-pointer"
              >
                {subscriptionMutation.isPending ? 'Saving...' : 'Grant membership'}
              </button>
            </form>

            {/* Revoke / Suspend Footer */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-red-600">Revoke membership</div>
                <div className="text-xs text-slate-500">Reset shopkeeper back to Trial or suspend access.</div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    subscriptionMutation.mutate({
                      companyId: managingTenant._id,
                      body: {
                        planCode: 'TRIAL',
                        billingCycle: 'TRIAL',
                        status: 'TRIAL',
                        priceInr: 0,
                        recordPayment: false,
                      },
                    })
                  }
                  className="px-3 py-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 text-xs font-semibold cursor-pointer"
                >
                  Revoke
                </button>
                <button
                  type="button"
                  onClick={() =>
                    toggleStatusMutation.mutate({
                      companyId: managingTenant._id,
                      isActive: !managingTenant.isActive,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  {managingTenant.isActive ? 'Suspend' : 'Activate'}
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Enroll New Shopkeeper Modal */}
      <Modal
        open={enrollOpen}
        onClose={() => setEnrollOpen(false)}
        title="Enroll New Shopkeeper"
      >
        <form
          className="space-y-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            enrollMutation.mutate(enrollForm);
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label="Shop / Business Name *"
              required
              minLength={2}
              placeholder="e.g. Balaji Stationery & Books"
              value={enrollForm.businessName}
              onChange={(e) => setEnrollForm((f) => ({ ...f, businessName: e.target.value }))}
            />
            <SelectField
              label="Industry / Business Type *"
              value={enrollForm.businessType}
              onChange={(e) => setEnrollForm((f) => ({ ...f, businessType: e.target.value as BusinessType }))}
            >
              {Object.values(INDUSTRY_PROFILES).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </SelectField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <InputField
              label="Owner Name *"
              required
              minLength={2}
              value={enrollForm.ownerName}
              onChange={(e) => setEnrollForm((f) => ({ ...f, ownerName: e.target.value }))}
            />
            <InputField
              label="Login Username *"
              required
              minLength={3}
              value={enrollForm.username}
              onChange={(e) => setEnrollForm((f) => ({ ...f, username: e.target.value }))}
            />
            <InputField
              label="Password *"
              type="password"
              required
              minLength={6}
              value={enrollForm.password}
              onChange={(e) => setEnrollForm((f) => ({ ...f, password: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <InputField
              label="Mobile No."
              value={enrollForm.phone}
              onChange={(e) => setEnrollForm((f) => ({ ...f, phone: e.target.value }))}
            />
            <InputField
              label="Email"
              type="email"
              value={enrollForm.email}
              onChange={(e) => setEnrollForm((f) => ({ ...f, email: e.target.value }))}
            />
            <InputField
              label="GSTIN (optional)"
              value={enrollForm.gstin}
              onChange={(e) => setEnrollForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-teal-50/50 border border-teal-100">
            <SelectField
              label="Subscription Plan"
              value={enrollForm.planCode}
              onChange={(e) => setEnrollForm((f) => ({ ...f, planCode: e.target.value }))}
            >
              {(data?.plans || []).map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Billing Cycle"
              value={enrollForm.billingCycle}
              onChange={(e) => setEnrollForm((f) => ({ ...f, billingCycle: e.target.value as any }))}
            >
              <option value="MONTHLY">Monthly</option>
              <option value="YEARLY">Yearly</option>
              <option value="TRIAL">14-Day Trial</option>
            </SelectField>
            <SelectField
              label="Initial Status"
              value={enrollForm.status}
              onChange={(e) => setEnrollForm((f) => ({ ...f, status: e.target.value as any }))}
            >
              <option value="ACTIVE">ACTIVE (Paid)</option>
              <option value="TRIAL">TRIAL</option>
            </SelectField>
          </div>

          {enrollError && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{enrollError}</div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setEnrollOpen(false)}>
              Cancel
            </Button>
            <button
              type="submit"
              disabled={enrollMutation.isPending}
              className="px-4 py-2 rounded-xl bg-[#0d6e66] hover:bg-[#09544e] text-white text-sm font-semibold transition cursor-pointer"
            >
              {enrollMutation.isPending ? 'Provisioning...' : 'Enroll Shopkeeper'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
