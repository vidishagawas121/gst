import React, { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
  Building2,
  Calendar,
  ImagePlus,
  Plus,
  Smartphone,
  X,
  Crown,
  Pencil,
  UserCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { resizeImageFileToDataUrl } from '../lib/format';

interface NavGroup {
  label: string;
  icon: React.ReactNode;
  items: Array<{ label: string; to: string; matchPaths?: string[] }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'DASHBOARD',
    icon: <LayoutDashboard className="w-4 h-4 text-sky-300" />,
    items: [{ label: 'Overview', to: '/' }],
  },
  {
    label: 'SALES',
    icon: <FileText className="w-4 h-4 text-emerald-300" />,
    items: [
      { label: 'Sales Invoice', to: '/sales/new' },
      { label: 'Sales History', to: '/sales' },
      {
        label: 'Quotations & Estimates',
        to: '/sales/quotations',
        matchPaths: ['/sales/quotations', '/sales/quotations/new', '/sales/estimates', '/sales/estimates/new'],
      },
      { label: 'Sales Returns', to: '/sales/returns' },
    ],
  },
  {
    label: 'PURCHASES',
    icon: <ShoppingCart className="w-4 h-4 text-amber-300" />,
    items: [
      { label: 'Purchase Invoice', to: '/purchases/new' },
      { label: 'Purchase History', to: '/purchases' },
      { label: 'Purchase Returns', to: '/purchases/returns' },
    ],
  },
  {
    label: 'MASTERS',
    icon: <Users className="w-4 h-4 text-violet-300" />,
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
    icon: <Warehouse className="w-4 h-4 text-cyan-300" />,
    items: [
      { label: 'Stock Overview', to: '/inventory', matchPaths: ['/inventory', '/inventory/alerts'] },
      { label: 'Stock Ledger', to: '/inventory/ledger', matchPaths: ['/inventory/ledger', '/inventory/movements'] },
      { label: 'Godowns & Racks', to: '/inventory/godowns', matchPaths: ['/inventory/godowns', '/inventory/racks'] },
      { label: 'Stock Adjustment', to: '/inventory/adjustments' },
    ],
  },
  {
    label: 'ACCOUNTS',
    icon: <BookOpen className="w-4 h-4 text-indigo-300" />,
    items: [
      { label: 'Customer Ledger', to: '/accounts/customer-ledger' },
      { label: 'Supplier Ledger', to: '/accounts/supplier-ledger' },
      { label: 'Receipts', to: '/accounts/receipts', matchPaths: ['/accounts/receipts', '/accounts/receipts/new'] },
      { label: 'Payments', to: '/accounts/payments', matchPaths: ['/accounts/payments', '/accounts/payments/new'] },
      { label: 'Daily Expenses', to: '/accounts/expenses' },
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
    icon: <ReceiptIndianRupee className="w-4 h-4 text-rose-300" />,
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
    icon: <Settings className="w-4 h-4 text-slate-300" />,
    items: [
      {
        label: 'App Settings',
        to: '/settings/company',
        matchPaths: ['/settings/company', '/settings/subscription', '/settings/invoice', '/settings/gst', '/settings/print', '/settings/notifications'],
      },
      { label: 'Upgrade Plan', to: '/settings/subscription' },
      { label: 'My Profile', to: '/profile' },
      { label: 'Users & Roles', to: '/settings/users', matchPaths: ['/settings/users', '/settings/roles'] },
      {
        label: 'Backup & Import/Export',
        to: '/utilities/backups',
        matchPaths: ['/utilities/backups', '/utilities/restore', '/utilities/import', '/utilities/export'],
      },
      {
        label: 'Recent Activities',
        to: '/settings/activities',
        matchPaths: ['/settings/activities', '/utilities/audit-logs'],
      },
    ],
  },
];

export const Layout: React.FC = () => {
  const {
    user,
    companies,
    financialYears,
    activeCompany,
    industryProfile,
    activeCompanyId,
    activeFyId,
    setActiveCompany,
    setActiveFy,
    updateCompanyLogo,
    updateCompanyDetails,
    hasPermission,
    isSuperAdmin,
    logout,
  } = useAuth();
  const qc = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [logoSaving, setLogoSaving] = useState(false);
  const [editCompanyOpen, setEditCompanyOpen] = useState(false);
  const [companyNameDraft, setCompanyNameDraft] = useState('');
  const [companySaveErr, setCompanySaveErr] = useState('');
  const [companySaving, setCompanySaving] = useState(false);
  const canEditLogo = hasPermission('settings', 'edit');

  const targetCompanyId = activeCompany?._id || activeCompanyId;

  const openEditCompanyModal = () => {
    setCompanyNameDraft(activeCompany?.name || '');
    setCompanySaveErr('');
    setEditCompanyOpen(true);
  };

  const handleSaveCompanyName = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = companyNameDraft.trim();
    if (cleaned.length < 2) {
      setCompanySaveErr('Company name must be at least 2 characters.');
      return;
    }
    if (!targetCompanyId) return;
    setCompanySaving(true);
    setCompanySaveErr('');
    try {
      const { data } = await api.put(`/companies/${targetCompanyId}`, { name: cleaned });
      updateCompanyDetails(targetCompanyId, data?.data || { name: cleaned });
      qc.invalidateQueries({ queryKey: ['companies'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setEditCompanyOpen(false);
    } catch (err: any) {
      setCompanySaveErr(err?.response?.data?.message || 'Failed to update company name');
    } finally {
      setCompanySaving(false);
    }
  };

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

  const navGroups = React.useMemo<NavGroup[]>(() => {
    if (!isSuperAdmin) return NAV_GROUPS;
    return [
      {
        label: 'FOURISE PLATFORM',
        icon: <Crown className="w-4 h-4 text-amber-300" />,
        items: [{ label: 'SaaS Super Admin', to: '/superadmin' }],
      },
      ...NAV_GROUPS,
    ];
  }, [isSuperAdmin]);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const isEditableTarget = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      if (tag === 'TEXTAREA') return true;
      if (tag === 'INPUT') {
        const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
        return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file'].includes(type);
      }
      return el.isContentEditable;
    };

    const baseHeightRef = { current: window.innerHeight };
    const updateKeyboardState = () => {
      if (window.innerWidth >= 1024) {
        setKeyboardOpen(false);
        return;
      }
      const vvHeight = window.visualViewport?.height ?? window.innerHeight;
      if (vvHeight > baseHeightRef.current) baseHeightRef.current = vvHeight;
      const heightDropped = baseHeightRef.current - vvHeight > 120;
      const activeIsInput = isEditableTarget(document.activeElement);
      setKeyboardOpen(heightDropped || activeIsInput);
    };

    let blurTimer: ReturnType<typeof setTimeout> | null = null;
    const onFocusIn = (e: FocusEvent) => {
      if (blurTimer) clearTimeout(blurTimer);
      if (window.innerWidth < 1024 && isEditableTarget(e.target)) {
        setKeyboardOpen(true);
      }
    };
    const onFocusOut = () => {
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(updateKeyboardState, 120);
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    window.visualViewport?.addEventListener('resize', updateKeyboardState);
    window.addEventListener('resize', updateKeyboardState);
    return () => {
      if (blurTimer) clearTimeout(blurTimer);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      window.visualViewport?.removeEventListener('resize', updateKeyboardState);
      window.removeEventListener('resize', updateKeyboardState);
    };
  }, []);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    'FOURISE PLATFORM': true,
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
    const activeGroup = navGroups.find((g) =>
      g.items.some((i) => i.to === location.pathname || i.matchPaths?.includes(location.pathname)),
    );
    if (activeGroup) {
      setOpenGroups((prev) => (prev[activeGroup.label] ? prev : { ...prev, [activeGroup.label]: true }));
    }
  }, [location.pathname, navGroups]);

  const [searchQuery, setSearchQuery] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [isStandalone, setIsStandalone] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true
      : false,
  );
  const isIos =
    typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
      setShowIosTip(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (installPrompt) {
      installPrompt.prompt();
      const choice = await installPrompt.userChoice.catch(() => null);
      if (choice?.outcome === 'accepted') {
        setInstallPrompt(null);
      }
      return;
    }
    if (isIos) {
      setShowIosTip((v) => !v);
    }
  };

  const canShowInstall = !isStandalone && (Boolean(installPrompt) || isIos);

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

  const pathSegments = location.pathname.split('/').filter(Boolean);
  const lastRawSeg = pathSegments[pathSegments.length - 1] || '';
  const isObjectIdSeg = /^[a-f0-9]{24}$/i.test(lastRawSeg);
  const detailQueryKey = isObjectIdSeg
    ? pathSegments[0] === 'sales' && pathSegments[1] === 'quotations'
      ? ['quotations', lastRawSeg]
      : pathSegments[0] === 'sales' && pathSegments[1] === 'estimates'
        ? ['estimates', lastRawSeg]
        : pathSegments[0] === 'sales'
          ? ['sales-invoice', lastRawSeg]
          : ['detail', lastRawSeg]
    : ['detail-none'];

  const { data: cachedDoc } = useQuery<any>({
    queryKey: detailQueryKey,
    enabled: false,
  });

  const breadcrumbs = pathSegments.map((seg, idx) => {
    if (/^[a-f0-9]{24}$/i.test(seg)) {
      if (cachedDoc) {
        return (
          cachedDoc.invoiceNumber ||
          cachedDoc.quotationNumber ||
          cachedDoc.estimateNumber ||
          'Details'
        );
      }
      if (pathSegments[idx - 1] === 'quotations') return 'Quotation';
      if (pathSegments[idx - 1] === 'estimates') return 'Estimate';
      if (pathSegments[idx - 1] === 'sales') return 'Invoice';
      return 'Details';
    }
    return seg.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  });

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-slate-50 via-sky-50/40 to-indigo-50/30 overflow-x-clip">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Left Sidebar */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen shrink-0 bg-gradient-to-b from-[#0b1f33] via-[#0f2942] to-[#132c4d] text-slate-100 flex flex-col transition-all duration-200 ${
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
                <div className="text-sm font-bold tracking-wide text-white leading-tight truncate">
                  {activeCompany?.name || 'SmartGST ERP'}
                </div>
                <div className="text-[10px] text-sky-200/80 uppercase tracking-wider truncate">
                  {industryProfile?.shortLabel || 'Billing & Inventory'}
                </div>
              </Link>
            </div>
          )}
          <div className="flex items-center gap-1 shrink-0">
            {!collapsed && canEditLogo && (
              <>
                <button
                  type="button"
                  onClick={openEditCompanyModal}
                  title="Edit company name"
                  aria-label="Edit company name"
                  className="p-1.5 rounded-md hover:bg-white/10 text-sky-200 hover:text-white cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  disabled={logoSaving}
                  title={activeCompany?.logoUrl ? 'Change business logo' : 'Upload business logo'}
                  className="p-1.5 rounded-md hover:bg-white/10 text-sky-200 hover:text-white cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                </button>
                {activeCompany?.logoUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveCompanyLogo}
                    disabled={logoSaving}
                    title="Remove business logo"
                    className="p-1 rounded-md hover:bg-white/10 text-slate-300 hover:text-red-300 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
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
          {navGroups.map((group) => {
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
                              ? 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white font-medium shadow-xs'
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

          <Link
            to="/profile"
            onClick={() => setMobileOpen(false)}
            title={collapsed ? 'PROFILE' : undefined}
            className={`w-full flex items-center py-2 rounded-lg text-xs font-semibold tracking-wider transition ${
              collapsed ? 'justify-center px-2' : 'justify-between px-2.5'
            } ${
              location.pathname === '/profile'
                ? 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white shadow-xs'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <UserCircle className="w-4 h-4 text-sky-300" />
              {!collapsed && <span>PROFILE</span>}
            </span>
            {!collapsed && <ChevronRight className="w-3.5 h-3.5" />}
          </Link>
        </nav>

        {!collapsed && (
          <div className="p-3 border-t border-white/10 space-y-2 shrink-0">
            {canShowInstall && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  handleInstallApp();
                }}
                className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-sky-200 text-xs font-semibold cursor-pointer transition"
              >
                <Smartphone className="w-3.5 h-3.5" /> Install App on Phone
              </button>
            )}
            {!isSuperAdmin && (
              <Link
                to="/settings/subscription"
                onClick={() => setMobileOpen(false)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/30 text-[11px] text-amber-100 flex items-center justify-between gap-2 transition"
              >
                <span className="inline-flex items-center gap-1.5 truncate font-medium">
                  <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="truncate">{activeCompany?.subscription?.planName || 'Free Trial'}</span>
                </span>
                <span className="px-1.5 py-0.5 rounded bg-amber-300 text-[#0f2942] text-[10px] font-bold shrink-0">
                  Upgrade
                </span>
              </Link>
            )}
            <Link
              to="/profile"
              onClick={() => setMobileOpen(false)}
              title="Open My Profile (Change Username & Password)"
              className="w-full px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-[11px] text-slate-200 flex items-center justify-between gap-2 transition"
            >
              <span className="flex items-center gap-2 min-w-0">
                <UserCircle className="w-4 h-4 text-sky-300 shrink-0" />
                <span className="truncate">
                  <span className="block font-medium text-white truncate">
                    {user?.fullName === 'System Administrator' ? activeCompany?.name || 'Business Owner' : user?.fullName}
                  </span>
                  <span className="block text-[10px] text-sky-200/70 truncate">@{user?.username} · My Profile</span>
                </span>
              </span>
              <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] shrink-0">
                {isSuperAdmin ? 'Fourise SaaS' : user?.role?.name === 'Company Admin' ? 'Admin' : user?.role?.name}
              </span>
            </Link>
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-20 h-14 bg-white/95 backdrop-blur border-b border-sky-100 px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-sky-200 bg-sky-50/70 text-[#0f2942] shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-500 truncate">
              <Link to={isSuperAdmin ? '/superadmin' : '/'} className="hover:text-[#0f2942] font-medium">
                Home
              </Link>
              {breadcrumbs.map((b, i) => (
                <React.Fragment key={i}>
                  <span>/</span>
                  <span className={i === breadcrumbs.length - 1 ? 'text-[#0f2942] font-semibold' : ''}>{b}</span>
                </React.Fragment>
              ))}
            </div>
            {isSuperAdmin && location.pathname !== '/superadmin' && (
              <Link
                to="/superadmin"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold border border-amber-300 shrink-0 transition"
              >
                <Crown className="w-3 h-3 text-amber-600" /> Fourise Console
              </Link>
            )}
          </div>

          {/* Global Search */}
          <div className="relative flex-1 min-w-0 max-w-md">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-sky-600/70 absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customers, invoices..."
                className="w-full pl-8 sm:pl-9 pr-2.5 sm:pr-3 py-1.5 text-xs bg-sky-50/70 border border-sky-200/80 rounded-lg focus:outline-none focus:bg-white focus:border-sky-500"
              />
            </div>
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

          {/* Company & FY Switcher + Notifications + User */}
          <div className="flex items-center gap-2 shrink-0">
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
              {canEditLogo && (
                <button
                  type="button"
                  onClick={openEditCompanyModal}
                  title="Edit company name"
                  aria-label="Edit company name"
                  className="p-1 rounded hover:bg-slate-200 text-slate-500 hover:text-[#0f2942] cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              )}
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

            {canShowInstall && (
              <button
                type="button"
                onClick={handleInstallApp}
                title="Install SmartGST App"
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0f2942] hover:bg-[#173a5e] text-white text-xs font-semibold cursor-pointer transition shadow-2xs"
              >
                <Smartphone className="w-3.5 h-3.5" /> Install App
              </button>
            )}

            <button
              onClick={logout}
              className="p-2 rounded-lg hover:bg-red-50 text-slate-600 hover:text-red-600"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {showIosTip && (
          <div className="no-print bg-sky-50 border-b border-sky-200 px-3 py-2 flex items-center justify-between gap-2 text-xs text-sky-900">
            <span>
              To install on iPhone/iPad: tap the Safari <strong>Share</strong> icon and choose{' '}
              <strong>Add to Home Screen</strong>.
            </span>
            <button
              type="button"
              onClick={() => setShowIosTip(false)}
              className="p-1 text-sky-700 hover:bg-sky-100 rounded cursor-pointer"
              aria-label="Dismiss install tip"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Page Content */}
        <main className={`flex-1 p-3 sm:p-4 md:p-6 ${keyboardOpen ? 'pb-4' : 'pb-24'} lg:pb-6 max-w-[1600px] w-full mx-auto min-w-0`}>
          <Outlet />
        </main>
      </div>

      {editCompanyOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">Edit Company Name</h3>
              <button
                type="button"
                onClick={() => setEditCompanyOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCompanyName} className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Company / Shop Name *</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  autoFocus
                  value={companyNameDraft}
                  onChange={(e) => setCompanyNameDraft(e.target.value)}
                  placeholder="Enter your company name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0f2942]"
                />
              </div>
              {companySaveErr && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {companySaveErr}
                </div>
              )}
              <div className="flex items-center justify-between gap-2 pt-1">
                <Link
                  to="/settings/company"
                  onClick={() => setEditCompanyOpen(false)}
                  className="text-xs font-medium text-[#0284c7] hover:underline"
                >
                  Full company details →
                </Link>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditCompanyOpen(false)}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={companySaving}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#0f2942] text-white hover:bg-[#163a5c] disabled:opacity-60 cursor-pointer"
                  >
                    {companySaving ? 'Saving...' : 'Save Name'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Bottom Action Bar (hidden while typing/keyboard is open so it never overlaps inputs or dropdowns) */}
      {!keyboardOpen && (
      <nav
        aria-label="Mobile quick navigation"
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,41,66,0.08)]"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1 max-w-lg mx-auto">
          <Link
            to="/"
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition ${
              location.pathname === '/' ? 'text-[#0f2942] font-bold' : 'text-slate-500'
            }`}
          >
            <LayoutDashboard className="w-5 h-5" />
            <span>Home</span>
          </Link>

          <Link
            to="/masters/customers"
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition ${
              location.pathname.startsWith('/masters/customers') || location.pathname.startsWith('/accounts/outstanding')
                ? 'text-[#0f2942] font-bold'
                : 'text-slate-500'
            }`}
          >
            <Users className="w-5 h-5" />
            <span>Parties</span>
          </Link>

          <Link
            to="/sales/new"
            className="flex flex-col items-center justify-center -mt-4"
            aria-label="New Sales Bill"
          >
            <span className="w-12 h-12 rounded-full bg-gradient-to-tr from-[#0f2942] to-[#0284c7] text-white flex items-center justify-center shadow-lg ring-4 ring-white">
              <Plus className="w-6 h-6" />
            </span>
            <span className="text-[10px] font-bold text-[#0f2942] mt-0.5">+ Bill</span>
          </Link>

          <Link
            to="/masters/products"
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition ${
              location.pathname.startsWith('/masters/products') || location.pathname.startsWith('/inventory')
                ? 'text-[#0f2942] font-bold'
                : 'text-slate-500'
            }`}
          >
            <Package className="w-5 h-5" />
            <span>Items</span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer transition ${
              mobileOpen ? 'text-[#0f2942] font-bold' : 'text-slate-500'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span>Menu</span>
          </button>
        </div>
      </nav>
      )}
    </div>
  );
};
