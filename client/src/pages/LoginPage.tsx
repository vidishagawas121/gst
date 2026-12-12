import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Package, Lock, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { Button, InputField, Modal } from '../components/UI';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotUser, setForgotUser] = useState('');
  const [forgotMsg, setForgotMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(username, password);
      navigate('/');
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

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-7">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-[#0f2942] flex items-center justify-center text-white">
            <Package className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Prj_shop GST ERP</h1>
            <p className="text-xs text-slate-500">Plywood, Timber & Hardware Billing Suite</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <InputField
              label="Username"
              placeholder="Enter username (e.g. admin)"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            <User className="w-4 h-4 text-slate-400 absolute right-3 top-8" />
          </div>
          <div className="relative">
            <InputField
              label="Password"
              type="password"
              placeholder="Enter password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-8" />
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
          )}

          <Button type="submit" className="w-full py-2.5" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign In'}
          </Button>
        </form>

        <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
          <button onClick={() => setForgotOpen(true)} className="text-[#0f2942] hover:underline">
            Forgot password?
          </button>
          <span>Default: admin / Admin@123</span>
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
