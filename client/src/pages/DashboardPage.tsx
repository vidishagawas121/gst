import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import {
  TrendingUp,
  ShoppingBag,
  IndianRupee,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  Package,
  FileText,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDateIN, formatINR } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, Card, PageHeader } from '../components/UI';

const COLORS = ['#0284c7', '#10b981', '#8b5cf6', '#f59e0b', '#f43f5e'];

function readDashboardCache(key: string) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

export const DashboardPage: React.FC = () => {
  const { activeCompanyId, activeFyId } = useAuth();
  const cacheKey = `erp_dash_${activeCompanyId || 'default'}_${activeFyId || 'default'}`;

  const { data: subInfo } = useQuery({
    queryKey: ['active-subscription', activeCompanyId],
    queryFn: async () => (await api.get('/companies/active/subscription')).data.data,
    enabled: Boolean(activeCompanyId),
    staleTime: 60_000,
  });
  const planUsage = subInfo?.usage;

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['dashboard', activeCompanyId, activeFyId],
    queryFn: async () => {
      const resp = (await api.get('/reports/dashboard')).data;
      try {
        localStorage.setItem(cacheKey, JSON.stringify(resp));
      } catch {
        // ignore quota errors
      }
      return resp;
    },
    initialData: () => readDashboardCache(cacheKey),
    initialDataUpdatedAt: 0,
  });

  if (isLoading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-2">
            <div className="h-6 w-40 bg-slate-200 rounded" />
            <div className="h-3.5 w-72 bg-slate-200 rounded" />
          </div>
          <div className="flex gap-2">
            <div className="h-9 w-36 bg-slate-200 rounded-lg" />
            <div className="h-9 w-32 bg-slate-200 rounded-lg" />
          </div>
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="order-2 xl:order-1 xl:col-span-8 grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-20 sm:h-24 bg-white border border-slate-200 rounded-xl p-2.5 sm:p-3.5 space-y-2">
                <div className="h-3 w-20 bg-slate-200 rounded" />
                <div className="h-5 w-28 bg-slate-200 rounded" />
                <div className="h-2.5 w-16 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
          <div className="order-1 xl:order-2 xl:col-span-4 h-56 bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div className="h-4 w-32 bg-slate-200 rounded" />
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-10 bg-slate-100 rounded-lg" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if ((error && !data) || !data) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
        Failed to load dashboard data. Please check backend connectivity.
      </div>
    );
  }

  const s = data.summary;
  const gstSlabs: Array<{ name: string; value: number }> = data.charts?.salesByGstSlab || [];
  const gstSlabTotal = gstSlabs.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  const kpis = [
    { label: 'Total Sales', value: formatINR(s.totalSales), sub: `${s.salesCount} invoices`, icon: TrendingUp, color: 'text-sky-700 bg-sky-100', cardTone: 'border-t-2 border-t-sky-500 bg-gradient-to-br from-sky-50/70 to-white' },
    { label: 'Total Purchases', value: formatINR(s.totalPurchases), sub: `${s.purchaseCount} bills`, icon: ShoppingBag, color: 'text-indigo-700 bg-indigo-100', cardTone: 'border-t-2 border-t-indigo-500 bg-gradient-to-br from-indigo-50/70 to-white' },
    { label: "Today's Sales", value: formatINR(s.todaySales), sub: 'Current day', icon: ArrowUpRight, color: 'text-emerald-700 bg-emerald-100', cardTone: 'border-t-2 border-t-emerald-500 bg-gradient-to-br from-emerald-50/70 to-white' },
    { label: "Today's Purchases", value: formatINR(s.todayPurchases), sub: 'Current day', icon: ArrowDownRight, color: 'text-amber-700 bg-amber-100', cardTone: 'border-t-2 border-t-amber-500 bg-gradient-to-br from-amber-50/70 to-white' },
    { label: 'Total Receivables', value: formatINR(s.totalReceivables), sub: 'Customer dues · Remind →', to: '/accounts/outstanding', icon: IndianRupee, color: 'text-rose-700 bg-rose-100', cardTone: 'border-t-2 border-t-rose-500 bg-gradient-to-br from-rose-50/70 to-white hover:border-rose-300' },
    { label: 'Total Payables', value: formatINR(s.totalPayables), sub: 'Supplier dues', icon: IndianRupee, color: 'text-orange-700 bg-orange-100', cardTone: 'border-t-2 border-t-orange-500 bg-gradient-to-br from-orange-50/70 to-white' },
    { label: 'Current Stock Value', value: formatINR(s.currentStockValue), sub: 'Active inventory', icon: Package, color: 'text-cyan-700 bg-cyan-100', cardTone: 'border-t-2 border-t-cyan-500 bg-gradient-to-br from-cyan-50/70 to-white' },
    { label: 'Estimated Profit', value: formatINR(s.estimatedProfit), sub: 'Based on purchase cost', icon: TrendingUp, color: 'text-violet-700 bg-violet-100', cardTone: 'border-t-2 border-t-violet-500 bg-gradient-to-br from-violet-50/70 to-white' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="ERP Dashboard"
        subtitle={
          isFetching
            ? 'Live financial, GST billing, and inventory metrics · Syncing latest...'
            : 'Live financial, GST billing, and inventory metrics for the selected Company & Financial Year'
        }
        actions={
          <>
            <Link to="/sales/new">
              <Button>+ New Sales Invoice</Button>
            </Link>
            <Link to="/purchases/new">
              <Button variant="outline">+ Purchase Entry</Button>
            </Link>
          </>
        }
      />

      {/* Plan Quota Alert Banner (shown when near/at limit or expired) */}
      {planUsage && (planUsage.isExpired || planUsage.isBillLimitReached || planUsage.isUserLimitReached || (planUsage.billsRemaining !== null && planUsage.maxInvoicesPerMonth > 0 && planUsage.billsUsedThisMonth / planUsage.maxInvoicesPerMonth >= 0.8)) && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
            planUsage.isExpired || planUsage.isBillLimitReached
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <span className="font-medium">
            {planUsage.isExpired
              ? `Your ${planUsage.planName} plan expired. Renew or upgrade your plan to keep creating bills.`
              : planUsage.isBillLimitReached
                ? `Monthly bill limit reached (${planUsage.billsUsedThisMonth}/${planUsage.maxInvoicesPerMonth} bills used on ${planUsage.planName}). Upgrade for unlimited bills.`
                : planUsage.isUserLimitReached
                  ? `Staff user limit reached (${planUsage.usersUsed}/${planUsage.maxUsers} active users on ${planUsage.planName}).`
                  : `Monthly Bills Usage: ${planUsage.billsUsedThisMonth} / ${planUsage.maxInvoicesPerMonth} on ${planUsage.planName} (${planUsage.billsRemaining} left).`}
          </span>
          <Link to="/settings/subscription">
            <Button size="sm">Upgrade Plan →</Button>
          </Link>
        </div>
      )}

      {/* Top Section: Latest Invoice History first on mobile; 8 Summary Cards (Left) + Latest Invoice History (Right) on desktop */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="order-2 xl:order-1 xl:col-span-8 grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {kpis.map((k) => {
            const Icon = k.icon;
            const inner = (
              <Card key={k.label} className={`p-2.5 sm:p-3.5 flex flex-col justify-between h-full ${k.cardTone}`}>
                <div className="flex items-start justify-between gap-1.5 sm:gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">{k.label}</p>
                    <p className="text-sm sm:text-base font-bold text-slate-900 mt-0.5 sm:mt-1 truncate" title={k.value}>
                      {k.value}
                    </p>
                    <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 truncate">{k.sub}</p>
                  </div>
                  <div className={`p-1.5 sm:p-2 rounded-lg shrink-0 ${k.color}`}>
                    <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </div>
                </div>
              </Card>
            );
            return 'to' in k && k.to ? (
              <Link key={k.label} to={k.to} className="block">
                {inner}
              </Link>
            ) : (
              inner
            );
          })}
        </div>

        <Card className="order-1 xl:order-2 xl:col-span-4 p-4 flex flex-col border-t-2 border-t-[#0284c7]">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-sky-100">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-sky-100 text-sky-700">
                <FileText className="w-3.5 h-3.5" />
              </span>
              <h3 className="text-sm font-semibold text-slate-800">Invoice History</h3>
              <Badge tone="blue">Latest</Badge>
            </div>
            <Link to="/sales" className="text-xs font-semibold text-sky-700 hover:text-sky-900 hover:underline">
              View All →
            </Link>
          </div>
          <div className="space-y-1.5 flex-1 max-h-56 overflow-y-auto pr-1">
            {data.recentSales.map((inv: any, idx: number) => (
              <Link
                key={inv._id}
                to={inv.status === 'DRAFT' ? `/sales/new?edit=${inv._id}` : `/sales/${inv._id}`}
                className={`flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-sky-50/70 border border-slate-100 border-l-3 text-xs transition ${
                  inv.status === 'DRAFT' ? 'border-l-amber-400' : inv.billType === 'NON_GST' ? 'border-l-indigo-400' : 'border-l-emerald-500'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono font-semibold text-[#0f2942]">{inv.invoiceNumber}</span>
                    <Badge tone={inv.billType === 'NON_GST' ? 'slate' : 'blue'}>
                      {inv.billType === 'NON_GST' ? 'Non-GST' : 'GST'}
                    </Badge>
                    {inv.printConfig?.customCompanyName && (
                      <Badge tone="slate">{inv.printConfig.customCompanyName}</Badge>
                    )}
                    {idx === 0 && <Badge tone="green">New</Badge>}
                    {inv.status === 'DRAFT' && <Badge tone="amber">Draft</Badge>}
                  </div>
                  <div className="text-slate-600 truncate mt-0.5">{inv.customerName}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-slate-900">{formatINR(inv.grandTotal)}</div>
                  <div className="text-[11px] text-slate-400">{formatDateIN(inv.invoiceDate)}</div>
                </div>
              </Link>
            ))}
            {data.recentSales.length === 0 && (
              <div className="h-32 flex flex-col items-center justify-center text-xs text-slate-400 gap-2">
                <span>No sales invoices in this FY yet.</span>
                <Link to="/sales/new" className="text-[#0f2942] font-medium hover:underline">
                  + Create First Invoice
                </Link>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-4 lg:col-span-2">
          <h3 className="text-sm font-semibold text-slate-800 mb-3">Monthly Sales vs Purchases</h3>
          <div className="h-56 sm:h-72">
            {data.charts.monthly.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.monthly}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis
                    width={56}
                    tick={{ fontSize: 11 }}
                    tickFormatter={(v: number) =>
                      v >= 100000 ? `₹${(v / 100000).toFixed(1)}L` : v >= 1000 ? `₹${(v / 1000).toFixed(0)}k` : `₹${v}`
                    }
                  />
                  <Tooltip formatter={(v: any) => formatINR(Number(v))} />
                  <Legend />
                  <Bar dataKey="sales" name="Sales" fill="#0284c7" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="purchases" name="Purchases" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No monthly transactions recorded yet for this Financial Year.
              </div>
            )}
          </div>
        </Card>

        <Card className="p-4 flex flex-col">
          <h3 className="text-sm font-semibold text-slate-800 mb-2">Sales by GST Slab</h3>
          {gstSlabs.length > 0 ? (
            <div className="flex-1 flex flex-col justify-between gap-2">
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={gstSlabs}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={68}
                      paddingAngle={2}
                      minAngle={3}
                    >
                      {gstSlabs.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: any, name: any) => [formatINR(Number(v)), name]} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1 text-xs border-t border-slate-100 pt-2">
                {gstSlabs.map((slab, i) => {
                  const pct = gstSlabTotal > 0 ? (Number(slab.value) / gstSlabTotal) * 100 : 0;
                  const pctLabel = pct > 0 && pct < 0.1 ? '<0.1%' : `${pct.toFixed(1)}%`;
                  return (
                    <div key={slab.name} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: COLORS[i % COLORS.length] }}
                        />
                        <span className="font-medium text-slate-700 truncate">{slab.name}</span>
                        <span className="text-[11px] text-slate-400 shrink-0">{pctLabel}</span>
                      </span>
                      <span className="font-semibold text-slate-900 shrink-0">{formatINR(slab.value)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400">
              No GST slab breakdown available yet.
            </div>
          )}
        </Card>
      </div>

      {/* Top Customers & Top Selling Products */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <h3 className="text-sm font-semibold text-slate-800 mb-3">Top Customers</h3>
          <div className="space-y-2">
            {data.charts.topCustomers.map((c: any) => (
              <div key={c.name} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0">
                <span className="font-medium text-slate-800 truncate">{c.name}</span>
                <span className="text-slate-500">
                  {c.count} bills · <strong className="text-slate-900">{formatINR(c.total)}</strong>
                </span>
              </div>
            ))}
            {data.charts.topCustomers.length === 0 && <p className="text-xs text-slate-400">No sales yet.</p>}
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="text-sm font-semibold text-slate-800 mb-3">Top Selling Products</h3>
          <div className="space-y-2">
            {data.charts.topProducts.map((p: any) => (
              <div key={p.name} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0">
                <span className="font-medium text-slate-800 truncate">{p.name}</span>
                <span className="text-slate-500">
                  Qty {p.qty} · <strong className="text-slate-900">{formatINR(p.revenue)}</strong>
                </span>
              </div>
            ))}
            {data.charts.topProducts.length === 0 && <p className="text-xs text-slate-400">No product sales yet.</p>}
          </div>
        </Card>
      </div>

      {/* Operational Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-800">Recent Purchases</h3>
            <Link to="/purchases" className="text-xs text-[#0f2942] hover:underline">
              View all
            </Link>
          </div>
          <div className="space-y-2">
            {(data.recentPurchases || []).map((pur: any) => (
              <div
                key={pur._id}
                className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-50 border border-slate-100 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800">{pur.purchaseNumber}</div>
                  <div className="text-slate-500 truncate">{pur.supplierName}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-semibold text-slate-900">{formatINR(pur.grandTotal)}</div>
                  <div className="text-[11px] text-slate-400">{formatDateIN(pur.purchaseDate)}</div>
                </div>
              </div>
            ))}
            {(data.recentPurchases || []).length === 0 && (
              <p className="text-xs text-slate-400">No purchase bills in this FY.</p>
            )}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" /> Low Stock Products
            </h3>
            <Link to="/inventory/alerts" className="text-xs text-[#0f2942] hover:underline">
              View all
            </Link>
          </div>
          <div className="space-y-2">
            {data.lowStockProducts.map((p: any) => (
              <div key={p._id} className="flex items-center justify-between p-2 rounded-lg bg-amber-50/50 border border-amber-100 text-xs">
                <div className="truncate pr-2">
                  <div className="font-medium text-slate-800 truncate">{p.name}</div>
                  <div className="text-[11px] text-slate-500">Min: {p.minStockLevel}</div>
                </div>
                <Badge tone="amber">Stock: {p.currentStock}</Badge>
              </div>
            ))}
            {data.lowStockProducts.length === 0 && <p className="text-xs text-slate-400">No low-stock alerts.</p>}
          </div>
        </Card>
      </div>
    </div>
  );
};
