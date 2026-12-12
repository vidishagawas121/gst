import React, { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Users,
  Package,
  FileText,
  ShoppingCart,
  Warehouse,
  BookOpen,
  ReceiptIndianRupee,
  Settings,
  ChevronDown,
  ChevronRight,
  Menu,
  Search,
  Bell,
  LogOut,
  KeyRound,
  Building2,
  Calendar,
  ImagePlus,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { resizeImageFileToDataUrl } from '../lib/format';
import { Modal, InputField, Button } from './UI';

interface NavGroup {
  label: string;
  icon: React.ReactNode;
  items: Array<{ label: string; to: string; matchPaths?: string[] }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'DASHBOARD',
    icon: <LayoutDashboard className="w-4 h-4" />,
    items: [{ label: 'Overview', to: '/' }],
  },
  {
    label: 'SALES',
    icon: <FileText className="w-4 h-4" />,
    items: [
      { label: 'Sales Invoice', to: '/sales/new' },
      { label: 'Sales History', to: '/sales' },
      {
        label: 'Quotations & Estimates',
        to: '/sales/quotations',
        matchPaths: ['/sales/quotations', '/sales/estimates'],
      },
      { label: 'Sales Returns', to: '/sales/returns' },
    ],
  },
  {
    label: 'PURCHASES',
    icon: <ShoppingCart className="w-4 h-4" />,
    items: [
      { label: 'Purchase Invoice', to: '/purchases/new' },
      { label: 'Purchase History', to: '/purchases' },
      { label: 'Purchase Returns', to: '/purchases/returns' },
    ],
  },
  {
    label: 'MASTERS',
    icon: <Users className="w-4 h-4" />,
    items: [
      { label: 'Customers', to: '/masters/customers' },
      { label: 'Suppliers', to: '/masters/suppliers' },
      { label: 'Products', to: '/masters/products' },
      {
        label: 'Brands, Types & Sizes',
        to: '/masters/brands',
        matchPaths: ['/masters/brands', '/masters/types', '/masters/sizes', '/masters/units'],
      },
      { label: 'Companies', to: '/masters/companies' },
    ],
  },
  {
    label: 'INVENTORY',
    icon: <Warehouse className="w-4 h-4" />,
    items: [
      { label: 'Stock Overview', to: '/inventory', matchPaths: ['/inventory', '/inventory/alerts'] },
      { label: 'Stock Ledger', to: '/inventory/ledger', matchPaths: ['/inventory/ledger', '/inventory/movements'] },
      { label: 'Godowns & Racks', to: '/inventory/godowns', matchPaths: ['/inventory/godowns', '/inventory/racks'] },
      { label: 'Stock Adjustment', to: '/inventory/adjustments' },
    ],
  },
  {
    label: 'ACCOUNTS',
    icon: <BookOpen className="w-4 h-4" />,
    items: [
      { label: 'Customer Ledger', to: '/accounts/customer-ledger' },
      { label: 'Supplier Ledger', to: '/accounts/supplier-ledger' },
      { label: 'Receipts', to: '/accounts/receipts', matchPaths: ['/accounts/receipts', '/accounts/receipts/new'] },
      { label: 'Payments', to: '/accounts/payments', matchPaths: ['/accounts/payments', '/accounts/payments/new'] },
      { label: 'Outstanding Bills', to: '/accounts/outstanding' },
      { label: 'Vouchers', to: '/accounts/vouchers' },
      {
        label: 'Financial Statements',
        to: '/accounts/trial-balance',
        matchPaths: ['/accounts/trial-balance', '/accounts/profit-loss', '/accounts/balance-sheet'],
      },
    ],
  },
  {
    label: 'GST & REPORTS',
    icon: <ReceiptIndianRupee className="w-4 h-4" />,
    items: [
      {
        label: 'GST Returns & HSN',
        to: '/gst/gstr3b',
        matchPaths: ['/gst', '/gst/gstr3b', '/gst/b2b', '/gst/b2c', '/gst/hsn', '/gst/sales', '/gst/purchases', '/gst/slabs'],
      },
      {
        label: 'Reports & Exports',
        to: '/reports/sales',
        matchPaths: ['/reports/sales', '/reports/purchases', '/reports/stock', '/reports/site-wise', '/reports/vouchers', '/reports/profit'],
      },
    ],
  },
  {
    label: 'SETTINGS',
    icon: <Settings className="w-4 h-4" />,
    items: [
      {
        label: 'App Settings',
        to: '/settings/invoice',
        matchPaths: ['/settings/company', '/settings/invoice', '/settings/gst', '/settings/print', '/settings/notifications'],
      },
      { label: 'Users & Roles', to: '/settings/users', matchPaths: ['/settings/users', '/settings/roles'] },
      {
        label: 'Backup & Import/Export',
        to: '/utilities/backups',
        matchPaths: ['/utilities/backups', '/utilities/restore', '/utilities/import', '/utilities/export'],
      },
      { label: 'Audit Logs', to: '/utilities/audit-logs' },
    ],
  },
];

export const Layout: React.FC = () => {
  const {
    user,
    companies,
    financialYears,
    activeCompany,
    activeCompanyId,
    activeFyId,
    setActiveCompany,
    setActiveFy,
    updateCompanyLogo,
    hasPermission,
    logout,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [logoSaving, setLogoSaving] = useState(false);
  const canEditLogo = hasPermission('settings', 'edit');

  const targetCompanyId = activeCompany?._id || activeCompanyId;

  const handleCompanyLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !targetCompanyId) return;
    setLogoSaving(true);
    try {
      const pngDataUrl = await resizeImageFileToDataUrl(file, 240);
      await api.put(`/companies/${targetCompanyId}`, { logoUrl: pngDataUrl });
      updateCompanyLogo(targetCompanyId, pngDataUrl);
    } catch {
      // ignore invalid image or save errors
    } finally {
      setLogoSaving(false);
    }
  };

  const handleRemoveCompanyLogo = async () => {
    if (!targetCompanyId) return;
    setLogoSaving(true);
    try {
      await api.put(`/companies/${targetCompanyId}`, { logoUrl: '' });
      updateCompanyLogo(targetCompanyId, '');
    } catch {
      // ignore
    } finally {
      setLogoSaving(false);
    }
  };

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    DASHBOARD: true,
    SALES: true,
    PURCHASES: false,
    MASTERS: false,
    INVENTORY: false,
    ACCOUNTS: false,
    'GST & REPORTS': false,
    SETTINGS: false,
  });

  useEffect(() => {
    const activeGroup = NAV_GROUPS.find((g) =>
      g.items.some((i) => i.to === location.pathname || i.matchPaths?.includes(location.pathname)),
    );
    if (activeGroup) {
      setOpenGroups((prev) => (prev[activeGroup.label] ? prev : { ...prev, [activeGroup.label]: true }));
    }
  }, [location.pathname]);

  const [searchQuery, setSearchQuery] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwdMsg, setPwdMsg] = useState('');

  const { data: searchData } = useQuery({
    queryKey: ['global-search', searchQuery],
    queryFn: async () => (await api.get(`/utilities/search?q=${encodeURIComponent(searchQuery)}`)).data.data,
    enabled: searchQuery.trim().length >= 2,
  });

  const { data: lowStockData } = useQuery({
    queryKey: ['low-stock-bell', activeCompanyId],
    queryFn: async () => (await api.get('/inventory/low-stock')).data.data,
    enabled: Boolean(activeCompanyId),
  });

  const toggleGroup = (label: string) => {
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const breadcrumbs = location.pathname
    .split('/')
    .filter(Boolean)
    .map((seg) => seg.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg('');
    try {
      await api.post('/auth/change-password', pwdForm);
      setPwdMsg('Password changed successfully.');
      setPwdForm({ currentPassword: '', newPassword: '' });
    } catch (err: any) {
      setPwdMsg(err.response?.data?.message || 'Failed to update password');
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 overflow-x-clip">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Left Sidebar */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen shrink-0 bg-[#0f2942] text-slate-100 flex flex-col transition-all duration-200 ${
          collapsed ? 'w-16' : 'w-64'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <input
          ref={logoInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleCompanyLogoUpload}
        />
        <div
          className={`h-14 flex items-center border-b border-white/10 shrink-0 ${
            collapsed ? 'px-2 justify-center' : 'px-3.5 justify-between'
          }`}
        >
          {!collapsed && (
            <div className="flex items-center gap-2.5 overflow-hidden min-w-0">
              <button
                type="button"
                onClick={() => canEditLogo && logoInputRef.current?.click()}
                disabled={!canEditLogo || logoSaving}
                title={canEditLogo ? (activeCompany?.logoUrl ? 'Click to change logo' : 'Click to upload logo') : 'Company Logo'}
                className={`relative w-8 h-8 rounded-lg flex items-center justify-center shrink-0 overflow-hidden transition ${
                  activeCompany?.logoUrl
                    ? 'bg-white border border-white/20 p-0.5'
                    : 'bg-sky-500/20 border border-sky-400/30 hover:border-sky-300'
                } ${canEditLogo ? 'cursor-pointer' : 'cursor-default'}`}
              >
                {activeCompany?.logoUrl ? (
                  <img src={activeCompany.logoUrl} alt="Company logo" className="w-full h-full object-contain" />
                ) : (
                  <Package className="w-4 h-4 text-sky-300" />
                )}
              </button>
              <Link to="/" className="truncate min-w-0">
                <div className="text-sm font-bold tracking-wide text-white leading-tight truncate">Prj_shop ERP</div>
                <div className="text-[10px] text-sky-200/80 uppercase tracking-wider truncate">
                  {activeCompany?.name || 'GST Ply & Timber'}
                </div>
              </Link>
            </div>
          )}
          <div className="flex items-center gap-1 shrink-0">
            {!collapsed && canEditLogo && (
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                disabled={logoSaving}
                title={activeCompany?.logoUrl ? 'Change business logo' : 'Upload business logo'}
                className="p-1.5 rounded-md hover:bg-white/10 text-sky-200 hover:text-white cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:flex p-1.5 rounded-md hover:bg-white/10 text-slate-300 cursor-pointer"
              title="Toggle Sidebar"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
        {collapsed && (
          <div className="py-2.5 border-b border-white/10 flex justify-center shrink-0">
            <button
              type="button"
              onClick={() => canEditLogo && logoInputRef.current?.click()}
              disabled={!canEditLogo || logoSaving}
              title={canEditLogo ? (activeCompany?.logoUrl ? 'Click to change logo' : 'Click to upload logo') : 'Company Logo'}
              className={`w-9 h-9 rounded-lg flex items-center justify-center overflow-hidden transition ${
                activeCompany?.logoUrl
                  ? 'bg-white border border-white/20 p-0.5'
                  : 'bg-sky-500/20 border border-sky-400/30 hover:border-sky-300'
              } ${canEditLogo ? 'cursor-pointer' : 'cursor-default'}`}
            >
              {activeCompany?.logoUrl ? (
                <img src={activeCompany.logoUrl} alt="Company logo" className="w-full h-full object-contain" />
              ) : (
                <Package className="w-4 h-4 text-sky-300" />
              )}
            </button>
          </div>
        )}

        {!collapsed && (
          <div className="xl:hidden p-2.5 border-b border-white/10 space-y-2 bg-[#0b1f33]">
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-sky-200/70 mb-1">Active Company</label>
              <select
                value={activeCompanyId}
                onChange={(e) => setActiveCompany(e.target.value)}
                className="w-full px-2 py-1.5 rounded-md bg-white/10 border border-white/15 text-xs text-white focus:outline-none"
              >
                {companies.map((c) => (
                  <option key={c._id} value={c._id} className="text-slate-900">
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:hidden">
              <label className="block text-[10px] uppercase tracking-wider text-sky-200/70 mb-1">Financial Year</label>
              <select
                value={activeFyId}
                onChange={(e) => setActiveFy(e.target.value)}
                className="w-full px-2 py-1.5 rounded-md bg-white/10 border border-white/15 text-xs text-white focus:outline-none"
              >
                {financialYears.map((fy) => (
                  <option key={fy._id} value={fy._id} className="text-slate-900">
                    FY {fy.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-1">
          {NAV_GROUPS.map((group) => {
            const isOpen = openGroups[group.label];
            const hasActive = group.items.some(
              (i) => i.to === location.pathname || i.matchPaths?.includes(location.pathname),
            );
            return (
              <div key={group.label}>
                <button
                  onClick={() => (collapsed ? navigate(group.items[0].to) : toggleGroup(group.label))}
                  title={collapsed ? group.label : undefined}
                  className={`w-full flex items-center py-2 rounded-lg text-xs font-semibold tracking-wider transition ${
                    collapsed ? 'justify-center px-2' : 'justify-between px-2.5'
                  } ${
                    hasActive ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {group.icon}
                    {!collapsed && <span>{group.label}</span>}
                  </span>
                  {!collapsed &&
                    (isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />)}
                </button>
                {!collapsed && isOpen && (
                  <div className="mt-1 ml-3 pl-3 border-l border-white/15 space-y-0.5">
                    {group.items.map((item) => {
                      const active =
                        location.pathname === item.to || Boolean(item.matchPaths?.includes(location.pathname));
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={() => setMobileOpen(false)}
                          className={`block px-2.5 py-1.5 rounded-md text-xs transition ${
                            active
                              ? 'bg-sky-500 text-white font-medium'
                              : 'text-slate-300 hover:text-white hover:bg-white/10'
                          }`}
                        >
                          {item.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="p-3 border-t border-white/10 text-[11px] text-slate-300 flex items-center justify-between shrink-0">
            <span className="truncate">{user?.fullName}</span>
            <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px]">{user?.role?.name}</span>
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-20 h-14 bg-white border-b border-slate-200 px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-slate-200 text-slate-600 shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-500 truncate">
              <Link to="/" className="hover:text-[#0f2942] font-medium">
                Home
              </Link>
              {breadcrumbs.map((b, i) => (
                <React.Fragment key={i}>
                  <span>/</span>
                  <span className={i === breadcrumbs.length - 1 ? 'text-slate-900 font-semibold' : ''}>{b}</span>
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Global Search */}
          <div className="relative flex-1 min-w-0 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 sm:left-3 top-2.5" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customers, invoices..."
              className="w-full pl-8 sm:pl-9 pr-2.5 sm:pr-3 py-1.5 text-xs bg-slate-100 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#0f2942]"
            />
            {searchQuery.trim().length >= 2 && searchData && (
              <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg p-3 z-50 max-h-80 overflow-y-auto text-xs space-y-2">
                {searchData.customers?.length > 0 && (
                  <div>
                    <div className="font-semibold text-slate-500 mb-1">Customers</div>
                    {searchData.customers.map((c: any) => (
                      <div
                        key={c._id}
                        onClick={() => {
                          setSearchQuery('');
                          navigate(`/masters/customers`);
                        }}
                        className="p-1.5 rounded hover:bg-slate-50 cursor-pointer flex justify-between"
                      >
                        <span>{c.name}</span>
                        <span className="text-slate-400">{c.gstin || c.code}</span>
                      </div>
                    ))}
                  </div>
                )}
                {searchData.products?.length > 0 && (
                  <div>
                    <div className="font-semibold text-slate-500 mb-1">Products</div>
                    {searchData.products.map((p: any) => (
                      <div
                        key={p._id}
                        onClick={() => {
                          setSearchQuery('');
                          navigate(`/masters/products`);
                        }}
                        className="p-1.5 rounded hover:bg-slate-50 cursor-pointer flex justify-between"
                      >
                        <span>{p.name}</span>
                        <span className="text-slate-400">Stock: {p.currentStock}</span>
                      </div>
                    ))}
                  </div>
                )}
                {searchData.invoices?.length > 0 && (
                  <div>
                    <div className="font-semibold text-slate-500 mb-1">Sales Invoices</div>
                    {searchData.invoices.map((inv: any) => (
                      <div
                        key={inv._id}
                        onClick={() => {
                          setSearchQuery('');
                          navigate(`/sales/${inv._id}`);
                        }}
                        className="p-1.5 rounded hover:bg-slate-50 cursor-pointer flex justify-between"
                      >
                        <span>
                          {inv.invoiceNumber} — {inv.customerName}
                        </span>
                        <span className="font-medium">₹{inv.grandTotal}</span>
                      </div>
                    ))}
                  </div>
                )}
                {!searchData.customers?.length &&
                  !searchData.products?.length &&
                  !searchData.invoices?.length && <div className="text-slate-400">No matches found.</div>}
              </div>
            )}
          </div>

          {/* Company & FY Switcher + Logo + Notifications + User */}
          <div className="flex items-center gap-2 shrink-0">
            {canEditLogo && (
              <div className="flex items-center gap-1 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  disabled={logoSaving}
                  title={activeCompany?.logoUrl ? 'Change business logo' : 'Upload business logo'}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-[#0f2942] cursor-pointer"
                >
                  {activeCompany?.logoUrl ? (
                    <img
                      src={activeCompany.logoUrl}
                      alt="Logo"
                      className="w-4 h-4 object-contain rounded bg-white border border-slate-200"
                    />
                  ) : (
                    <ImagePlus className="w-3.5 h-3.5 text-[#0f2942]" />
                  )}
                  <span className="hidden sm:inline">
                    {logoSaving ? 'Saving...' : activeCompany?.logoUrl ? 'Change Logo' : 'Add Logo'}
                  </span>
                </button>
                {activeCompany?.logoUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveCompanyLogo}
                    disabled={logoSaving}
                    title="Remove business logo"
                    className="p-0.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
            <div className="hidden xl:flex items-center gap-1.5 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200">
              <Building2 className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={activeCompanyId}
                onChange={(e) => setActiveCompany(e.target.value)}
                className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none max-w-44"
              >
                {companies.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={activeFyId}
                onChange={(e) => setActiveFy(e.target.value)}
                className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
              >
                {financialYears.map((fy) => (
                  <option key={fy._id} value={fy._id}>
                    FY {fy.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <button
                onClick={() => setShowNotifications((s) => !s)}
                className="relative p-2 rounded-lg hover:bg-slate-100 text-slate-600"
                title="Alerts & Notifications"
              >
                <Bell className="w-4 h-4" />
                {lowStockData?.length > 0 && (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500" />
                )}
              </button>
              {showNotifications && (
                <div className="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto mt-1 sm:w-72 bg-white border border-slate-200 rounded-xl shadow-lg p-3 z-50 text-xs">
                  <div className="font-semibold text-slate-800 mb-2">
                    Low / Out of Stock Alerts ({lowStockData?.length || 0})
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-1.5">
                    {(lowStockData || []).slice(0, 8).map((p: any) => (
                      <div key={p._id} className="flex justify-between p-1.5 bg-amber-50/70 rounded">
                        <span className="truncate pr-2">{p.name}</span>
                        <span className="font-semibold text-amber-800 shrink-0">{p.currentStock}</span>
                      </div>
                    ))}
                    {(!lowStockData || lowStockData.length === 0) && (
                      <p className="text-slate-400">All stock levels look healthy.</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => setShowPwdModal(true)}
              className="p-2 rounded-lg hover:bg-slate-100 text-slate-600"
              title="Change Password"
            >
              <KeyRound className="w-4 h-4" />
            </button>

            <button
              onClick={logout}
              className="p-2 rounded-lg hover:bg-red-50 text-slate-600 hover:text-red-600"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-3 sm:p-4 md:p-6 max-w-[1600px] w-full mx-auto min-w-0">
          <Outlet />
        </main>
      </div>

      <Modal open={showPwdModal} onClose={() => setShowPwdModal(false)} title="Change Password" maxWidth="max-w-md">
        <form onSubmit={handlePasswordChange} className="space-y-3">
          <InputField
            label="Current Password"
            type="password"
            required
            value={pwdForm.currentPassword}
            onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
          />
          <InputField
            label="New Password (min 6 chars)"
            type="password"
            required
            minLength={6}
            value={pwdForm.newPassword}
            onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
          />
          {pwdMsg && <p className="text-xs font-medium text-sky-700">{pwdMsg}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowPwdModal(false)}>
              Close
            </Button>
            <Button type="submit">Update Password</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
