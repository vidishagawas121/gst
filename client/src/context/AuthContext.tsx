import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { BusinessType, IndustryProfileConfig, resolveIndustryProfile } from '../lib/industryProfiles';

export interface UserInfo {
  id?: string;
  _id?: string;
  username: string;
  fullName: string;
  email?: string;
  phone?: string;
  mustChangePassword?: boolean;
  role?: {
    name: string;
    permissions: Array<{ module: string; actions: string[] }>;
  };
}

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

export interface CompanySubscription {
  planCode: string;
  planName: string;
  billingCycle: 'TRIAL' | 'MONTHLY' | 'YEARLY';
  status: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';
  priceInr: number;
  startedAt?: string;
  expiresAt?: string | null;
  autoRenew?: boolean;
  notes?: string;
}

export interface CompanyInfo {
  _id: string;
  name: string;
  businessType?: BusinessType;
  featureOverrides?: Record<string, boolean>;
  addressLine1?: string;
  addressLine2?: string;
  phone?: string;
  email?: string;
  state: string;
  stateCode: string;
  gstin: string;
  invoicePrefix?: string;
  bankDetails?: string;
  signatoryLabel?: string;
  logoUrl?: string;
  upiId?: string;
  upiName?: string;
  nonGstHeader?: NonGstHeaderConfig;
  subscription?: CompanySubscription;
}

export interface FinancialYearInfo {
  _id: string;
  companyId: string;
  label: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

interface AuthContextType {
  user: UserInfo | null;
  companies: CompanyInfo[];
  financialYears: FinancialYearInfo[];
  activeCompanyId: string;
  activeCompany: CompanyInfo | null;
  industryProfile: IndustryProfileConfig;
  activeFyId: string;
  loading: boolean;
  isSuperAdmin: boolean;
  login: (username: string, password: string) => Promise<UserInfo>;
  register: (payload: {
    businessName: string;
    businessType: BusinessType;
    gstin?: string;
    fullName: string;
    username: string;
    email?: string;
    phone?: string;
    password: string;
    planCode?: string;
    billingCycle?: 'TRIAL' | 'MONTHLY' | 'YEARLY';
  }) => Promise<void>;
  logout: () => void;
  setActiveCompany: (companyId: string) => Promise<void>;
  setActiveFy: (fyId: string) => void;
  updateCompanyLogo: (companyId: string, logoUrl: string) => void;
  updateCompanyDetails: (companyId: string, patch: Partial<CompanyInfo>) => void;
  updateCurrentUser: (patch: Partial<UserInfo>) => void;
  updateCompanyNonGstHeader: (companyId: string, nonGstHeader: NonGstHeaderConfig) => void;
  updateCompanyUpi: (companyId: string, upiId: string, upiName: string) => void;
  refreshSession: () => Promise<void>;
  hasPermission: (module: string, action?: string) => boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

const SESSION_CACHE_KEY = 'erp_session_cache';

function readSessionCache(token: string | null) {
  if (!token) return null;
  try {
    const raw = localStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.token === token && parsed?.user) {
      return parsed as {
        token: string;
        user: UserInfo;
        companies: CompanyInfo[];
        financialYears: FinancialYearInfo[];
      };
    }
  } catch {
    // ignore corrupt cache
  }
  return null;
}

function writeSessionCache(
  token: string,
  user: UserInfo,
  companies: CompanyInfo[],
  financialYears: FinancialYearInfo[],
) {
  try {
    localStorage.setItem(SESSION_CACHE_KEY, JSON.stringify({ token, user, companies, financialYears }));
  } catch {
    // ignore quota errors
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialToken = localStorage.getItem('erp_token');
  const cachedSession = readSessionCache(initialToken);
  const [user, setUser] = useState<UserInfo | null>(cachedSession?.user || null);
  const [companies, setCompanies] = useState<CompanyInfo[]>(cachedSession?.companies || []);
  const [financialYears, setFinancialYears] = useState<FinancialYearInfo[]>(cachedSession?.financialYears || []);
  const [activeCompanyId, setActiveCompanyId] = useState<string>(
    localStorage.getItem('erp_company_id') || cachedSession?.companies?.[0]?._id || '',
  );
  const [activeFyId, setActiveFyId] = useState<string>(
    localStorage.getItem('erp_fy_id') ||
      cachedSession?.financialYears?.find((f) => f.isCurrent)?._id ||
      cachedSession?.financialYears?.[0]?._id ||
      '',
  );
  const [loading, setLoading] = useState(Boolean(initialToken) && !cachedSession);

  const refreshSession = async () => {
    const token = localStorage.getItem('erp_token');
    if (!token) {
      localStorage.removeItem(SESSION_CACHE_KEY);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      const nextCompanies = data.companies || [];
      const fys = data.financialYears || [];
      setUser(data.user);
      setCompanies(nextCompanies);
      setFinancialYears(fys);
      writeSessionCache(token, data.user, nextCompanies, fys);
      const storedComp = localStorage.getItem('erp_company_id');
      const compId =
        (storedComp && nextCompanies.some((c: CompanyInfo) => c._id === storedComp) ? storedComp : '') ||
        data.activeCompanyId ||
        nextCompanies[0]?._id ||
        '';
      if (compId) {
        localStorage.setItem('erp_company_id', compId);
        setActiveCompanyId(compId);
      } else {
        localStorage.removeItem('erp_company_id');
        setActiveCompanyId('');
      }
      const storedFy = localStorage.getItem('erp_fy_id');
      const fyId =
        (storedFy && fys.some((f: FinancialYearInfo) => f._id === storedFy) ? storedFy : '') ||
        data.activeFinancialYearId ||
        fys.find((f: FinancialYearInfo) => f.isCurrent)?._id ||
        fys[0]?._id ||
        '';
      if (fyId) {
        localStorage.setItem('erp_fy_id', fyId);
        setActiveFyId(fyId);
      } else {
        localStorage.removeItem('erp_fy_id');
        setActiveFyId('');
      }
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        localStorage.removeItem('erp_token');
        localStorage.removeItem(SESSION_CACHE_KEY);
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshSession();
  }, []);

  const applyAuthSession = (data: any) => {
    localStorage.setItem('erp_token', data.token);
    const nextCompanies = data.companies || [];
    const fys = data.financialYears || [];
    setUser(data.user);
    setCompanies(nextCompanies);
    setFinancialYears(fys);
    writeSessionCache(data.token, data.user, nextCompanies, fys);
    const compId = data.user.defaultCompanyId || data.companies?.[0]?._id || '';
    if (compId) {
      localStorage.setItem('erp_company_id', compId);
      setActiveCompanyId(compId);
    }
    const fyId = fys.find((f: FinancialYearInfo) => f.isCurrent)?._id || fys[0]?._id || '';
    if (fyId) {
      localStorage.setItem('erp_fy_id', fyId);
      setActiveFyId(fyId);
    }
  };

  const login = async (username: string, password: string) => {
    const { data } = await api.post('/auth/login', { username, password });
    applyAuthSession(data);
    return data.user as UserInfo;
  };

  const register = async (payload: {
    businessName: string;
    businessType: BusinessType;
    gstin?: string;
    fullName: string;
    username: string;
    email?: string;
    phone?: string;
    password: string;
    planCode?: string;
    billingCycle?: 'TRIAL' | 'MONTHLY' | 'YEARLY';
  }) => {
    const { data } = await api.post('/auth/register', payload);
    applyAuthSession(data);
  };

  const logout = () => {
    api.post('/auth/logout').catch(() => {});
    localStorage.removeItem('erp_token');
    localStorage.removeItem('erp_company_id');
    localStorage.removeItem('erp_fy_id');
    localStorage.removeItem(SESSION_CACHE_KEY);
    setUser(null);
    setCompanies([]);
    setFinancialYears([]);
    setActiveCompanyId('');
    setActiveFyId('');
  };

  const setActiveCompany = async (companyId: string) => {
    localStorage.setItem('erp_company_id', companyId);
    setActiveCompanyId(companyId);
    const { data } = await api.get(`/companies/${companyId}/financial-years`);
    const fys = data.data || [];
    setFinancialYears(fys);
    const nextFy = fys.find((f: FinancialYearInfo) => f.isCurrent)?._id || fys[0]?._id || '';
    localStorage.setItem('erp_fy_id', nextFy);
    setActiveFyId(nextFy);
    window.location.reload();
  };

  const setActiveFy = (fyId: string) => {
    localStorage.setItem('erp_fy_id', fyId);
    setActiveFyId(fyId);
    window.location.reload();
  };

  const updateCompanyLogo = (companyId: string, logoUrl: string) => {
    setCompanies((prev) => {
      const next = prev.map((c) => (c._id === companyId ? { ...c, logoUrl } : c));
      const token = localStorage.getItem('erp_token');
      if (token && user) writeSessionCache(token, user, next, financialYears);
      return next;
    });
  };

  const updateCompanyDetails = (companyId: string, patch: Partial<CompanyInfo>) => {
    setCompanies((prev) => {
      const next = prev.map((c) => (c._id === companyId ? { ...c, ...patch } : c));
      const token = localStorage.getItem('erp_token');
      if (token && user) writeSessionCache(token, user, next, financialYears);
      return next;
    });
  };

  const updateCurrentUser = (patch: Partial<UserInfo>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      const token = localStorage.getItem('erp_token');
      if (token) writeSessionCache(token, next, companies, financialYears);
      return next;
    });
  };

  const updateCompanyNonGstHeader = (companyId: string, nonGstHeader: NonGstHeaderConfig) => {
    setCompanies((prev) => {
      const next = prev.map((c) => (c._id === companyId ? { ...c, nonGstHeader } : c));
      const token = localStorage.getItem('erp_token');
      if (token && user) writeSessionCache(token, user, next, financialYears);
      return next;
    });
  };

  const updateCompanyUpi = (companyId: string, upiId: string, upiName: string) => {
    setCompanies((prev) => {
      const next = prev.map((c) => (c._id === companyId ? { ...c, upiId, upiName } : c));
      const token = localStorage.getItem('erp_token');
      if (token && user) writeSessionCache(token, user, next, financialYears);
      return next;
    });
  };

  const hasPermission = (module: string, action = 'view') => {
    if (!user?.role) return false;
    if (user.role.name === 'Super Admin') return true;
    const mod = user.role.permissions.find((p) => p.module === '*' || p.module === module);
    return Boolean(mod && mod.actions.includes(action));
  };

  const isSuperAdmin = user?.role?.name === 'Super Admin';
  const activeCompany = companies.find((c) => c._id === activeCompanyId) || companies[0] || null;
  const industryProfile = resolveIndustryProfile(activeCompany?.businessType, activeCompany?.featureOverrides);

  return (
    <AuthContext.Provider
      value={{
        user,
        companies,
        financialYears,
        activeCompanyId,
        activeCompany,
        industryProfile,
        activeFyId,
        loading,
        isSuperAdmin,
        login,
        register,
        logout,
        setActiveCompany,
        setActiveFy,
        updateCompanyLogo,
        updateCompanyDetails,
        updateCurrentUser,
        updateCompanyNonGstHeader,
        updateCompanyUpi,
        refreshSession,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
