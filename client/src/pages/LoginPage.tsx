import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Check, Crown, Lock, Mail, Package, Phone, ShieldCheck, User, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { BusinessType, INDUSTRY_PROFILES } from '../lib/industryProfiles';
import { Button, InputField, Modal, SelectField } from '../components/UI';

interface PlanOption {
  _id: string;
  code: string;
  name: string;
  tagline?: string;
  monthlyPriceInr: number;
  yearlyPriceInr: number;
  trialDays: number;
  badge?: string;
  isPopular?: boolean;
}

export const LoginPage: React.FC = () => {
  const { login, register } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState<BusinessType>('STATIONERY');
  const [gstin, setGstin] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [planCode, setPlanCode] = useState('TRIAL');
  const [billingCycle, setBillingCycle] = useState<'TRIAL' | 'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data: plansData } = useQuery({
    queryKey: ['public-plans'],
    queryFn: async () => (await api.get('/auth/plans')).data.data as PlanOption[],
    enabled: mode === 'signup',
  });

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotUser, setForgotUser] = useState('');
  const [forgotMsg, setForgotMsg] = useState('');

  const switchMode = (next: 'login' | 'signup') => {
    setMode(next);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'signup') {
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      try {
        await register({
          businessName: businessName.trim(),
          businessType,
          gstin: gstin.trim() || undefined,
          fullName: fullName.trim(),
          username: username.trim(),
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
          password,
          planCode,
          billingCycle: planCode === 'TRIAL' ? 'TRIAL' : billingCycle,
        });
        qc.clear();
        navigate('/');
      } catch (err: any) {
        setError(err.response?.data?.message || 'Failed to create account');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const loggedUser = await login(username, password);
      qc.clear();
      navigate(loggedUser?.role?.name === 'Super Admin' ? '/superadmin' : '/');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Invalid credentials');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data } = await api.post('/auth/forgot-password', { username: forgotUser });
    setForgotMsg(data.message);
  };

  const selectedProfile = INDUSTRY_PROFILES[businessType];

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-100/80 via-slate-50 to-indigo-100/80 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-sky-200/80 rounded-2xl shadow-lg overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-[#0f2942] via-sky-500 to-emerald-500" />
        <div className="p-6 sm:p-7">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#0f2942] to-[#0284c7] flex items-center justify-center text-white shrink-0 shadow-xs">
              <Package className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">SmartGST ERP</h1>
              <p className="text-xs text-slate-500">Multi-Industry GST Billing, Inventory &amp; Accounts</p>
            </div>
          </div>

          <div className="grid grid-cols-2 p-1 bg-sky-50 border border-sky-100 rounded-xl mb-5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-2 rounded-lg transition cursor-pointer ${
                mode === 'login' ? 'bg-gradient-to-r from-[#0f2942] to-[#0284c7] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`py-2 rounded-lg transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                mode === 'signup' ? 'bg-gradient-to-r from-[#0f2942] to-[#0284c7] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" /> Create Account
            </button>
          </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <>
              <div className="relative">
                <InputField
                  label="Business / Shop Name *"
                  placeholder="e.g. Vidya Stationery, Sharma Electronics"
                  required
                  minLength={2}
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                />
                <Building2 className="w-4 h-4 text-slate-400 absolute right-3 top-8" />
              </div>

              <div>
                <SelectField
                  label="Business Type *"
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value as BusinessType)}
                >
                  {Object.values(INDUSTRY_PROFILES).map((prof) => (
                    <option key={prof.id} value={prof.id}>
                      {prof.label}
                    </option>
                  ))}
                </SelectField>
                <p className="text-[11px] text-slate-500 mt-1">{selectedProfile.description}</p>
              </div>

              <div className="relative">
                <InputField
                  label="Owner Full Name *"
                  placeholder="Enter your full name"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
                <User className="w-4 h-4 text-slate-400 absolute right-3 top-8" />
              </div>
            </>
          )}

          <div className="relative">
            <InputField
              label={mode === 'signup' ? 'Username *' : 'Username'}
              placeholder={mode === 'signup' ? 'Choose a username (e.g. rahul)' : 'Enter your username'}
              required
              minLength={mode === 'signup' ? 3 : 1}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            <User className="w-4 h-4 text-slate-400 absolute right-3 top-8" />
          </div>

          {mode === 'signup' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative">
                  <InputField
                    label="Email"
                    type="email"
                    placeholder="Optional email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute right-3 top-8" />
                </div>
                <div className="relative">
                  <InputField
                    label="Mobile No."
                    placeholder="Optional phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  <Phone className="w-4 h-4 text-slate-400 absolute right-3 top-8" />
                </div>
              </div>
              <InputField
                label="GSTIN (optional)"
                placeholder="Leave blank if unregistered / non-GST"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
              />

              {plansData && plansData.length > 0 && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-amber-500" /> Choose Plan (14-Day Free Trial)
                    </span>
                    <div className="inline-flex rounded-lg bg-white border border-sky-200 p-0.5 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setBillingCycle('MONTHLY')}
                        className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                          billingCycle !== 'YEARLY' ? 'bg-[#0f2942] text-white' : 'text-slate-600'
                        }`}
                      >
                        Monthly
                      </button>
                      <button
                        type="button"
                        onClick={() => setBillingCycle('YEARLY')}
                        className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                          billingCycle === 'YEARLY' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                        }`}
                      >
                        Yearly (2 Mo Free)
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {plansData.map((plan) => {
                      const active = planCode === plan.code;
                      const price =
                        plan.code === 'TRIAL'
                          ? 0
                          : billingCycle === 'YEARLY'
                            ? plan.yearlyPriceInr
                            : plan.monthlyPriceInr;
                      return (
                        <button
                          key={plan.code}
                          type="button"
                          onClick={() => setPlanCode(plan.code)}
                          className={`text-left p-2 rounded-lg border transition cursor-pointer ${
                            active
                              ? 'border-[#0284c7] bg-white ring-2 ring-sky-200'
                              : 'border-slate-200 bg-white/70 hover:border-sky-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold text-slate-900 truncate">{plan.name}</span>
                            {active && <Check className="w-3.5 h-3.5 text-[#0284c7] shrink-0" />}
                          </div>
                          <div className="text-xs font-extrabold text-[#0f2942] mt-0.5">
                            {price === 0
                              ? '₹0 (14 Days)'
                              : `₹${price.toLocaleString('en-IN')}/${billingCycle === 'YEARLY' ? 'yr' : 'mo'}`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          <div className="relative">
            <InputField
              label={mode === 'signup' ? 'Password * (min 6 chars)' : 'Password'}
              type="password"
              placeholder={mode === 'signup' ? 'Create password' : 'Enter password'}
              required
              minLength={mode === 'signup' ? 6 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-8" />
          </div>

          {mode === 'signup' && (
            <div className="relative">
              <InputField
                label="Confirm Password *"
                type="password"
                placeholder="Re-enter password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-8" />
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
          )}

          <Button type="submit" className="w-full py-2.5" disabled={submitting}>
            {submitting
              ? mode === 'signup'
                ? 'Setting up your workspace...'
                : 'Signing in...'
              : mode === 'signup'
                ? 'Create My Business Account'
                : 'Sign In'}
          </Button>
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          {mode === 'login' ? (
            <>
              <button type="button" onClick={() => setForgotOpen(true)} className="text-[#0f2942] hover:underline cursor-pointer">
                Forgot password?
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className="text-[#0f2942] font-medium hover:underline cursor-pointer"
              >
                New business? Create account
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="text-[#0f2942] font-medium hover:underline cursor-pointer mx-auto"
            >
              Already have an account? Sign In
            </button>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 text-center text-[11px] text-slate-500 space-y-1.5">
          <div>By continuing, you agree to our policies:</div>
          <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
            <Link
              to="/privacy"
              className="inline-flex items-center gap-1 font-semibold text-[#0f2942] hover:text-[#0284c7] hover:underline"
            >
              <ShieldCheck className="w-3 h-3" /> Privacy Policy
            </Link>
            <span className="text-slate-300">·</span>
            <Link
              to="/terms"
              className="font-semibold text-[#0f2942] hover:text-[#0284c7] hover:underline"
            >
              Terms &amp; Conditions
            </Link>
            <span className="text-slate-300">·</span>
            <Link
              to="/refund-policy"
              className="font-semibold text-[#0f2942] hover:text-[#0284c7] hover:underline"
            >
              Refund Policy
            </Link>
          </div>
        </div>
        </div>
      </div>

      <Modal open={forgotOpen} onClose={() => setForgotOpen(false)} title="Password Reset Request" maxWidth="max-w-sm">
        <form onSubmit={handleForgot} className="space-y-3">
          <InputField
            label="Username"
            required
            value={forgotUser}
            onChange={(e) => setForgotUser(e.target.value)}
          />
          {forgotMsg && <p className="text-xs text-emerald-700 bg-emerald-50 p-2 rounded">{forgotMsg}</p>}
          <Button type="submit" className="w-full">
            Submit Request
          </Button>
        </form>
      </Modal>
    </div>
  );
};
