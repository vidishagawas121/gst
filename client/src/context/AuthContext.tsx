import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { BusinessType, IndustryProfileConfig, resolveIndustryProfile } from '../lib/industryProfiles';

export interface UserInfo {
  id?: string;
  _id?: string;
  username: string;
  fullName: string;
  email?: string;
  mustChangePassword?: boolean;
  role?: {
    name: string;
    permissions: Array<{ module: string; actions: string[] }>;
  };
}

export interface CompanyInfo {
  _id: string;
  name: string;
  businessType?: BusinessType;
  featureOverrides?: Record<string, boolean>;
  addressLine1?: string;
  addressLine2?: string;
  state: string;
  stateCode: string;
  gstin: string;
  bankDetails?: string;
  signatoryLabel?: string;
  logoUrl?: string;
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
  login: (username: string, password: string) => Promise<void>;
  register: (payload: {
    fullName: string;
    username: string;
    email?: string;
    phone?: string;
    password: string;
  }) => Promise<void>;
  logout: () => void;
  setActiveCompany: (companyId: string) => Promise<void>;
  setActiveFy: (fyId: string) => void;
  updateCompanyLogo: (companyId: string, logoUrl: string) => void;
  refreshSession: () => Promise<void>;
  hasPermission: (module: string, action?: string) => boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [companies, setCompanies] = useState<CompanyInfo[]>([]);
  const [financialYears, setFinancialYears] = useState<FinancialYearInfo[]>([]);
  const [activeCompanyId, setActiveCompanyId] = useState<string>(localStorage.getItem('erp_company_id') || '');
  const [activeFyId, setActiveFyId] = useState<string>(localStorage.getItem('erp_fy_id') || '');
  const [loading, setLoading] = useState(true);

  const refreshSession = async () => {
    const token = localStorage.getItem('erp_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      setCompanies(data.companies || []);
      const fys = data.financialYears || [];
      setFinancialYears(fys);
      const compId = localStorage.getItem('erp_company_id') || data.activeCompanyId || data.companies?.[0]?._id || '';
      if (compId) {
        localStorage.setItem('erp_company_id', compId);
        setActiveCompanyId(compId);
      }
      const fyId =
        localStorage.getItem('erp_fy_id') ||
        data.activeFinancialYearId ||
        fys.find((f: FinancialYearInfo) => f.isCurrent)?._id ||
        fys[0]?._id ||
        '';
      if (fyId) {
        localStorage.setItem('erp_fy_id', fyId);
        setActiveFyId(fyId);
      }
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        localStorage.removeItem('erp_token');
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
    setUser(data.user);
    setCompanies(data.companies || []);
    const fys = data.financialYears || [];
    setFinancialYears(fys);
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
  };

  const register = async (payload: {
    fullName: string;
    username: string;
    email?: string;
    phone?: string;
    password: string;
  }) => {
    const { data } = await api.post('/auth/register', payload);
    applyAuthSession(data);
  };

  const logout = () => {
    api.post('/auth/logout').catch(() => {});
    localStorage.removeItem('erp_token');
    setUser(null);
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
    setCompanies((prev) => prev.map((c) => (c._id === companyId ? { ...c, logoUrl } : c)));
  };

  const hasPermission = (module: string, action = 'view') => {
    if (!user?.role) return false;
    if (user.role.name === 'Super Admin') return true;
    const mod = user.role.permissions.find((p) => p.module === '*' || p.module === module);
    return Boolean(mod && mod.actions.includes(action));
  };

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
        login,
        register,
        logout,
        setActiveCompany,
        setActiveFy,
        updateCompanyLogo,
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
