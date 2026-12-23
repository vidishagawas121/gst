import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, RotateCcw, Shield, Upload } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatDateIN } from '../lib/format';
import { Badge, Button, Card, InputField, PageHeader, PageTabs, SelectField } from '../components/UI';

// ================= DATA IMPORT & EXPORT =================
export const DataImportExportPage: React.FC<{ mode: 'import' | 'export' }> = ({ mode }) => {
  const [entity, setEntity] = useState<'customers' | 'suppliers' | 'products'>('customers');
  const [result, setResult] = useState<string>('');

  const handleUpload = async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const { data } = await api.post(`/utilities/import/${entity}`, fd);
    setResult(`Imported ${data.imported} records into ${entity}. Errors: ${data.errors?.length || 0}`);
  };

  const downloadReport = (type: string, format: 'xlsx' | 'csv') => {
    const token = localStorage.getItem('erp_token');
    const comp = localStorage.getItem('erp_company_id');
    const fy = localStorage.getItem('erp_fy_id');
    window.open(`/api/reports/${type}?format=${format}&token=${token}&x-company-id=${comp}&x-fy-id=${fy}`, '_blank');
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
      </Card>
    </div>
  );
};

// ================= BACKUPS & RESTORE =================
export const BackupsPage: React.FC<{ restoreFocus?: boolean }> = ({ restoreFocus = false }) => {
  const qc = useQueryClient();
  const [notes, setNotes] = useState('');
  const [msg, setMsg] = useState('');

  const { data: backups = [] } = useQuery({
    queryKey: ['backups'],
    queryFn: async () => (await api.get('/utilities/backups')).data.data,
  });

  const createMut = useMutation({
    mutationFn: async () => api.post('/utilities/backups', { notes, type: 'MANUAL' }),
    onSuccess: () => {
      setNotes('');
      setMsg('Full MongoDB backup created.');
      qc.invalidateQueries({ queryKey: ['backups'] });
    },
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
                    onClick={() => window.open(`/api/utilities/backups/${b._id}/download?token=${localStorage.getItem('erp_token')}`, '_blank')}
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
    </div>
  );
};

// ================= RECENT ACTIVITIES & AUDIT LOGS =================
export const AuditLogsPage: React.FC = () => {
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: async () => (await api.get('/utilities/audit-logs?limit=150')).data.data,
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Recent Activities & Audit Logs"
        subtitle="Track logins, billing, edits, cancellations, stock changes, and backups"
      />
      <PageTabs
        tabs={[
          { label: 'Invoice & Inventory', to: '/settings/invoice' },
          { label: 'GST Rules', to: '/settings/gst' },
          { label: 'Print Layout', to: '/settings/print' },
          { label: 'WhatsApp', to: '/settings/notifications' },
          { label: 'Recent Activities', to: '/settings/activities' },
        ]}
      />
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
    </div>
  );
};

// ================= USERS & ROLES MANAGEMENT =================
export const UsersRolesPage: React.FC<{ mode: 'users' | 'roles' }> = ({ mode }) => {
  const qc = useQueryClient();
  const [userForm, setUserForm] = useState({ username: '', fullName: '', password: '', roleId: '' });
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
    mutationFn: async () => api.post('/auth/users', userForm),
    onSuccess: () => {
      setUserForm({ username: '', fullName: '', password: '', roleId: '' });
      qc.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const toggleActiveMut = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => api.put(`/auth/users/${id}`, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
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
      <PageHeader title="User Management" subtitle="Create, assign roles, and activate/deactivate ERP users" />
      <PageTabs
        tabs={[
          { label: 'Users', to: '/settings/users' },
          { label: 'Roles & Permissions', to: '/settings/roles' },
        ]}
      />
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
                    <Button size="sm" variant="outline" onClick={() => toggleActiveMut.mutate({ id: u._id, isActive: !u.isActive })}>
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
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
