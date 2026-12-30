import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Building2, Check, Crown, Download, Eye, EyeOff, KeyRound, RotateCcw, Shield, Sparkles, Tag, Trash2, Upload, UserCheck, UserX } from 'lucide-react';
import { api, apiUrl } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatDateIN, formatINR } from '../lib/format';
import { Badge, Button, Card, InputField, PageHeader, PageTabs, SelectField } from '../components/UI';

// ================= DATA IMPORT & EXPORT =================
export const DataImportExportPage: React.FC<{ mode: 'import' | 'export' }> = ({ mode }) => {
  const [entity, setEntity] = useState<'customers' | 'suppliers' | 'products'>('customers');
  const [result, setResult] = useState<string>('');
  const [importErr, setImportErr] = useState<string>('');

  const handleUpload = async (file: File) => {
    setImportErr('');
    setResult('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const { data } = await api.post(`/utilities/import/${entity}`, fd);
      setResult(`Imported ${data.imported} records into ${entity}. Errors: ${data.errors?.length || 0}`);
    } catch (err: any) {
      setImportErr(err?.response?.data?.message || 'CSV import failed');
    }
  };

  const downloadReport = (type: string, format: 'xlsx' | 'csv') => {
    const token = localStorage.getItem('erp_token');
    const comp = localStorage.getItem('erp_company_id');
    const fy = localStorage.getItem('erp_fy_id');
    window.open(apiUrl(`/reports/${type}?format=${format}&token=${token}&x-company-id=${comp}&x-fy-id=${fy}`), '_blank');
  };

  if (mode === 'export') {
    return (
      <div>
        <PageHeader title="Data Export Center" subtitle="Download Excel (.xlsx) and CSV datasets for masters, sales, purchases, and stock" />
        <PageTabs
          tabs={[
            { label: 'Backups & Restore', to: '/utilities/backups' },
            { label: 'CSV Import', to: '/utilities/import' },
            { label: 'Data Export', to: '/utilities/export' },
          ]}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            { label: 'Sales Register', type: 'sales' },
            { label: 'Purchase Register', type: 'purchases' },
            { label: 'Inventory & Stock Valuation', type: 'stock' },
            { label: 'Site-wise Sales Summary', type: 'site-wise' },
            { label: 'Vouchers & Payments/Receipts', type: 'vouchers' },
          ].map((item) => (
            <Card key={item.type} className="p-4 space-y-3">
              <div className="font-semibold text-sm">{item.label}</div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => downloadReport(item.type, 'xlsx')}>
                  <Download className="w-3.5 h-3.5" /> Excel
                </Button>
                <Button size="sm" variant="outline" onClick={() => downloadReport(item.type, 'csv')}>
                  <Download className="w-3.5 h-3.5" /> CSV
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="CSV Data Import" subtitle="Bulk import Customers, Suppliers, or Products from CSV files" />
      <PageTabs
        tabs={[
          { label: 'Backups & Restore', to: '/utilities/backups' },
          { label: 'CSV Import', to: '/utilities/import' },
          { label: 'Data Export', to: '/utilities/export' },
        ]}
      />
      <Card className="p-5 max-w-xl space-y-4">
        <SelectField label="Target Master" value={entity} onChange={(e) => setEntity(e.target.value as any)}>
          <option value="customers">Customers (columns: code, name, phone, gstin, state, stateCode)</option>
          <option value="suppliers">Suppliers (columns: code, name, phone, gstin, state, stateCode)</option>
          <option value="products">Products (columns: productCode, name, brand, hsnCode, unit, salesRate, purchaseRate, gstPercent)</option>
        </SelectField>
        <label className="flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:bg-slate-50 text-sm text-slate-600">
          <Upload className="w-5 h-5" /> Choose CSV file to upload & import
          <input type="file" accept=".csv" className="hidden" onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])} />
        </label>
        {result && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800">{result}</div>}
        {importErr && (
          <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700 flex flex-wrap items-center justify-between gap-2">
            <span>{importErr}</span>
            <Link to="/settings/subscription" className="font-semibold text-[#0284c7] hover:underline">
              Upgrade Plan →
            </Link>
          </div>
        )}
      </Card>
    </div>
  );
};

// ================= BACKUPS & RESTORE =================
export const BackupsPage: React.FC<{ restoreFocus?: boolean }> = ({ restoreFocus = false }) => {
  const qc = useQueryClient();
  const [notes, setNotes] = useState('');
  const [msg, setMsg] = useState('');

  const { data: backups = [], error: backupsError } = useQuery({
    queryKey: ['backups'],
    queryFn: async () => (await api.get('/utilities/backups')).data.data,
    retry: false,
  });
  const backupLocked = (backupsError as any)?.response?.status === 403;

  const createMut = useMutation({
    mutationFn: async () => api.post('/utilities/backups', { notes, type: 'MANUAL' }),
    onSuccess: () => {
      setNotes('');
      setMsg('Full MongoDB backup created.');
      qc.invalidateQueries({ queryKey: ['backups'] });
    },
    onError: (e: any) => setMsg(e?.response?.data?.message || 'Failed to create backup'),
  });

  const restoreMut = useMutation({
    mutationFn: async (id: string) => api.post(`/utilities/backups/${id}/restore`, { confirm: 'RESTORE' }),
    onSuccess: () => {
      setMsg('Database restored successfully from selected backup.');
      qc.invalidateQueries({ queryKey: ['backups'] });
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title={restoreFocus ? 'Restore Database' : 'Database Backup & History'}
        subtitle="Replaces legacy frmSaveDB. Restoring a backup replaces current database state — authorized admins only."
      />
      <PageTabs
        tabs={[
          { label: 'Backups & Restore', to: '/utilities/backups' },
          { label: 'CSV Import', to: '/utilities/import' },
          { label: 'Data Export', to: '/utilities/export' },
        ]}
      />
      {backupLocked ? (
        <Card className="p-6 bg-amber-50/60 border-amber-200 space-y-2 text-xs">
          <div className="font-bold text-sm text-amber-900 flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-600" /> Database Backups Require Enterprise Suite
          </div>
          <p className="text-amber-800">{(backupsError as any)?.response?.data?.message}</p>
          <Link to="/settings/subscription" className="inline-flex">
            <Button size="sm">Upgrade Plan →</Button>
          </Link>
        </Card>
      ) : (
        <>
          {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">{msg}</div>}

          <Card className="p-4 flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-0 w-full sm:min-w-60">
              <InputField label="Backup Notes" placeholder="e.g. Before FY closing" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <Button onClick={() => createMut.mutate()} disabled={createMut.isPending}>
              {createMut.isPending ? 'Creating Backup...' : 'Create Manual Backup Now'}
            </Button>
          </Card>

          <Card className="p-4 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-y">
                <tr>
                  <th className="py-2 px-3">File Name</th>
                  <th className="py-2 px-3">Created At</th>
                  <th className="py-2 px-3">By</th>
                  <th className="py-2 px-3">Size</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {backups.map((b: any) => (
                  <tr key={b._id}>
                    <td className="py-2 px-3 font-mono">{b.fileName}</td>
                    <td className="py-2 px-3">{formatDateIN(b.createdAt)}</td>
                    <td className="py-2 px-3">{b.createdByName || 'system'}</td>
                    <td className="py-2 px-3">{(b.sizeBytes / 1024).toFixed(1)} KB</td>
                    <td className="py-2 px-3">
                      <Badge tone={b.status === 'RESTORED' ? 'amber' : 'green'}>{b.status}</Badge>
                    </td>
                    <td className="py-2 px-3 text-right space-x-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => window.open(apiUrl(`/utilities/backups/${b._id}/download?token=${localStorage.getItem('erp_token')}`), '_blank')}
                      >
                        <Download className="w-3.5 h-3.5" /> Download
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          if (window.confirm('Restoring this backup will replace current database records. Proceed?')) {
                            restoreMut.mutate(b._id);
                          }
                        }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Restore
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
};

// ================= RECENT ACTIVITIES & AUDIT LOGS =================
export const AuditLogsPage: React.FC = () => {
  const { data: logs = [], isLoading, error } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: async () => (await api.get('/utilities/audit-logs?limit=150')).data.data,
    retry: false,
  });
  const isLocked = (error as any)?.response?.status === 403;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Recent Activities & Audit Logs"
        subtitle="Track logins, billing, edits, cancellations, stock changes, and backups"
      />
      <PageTabs
        tabs={[
          { label: 'Company Profile', to: '/settings/company' },
          { label: 'Upgrade Plan', to: '/settings/subscription' },
          { label: 'Invoice & Inventory', to: '/settings/invoice' },
          { label: 'GST Rules', to: '/settings/gst' },
          { label: 'Print Layout', to: '/settings/print' },
          { label: 'WhatsApp', to: '/settings/notifications' },
          { label: 'Recent Activities', to: '/settings/activities' },
        ]}
      />
      {isLocked ? (
        <Card className="p-6 bg-amber-50/60 border-amber-200 space-y-2 text-xs">
          <div className="font-bold text-sm text-amber-900 flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-600" /> Audit Logs &amp; Activity History Require Enterprise Suite
          </div>
          <p className="text-amber-800">{(error as any)?.response?.data?.message}</p>
          <Link to="/settings/subscription" className="inline-flex">
            <Button size="sm">Upgrade Plan →</Button>
          </Link>
        </Card>
      ) : (
        <Card className="p-3 sm:p-4">
          {isLoading ? (
            <div className="py-6 text-center text-xs text-slate-500">Loading activity history...</div>
          ) : logs.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">No activity recorded yet.</div>
          ) : (
          <>
            <div className="md:hidden space-y-2">
              {logs.map((l: any) => (
                <div key={l._id} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/60 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 truncate">
                      {l.username} · <span className="text-[#0f2942]">{l.action}</span> ({l.module})
                    </span>
                    <span className="text-[11px] text-slate-400 shrink-0">{formatDateIN(l.timestamp)}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap gap-2">
                    <span>{new Date(l.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                    {l.recordId && <span className="font-mono">ID: {l.recordId}</span>}
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-y">
                  <tr>
                    <th className="py-2 px-3">Timestamp</th>
                    <th className="py-2 px-3">User</th>
                    <th className="py-2 px-3">Action</th>
                    <th className="py-2 px-3">Module</th>
                    <th className="py-2 px-3">Record ID</th>
                    <th className="py-2 px-3">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {logs.map((l: any) => (
                    <tr key={l._id}>
                      <td className="py-2 px-3">{new Date(l.timestamp).toLocaleString('en-IN')}</td>
                      <td className="py-2 px-3 font-medium">{l.username}</td>
                      <td className="py-2 px-3">
                        <Badge tone="blue">{l.action}</Badge>
                      </td>
                      <td className="py-2 px-3">{l.module}</td>
                      <td className="py-2 px-3 font-mono text-slate-500">{l.recordId || '-'}</td>
                      <td className="py-2 px-3 font-mono text-slate-400">{l.ipAddress || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        </Card>
      )}
    </div>
  );
};

// ================= USERS & ROLES MANAGEMENT =================
export const UsersRolesPage: React.FC<{ mode: 'users' | 'roles' }> = ({ mode }) => {
  const qc = useQueryClient();
  const { activeCompany } = useAuth();
  const [userForm, setUserForm] = useState({ username: '', fullName: '', password: '', roleId: '' });
  const [userErr, setUserErr] = useState('');
  const [limitHit, setLimitHit] = useState(false);

  const { data: subInfo } = useQuery({
    queryKey: ['active-subscription', activeCompany?._id],
    queryFn: async () => (await api.get('/companies/active/subscription')).data.data,
    enabled: Boolean(activeCompany?._id),
  });
  const planUsage = subInfo?.usage;

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: async () => (await api.get('/auth/users')).data.data,
    enabled: mode === 'users',
  });
  const { data: roles = [] } = useQuery({
    queryKey: ['roles'],
    queryFn: async () => (await api.get('/auth/roles')).data.data,
  });

  const createUserMut = useMutation({
    mutationFn: async () => {
      setUserErr('');
      setLimitHit(false);
      return api.post('/auth/users', userForm);
    },
    onSuccess: () => {
      setUserForm({ username: '', fullName: '', password: '', roleId: '' });
      qc.invalidateQueries({ queryKey: ['users'] });
      qc.invalidateQueries({ queryKey: ['active-subscription'] });
    },
    onError: (err: any) => {
      setUserErr(err?.response?.data?.message || 'Failed to create user');
      if (err?.response?.status === 403) setLimitHit(true);
    },
  });

  const toggleActiveMut = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      setUserErr('');
      setLimitHit(false);
      return api.put(`/auth/users/${id}`, { isActive });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] });
      qc.invalidateQueries({ queryKey: ['active-subscription'] });
    },
    onError: (err: any) => {
      setUserErr(err?.response?.data?.message || 'Failed to update user');
      if (err?.response?.status === 403) setLimitHit(true);
    },
  });

  const deleteUserMut = useMutation({
    mutationFn: async (id: string) => {
      setUserErr('');
      return api.delete(`/auth/users/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] });
      qc.invalidateQueries({ queryKey: ['active-subscription'] });
    },
    onError: (err: any) => setUserErr(err?.response?.data?.message || 'Failed to remove user'),
  });

  const visibleRoles = roles.filter((r: any) => r.name !== 'Super Admin');
  const formatRoleName = (name?: string) => (name === 'Company Admin' || name === 'Super Admin' ? 'Admin' : name || '-');

  if (mode === 'roles') {
    return (
      <div>
        <PageHeader title="Role Management" subtitle="Configured RBAC roles and module permissions" />
        <PageTabs
          tabs={[
            { label: 'Users', to: '/settings/users' },
            { label: 'Roles & Permissions', to: '/settings/roles' },
          ]}
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleRoles.map((r: any) => (
            <Card key={r._id} className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-[#0f2942]" /> {formatRoleName(r.name)}
                </h3>
                <Badge tone={r.isSystem ? 'blue' : 'slate'}>{r.isSystem ? 'System' : 'Custom'}</Badge>
              </div>
              <p className="text-xs text-slate-500">{r.description}</p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(r.permissions || []).map((p: any, idx: number) => (
                  <span key={idx} className="text-[11px] bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                    <strong>{p.module}:</strong> {p.actions.join(', ')}
                  </span>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="User Management"
        subtitle="Create, assign roles, and activate/deactivate ERP users"
        actions={
          planUsage ? (
            <div className="inline-flex items-center gap-2 text-xs">
              <Badge tone={planUsage.isUserLimitReached ? 'red' : 'blue'}>
                Staff Users: {planUsage.usersUsed} / {planUsage.maxUsers > 0 ? planUsage.maxUsers : 'Unlimited'}
              </Badge>
              {planUsage.isUserLimitReached && (
                <Link to="/settings/subscription" className="font-semibold text-[#0284c7] hover:underline">
                  Upgrade Plan →
                </Link>
              )}
            </div>
          ) : undefined
        }
      />
      <PageTabs
        tabs={[
          { label: 'Users', to: '/settings/users' },
          { label: 'Roles & Permissions', to: '/settings/roles' },
        ]}
      />
      {(userErr || planUsage?.isUserLimitReached) && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex flex-wrap items-center justify-between gap-2">
          <span>
            {userErr ||
              `Staff user limit reached (${planUsage?.usersUsed}/${planUsage?.maxUsers} active users on ${planUsage?.planName}). Upgrade your plan to add more staff logins.`}
          </span>
          {(limitHit || planUsage?.isUserLimitReached) && (
            <Link to="/settings/subscription">
              <Button size="sm">Upgrade Plan →</Button>
            </Link>
          )}
        </div>
      )}
      <Card className="p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createUserMut.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        >
          <InputField label="Username" required value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} />
          <InputField label="Full Name" required value={userForm.fullName} onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })} />
          <InputField label="Password" type="password" required minLength={6} value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} />
          <SelectField label="Role" required value={userForm.roleId} onChange={(e) => setUserForm({ ...userForm, roleId: e.target.value })}>
            <option value="">-- Choose Role --</option>
            {visibleRoles.map((r: any) => (
              <option key={r._id} value={r._id}>
                {formatRoleName(r.name)}
              </option>
            ))}
          </SelectField>
          <Button type="submit">Create User</Button>
        </form>
      </Card>

      <Card className="p-4 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-y">
            <tr>
              <th className="py-2 px-3">Username</th>
              <th className="py-2 px-3">Full Name</th>
              <th className="py-2 px-3">Role</th>
              <th className="py-2 px-3">Status</th>
              <th className="py-2 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {users.map((u: any) => (
              <tr key={u._id}>
                <td className="py-2 px-3 font-mono font-semibold">{u.username}</td>
                <td className="py-2 px-3">{u.fullName}</td>
                <td className="py-2 px-3">{formatRoleName(u.roleId?.name)}</td>
                <td className="py-2 px-3">
                  <Badge tone={u.isActive ? 'green' : 'red'}>{u.isActive ? 'Active' : 'Inactive'}</Badge>
                </td>
                <td className="py-2 px-3 text-right">
                  {u.username !== 'admin' && (
                    <div className="inline-flex items-center gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => toggleActiveMut.mutate({ id: u._id, isActive: !u.isActive })}>
                        {u.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={deleteUserMut.isPending}
                        onClick={() => {
                          if (window.confirm(`Remove user "${u.username}" permanently?`)) {
                            deleteUserMut.mutate(u._id);
                          }
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
};

// ================= APPLICATION SETTINGS =================
export const SettingsPage: React.FC<{ section: 'company' | 'invoice' | 'gst' | 'print' | 'notifications' }> = ({ section }) => {
  const qc = useQueryClient();
  const { activeCompany, updateCompanyUpi, updateCompanyDetails, refreshSession } = useAuth();
  const [form, setForm] = useState<any>(null);
  const [companyForm, setCompanyForm] = useState({
    name: activeCompany?.name || '',
    addressLine1: activeCompany?.addressLine1 || '',
    addressLine2: activeCompany?.addressLine2 || '',
    gstin: activeCompany?.gstin || '',
    state: activeCompany?.state || 'Maharashtra',
    stateCode: activeCompany?.stateCode || '27',
    phone: activeCompany?.phone || '',
    email: activeCompany?.email || '',
    bankDetails: activeCompany?.bankDetails || '',
    signatoryLabel: activeCompany?.signatoryLabel || '',
  });
  const [upiForm, setUpiForm] = useState({ upiId: activeCompany?.upiId || '', upiName: activeCompany?.upiName || '' });
  const [savedMsg, setSavedMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const { data } = useQuery({
    queryKey: ['active-settings'],
    queryFn: async () => (await api.get('/companies/settings/active')).data.data,
  });

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  useEffect(() => {
    if (activeCompany) {
      setCompanyForm({
        name: activeCompany.name || '',
        addressLine1: activeCompany.addressLine1 || '',
        addressLine2: activeCompany.addressLine2 || '',
        gstin: activeCompany.gstin || '',
        state: activeCompany.state || 'Maharashtra',
        stateCode: activeCompany.stateCode || '27',
        phone: activeCompany.phone || '',
        email: activeCompany.email || '',
        bankDetails: activeCompany.bankDetails || '',
        signatoryLabel: activeCompany.signatoryLabel || '',
      });
      setUpiForm({
        upiId: activeCompany.upiId || '',
        upiName: activeCompany.upiName || '',
      });
    }
  }, [activeCompany]);

  const saveMut = useMutation({
    mutationFn: async () => {
      setErrMsg('');
      setSavedMsg('');
      if (section === 'company') {
        if (!activeCompany?._id) throw new Error('No active company selected');
        if (companyForm.name.trim().length < 2) {
          throw new Error('Company name must be at least 2 characters');
        }
        return api.put(`/companies/${activeCompany._id}`, {
          ...companyForm,
          name: companyForm.name.trim(),
          gstin: companyForm.gstin.trim().toUpperCase(),
        });
      }
      const settingsRes = await api.put('/companies/settings/active', form);
      if (section === 'print') {
        await api.put('/companies/active/upi', upiForm);
      }
      return settingsRes;
    },
    onSuccess: async (res) => {
      if (section === 'company' && activeCompany?._id) {
        updateCompanyDetails(activeCompany._id, res.data?.data || { ...companyForm, name: companyForm.name.trim() });
        await refreshSession();
      }
      if (section === 'print' && activeCompany?._id) {
        updateCompanyUpi(activeCompany._id, upiForm.upiId.trim(), upiForm.upiName.trim());
      }
      setSavedMsg('Settings saved successfully.');
      qc.invalidateQueries({ queryKey: ['active-settings'] });
      qc.invalidateQueries({ queryKey: ['companies'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err: any) => setErrMsg(err?.response?.data?.message || err?.message || 'Failed to save settings'),
  });

  if (!form && section !== 'company') return <div className="p-6 text-sm text-slate-500">Loading settings...</div>;

  return (
    <div className="space-y-4">
      <PageHeader title={`${section.charAt(0).toUpperCase() + section.slice(1)} Settings`} subtitle="Configure company profile, ERP rules, defaults, and integrations" />
      <PageTabs
        tabs={[
          { label: 'Company Profile', to: '/settings/company' },
          { label: 'Upgrade Plan', to: '/settings/subscription' },
          { label: 'Invoice & Inventory', to: '/settings/invoice' },
          { label: 'GST Rules', to: '/settings/gst' },
          { label: 'Print Layout', to: '/settings/print' },
          { label: 'WhatsApp', to: '/settings/notifications' },
          { label: 'Recent Activities', to: '/settings/activities' },
        ]}
      />
      {savedMsg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800">{savedMsg}</div>}
      {errMsg && <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700">{errMsg}</div>}
      <Card className="p-5 max-w-2xl space-y-4">
        {section === 'company' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <InputField
                label="Company / Business Name *"
                required
                placeholder="Enter your business name"
                value={companyForm.name}
                onChange={(e) => setCompanyForm((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
            <InputField
              label="Address Line 1"
              value={companyForm.addressLine1}
              onChange={(e) => setCompanyForm((p) => ({ ...p, addressLine1: e.target.value }))}
            />
            <InputField
              label="Address Line 2"
              value={companyForm.addressLine2}
              onChange={(e) => setCompanyForm((p) => ({ ...p, addressLine2: e.target.value }))}
            />
            <InputField
              label="GSTIN"
              value={companyForm.gstin}
              onChange={(e) => setCompanyForm((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))}
            />
            <InputField
              label="Phone"
              value={companyForm.phone}
              onChange={(e) => setCompanyForm((p) => ({ ...p, phone: e.target.value }))}
            />
            <InputField
              label="State"
              value={companyForm.state}
              onChange={(e) => setCompanyForm((p) => ({ ...p, state: e.target.value }))}
            />
            <InputField
              label="State Code"
              value={companyForm.stateCode}
              onChange={(e) => setCompanyForm((p) => ({ ...p, stateCode: e.target.value }))}
            />
            <InputField
              label="Email"
              value={companyForm.email}
              onChange={(e) => setCompanyForm((p) => ({ ...p, email: e.target.value }))}
            />
            <InputField
              label="Signatory Label"
              value={companyForm.signatoryLabel}
              onChange={(e) => setCompanyForm((p) => ({ ...p, signatoryLabel: e.target.value }))}
            />
            <div className="sm:col-span-2">
              <InputField
                label="Bank Details"
                value={companyForm.bankDetails}
                onChange={(e) => setCompanyForm((p) => ({ ...p, bankDetails: e.target.value }))}
              />
            </div>
          </div>
        )}
        {section === 'invoice' && (
          <>
            <InputField
              label="Default Invoice Prefix"
              value={form.invoiceSettings?.prefix || ''}
              onChange={(e) => setForm({ ...form, invoiceSettings: { ...form.invoiceSettings, prefix: e.target.value } })}
            />
            <InputField
              label="Default Terms & Conditions"
              value={form.invoiceSettings?.defaultTerms || ''}
              onChange={(e) => setForm({ ...form, invoiceSettings: { ...form.invoiceSettings, defaultTerms: e.target.value } })}
            />
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={Boolean(form.invoiceSettings?.autoRoundOff)}
                onChange={(e) => setForm({ ...form, invoiceSettings: { ...form.invoiceSettings, autoRoundOff: e.target.checked } })}
              />
              Auto Round-Off Invoice Grand Total to nearest Rupee
            </label>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={Boolean(form.inventorySettings?.allowNegativeStock)}
                onChange={(e) => setForm({ ...form, inventorySettings: { ...form.inventorySettings, allowNegativeStock: e.target.checked } })}
              />
              Allow Negative Stock during Sales Billing
            </label>
          </>
        )}
        {section === 'gst' && (
          <>
            <InputField
              label="Default Product GST %"
              type="number"
              value={form.gstSettings?.defaultGstRate ?? 18}
              onChange={(e) => setForm({ ...form, gstSettings: { ...form.gstSettings, defaultGstRate: Number(e.target.value) } })}
            />
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={Boolean(form.gstSettings?.enableReverseCharge)}
                onChange={(e) => setForm({ ...form, gstSettings: { ...form.gstSettings, enableReverseCharge: e.target.checked } })}
              />
              Enable Reverse Charge Mechanism (RCM) Flag
            </label>
          </>
        )}
        {section === 'print' && (
          <>
            <SelectField
              label="Default Print Paper Size"
              value={form.printSettings?.paperSize || 'A4'}
              onChange={(e) => setForm({ ...form, printSettings: { ...form.printSettings, paperSize: e.target.value } })}
            >
              <option value="A4">A4 Standard</option>
              <option value="A5">A5 Half-Page</option>
            </SelectField>
            <InputField
              label="Invoice Footer Note"
              value={form.printSettings?.footerNote || ''}
              onChange={(e) => setForm({ ...form, printSettings: { ...form.printSettings, footerNote: e.target.value } })}
            />
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#0f2942]">
                  Dynamic UPI QR Code on Invoices &amp; PDFs
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Enter your shop UPI ID once to automatically print a Scan &amp; Pay QR code pre-filled with the exact bill amount.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <InputField
                  label="UPI ID (VPA)"
                  placeholder="e.g. myshop@okaxis or 9876543210@ybl"
                  value={upiForm.upiId}
                  onChange={(e) => setUpiForm((prev) => ({ ...prev, upiId: e.target.value }))}
                />
                <InputField
                  label="UPI Payee Name (Optional)"
                  placeholder="Defaults to your Business Name"
                  value={upiForm.upiName}
                  onChange={(e) => setUpiForm((prev) => ({ ...prev, upiName: e.target.value }))}
                />
              </div>
            </div>
          </>
        )}
        {section === 'notifications' && (
          <>
            <SelectField
              label="WhatsApp Integration Mode"
              value={form.notificationSettings?.whatsappMode || 'CLICK_TO_CHAT'}
              onChange={(e) => setForm({ ...form, notificationSettings: { ...form.notificationSettings, whatsappMode: e.target.value } })}
            >
              <option value="CLICK_TO_CHAT">WhatsApp Click-to-Chat (wa.me)</option>
              <option value="CLOUD_API">WhatsApp Business Cloud API (via .env)</option>
            </SelectField>
            <InputField
              label="Default Country Code"
              value={form.notificationSettings?.defaultCountryCode || '91'}
              onChange={(e) => setForm({ ...form, notificationSettings: { ...form.notificationSettings, defaultCountryCode: e.target.value } })}
            />
          </>
        )}
        <Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending}>
          {saveMut.isPending ? 'Saving...' : 'Save Settings'}
        </Button>
      </Card>
    </div>
  );
};

// ================= MY PROFILE (USERNAME, PERSONAL DETAILS & PASSWORD) =================
export const ProfilePage: React.FC = () => {
  const qc = useQueryClient();
  const { user, activeCompany, updateCurrentUser, updateCompanyDetails, refreshSession, hasPermission } = useAuth();
  const canEditCompany = hasPermission('settings', 'edit');
  const [companyName, setCompanyName] = useState(activeCompany?.name || '');
  const [companyMsg, setCompanyMsg] = useState('');
  const [companyErr, setCompanyErr] = useState('');

  const [profileForm, setProfileForm] = useState({
    username: user?.username || '',
    fullName: user?.fullName || '',
    email: user?.email || '',
    phone: user?.phone || '',
  });
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showPw, setShowPw] = useState({ current: false, next: false, confirm: false });
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  useEffect(() => {
    if (activeCompany) {
      setCompanyName(activeCompany.name || '');
    }
  }, [activeCompany]);

  const companyNameMut = useMutation({
    mutationFn: async () => {
      setCompanyMsg('');
      setCompanyErr('');
      const cleaned = companyName.trim();
      if (!activeCompany?._id) throw new Error('No active company selected.');
      if (cleaned.length < 2) throw new Error('Company name must be at least 2 characters.');
      return api.put(`/companies/${activeCompany._id}`, { name: cleaned });
    },
    onSuccess: async (res) => {
      if (activeCompany?._id) {
        updateCompanyDetails(activeCompany._id, res.data?.data || { name: companyName.trim() });
      }
      await refreshSession();
      qc.invalidateQueries({ queryKey: ['companies'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setCompanyMsg('Company name updated successfully.');
    },
    onError: (err: any) => setCompanyErr(err?.response?.data?.message || err?.message || 'Failed to update company name'),
  });

  useEffect(() => {
    if (user) {
      setProfileForm({
        username: user.username || '',
        fullName: user.fullName || '',
        email: user.email || '',
        phone: user.phone || '',
      });
    }
  }, [user]);

  const profileMut = useMutation({
    mutationFn: async () => {
      setProfileMsg('');
      setProfileErr('');
      const cleanUsername = profileForm.username.trim().toLowerCase();
      if (cleanUsername.length < 3 || !/^[a-zA-Z0-9._-]+$/.test(cleanUsername)) {
        throw new Error('Username must be at least 3 characters (letters, numbers, ., _, or - only).');
      }
      if (profileForm.fullName.trim().length < 2) {
        throw new Error('Full name must be at least 2 characters.');
      }
      return api.put('/auth/me', {
        username: cleanUsername,
        fullName: profileForm.fullName.trim(),
        email: profileForm.email.trim(),
        phone: profileForm.phone.trim(),
      });
    },
    onSuccess: async (res) => {
      const updated = res.data?.user;
      if (updated) {
        updateCurrentUser({
          username: updated.username,
          fullName: updated.fullName,
          email: updated.email,
          phone: updated.phone,
        });
      }
      await refreshSession();
      setProfileMsg('Profile and username updated successfully.');
    },
    onError: (err: any) => setProfileErr(err?.response?.data?.message || err?.message || 'Failed to update profile'),
  });

  const passwordMut = useMutation({
    mutationFn: async () => {
      setPwMsg('');
      setPwErr('');
      if (!pwForm.currentPassword) {
        throw new Error('Please enter your current password.');
      }
      if (pwForm.newPassword.length < 6) {
        throw new Error('New password must be at least 6 characters.');
      }
      if (pwForm.newPassword !== pwForm.confirmPassword) {
        throw new Error('New password and confirm password do not match.');
      }
      return api.post('/auth/change-password', {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
    },
    onSuccess: () => {
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwMsg('Password changed successfully.');
    },
    onError: (err: any) => setPwErr(err?.response?.data?.message || err?.message || 'Failed to change password'),
  });

  const initials = (user?.fullName || user?.username || 'U')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div className="space-y-4">
      <PageHeader
        title="My Profile"
        subtitle="Manage your login username, personal details, and password"
      />
      <PageTabs
        tabs={[
          { label: 'My Profile', to: '/profile' },
          { label: 'Delete Account', to: '/profile/delete-account' },
        ]}
      />

      <Card className="p-4 sm:p-5 bg-gradient-to-r from-[#0f2942] to-[#163d61] text-white border-0">
        <div className="flex flex-wrap items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-sky-400/20 border border-sky-300/40 flex items-center justify-center text-base font-bold text-white shrink-0">
            {initials || 'U'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold truncate">{user?.fullName || user?.username}</h2>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-medium">
                {user?.role?.name === 'Company Admin' ? 'Admin' : user?.role?.name || 'User'}
              </span>
            </div>
            <div className="text-xs text-sky-200 mt-0.5 truncate">
              @{user?.username} {activeCompany?.name ? `· ${activeCompany.name}` : ''}
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <UserCheck className="w-4 h-4 text-[#0284c7]" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Account &amp; Username Details</h3>
              <p className="text-[11px] text-slate-500">Update the username you use to sign in and your contact info</p>
            </div>
          </div>
          {profileMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{profileMsg}</div>
          )}
          {profileErr && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{profileErr}</div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              profileMut.mutate();
            }}
            className="space-y-3"
          >
            <div>
              <InputField
                label="Username *"
                required
                minLength={3}
                value={profileForm.username}
                onChange={(e) => setProfileForm((p) => ({ ...p, username: e.target.value }))}
                placeholder="e.g. dhanwantari_admin"
              />
              <p className="text-[11px] text-slate-500 mt-1">Used to log in (letters, numbers, dots, underscores, or hyphens).</p>
            </div>
            <InputField
              label="Full Name *"
              required
              minLength={2}
              value={profileForm.fullName}
              onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField
                label="Email"
                type="email"
                value={profileForm.email}
                onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="Optional"
              />
              <InputField
                label="Phone"
                value={profileForm.phone}
                onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="Optional"
              />
            </div>
            <Button type="submit" disabled={profileMut.isPending}>
              {profileMut.isPending ? 'Saving...' : 'Save Profile'}
            </Button>
          </form>
        </Card>

        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <KeyRound className="w-4 h-4 text-[#0284c7]" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Password &amp; Change Password</h3>
              <p className="text-[11px] text-slate-500">Passwords are encrypted — enter your current password below to set a new one</p>
            </div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-600 font-medium">Saved Password:</span>
            <span className="font-mono tracking-widest text-slate-800">••••••••</span>
          </div>
          {pwMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{pwMsg}</div>
          )}
          {pwErr && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{pwErr}</div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              passwordMut.mutate();
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Current Password *</label>
              <div className="relative">
                <input
                  type={showPw.current ? 'text' : 'password'}
                  required
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
                  placeholder="Enter current password"
                  className="w-full px-3 py-2 pr-9 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0f2942]"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => ({ ...s, current: !s.current }))}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Toggle current password visibility"
                >
                  {showPw.current ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">New Password *</label>
              <div className="relative">
                <input
                  type={showPw.next ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 pr-9 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0f2942]"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => ({ ...s, next: !s.next }))}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Toggle new password visibility"
                >
                  {showPw.next ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Confirm New Password *</label>
              <div className="relative">
                <input
                  type={showPw.confirm ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                  placeholder="Re-enter new password"
                  className="w-full px-3 py-2 pr-9 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0f2942]"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => ({ ...s, confirm: !s.confirm }))}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Toggle confirm password visibility"
                >
                  {showPw.confirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" disabled={passwordMut.isPending}>
              {passwordMut.isPending ? 'Updating...' : 'Update Password'}
            </Button>
          </form>
        </Card>
      </div>

      {canEditCompany && activeCompany && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#0284c7]" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Change Company / Business Name</h3>
                <p className="text-[11px] text-slate-500">Updates your company name across the sidebar, header, and invoices</p>
              </div>
            </div>
            <Link to="/settings/company" className="text-xs font-semibold text-[#0284c7] hover:underline">
              Full Company Profile (GSTIN, Address, Bank) →
            </Link>
          </div>
          {companyMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{companyMsg}</div>
          )}
          {companyErr && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{companyErr}</div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              companyNameMut.mutate();
            }}
            className="flex flex-col sm:flex-row sm:items-end gap-3"
          >
            <div className="flex-1">
              <InputField
                label="Company / Business Name *"
                required
                minLength={2}
                placeholder="Enter your company name"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={companyNameMut.isPending}>
              {companyNameMut.isPending ? 'Saving...' : 'Save Company Name'}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
};

// ================= DELETE ACCOUNT (SEPARATE PROFILE PAGE) =================
export const DeleteAccountPage: React.FC = () => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user, activeCompany, isSuperAdmin, logout } = useAuth();
  const isCompanyAdmin = user?.role?.name === 'Company Admin';
  const [scope, setScope] = useState<'USER_ONLY' | 'WORKSPACE'>('USER_ONLY');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [reason, setReason] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    if (confirmText.trim().toUpperCase() !== 'DELETE') {
      setErrMsg('Please type DELETE in uppercase to confirm.');
      return;
    }
    if (!password) {
      setErrMsg('Please enter your current password.');
      return;
    }
    setBusy(true);
    try {
      await api.post('/auth/delete-account', {
        password,
        confirmText: confirmText.trim(),
        scope,
        reason: reason.trim(),
      });
      qc.clear();
      logout();
      navigate('/login');
    } catch (err: any) {
      setErrMsg(err?.response?.data?.message || err?.message || 'Failed to delete account');
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Delete Account"
        subtitle="Permanently remove your user login or entire business workspace"
      />
      <PageTabs
        tabs={[
          { label: 'My Profile', to: '/profile' },
          { label: 'Delete Account', to: '/profile/delete-account' },
        ]}
      />

      <Card className="p-5 border-rose-200 bg-rose-50/70 space-y-2">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1 text-xs text-rose-900">
            <h2 className="text-sm font-bold text-rose-900">Permanent Action — Cannot Be Undone</h2>
            <p>
              Deleting your account immediately revokes your access to <strong>@{user?.username}</strong>.
              If you need your GST reports, invoices, or master records for future tax audits, please{' '}
              <Link to="/utilities/export" className="font-semibold underline text-rose-800">
                export your data
              </Link>{' '}
              or{' '}
              <Link to="/utilities/backups" className="font-semibold underline text-rose-800">
                download a backup
              </Link>{' '}
              before proceeding.
            </p>
          </div>
        </div>
      </Card>

      {isSuperAdmin ? (
        <Card className="p-5 text-xs text-slate-600">
          Platform Super Admin accounts cannot be deleted via self-service.
        </Card>
      ) : (
        <Card className="p-5 max-w-2xl space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <UserX className="w-4 h-4 text-rose-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Confirm Account Deletion</h3>
              <p className="text-[11px] text-slate-500">
                Signed in as @{user?.username}
                {activeCompany?.name ? ` · ${activeCompany.name}` : ''}
              </p>
            </div>
          </div>

          {errMsg && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {errMsg}
            </div>
          )}

          <form onSubmit={handleDelete} className="space-y-4">
            {isCompanyAdmin && activeCompany && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  What would you like to delete?
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setScope('USER_ONLY')}
                    className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                      scope === 'USER_ONLY'
                        ? 'border-[#0f2942] bg-sky-50/60 ring-2 ring-sky-200'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-bold text-slate-900">My User Login Only</div>
                    <p className="text-[11px] text-slate-600 mt-1">
                      Deletes only <strong>@{user?.username}</strong>. Company invoices, ledgers,
                      and other users stay intact.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScope('WORKSPACE')}
                    className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                      scope === 'WORKSPACE'
                        ? 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-200'
                        : 'border-slate-200 bg-white hover:bg-rose-50/30'
                    }`}
                  >
                    <div className="font-bold text-rose-800">Account &amp; Entire Business Data</div>
                    <p className="text-[11px] text-rose-700/90 mt-1">
                      Permanently wipes <strong>{activeCompany.name}</strong>, all bills, parties,
                      products, ledgers, and staff logins.
                    </p>
                  </button>
                </div>
              </div>
            )}

            <div>
              <InputField
                label="Reason for leaving (optional)"
                placeholder="e.g. Closing business, switching accounts, testing..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Current Password *
              </label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your current password"
                  className="w-full px-3 py-2 pr-9 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-rose-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <InputField
                label="Type DELETE to confirm *"
                required
                placeholder="DELETE"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <Link to="/profile">
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </Link>
              <Button
                type="submit"
                variant="danger"
                disabled={busy || !password || confirmText.trim().toUpperCase() !== 'DELETE'}
              >
                <Trash2 className="w-4 h-4" />
                {busy
                  ? 'Deleting...'
                  : scope === 'WORKSPACE'
                    ? 'Permanently Delete Business & Account'
                    : 'Permanently Delete My Account'}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
};

// ================= SUBSCRIPTION PLAN & COUPON UPGRADE (COMPANY ADMIN) =================
export const SubscriptionPage: React.FC = () => {
  const qc = useQueryClient();
  const { activeCompany, updateCompanyDetails, refreshSession } = useAuth();
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>('');
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    description?: string;
    discountType: 'PERCENT' | 'FLAT';
    discountValue: number;
    basePriceInr: number;
    discountAmount: number;
    finalPriceInr: number;
    isFree: boolean;
  } | null>(null);
  const [couponErr, setCouponErr] = useState('');
  const [paymentMode, setPaymentMode] = useState<'UPI' | 'CARD' | 'BANK' | 'CASH'>('UPI');
  const [referenceNo, setReferenceNo] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [upgradeErr, setUpgradeErr] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['active-subscription', activeCompany?._id],
    queryFn: async () => (await api.get('/companies/active/subscription')).data.data,
  });

  const plans: any[] = data?.plans || [];
  const paidPlans = plans.filter((p) => p.code !== 'TRIAL');
  const companySub = data?.company?.subscription || activeCompany?.subscription;

  useEffect(() => {
    if (!selectedPlanCode && paidPlans.length > 0) {
      const current = companySub?.planCode;
      const match = paidPlans.find((p) => p.code === current);
      setSelectedPlanCode(match ? match.code : (paidPlans.find((p) => p.isPopular)?.code || paidPlans[0].code));
    }
  }, [paidPlans.length, companySub?.planCode, selectedPlanCode]);

  const selectedPlan = paidPlans.find((p) => p.code === selectedPlanCode) || paidPlans[0];
  const basePriceInr = selectedPlan
    ? billingCycle === 'YEARLY'
      ? Number(selectedPlan.yearlyPriceInr || 0)
      : Number(selectedPlan.monthlyPriceInr || 0)
    : 0;

  const finalPriceInr = appliedCoupon ? appliedCoupon.finalPriceInr : basePriceInr;
  const discountAmount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  const isFreeCheckout = finalPriceInr === 0;

  const handleSelectPlanOrCycle = (nextCode: string, nextCycle: 'MONTHLY' | 'YEARLY') => {
    setSelectedPlanCode(nextCode);
    setBillingCycle(nextCycle);
    setAppliedCoupon(null);
    setCouponErr('');
    setSuccessMsg('');
    setUpgradeErr('');
  };

  const validateCouponMut = useMutation({
    mutationFn: async () => {
      setCouponErr('');
      if (!selectedPlan) throw new Error('Please choose a plan first');
      return (
        await api.post('/companies/active/subscription/validate-coupon', {
          code: couponInput.trim().toUpperCase(),
          planCode: selectedPlan.code,
          billingCycle,
        })
      ).data.data;
    },
    onSuccess: (res) => {
      setAppliedCoupon(res);
      setCouponInput(res.code);
      setCouponErr('');
    },
    onError: (err: any) => {
      setAppliedCoupon(null);
      setCouponErr(err?.response?.data?.message || err?.message || 'Invalid coupon code');
    },
  });

  const upgradeMut = useMutation({
    mutationFn: async () => {
      setUpgradeErr('');
      setSuccessMsg('');
      if (!selectedPlan) throw new Error('Please select a plan');
      return (
        await api.post('/companies/active/subscription/upgrade', {
          planCode: selectedPlan.code,
          billingCycle,
          couponCode: appliedCoupon?.code || '',
          paymentMode: isFreeCheckout ? 'COUPON' : paymentMode,
          referenceNo: referenceNo.trim(),
        })
      ).data;
    },
    onSuccess: async (res) => {
      if (activeCompany?._id && res?.data) {
        updateCompanyDetails(activeCompany._id, { subscription: res.data.subscription });
      }
      await refreshSession();
      await qc.invalidateQueries({ queryKey: ['active-subscription'] });
      await qc.invalidateQueries({ queryKey: ['companies'] });
      setSuccessMsg(
        res?.appliedCoupon?.isFree
          ? `Upgraded to ${selectedPlan?.name} (${billingCycle}) for ₹0 Free using coupon ${res.appliedCoupon.code}!`
          : `Successfully upgraded to ${selectedPlan?.name} (${billingCycle})!`,
      );
      setAppliedCoupon(null);
      setCouponInput('');
      setReferenceNo('');
    },
    onError: (err: any) => {
      setUpgradeErr(err?.response?.data?.message || err?.message || 'Failed to upgrade plan');
    },
  });

  if (isLoading && !data) return <div className="p-6 text-sm text-slate-500">Loading subscription plans...</div>;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Subscription & Upgrade Plan"
        subtitle="Choose a subscription plan, apply a coupon code (e.g. ₹0 Free promo), and upgrade your business account"
      />
      <PageTabs
        tabs={[
          { label: 'Company Profile', to: '/settings/company' },
          { label: 'Upgrade Plan', to: '/settings/subscription' },
          { label: 'Invoice & Inventory', to: '/settings/invoice' },
          { label: 'GST Rules', to: '/settings/gst' },
          { label: 'Print Layout', to: '/settings/print' },
          { label: 'WhatsApp', to: '/settings/notifications' },
          { label: 'Recent Activities', to: '/settings/activities' },
        ]}
      />

      {/* Current Subscription Summary Banner */}
      <Card className="p-4 sm:p-5 bg-gradient-to-r from-[#0f2942] to-[#163d61] text-white border-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Crown className="w-4 h-4 text-amber-300" />
              <span className="text-xs uppercase tracking-wider text-sky-200 font-semibold">Current Plan</span>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-semibold">
                {data?.usage?.isExpired ? 'EXPIRED' : companySub?.status || 'TRIAL'}
              </span>
            </div>
            <div className="text-lg font-bold">
              {companySub?.planName || '14-Day Free Trial'}{' '}
              <span className="text-xs font-normal text-sky-200">
                ({companySub?.billingCycle || 'TRIAL'} · {companySub?.priceInr === 0 ? '₹0 / Free' : formatINR(companySub?.priceInr || 0)})
              </span>
            </div>
          </div>
          <div className="text-xs text-sky-100 sm:text-right">
            <div>Company: <strong>{activeCompany?.name}</strong></div>
            <div>
              Valid Until: <strong>{companySub?.expiresAt ? formatDateIN(companySub.expiresAt) : 'Active'}</strong>
            </div>
          </div>
        </div>
      </Card>

      {/* Live Plan Usage & Quotas */}
      {data?.usage && (() => {
        const u = data.usage;
        const billPct = u.maxInvoicesPerMonth > 0 ? Math.min(100, Math.round((u.billsUsedThisMonth / u.maxInvoicesPerMonth) * 100)) : 0;
        const userPct = u.maxUsers > 0 ? Math.min(100, Math.round((u.usersUsed / u.maxUsers) * 100)) : 0;
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Card className={`p-4 space-y-2 ${u.isBillLimitReached ? 'border-red-300 bg-red-50/40' : ''}`}>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800 uppercase tracking-wider">Monthly Bills Quota</span>
                <Badge tone={u.isBillLimitReached ? 'red' : u.maxInvoicesPerMonth === 0 ? 'green' : 'blue'}>
                  {u.billsUsedThisMonth} / {u.maxInvoicesPerMonth > 0 ? u.maxInvoicesPerMonth : 'Unlimited'}
                </Badge>
              </div>
              {u.maxInvoicesPerMonth > 0 ? (
                <>
                  <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        u.isBillLimitReached ? 'bg-red-600' : billPct >= 80 ? 'bg-amber-500' : 'bg-[#0284c7]'
                      }`}
                      style={{ width: `${billPct}%` }}
                    />
                  </div>
                  <p className={`text-[11px] ${u.isBillLimitReached ? 'text-red-700 font-semibold' : 'text-slate-500'}`}>
                    {u.isBillLimitReached
                      ? `Monthly limit of ${u.maxInvoicesPerMonth} bills reached on ${u.planName}. Upgrade to Business Growth for Unlimited bills.`
                      : `${u.billsRemaining} bills remaining this month on ${u.planName}.`}
                  </p>
                </>
              ) : (
                <p className="text-[11px] text-emerald-700 font-medium">Unlimited monthly bills active on {u.planName}.</p>
              )}
            </Card>

            <Card className={`p-4 space-y-2 ${u.isUserLimitReached ? 'border-amber-300 bg-amber-50/40' : ''}`}>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800 uppercase tracking-wider">Active Staff Users</span>
                <Badge tone={u.isUserLimitReached ? 'amber' : 'blue'}>
                  {u.usersUsed} / {u.maxUsers > 0 ? u.maxUsers : 'Unlimited'}
                </Badge>
              </div>
              {u.maxUsers > 0 && (
                <>
                  <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        u.isUserLimitReached ? 'bg-amber-500' : 'bg-emerald-600'
                      }`}
                      style={{ width: `${userPct}%` }}
                    />
                  </div>
                  <p className={`text-[11px] ${u.isUserLimitReached ? 'text-amber-800 font-semibold' : 'text-slate-500'}`}>
                    {u.isUserLimitReached
                      ? `User limit reached (${u.usersUsed}/${u.maxUsers} on ${u.planName}). Upgrade plan to add more staff logins.`
                      : `${u.usersRemaining} staff user slots remaining on ${u.planName}.`}
                  </p>
                </>
              )}
            </Card>
          </div>
        );
      })()}

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-800 font-medium flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
          {successMsg}
        </div>
      )}
      {upgradeErr && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{upgradeErr}</div>
      )}

      {/* Billing Cycle Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-bold text-slate-900">Choose Your Plan</div>
        <div className="inline-flex rounded-xl border border-slate-300 bg-white p-1 text-xs shadow-2xs">
          <button
            type="button"
            onClick={() => selectedPlan && handleSelectPlanOrCycle(selectedPlan.code, 'MONTHLY')}
            className={`px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer transition ${
              billingCycle === 'MONTHLY' ? 'bg-[#0f2942] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => selectedPlan && handleSelectPlanOrCycle(selectedPlan.code, 'YEARLY')}
            className={`px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer transition ${
              billingCycle === 'YEARLY' ? 'bg-[#0f2942] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Yearly (Save More)
          </button>
        </div>
      </div>

      {/* Choose Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {paidPlans.map((plan) => {
          const isSelected = selectedPlan?.code === plan.code;
          const isCurrent = companySub?.planCode === plan.code && companySub?.status === 'ACTIVE';
          const price = billingCycle === 'YEARLY' ? plan.yearlyPriceInr : plan.monthlyPriceInr;
          return (
            <div
              key={plan.code}
              onClick={() => handleSelectPlanOrCycle(plan.code, billingCycle)}
              className={`rounded-2xl border-2 p-5 bg-white cursor-pointer transition flex flex-col justify-between ${
                isSelected
                  ? 'border-[#0f2942] ring-2 ring-[#0284c7]/20 shadow-md'
                  : 'border-slate-200 hover:border-sky-300'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-base text-slate-900">{plan.name}</h3>
                    {plan.tagline && <p className="text-xs text-slate-500 mt-0.5">{plan.tagline}</p>}
                  </div>
                  {(plan.badge || isCurrent) && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        isCurrent
                          ? 'bg-emerald-100 text-emerald-800'
                          : plan.isPopular
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isCurrent ? 'CURRENT' : plan.badge}
                    </span>
                  )}
                </div>

                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-extrabold text-[#0f2942]">{formatINR(price)}</span>
                  <span className="text-xs text-slate-500">/{billingCycle === 'YEARLY' ? 'year' : 'month'}</span>
                </div>

                <div className="text-[11px] text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100">
                  Up to <strong>{plan.maxUsers}</strong> users ·{' '}
                  <strong>{plan.maxInvoicesPerMonth === 0 ? 'Unlimited' : plan.maxInvoicesPerMonth}</strong> bills/mo
                </div>

                <ul className="space-y-1.5 text-xs text-slate-700 pt-1">
                  {(plan.features || []).map((f: string, idx: number) => (
                    <li key={idx} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectPlanOrCycle(plan.code, billingCycle);
                }}
                className={`mt-4 w-full py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  isSelected
                    ? 'bg-[#0f2942] text-white'
                    : 'bg-slate-100 hover:bg-sky-50 text-slate-800 border border-slate-200'
                }`}
              >
                {isSelected ? 'Selected Plan' : 'Choose Plan'}
              </button>
            </div>
          );
        })}
      </div>

      {/* Checkout & Coupon Section */}
      {selectedPlan && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <Card className="lg:col-span-7 p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <Tag className="w-4 h-4 text-[#0284c7]" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Apply Promo / Free Coupon</h3>
                <p className="text-[11px] text-slate-500">
                  Enter a coupon code provided by Fourise Admin to unlock free or discounted activation
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Enter coupon code (e.g. FREE100)"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                className="flex-1 px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-[#0f2942]"
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!couponInput.trim() || validateCouponMut.isPending}
                  onClick={() => validateCouponMut.mutate()}
                >
                  {validateCouponMut.isPending ? 'Checking...' : 'Apply Coupon'}
                </Button>
                {appliedCoupon && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setAppliedCoupon(null);
                      setCouponInput('');
                      setCouponErr('');
                    }}
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>

            {couponErr && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{couponErr}</div>
            )}
            {appliedCoupon && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 space-y-0.5">
                <div className="font-bold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  Coupon {appliedCoupon.code} applied!{' '}
                  {appliedCoupon.isFree ? '100% Free — ₹0 Payable!' : `Saved ${formatINR(appliedCoupon.discountAmount)}`}
                </div>
                {appliedCoupon.description && <div className="text-emerald-700">{appliedCoupon.description}</div>}
              </div>
            )}

            {!isFreeCheckout && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <SelectField
                  label="Payment Mode"
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as 'UPI' | 'CARD' | 'BANK' | 'CASH')}
                >
                  <option value="UPI">UPI</option>
                  <option value="CARD">Card</option>
                  <option value="BANK">Bank Transfer / NEFT</option>
                  <option value="CASH">Cash</option>
                </SelectField>
                <InputField
                  label="Transaction / Reference No (Optional)"
                  placeholder="UTR / Txn ID"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                />
              </div>
            )}
          </Card>

          <Card className="lg:col-span-5 p-5 space-y-3 border-2 border-[#0f2942]/15">
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">Order Summary</h3>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Selected Plan:</span>
                <strong className="text-slate-900">{selectedPlan.name}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Billing Cycle:</span>
                <span className="font-medium">{billingCycle}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Plan Price:</span>
                <span className="font-medium">{formatINR(basePriceInr)}</span>
              </div>
              {appliedCoupon && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Coupon ({appliedCoupon.code}):</span>
                  <span>- {formatINR(discountAmount)}</span>
                </div>
              )}
            </div>
            <div
              className={`px-3.5 py-2.5 rounded-xl flex items-center justify-between text-sm font-bold ${
                isFreeCheckout ? 'bg-emerald-600 text-white' : 'bg-[#0f2942] text-white'
              }`}
            >
              <span>Total Payable</span>
              <span>{isFreeCheckout ? '₹0 (FREE)' : formatINR(finalPriceInr)}</span>
            </div>
            <Button
              type="button"
              className="w-full justify-center"
              disabled={upgradeMut.isPending}
              onClick={() => upgradeMut.mutate()}
            >
              {upgradeMut.isPending
                ? 'Activating Plan...'
                : isFreeCheckout
                  ? 'Activate Plan Free (₹0)'
                  : 'Upgrade & Activate Plan'}
            </Button>
          </Card>
        </div>
      )}
    </div>
  );
};
