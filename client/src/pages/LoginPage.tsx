import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Building2, Crown, Eye, EyeOff, Mail, Phone, ShieldCheck, User, UserPlus } from 'lucide-react';
import easyInvoiceLogo from '../assets/easyinvoice-logo.jpg';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { BusinessType, INDUSTRY_PROFILES } from '../lib/industryProfiles';
import { Button, InputField, Modal, SelectField } from '../components/UI';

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
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
          planCode: 'TRIAL',
          billingCycle: 'TRIAL',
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
          <div className="flex items-center gap-3.5 mb-5">
            <div className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 shadow-sm border border-sky-100 bg-white">
              <img
                src={easyInvoiceLogo}
                alt="Easy Invoice logo"
                className="w-full h-full object-cover scale-105"
              />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#0f2942]">Invise</h1>
              <p className="text-xs text-slate-500">Easy Invoice, Estimate &amp; Billing</p>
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

              <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">14-Day Free Trial Included</div>
                    <div className="text-[11px] text-slate-500">Full access for 14 days — no payment required</div>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full shrink-0">
                  ₹0 / 14 Days
                </span>
              </div>
            </>
          )}

          <div className="relative">
            <InputField
              label={mode === 'signup' ? 'Password * (min 6 chars)' : 'Password'}
              type={showPassword ? 'text' : 'password'}
              className="pr-9"
              placeholder={mode === 'signup' ? 'Create password' : 'Enter password'}
              required
              minLength={mode === 'signup' ? 6 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              title={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-7 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {mode === 'signup' && (
            <div className="relative">
              <InputField
                label="Confirm Password *"
                type={showConfirmPassword ? 'text' : 'password'}
                className="pr-9"
                placeholder="Re-enter password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((v) => !v)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                title={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-2.5 top-7 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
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
          <div className="pt-2 border-t border-slate-100/80 text-[11px] text-slate-500">
            Developed &amp; Owned by{' '}
            <a
              href="https://fouriseindia.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#0f2942] hover:text-[#0284c7] hover:underline"
            >
              Fourise Software Solution Private Limited
            </a>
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
