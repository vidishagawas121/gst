import React, { useMemo, useState } from 'react';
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
  Activity,
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  Crown,
  Edit3,
  ExternalLink,
  IndianRupee,
  Layers,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { BusinessType, INDUSTRY_PROFILES } from '../lib/industryProfiles';
import { formatDateIN, formatINR, toInputDate } from '../lib/format';
import { Badge, Button, Card, InputField, Modal, PageHeader, SelectField } from '../components/UI';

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

const STATUS_BADGE: Record<string, 'green' | 'blue' | 'amber' | 'red' | 'slate'> = {
  ACTIVE: 'green',
  TRIAL: 'blue',
  PAST_DUE: 'amber',
  SUSPENDED: 'red',
  CANCELLED: 'slate',
};

export const SuperAdminPage: React.FC = () => {
  const { isSuperAdmin, setActiveCompany, refreshSession } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [tab, setTab] = useState<'tenants' | 'plans' | 'payments'>('tenants');
  const [search, setSearch] = useState('');
  const [industryFilter, setIndustryFilter] = useState('ALL');
  const [planFilter, setPlanFilter] = useState('ALL');
  const [cycleFilter, setCycleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [actionMsg, setActionMsg] = useState('');

  // Manage Tenant Subscription Modal
  const [editingTenant, setEditingTenant] = useState<TenantRecord | null>(null);
  const [subPlanCode, setSubPlanCode] = useState('GROWTH');
  const [subCycle, setSubCycle] = useState<'TRIAL' | 'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [subStatus, setSubStatus] = useState<'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED'>('ACTIVE');
  const [subPrice, setSubPrice] = useState(999);
  const [subExpiresAt, setSubExpiresAt] = useState('');
  const [subNotes, setSubNotes] = useState('');
  const [recordPayment, setRecordPayment] = useState(true);
  const [paymentMode, setPaymentMode] = useState<'UPI' | 'BANK' | 'CASH' | 'CARD' | 'CHEQUE'>('UPI');
  const [paymentRef, setPaymentRef] = useState('');

  // Edit Plan Pricing Modal
  const [editingPlan, setEditingPlan] = useState<PlanRecord | null>(null);
  const [planName, setPlanName] = useState('');
  const [planTagline, setPlanTagline] = useState('');
  const [planMonthly, setPlanMonthly] = useState(0);
  const [planYearly, setPlanYearly] = useState(0);
  const [planTrialDays, setPlanTrialDays] = useState(14);
  const [planMaxUsers, setPlanMaxUsers] = useState(5);
  const [planMaxInvoices, setPlanMaxInvoices] = useState(0);
  const [planBadge, setPlanBadge] = useState('');
  const [planPopular, setPlanPopular] = useState(false);

  // Enroll New Shopkeeper Modal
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
    queryFn: async () => (await api.get('/superadmin/overview')).data.data as SuperAdminOverview,
    enabled: isSuperAdmin,
  });

  const subscriptionMutation = useMutation({
    mutationFn: async (payload: { companyId: string; body: any }) =>
      (await api.patch(`/superadmin/tenants/${payload.companyId}/subscription`, payload.body)).data,
    onSuccess: async () => {
      setEditingTenant(null);
      setActionMsg('Tenant subscription updated successfully.');
      await qc.invalidateQueries({ queryKey: ['superadmin-overview'] });
      await refreshSession();
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async (payload: { companyId: string; isActive: boolean }) =>
      (await api.patch(`/superadmin/tenants/${payload.companyId}/status`, { isActive: payload.isActive })).data,
    onSuccess: async () => {
      setActionMsg('Tenant account status updated.');
      await qc.invalidateQueries({ queryKey: ['superadmin-overview'] });
      await refreshSession();
    },
  });

  const planMutation = useMutation({
    mutationFn: async (payload: { code: string; body: any }) =>
      (await api.put(`/superadmin/plans/${payload.code}`, payload.body)).data,
    onSuccess: async () => {
      setEditingPlan(null);
      setActionMsg('Subscription plan pricing updated.');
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
      setActionMsg('New shopkeeper enrolled & workspace provisioned!');
      await qc.invalidateQueries({ queryKey: ['superadmin-overview'] });
      await refreshSession();
    },
    onError: (err: any) => {
      setEnrollError(err?.response?.data?.message || 'Failed to enroll tenant');
    },
  });

  const openManageSubscription = (tenant: TenantRecord) => {
    const sub = tenant.subscription;
    setEditingTenant(tenant);
    setSubPlanCode(sub.planCode || 'GROWTH');
    setSubCycle(sub.billingCycle || 'MONTHLY');
    setSubStatus(sub.status || 'ACTIVE');
    setSubPrice(Number(sub.priceInr || 0));
    const defaultExp = new Date();
    if (sub.billingCycle === 'YEARLY') defaultExp.setFullYear(defaultExp.getFullYear() + 1);
    else if (sub.billingCycle === 'MONTHLY') defaultExp.setMonth(defaultExp.getMonth() + 1);
    else defaultExp.setDate(defaultExp.getDate() + 14);
    setSubExpiresAt(toInputDate(sub.expiresAt || defaultExp));
    setSubNotes(sub.notes || '');
    setRecordPayment(sub.status !== 'SUSPENDED' && sub.status !== 'CANCELLED');
    setPaymentMode('UPI');
    setPaymentRef('');
  };

  const handlePlanOrCycleChange = (nextPlanCode: string, nextCycle: 'TRIAL' | 'MONTHLY' | 'YEARLY') => {
    setSubPlanCode(nextPlanCode);
    setSubCycle(nextCycle);
    const plan = data?.plans.find((p) => p.code === nextPlanCode);
    if (plan) {
      const nextPrice =
        nextCycle === 'YEARLY' ? plan.yearlyPriceInr : nextCycle === 'MONTHLY' ? plan.monthlyPriceInr : 0;
      setSubPrice(nextPrice);
    }
    const exp = new Date();
    if (nextCycle === 'YEARLY') exp.setFullYear(exp.getFullYear() + 1);
    else if (nextCycle === 'MONTHLY') exp.setMonth(exp.getMonth() + 1);
    else exp.setDate(exp.getDate() + (plan?.trialDays || 14));
    setSubExpiresAt(toInputDate(exp));
    if (nextCycle === 'TRIAL') {
      setSubStatus('TRIAL');
      setRecordPayment(false);
    } else if (subStatus === 'TRIAL') {
      setSubStatus('ACTIVE');
      setRecordPayment(true);
    }
  };

  const openEditPlan = (plan: PlanRecord) => {
    setEditingPlan(plan);
    setPlanName(plan.name);
    setPlanTagline(plan.tagline || '');
    setPlanMonthly(plan.monthlyPriceInr);
    setPlanYearly(plan.yearlyPriceInr);
    setPlanTrialDays(plan.trialDays);
    setPlanMaxUsers(plan.maxUsers);
    setPlanMaxInvoices(plan.maxInvoicesPerMonth);
    setPlanBadge(plan.badge || '');
    setPlanPopular(Boolean(plan.isPopular));
  };

  const filteredTenants = useMemo(() => {
    const tenants = data?.tenants || [];
    const q = search.trim().toLowerCase();
    return tenants.filter((t) => {
      if (industryFilter !== 'ALL' && t.businessType !== industryFilter) return false;
      if (planFilter !== 'ALL' && t.subscription.planCode !== planFilter) return false;
      if (cycleFilter !== 'ALL' && t.subscription.billingCycle !== cycleFilter) return false;
      if (statusFilter === 'EXPIRING' && !t.subscription.isExpiringSoon) return false;
      else if (statusFilter === 'EXPIRED' && !t.subscription.isExpired) return false;
      else if (statusFilter === 'SUSPENDED' && t.isActive && t.subscription.status !== 'SUSPENDED') return false;
      else if (
        statusFilter !== 'ALL' &&
        statusFilter !== 'EXPIRING' &&
        statusFilter !== 'EXPIRED' &&
        statusFilter !== 'SUSPENDED' &&
        t.subscription.status !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        (t.gstin || '').toLowerCase().includes(q) ||
        (t.phone || '').toLowerCase().includes(q) ||
        (t.metrics.primaryAdmin?.fullName || '').toLowerCase().includes(q) ||
        (t.metrics.primaryAdmin?.username || '').toLowerCase().includes(q)
      );
    });
  }, [data?.tenants, search, industryFilter, planFilter, cycleFilter, statusFilter]);

  if (!isSuperAdmin) {
    return (
      <Card className="p-8 text-center max-w-lg mx-auto mt-10 border-red-200 bg-red-50/40">
        <ShieldAlert className="w-10 h-10 text-red-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Restricted Access</h2>
        <p className="text-sm text-slate-600 mt-1">
          This portal is reserved exclusively for Fourise Platform Super Administrators.
        </p>
      </Card>
    );
  }

  const summary = data?.summary;

  return (
    <div className="space-y-5">
      {/* Fourise Hero Header */}
      <div className="rounded-2xl bg-gradient-to-r from-[#091c2f] via-[#0f2942] to-[#0369a1] text-white p-5 sm:p-6 shadow-md border border-sky-900/40">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shrink-0 shadow-md">
              <Crown className="w-6 h-6" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-sky-200 text-[11px] font-semibold uppercase tracking-wider mb-1">
                <Sparkles className="w-3 h-3 text-amber-300" /> Fourise SaaS Control Plane
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Fourise Super Admin &amp; Subscriptions
              </h1>
              <p className="text-xs sm:text-sm text-sky-100/80 mt-0.5">
                Live overview of all enrolled shopkeepers, monthly &amp; yearly subscription revenue, and platform usage
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="!bg-white/10 !text-white !border-white/20 hover:!bg-white/20"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh Live Data
            </Button>
            <Button
              size="sm"
              onClick={() => setEnrollOpen(true)}
              className="!bg-gradient-to-r !from-amber-400 !to-orange-500 !text-slate-950 !font-bold hover:!from-amber-300 hover:!to-orange-400"
            >
              <Plus className="w-4 h-4" /> Onboard Shopkeeper
            </Button>
          </div>
        </div>
      </div>

      {actionMsg && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-800">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> {actionMsg}
          </span>
          <button onClick={() => setActionMsg('')} className="text-emerald-700 font-bold cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {isLoading || !summary ? (
        <Card className="p-8 text-center text-sm text-slate-500">Loading Fourise platform telemetry...</Card>
      ) : (
        <>
          {/* Top KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <Card className="p-4 border-l-4 border-l-sky-500 bg-gradient-to-br from-white to-sky-50/40">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>ENROLLED SHOPKEEPERS</span>
                <Building2 className="w-4 h-4 text-sky-600" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">{summary.totalTenants}</div>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-medium">
                  {summary.activeTenants} Active
                </span>
                <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-medium">
                  {summary.trialTenants} Trial
                </span>
                {summary.suspendedTenants > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-medium">
                    {summary.suspendedTenants} Suspended
                  </span>
                )}
              </div>
            </Card>

            <Card className="p-4 border-l-4 border-l-emerald-500 bg-gradient-to-br from-white to-emerald-50/40">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>MONTHLY &amp; ANNUAL RUN RATE</span>
                <IndianRupee className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-xl sm:text-2xl font-extrabold text-emerald-700 mt-1">
                {formatINR(summary.mrrInr)}
                <span className="text-xs font-medium text-slate-500"> /mo</span>
              </div>
              <div className="text-xs text-slate-600 mt-1.5 font-medium">
                Projected ARR: <strong className="text-slate-900">{formatINR(summary.arrInr)}</strong>
              </div>
            </Card>

            <Card className="p-4 border-l-4 border-l-amber-500 bg-gradient-to-br from-white to-amber-50/40">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>SUBSCRIPTION BILLING SPLIT</span>
                <Calendar className="w-4 h-4 text-amber-600" />
              </div>
              <div className="flex items-baseline gap-3 mt-1">
                <div>
                  <span className="text-2xl font-extrabold text-slate-900">{summary.monthlySubscribers}</span>
                  <span className="text-xs text-slate-500 ml-1">Monthly</span>
                </div>
                <span className="text-slate-300">/</span>
                <div>
                  <span className="text-2xl font-extrabold text-indigo-700">{summary.yearlySubscribers}</span>
                  <span className="text-xs text-slate-500 ml-1">Yearly</span>
                </div>
              </div>
              <div className="text-xs text-slate-600 mt-1.5">
                Collected: <strong className="text-emerald-700">{formatINR(summary.collectedRevenueTotal)}</strong>
              </div>
            </Card>

            <Card className="p-4 border-l-4 border-l-indigo-500 bg-gradient-to-br from-white to-indigo-50/40">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>PLATFORM BILLING VOLUME</span>
                <TrendingUp className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
                {formatINR(summary.totalSalesGmv)}
              </div>
              <div className="text-xs text-slate-600 mt-1.5 flex flex-wrap gap-x-3">
                <span>{summary.totalSalesInvoices} Bills</span>
                <span>{summary.totalPlatformUsers} Users</span>
                <span>{summary.totalProducts} SKUs</span>
              </div>
            </Card>
          </div>

          {/* Alerts Row if Expiring / Expired */}
          {(summary.expiringSoonCount > 0 || summary.expiredTenants > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <div className="flex items-center gap-2 font-medium">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  {summary.expiredTenants > 0 && `${summary.expiredTenants} tenant(s) expired. `}
                  {summary.expiringSoonCount > 0 && `${summary.expiringSoonCount} subscription(s) expiring within 7 days.`}
                </span>
              </div>
              <div className="flex gap-2">
                {summary.expiringSoonCount > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setTab('tenants');
                      setStatusFilter('EXPIRING');
                    }}
                  >
                    View Expiring Soon
                  </Button>
                )}
                {summary.expiredTenants > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setTab('tenants');
                      setStatusFilter('EXPIRED');
                    }}
                  >
                    View Expired
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Charts & Plan / Industry Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="p-4 lg:col-span-2">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">6-Month Enrollment &amp; Subscription Revenue</h2>
                  <p className="text-xs text-slate-500">New businesses onboarded vs collected subscription fees (INR)</p>
                </div>
                <Activity className="w-4 h-4 text-sky-600" />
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
                    <Bar yAxisId="left" dataKey="revenue" name="Revenue (₹)" fill="#0284c7" radius={[4, 4, 0, 0]} />
                    <Bar yAxisId="right" dataKey="signups" name="New Shops" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-4 flex flex-col justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 mb-2">Shopkeepers by Industry</h2>
                <div className="space-y-2">
                  {data.industryBreakdown.map((item) => {
                    const prof = INDUSTRY_PROFILES[item.businessType as BusinessType];
                    return (
                      <div key={item.businessType} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-0">
                        <div>
                          <div className="font-semibold text-slate-800">{prof?.label || item.businessType}</div>
                          <div className="text-[11px] text-slate-500">GMV: {formatINR(item.gmv)}</div>
                        </div>
                        <Badge tone="blue">{item.count} shops</Badge>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Plan Distribution</h3>
                <div className="grid grid-cols-2 gap-2">
                  {data.planBreakdown.map((p) => (
                    <div key={p.planCode} className="p-2 rounded-lg bg-slate-50 border border-slate-200/70 text-xs">
                      <div className="font-bold text-slate-900 truncate">{p.planName}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {p.count} total ({p.monthlyCount}M / {p.yearlyCount}Y)
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>

          {/* Section Switcher Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2.5">
            <button
              type="button"
              onClick={() => setTab('tenants')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'tenants'
                  ? 'bg-gradient-to-r from-[#0f2942] to-[#0284c7] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-sky-50'
              }`}
            >
              <Building2 className="w-4 h-4" /> Enrolled Tenants ({data.tenants.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('plans')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'plans'
                  ? 'bg-gradient-to-r from-[#0f2942] to-[#0284c7] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-sky-50'
              }`}
            >
              <Layers className="w-4 h-4" /> Monthly &amp; Yearly Plans ({data.plans.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('payments')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'payments'
                  ? 'bg-gradient-to-r from-[#0f2942] to-[#0284c7] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-sky-50'
              }`}
            >
              <CreditCard className="w-4 h-4" /> Subscription Payments ({data.recentPayments.length})
            </button>
          </div>

          {/* TAB 1: TENANTS */}
          {tab === 'tenants' && (
            <div className="space-y-4">
              <Card className="p-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  <div className="relative lg:col-span-2">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search shopkeeper, owner, username, GSTIN, mobile..."
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                    />
                  </div>
                  <SelectField value={industryFilter} onChange={(e) => setIndustryFilter(e.target.value)}>
                    <option value="ALL">All Industries</option>
                    {Object.values(INDUSTRY_PROFILES).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField value={planFilter} onChange={(e) => setPlanFilter(e.target.value)}>
                    <option value="ALL">All Plans</option>
                    {data.plans.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name}
                      </option>
                    ))}
                  </SelectField>
                  <div className="grid grid-cols-2 gap-2">
                    <SelectField value={cycleFilter} onChange={(e) => setCycleFilter(e.target.value)}>
                      <option value="ALL">All Cycles</option>
                      <option value="MONTHLY">Monthly</option>
                      <option value="YEARLY">Yearly</option>
                      <option value="TRIAL">Trial</option>
                    </SelectField>
                    <SelectField value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                      <option value="ALL">All Status</option>
                      <option value="ACTIVE">Active</option>
                      <option value="TRIAL">Trial</option>
                      <option value="EXPIRING">Expiring</option>
                      <option value="EXPIRED">Expired</option>
                      <option value="SUSPENDED">Suspended</option>
                    </SelectField>
                  </div>
                </div>
              </Card>

              {/* Desktop Table */}
              <Card className="hidden lg:block overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                      <tr>
                        <th className="text-left px-4 py-3">Business / Tenant</th>
                        <th className="text-left px-4 py-3">Owner / Activity</th>
                        <th className="text-left px-4 py-3">Plan &amp; Cycle</th>
                        <th className="text-left px-4 py-3">Status &amp; Expiry</th>
                        <th className="text-right px-4 py-3">Invoices &amp; GMV</th>
                        <th className="text-right px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredTenants.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                            No shopkeepers match the selected filters.
                          </td>
                        </tr>
                      ) : (
                        filteredTenants.map((tenant) => {
                          const indLabel = INDUSTRY_PROFILES[tenant.businessType]?.label || tenant.businessType;
                          const sub = tenant.subscription;
                          return (
                            <tr key={tenant._id} className="hover:bg-sky-50/40 transition">
                              <td className="px-4 py-3">
                                <div className="font-bold text-slate-900">{tenant.name}</div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-xs text-slate-500">
                                  <Badge tone="blue">{indLabel}</Badge>
                                  {tenant.gstin && <span className="font-mono">{tenant.gstin}</span>}
                                </div>
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  Enrolled {formatDateIN(tenant.createdAt)}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs">
                                <div className="font-semibold text-slate-800">
                                  {tenant.metrics.primaryAdmin?.fullName || 'No owner user'}
                                </div>
                                <div className="text-slate-500">
                                  @{tenant.metrics.primaryAdmin?.username || '-'} • {tenant.metrics.usersCount} user(s)
                                </div>
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  Last login: {formatDateIN(tenant.metrics.lastLoginAt)}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs">
                                <div className="font-bold text-slate-900">{sub.planName}</div>
                                <div className="text-slate-600 mt-0.5">
                                  <span className="font-semibold">{sub.billingCycle}</span> •{' '}
                                  {sub.priceInr > 0 ? formatINR(sub.priceInr) : 'Free'}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs">
                                <div className="flex flex-wrap items-center gap-1">
                                  <Badge tone={STATUS_BADGE[sub.status] || 'slate'}>{sub.status}</Badge>
                                  {sub.isExpired && <Badge tone="red">EXPIRED</Badge>}
                                  {sub.isExpiringSoon && <Badge tone="amber">EXPIRING SOON</Badge>}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-1">
                                  Valid till: {formatDateIN(sub.expiresAt)}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right text-xs">
                                <div className="font-bold text-slate-900">{formatINR(tenant.metrics.salesVolume)}</div>
                                <div className="text-slate-600">
                                  {tenant.metrics.salesCount} bills ({tenant.metrics.gstSalesCount} GST /{' '}
                                  {tenant.metrics.nonGstSalesCount} Non-GST)
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {tenant.metrics.customersCount} parties • {tenant.metrics.productsCount} products
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <Button size="sm" variant="secondary" onClick={() => openManageSubscription(tenant)}>
                                    <CreditCard className="w-3.5 h-3.5" /> Plan / Renew
                                  </Button>
                                  {tenant.isActive && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      title="Open this shopkeeper's ERP dashboard"
                                      onClick={async () => {
                                        await setActiveCompany(tenant._id);
                                        navigate('/');
                                      }}
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" /> Inspect
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    variant={tenant.isActive ? 'ghost' : 'outline'}
                                    onClick={() =>
                                      toggleStatusMutation.mutate({
                                        companyId: tenant._id,
                                        isActive: !tenant.isActive,
                                      })
                                    }
                                    title={tenant.isActive ? 'Suspend tenant' : 'Reactivate tenant'}
                                  >
                                    {tenant.isActive ? (
                                      <ShieldAlert className="w-3.5 h-3.5 text-red-500" />
                                    ) : (
                                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                    )}
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Mobile Card View */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 lg:hidden">
                {filteredTenants.map((tenant) => {
                  const indLabel = INDUSTRY_PROFILES[tenant.businessType]?.label || tenant.businessType;
                  const sub = tenant.subscription;
                  return (
                    <Card key={tenant._id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{tenant.name}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{indLabel}</div>
                        </div>
                        <Badge tone={STATUS_BADGE[sub.status] || 'slate'}>{sub.status}</Badge>
                      </div>

                      <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-slate-50 text-xs">
                        <div>
                          <div className="text-[11px] text-slate-500">Plan / Billing</div>
                          <div className="font-bold text-slate-900">{sub.planName}</div>
                          <div className="text-slate-600">
                            {sub.billingCycle} • {sub.priceInr > 0 ? formatINR(sub.priceInr) : 'Free'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">Valid Till</div>
                          <div className="font-semibold text-slate-900">{formatDateIN(sub.expiresAt)}</div>
                          <div className="text-[11px] text-slate-500">
                            @{tenant.metrics.primaryAdmin?.username || '-'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span>
                          <strong>{tenant.metrics.salesCount}</strong> bills • <strong>{tenant.metrics.usersCount}</strong> users
                        </span>
                        <span className="font-bold text-slate-900">{formatINR(tenant.metrics.salesVolume)}</span>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button size="sm" variant="secondary" className="flex-1" onClick={() => openManageSubscription(tenant)}>
                          Plan / Renew
                        </Button>
                        {tenant.isActive && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              await setActiveCompany(tenant._id);
                              navigate('/');
                            }}
                          >
                            Inspect
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            toggleStatusMutation.mutate({ companyId: tenant._id, isActive: !tenant.isActive })
                          }
                        >
                          {tenant.isActive ? 'Suspend' : 'Activate'}
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: MONTHLY & YEARLY PLANS */}
          {tab === 'plans' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {data.plans.map((plan) => {
                const yearlySavings = Math.max(0, plan.monthlyPriceInr * 12 - plan.yearlyPriceInr);
                const stats = data.planBreakdown.find((b) => b.planCode === plan.code);
                return (
                  <Card
                    key={plan.code}
                    className={`p-5 flex flex-col justify-between border-t-4 ${
                      plan.isPopular ? 'border-t-amber-500 ring-1 ring-amber-200' : 'border-t-sky-600'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-sky-700">{plan.code}</span>
                        {plan.badge && <Badge tone={plan.isPopular ? 'amber' : 'blue'}>{plan.badge}</Badge>}
                      </div>
                      <h3 className="text-lg font-extrabold text-slate-900 mt-1">{plan.name}</h3>
                      <p className="text-xs text-slate-500 mt-0.5 min-h-[2rem]">{plan.tagline}</p>

                      <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                        <div className="flex items-baseline justify-between">
                          <span className="text-xs text-slate-600 font-medium">Monthly</span>
                          <span className="text-base font-extrabold text-slate-900">
                            {plan.monthlyPriceInr === 0 ? 'Free' : `${formatINR(plan.monthlyPriceInr)}/mo`}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between">
                          <span className="text-xs text-slate-600 font-medium">Yearly</span>
                          <span className="text-base font-extrabold text-emerald-700">
                            {plan.yearlyPriceInr === 0 ? `${plan.trialDays} Days` : `${formatINR(plan.yearlyPriceInr)}/yr`}
                          </span>
                        </div>
                        {yearlySavings > 0 && (
                          <div className="text-[11px] font-semibold text-emerald-700 text-right">
                            Saves {formatINR(yearlySavings)}/year vs monthly
                          </div>
                        )}
                      </div>

                      <div className="mt-3 text-xs text-slate-600 flex items-center justify-between">
                        <span>Max Users: <strong>{plan.maxUsers}</strong></span>
                        <span>
                          Bills/mo: <strong>{plan.maxInvoicesPerMonth === 0 ? 'Unlimited' : plan.maxInvoicesPerMonth}</strong>
                        </span>
                      </div>

                      <ul className="mt-3 space-y-1.5 text-xs text-slate-700">
                        {plan.features.map((f, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                      <div className="text-xs text-slate-600">
                        <strong>{stats?.count || 0}</strong> enrolled ({stats?.monthlyCount || 0}M /{' '}
                        {stats?.yearlyCount || 0}Y)
                      </div>
                      <Button size="sm" variant="outline" onClick={() => openEditPlan(plan)}>
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          {/* TAB 3: SUBSCRIPTION PAYMENTS */}
          {tab === 'payments' && (
            <Card className="overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Collected Subscription Payments</h2>
                  <p className="text-xs text-slate-500">
                    Total collected: {formatINR(summary.collectedRevenueTotal)} • This month:{' '}
                    {formatINR(summary.collectedThisMonth)}
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="text-left px-4 py-2.5">Date</th>
                      <th className="text-left px-4 py-2.5">Shopkeeper / Tenant</th>
                      <th className="text-left px-4 py-2.5">Plan &amp; Cycle</th>
                      <th className="text-left px-4 py-2.5">Mode / Reference</th>
                      <th className="text-right px-4 py-2.5">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentPayments.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                          No subscription payments recorded yet.
                        </td>
                      </tr>
                    ) : (
                      data.recentPayments.map((p, idx) => (
                        <tr key={`${p.companyId}-${idx}`} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 text-xs text-slate-600">{formatDateIN(p.paidAt)}</td>
                          <td className="px-4 py-2.5 font-semibold text-slate-900">{p.companyName}</td>
                          <td className="px-4 py-2.5 text-xs">
                            <span className="font-semibold text-slate-800">{p.planName || p.planCode}</span> •{' '}
                            <Badge tone={p.billingCycle === 'YEARLY' ? 'green' : 'blue'}>{p.billingCycle}</Badge>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-600">
                            {p.paymentMode || 'UPI'} {p.referenceNo ? `(${p.referenceNo})` : ''}
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                            {formatINR(p.amountInr)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {/* Manage / Renew Tenant Subscription Modal */}
      <Modal
        open={Boolean(editingTenant)}
        onClose={() => setEditingTenant(null)}
        title={`Manage Subscription — ${editingTenant?.name || ''}`}
      >
        {editingTenant && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              subscriptionMutation.mutate({
                companyId: editingTenant._id,
                body: {
                  planCode: subPlanCode,
                  billingCycle: subCycle,
                  status: subStatus,
                  priceInr: Number(subPrice) || 0,
                  expiresAt: subExpiresAt || undefined,
                  notes: subNotes,
                  recordPayment,
                  paymentAmount: Number(subPrice) || 0,
                  paymentMode,
                  referenceNo: paymentRef,
                },
              });
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <SelectField
                label="Subscription Plan"
                value={subPlanCode}
                onChange={(e) => handlePlanOrCycleChange(e.target.value, subCycle)}
              >
                {data?.plans.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </SelectField>

              <SelectField
                label="Billing Cycle"
                value={subCycle}
                onChange={(e) => handlePlanOrCycleChange(subPlanCode, e.target.value as 'TRIAL' | 'MONTHLY' | 'YEARLY')}
              >
                <option value="MONTHLY">Monthly Plan</option>
                <option value="YEARLY">Yearly Plan</option>
                <option value="TRIAL">Free Trial</option>
              </SelectField>

              <SelectField
                label="Subscription Status"
                value={subStatus}
                onChange={(e) => setSubStatus(e.target.value as any)}
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="TRIAL">TRIAL</option>
                <option value="PAST_DUE">PAST_DUE</option>
                <option value="SUSPENDED">SUSPENDED</option>
                <option value="CANCELLED">CANCELLED</option>
              </SelectField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField
                label="Plan Fee (₹)"
                type="number"
                min={0}
                value={subPrice}
                onChange={(e) => setSubPrice(Number(e.target.value))}
              />
              <InputField
                label="Valid Till / Expiry Date"
                type="date"
                value={subExpiresAt}
                onChange={(e) => setSubExpiresAt(e.target.value)}
              />
            </div>

            <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2.5">
              <label className="flex items-center gap-2 text-xs font-semibold text-emerald-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recordPayment}
                  onChange={(e) => setRecordPayment(e.target.checked)}
                />
                Record subscription payment ({formatINR(subPrice)}) in Fourise ledger
              </label>
              {recordPayment && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <SelectField
                    label="Payment Mode"
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as any)}
                  >
                    <option value="UPI">UPI</option>
                    <option value="BANK">Bank Transfer / NEFT</option>
                    <option value="CARD">Card</option>
                    <option value="CASH">Cash</option>
                    <option value="CHEQUE">Cheque</option>
                  </SelectField>
                  <InputField
                    label="UTR / Transaction Ref"
                    placeholder="Optional ref #"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                  />
                </div>
              )}
            </div>

            <InputField
              label="Internal Notes"
              placeholder="Discount, renewal follow-up, or onboarding note"
              value={subNotes}
              onChange={(e) => setSubNotes(e.target.value)}
            />

            {editingTenant.subscription?.paymentHistory && editingTenant.subscription.paymentHistory.length > 0 && (
              <div className="border-t border-slate-100 pt-3">
                <div className="text-xs font-bold text-slate-700 mb-1.5">Recent Subscription Payments</div>
                <div className="max-h-28 overflow-y-auto space-y-1 text-xs">
                  {editingTenant.subscription.paymentHistory.map((h, i) => (
                    <div key={i} className="flex items-center justify-between py-1 px-2 rounded bg-slate-50">
                      <span>
                        {formatDateIN(h.paidAt)} • {h.planCode} ({h.billingCycle})
                      </span>
                      <span className="font-bold text-emerald-700">{formatINR(h.amountInr)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditingTenant(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={subscriptionMutation.isPending}>
                {subscriptionMutation.isPending ? 'Saving...' : 'Save Subscription'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Monthly/Yearly Plan Modal */}
      <Modal
        open={Boolean(editingPlan)}
        onClose={() => setEditingPlan(null)}
        title={`Edit Plan — ${editingPlan?.code || ''}`}
      >
        {editingPlan && (
          <form
            className="space-y-3.5"
            onSubmit={(e) => {
              e.preventDefault();
              planMutation.mutate({
                code: editingPlan.code,
                body: {
                  name: planName,
                  tagline: planTagline,
                  monthlyPriceInr: Number(planMonthly) || 0,
                  yearlyPriceInr: Number(planYearly) || 0,
                  trialDays: Number(planTrialDays) || 0,
                  maxUsers: Number(planMaxUsers) || 1,
                  maxInvoicesPerMonth: Number(planMaxInvoices) || 0,
                  badge: planBadge,
                  isPopular: planPopular,
                },
              });
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField label="Plan Display Name" value={planName} onChange={(e) => setPlanName(e.target.value)} required />
              <InputField label="Badge Text" value={planBadge} onChange={(e) => setPlanBadge(e.target.value)} />
            </div>
            <InputField label="Tagline" value={planTagline} onChange={(e) => setPlanTagline(e.target.value)} />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <InputField
                label="Monthly Price (₹)"
                type="number"
                min={0}
                value={planMonthly}
                onChange={(e) => setPlanMonthly(Number(e.target.value))}
              />
              <InputField
                label="Yearly Price (₹)"
                type="number"
                min={0}
                value={planYearly}
                onChange={(e) => setPlanYearly(Number(e.target.value))}
              />
              <InputField
                label="Trial Days"
                type="number"
                min={0}
                value={planTrialDays}
                onChange={(e) => setPlanTrialDays(Number(e.target.value))}
              />
              <InputField
                label="Max Users"
                type="number"
                min={1}
                value={planMaxUsers}
                onChange={(e) => setPlanMaxUsers(Number(e.target.value))}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <InputField
                label="Max Bills / Month (0 = Unlimited)"
                type="number"
                min={0}
                value={planMaxInvoices}
                onChange={(e) => setPlanMaxInvoices(Number(e.target.value))}
              />
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-4 cursor-pointer">
                <input type="checkbox" checked={planPopular} onChange={(e) => setPlanPopular(e.target.checked)} />
                Highlight as Most Popular plan
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditingPlan(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={planMutation.isPending}>
                {planMutation.isPending ? 'Updating...' : 'Save Plan Pricing'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Enroll New Shopkeeper Modal */}
      <Modal
        open={enrollOpen}
        onClose={() => setEnrollOpen(false)}
        title="Onboard New Shopkeeper (Fourise)"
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-sky-50/70 border border-sky-200">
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

          {enrollForm.status === 'ACTIVE' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <SelectField
                label="Payment Mode"
                value={enrollForm.paymentMode}
                onChange={(e) => setEnrollForm((f) => ({ ...f, paymentMode: e.target.value as any }))}
              >
                <option value="UPI">UPI</option>
                <option value="BANK">Bank Transfer</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
              </SelectField>
              <InputField
                label="Payment Reference"
                placeholder="Optional UTR / receipt #"
                value={enrollForm.referenceNo}
                onChange={(e) => setEnrollForm((f) => ({ ...f, referenceNo: e.target.value }))}
              />
            </div>
          )}

          {enrollError && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {enrollError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setEnrollOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={enrollMutation.isPending}>
              {enrollMutation.isPending ? 'Provisioning...' : 'Enroll Shopkeeper'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
