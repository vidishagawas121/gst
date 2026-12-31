import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Download, Edit, MessageCircle, Plus, Search, Trash2, Upload } from 'lucide-react';
import { api, apiUrl } from '../lib/api';
import { calculateAreaMetrics, convertLineItemOnSizeUnitChange, convertLineItemOnUnitChange, formatINR, isSqFtUnit, resizeImageFileToDataUrl, resolveSizeUnit } from '../lib/format';
import { Badge, Button, Card, InputField, Modal, PageHeader, PageTabs, SelectField } from '../components/UI';
import { PaymentReminderModal, PaymentReminderTarget } from '../components/PaymentReminderModal';
import { useAuth } from '../context/AuthContext';
import { INDUSTRY_PROFILES } from '../lib/industryProfiles';

// ================= COMPANY MASTER =================
export const CompanyMasterPage: React.FC = () => {
  const qc = useQueryClient();
  const { refreshSession } = useAuth();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [compErr, setCompErr] = useState('');
  const [reminderTarget, setReminderTarget] = useState<PaymentReminderTarget | null>(null);
  const [form, setForm] = useState<any>({
    name: '',
    businessType: 'PLYWOOD_TIMBER',
    addressLine1: '',
    addressLine2: '',
    state: 'Maharashtra',
    stateCode: '27',
    gstin: '',
    bankDetails: '',
    phone: '',
    email: '',
    signatoryLabel: '',
    upiId: '',
    upiName: '',
    invoicePrefix: 'INV',
  });

  const { data: companies = [] } = useQuery({
    queryKey: ['companies'],
    queryFn: async () => (await api.get('/companies')).data.data,
  });

  const saveMut = useMutation({
    mutationFn: async () => {
      setCompErr('');
      if (editing) return api.put(`/companies/${editing._id}`, form);
      return api.post('/companies', form);
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['companies'] });
      await refreshSession();
      setOpen(false);
    },
    onError: (err: any) => setCompErr(err?.response?.data?.message || 'Failed to save company'),
  });

  const handleLogoUpload = async (companyId: string, file: File) => {
    const pngDataUrl = await resizeImageFileToDataUrl(file, 260);
    await api.put(`/companies/${companyId}`, { logoUrl: pngDataUrl });
    await qc.invalidateQueries({ queryKey: ['companies'] });
    await refreshSession();
  };

  return (
    <div>
      <PageHeader
        title="Company Master"
        subtitle="Manage multi-company GST profiles, bank details, and logos"
        actions={
          <Button
            className="w-full sm:w-auto justify-center"
            onClick={() => {
              setEditing(null);
              setForm({
                name: '',
                businessType: 'PLYWOOD_TIMBER',
                addressLine1: '',
                addressLine2: '',
                state: 'Maharashtra',
                stateCode: '27',
                gstin: '',
                bankDetails: '',
                phone: '',
                email: '',
                signatoryLabel: '',
                upiId: '',
                upiName: '',
                invoicePrefix: 'INV',
              });
              setOpen(true);
            }}
          >
            <Plus className="w-4 h-4" /> Add Company
          </Button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {companies.map((c: any) => (
          <Card key={c._id} className="p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-slate-900">{c.name}</h3>
                  <Badge tone="blue">
                    {INDUSTRY_PROFILES[c.businessType as keyof typeof INDUSTRY_PROFILES]?.shortLabel || 'Plywood & Timber'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500">
                  {[c.addressLine1, c.addressLine2].filter(Boolean).join(', ')}
                </p>
                <p className="text-xs text-slate-700 mt-1">
                  GSTIN: <strong>{c.gstin || 'N/A'}</strong> · State: {c.state} ({c.stateCode})
                </p>
                {c.upiId && (
                  <p className="text-xs text-emerald-700 mt-0.5">
                    UPI QR ID: <strong>{c.upiId}</strong>
                  </p>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditing(c);
                  setForm(c);
                  setOpen(true);
                }}
              >
                <Edit className="w-3.5 h-3.5" /> Edit
              </Button>
            </div>
            {c.bankDetails && <p className="text-xs text-slate-500 bg-slate-50 p-2 rounded">{c.bankDetails}</p>}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
              <label className="inline-flex items-center gap-1.5 text-[#0f2942] font-medium cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Upload Logo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleLogoUpload(c._id, e.target.files[0])}
                />
              </label>
              {c.logoUrl && <img src={c.logoUrl} alt="logo" className="h-8 object-contain" />}
            </div>
          </Card>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit Company' : 'New Company'}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <div className="sm:col-span-2">
            <InputField label="Company Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <SelectField
              label="Business Type / Industry Profile (adapts Billing, Inventory & Print automatically)"
              value={form.businessType || 'PLYWOOD_TIMBER'}
              onChange={(e) => setForm({ ...form, businessType: e.target.value })}
            >
              {Object.values(INDUSTRY_PROFILES).map((prof) => (
                <option key={prof.id} value={prof.id}>
                  {prof.label}
                </option>
              ))}
            </SelectField>
            <p className="text-[11px] text-slate-500 mt-1">
              {INDUSTRY_PROFILES[(form.businessType || 'PLYWOOD_TIMBER') as keyof typeof INDUSTRY_PROFILES]?.description}
            </p>
          </div>
          <InputField label="Address Line 1" value={form.addressLine1} onChange={(e) => setForm({ ...form, addressLine1: e.target.value })} />
          <InputField label="Address Line 2" value={form.addressLine2} onChange={(e) => setForm({ ...form, addressLine2: e.target.value })} />
          <InputField label="GSTIN" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} />
          <InputField label="Invoice Prefix" value={form.invoicePrefix} onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })} />
          <InputField label="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
          <InputField label="State Code" value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })} />
          <InputField label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <InputField label="Signatory Label" value={form.signatoryLabel} onChange={(e) => setForm({ ...form, signatoryLabel: e.target.value })} />
          <InputField
            label="UPI ID (for Invoice QR Code)"
            placeholder="e.g. yourshop@okaxis"
            value={form.upiId || ''}
            onChange={(e) => setForm({ ...form, upiId: e.target.value })}
          />
          <InputField
            label="UPI Payee Name (Optional)"
            placeholder="e.g. Merchant / Business Name"
            value={form.upiName || ''}
            onChange={(e) => setForm({ ...form, upiName: e.target.value })}
          />
          <div className="sm:col-span-2">
            <InputField label="Bank Details" value={form.bankDetails} onChange={(e) => setForm({ ...form, bankDetails: e.target.value })} />
          </div>
          {compErr && (
            <div className="sm:col-span-2 p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex flex-wrap items-center justify-between gap-2">
              <span>{compErr}</span>
              <Link to="/settings/subscription" onClick={() => setOpen(false)} className="font-semibold text-[#0284c7] hover:underline">
                Upgrade Plan →
              </Link>
            </div>
          )}
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Saving...' : 'Save Company'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ================= CUSTOMER & SUPPLIER MASTER =================
export const PartyMasterPage: React.FC<{ mode: 'customers' | 'suppliers' }> = ({ mode }) => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const isCust = mode === 'customers';
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [compErr, setCompErr] = useState('');
  const [reminderTarget, setReminderTarget] = useState<PaymentReminderTarget | null>(null);
  const [form, setForm] = useState<any>({
    code: '',
    name: '',
    addressLine1: '',
    addressLine2: '',
    phone: '',
    whatsappNo: '',
    gstin: '',
    state: 'Maharashtra',
    stateCode: '27',
    partyGroup: isCust ? 'General' : 'Supplier',
    openingDebit: 0,
    openingCredit: 0,
    creditPeriodDays: 0,
    creditLimit: 0,
  });

  const { data, isLoading } = useQuery({
    queryKey: [mode, search],
    queryFn: async () => (await api.get(`/${mode}?search=${encodeURIComponent(search)}&limit=100`)).data,
  });

  const saveMut = useMutation({
    mutationFn: async () => {
      if (editing) return api.put(`/${mode}/${editing._id}`, form);
      return api.post(`/${mode}`, form);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [mode] });
      setOpen(false);
    },
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/${mode}/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: [mode] }),
  });

  const handleExport = () => {
    const token = localStorage.getItem('erp_token');
    const comp = localStorage.getItem('erp_company_id');
    window.open(apiUrl(`/${mode}/export?token=${token}&x-company-id=${comp}`), '_blank');
  };

  return (
    <div>
      <PageHeader
        title={isCust ? 'Customer Master' : 'Supplier Master'}
        subtitle={`Manage ${isCust ? 'customer' : 'supplier'} profiles, GSTINs, credit limits, and outstanding balances`}
        actions={
          <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto">
            <Button variant="outline" className="w-full sm:w-auto justify-center" onClick={handleExport}>
              <Download className="w-4 h-4" /> Export Excel
            </Button>
            <Button
              className="w-full sm:w-auto justify-center"
              onClick={() => {
                setEditing(null);
                setForm({
                  code: `${isCust ? 'C' : 'S'}-${Date.now().toString().slice(-5)}`,
                  name: '',
                  addressLine1: '',
                  addressLine2: '',
                  phone: '',
                  whatsappNo: '',
                  gstin: '',
                  state: 'Maharashtra',
                  stateCode: '27',
                  partyGroup: isCust ? 'General' : 'Supplier',
                  openingDebit: 0,
                  openingCredit: 0,
                  creditPeriodDays: 0,
                  creditLimit: 0,
                });
                setOpen(true);
              }}
            >
              <Plus className="w-4 h-4" /> Add {isCust ? 'Customer' : 'Supplier'}
            </Button>
          </div>
        }
      />

      <Card className="p-3 sm:p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mb-4">
          <div className="relative w-full sm:flex-1 sm:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${mode} by name, code, GSTIN, phone...`}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <span className="text-xs text-slate-500">Total: {data?.total || 0}</span>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden space-y-2.5">
          {isLoading && <div className="py-6 text-center text-xs text-slate-400">Loading...</div>}
          {!isLoading && (data?.data || []).length === 0 && (
            <div className="py-6 text-center text-xs text-slate-400">No {mode} found</div>
          )}
          {(data?.data || []).map((row: any) => {
            const bal = isCust ? row.outstandingBalance : row.outstandingPayable;
            return (
              <div key={row._id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{row.name}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {row.code} · {row.state} ({row.stateCode})
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-[#0f2942]">{formatINR(bal)}</div>
                    <Badge tone={row.isActive ? 'green' : 'slate'}>{row.isActive ? 'Active' : 'Inactive'}</Badge>
                  </div>
                </div>
                {(row.phone || row.gstin) && (
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-600 pt-1.5 border-t border-slate-200/80">
                    {row.phone && (
                      <div>
                        <span className="text-slate-400">Phone:</span> {row.phone}
                      </div>
                    )}
                    {row.gstin && (
                      <div className="font-mono break-all">
                        <span className="text-slate-400 font-sans">GSTIN:</span> {row.gstin}
                      </div>
                    )}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                  <div>
                    {isCust && (Number(row.outstandingBalance) || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setReminderTarget({
                            customerId: row._id,
                            customerName: row.name,
                            phone: row.whatsappNo || row.phone || '',
                            amount: row.outstandingBalance,
                          })
                        }
                        className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-xs font-semibold cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Remind
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8"
                      onClick={() => navigate(`/accounts/${isCust ? 'customer-ledger' : 'supplier-ledger'}?id=${row._id}`)}
                    >
                      Ledger
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8"
                      onClick={() => {
                        setEditing(row);
                        setForm(row);
                        setOpen(true);
                      }}
                    >
                      Edit
                    </Button>
                    {isCust && row.isActive && (
                      <button
                        type="button"
                        onClick={() => deleteMut.mutate(row._id)}
                        aria-label="Delete customer"
                        className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase border-y border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Code</th>
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3">GSTIN</th>
                <th className="py-2.5 px-3">Phone</th>
                <th className="py-2.5 px-3">State</th>
                <th className="py-2.5 px-3 text-right">Outstanding</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading && (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-400">
                    Loading...
                  </td>
                </tr>
              )}
              {(data?.data || []).map((row: any) => (
                <tr key={row._id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-mono text-slate-600">{row.code}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">{row.name}</td>
                  <td className="py-2.5 px-3 font-mono">{row.gstin || '-'}</td>
                  <td className="py-2.5 px-3">{row.phone || '-'}</td>
                  <td className="py-2.5 px-3">
                    {row.state} ({row.stateCode})
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold">
                    {formatINR(isCust ? row.outstandingBalance : row.outstandingPayable)}
                  </td>
                  <td className="py-2.5 px-3">
                    <Badge tone={row.isActive ? 'green' : 'slate'}>{row.isActive ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  <td className="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                    {isCust && (Number(row.outstandingBalance) || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setReminderTarget({
                            customerId: row._id,
                            customerName: row.name,
                            phone: row.whatsappNo || row.phone || '',
                            amount: row.outstandingBalance,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-[11px] font-semibold cursor-pointer mr-1"
                      >
                        <MessageCircle className="w-3 h-3" /> Remind
                      </button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => navigate(`/accounts/${isCust ? 'customer-ledger' : 'supplier-ledger'}?id=${row._id}`)}
                    >
                      Ledger
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditing(row);
                        setForm(row);
                        setOpen(true);
                      }}
                    >
                      Edit
                    </Button>
                    {isCust && row.isActive && (
                      <Button size="sm" variant="ghost" onClick={() => deleteMut.mutate(row._id)}>
                        <Trash2 className="w-3.5 h-3.5 text-red-500" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? `Edit ${isCust ? 'Customer' : 'Supplier'}` : `Add ${isCust ? 'Customer' : 'Supplier'}`}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <InputField label="Code" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
          <InputField label="Party Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <InputField label="Address Line 1" value={form.addressLine1} onChange={(e) => setForm({ ...form, addressLine1: e.target.value })} />
          <InputField label="Address Line 2" value={form.addressLine2} onChange={(e) => setForm({ ...form, addressLine2: e.target.value })} />
          <InputField label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <InputField label="WhatsApp No" value={form.whatsappNo} onChange={(e) => setForm({ ...form, whatsappNo: e.target.value })} />
          <InputField label="GSTIN" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} />
          <InputField label="Party Group" value={form.partyGroup} onChange={(e) => setForm({ ...form, partyGroup: e.target.value })} />
          <InputField label="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
          <InputField label="State Code" value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })} />
          <InputField label="Opening Debit" type="number" step="0.01" value={form.openingDebit} onChange={(e) => setForm({ ...form, openingDebit: e.target.value })} />
          <InputField label="Opening Credit" type="number" step="0.01" value={form.openingCredit} onChange={(e) => setForm({ ...form, openingCredit: e.target.value })} />
          <InputField label="Credit Period (Days)" type="number" value={form.creditPeriodDays} onChange={(e) => setForm({ ...form, creditPeriodDays: e.target.value })} />
          <InputField label="Credit Limit (INR)" type="number" value={form.creditLimit} onChange={(e) => setForm({ ...form, creditLimit: e.target.value })} />
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </form>
      </Modal>
      <PaymentReminderModal target={reminderTarget} onClose={() => setReminderTarget(null)} />
    </div>
  );
};

// ================= PRODUCT MASTER =================
export const ProductMasterPage: React.FC = () => {
  const qc = useQueryClient();
  const { industryProfile } = useAuth();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [compErr, setCompErr] = useState('');
  const [reminderTarget, setReminderTarget] = useState<PaymentReminderTarget | null>(null);
  const [serialText, setSerialText] = useState('');
  const [form, setForm] = useState<any>({
    productCode: '',
    barcode: '',
    name: '',
    brand: '',
    productType: '',
    description: '',
    hsnCode: industryProfile.id === 'SERVICES' ? '998314' : '44123190',
    isService: !industryProfile.trackInventory,
    unit: industryProfile.defaultUnit,
    purchaseRate: 0,
    salesRate: 0,
    mrp: 0,
    discountPercent: 0,
    gstPercent: 18,
    sizeA: industryProfile.enableDimensions ? 2.44 : 0,
    sizeB: industryProfile.enableDimensions ? 1.22 : 0,
    sizeC: 0,
    sizeUnit: resolveSizeUnit(undefined, industryProfile.defaultUnit),
    mm: industryProfile.enableDimensions ? 18 : 0,
    batchNo: '',
    mfgDate: '',
    expiryDate: '',
    warrantyMonths: 12,
    openingQty: 0,
    minStockLevel: 5,
  });

  const { data } = useQuery({
    queryKey: ['products', search, page],
    queryFn: async () => (await api.get(`/products?search=${encodeURIComponent(search)}&page=${page}&limit=50`)).data,
  });

  const { data: brands = [] } = useQuery({
    queryKey: ['brands'],
    queryFn: async () => (await api.get('/brands')).data.data,
  });

  const saveMut = useMutation({
    mutationFn: async () => {
      const payload = {
        ...form,
        serialNumbers: serialText
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
      };
      if (editing) return api.put(`/products/${editing._id}`, payload);
      return api.post('/products', payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['products'] });
      setOpen(false);
    },
  });

  const previewArea = calculateAreaMetrics(form.sizeA, form.sizeB, 1, form.sizeUnit, form.unit);

  return (
    <div>
      <PageHeader
        title={industryProfile.trackInventory ? 'Product Master' : 'Service & SAC Master'}
        subtitle={`Active Profile: ${industryProfile.label} — ${industryProfile.description}`}
        actions={
          <Button
            className="w-full sm:w-auto justify-center"
            onClick={() => {
              setEditing(null);
              setSerialText('');
              setForm({
                productCode: `${industryProfile.trackInventory ? 'PRD' : 'SRV'}-${Date.now().toString().slice(-5)}`,
                barcode: '',
                name: '',
                brand: '',
                productType: '',
                description: '',
                hsnCode: industryProfile.id === 'SERVICES' ? '998314' : '44123190',
                isService: !industryProfile.trackInventory,
                unit: industryProfile.defaultUnit,
                purchaseRate: 0,
                salesRate: 0,
                mrp: 0,
                discountPercent: 0,
                gstPercent: 18,
                sizeA: industryProfile.enableDimensions ? 2.44 : 0,
                sizeB: industryProfile.enableDimensions ? 1.22 : 0,
                sizeC: 0,
                sizeUnit: resolveSizeUnit(undefined, industryProfile.defaultUnit),
                mm: industryProfile.enableDimensions ? 18 : 0,
                batchNo: '',
                mfgDate: '',
                expiryDate: '',
                warrantyMonths: 12,
                openingQty: 0,
                minStockLevel: 5,
              });
              setOpen(true);
            }}
          >
            <Plus className="w-4 h-4" /> Add {industryProfile.trackInventory ? 'Product' : 'Service'}
          </Button>
        }
      />

      <Card className="p-3 sm:p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mb-4">
          <div className="relative w-full sm:flex-1 sm:max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by code, name, brand, HSN, or dimensions..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="text-xs text-slate-500">
            Showing page {page} · Total {data?.total || 0} products
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden space-y-2.5">
          {(data?.data || []).length === 0 && (
            <div className="py-6 text-center text-xs text-slate-400">No products found</div>
          )}
          {(data?.data || []).map((p: any) => (
            <div key={p._id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">
                    {p.brand ? `${p.brand} · ` : ''}{p.name}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                    {p.productCode}
                    {p.hsnCode ? ` · HSN ${p.hsnCode}` : ''}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-[#0f2942]">{formatINR(p.salesRate)}</div>
                  <div className="text-[11px] text-slate-500">GST {p.gstPercent}%</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-600 pt-1.5 border-t border-slate-200/80">
                {industryProfile.enableDimensions && (
                  <div>
                    <span className="text-slate-400">Size:</span>{' '}
                    {p.sizeA > 0 && p.sizeB > 0 ? `${p.sizeA} × ${p.sizeB}` : p.dimensionsText || '-'} ({p.unit})
                  </div>
                )}
                <div>
                  <span className="text-slate-400">Pur. Rate:</span> {formatINR(p.purchaseRate)}
                </div>
                {industryProfile.enableBatchExpiry && (
                  <div>
                    <span className="text-slate-400">Batch:</span> {p.batchNo || '-'}
                  </div>
                )}
                {industryProfile.trackInventory && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400">Stock:</span>
                    <Badge tone={p.currentStock <= p.minStockLevel ? 'amber' : 'green'}>{p.currentStock}</Badge>
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-1.5 border-t border-slate-200/80">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditing(p);
                    setSerialText((p.serialNumbers || []).join(', '));
                    setForm({
                      ...p,
                      sizeUnit: resolveSizeUnit(p.sizeUnit, p.unit),
                      mfgDate: p.mfgDate ? String(p.mfgDate).slice(0, 10) : '',
                      expiryDate: p.expiryDate ? String(p.expiryDate).slice(0, 10) : '',
                    });
                    setOpen(true);
                  }}
                >
                  Edit
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase border-y border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Code</th>
                {industryProfile.enableBarcode && <th className="py-2.5 px-3">Barcode</th>}
                <th className="py-2.5 px-3">{industryProfile.trackInventory ? 'Product Name' : 'Service Name'}</th>
                <th className="py-2.5 px-3">Brand</th>
                {industryProfile.enableDimensions && <th className="py-2.5 px-3">Dimensions</th>}
                {industryProfile.enableBatchExpiry && <th className="py-2.5 px-3">Batch / Expiry</th>}
                {industryProfile.enableSerialImei && <th className="py-2.5 px-3">Serials / Warranty</th>}
                <th className="py-2.5 px-3">{industryProfile.taxCodeLabel}</th>
                {industryProfile.enableMrp && <th className="py-2.5 px-3 text-right">MRP</th>}
                <th className="py-2.5 px-3 text-right">Pur. Rate</th>
                <th className="py-2.5 px-3 text-right">Sale Rate</th>
                <th className="py-2.5 px-3 text-right">GST%</th>
                {industryProfile.trackInventory && <th className="py-2.5 px-3 text-right">Stock</th>}
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.data || []).map((p: any) => (
                <tr key={p._id} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-mono text-slate-600">{p.productCode}</td>
                  {industryProfile.enableBarcode && <td className="py-2 px-3 font-mono text-slate-500">{p.barcode || '-'}</td>}
                  <td className="py-2 px-3 font-medium text-slate-900">{p.name}</td>
                  <td className="py-2 px-3">{p.brand || '-'}</td>
                  {industryProfile.enableDimensions && (
                    <td className="py-2 px-3 text-slate-600">
                      {p.sizeA > 0 && p.sizeB > 0 ? `${p.sizeA} × ${p.sizeB}` : p.dimensionsText || '-'} ({p.unit})
                    </td>
                  )}
                  {industryProfile.enableBatchExpiry && (
                    <td className="py-2 px-3 text-slate-600">
                      {p.batchNo || '-'} {p.expiryDate ? `· Exp ${new Date(p.expiryDate).toLocaleDateString('en-IN')}` : ''}
                    </td>
                  )}
                  {industryProfile.enableSerialImei && (
                    <td className="py-2 px-3 text-slate-600">
                      {(p.serialNumbers || []).length} units · {p.warrantyMonths || 0}m
                    </td>
                  )}
                  <td className="py-2 px-3 font-mono">{p.hsnCode || '-'}</td>
                  {industryProfile.enableMrp && <td className="py-2 px-3 text-right">{formatINR(p.mrp)}</td>}
                  <td className="py-2 px-3 text-right">{formatINR(p.purchaseRate)}</td>
                  <td className="py-2 px-3 text-right font-medium">{formatINR(p.salesRate)}</td>
                  <td className="py-2 px-3 text-right">{p.gstPercent}%</td>
                  {industryProfile.trackInventory && (
                    <td className="py-2 px-3 text-right">
                      <Badge tone={p.currentStock <= p.minStockLevel ? 'amber' : 'green'}>{p.currentStock}</Badge>
                    </td>
                  )}
                  <td className="py-2 px-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditing(p);
                        setSerialText((p.serialNumbers || []).join(', '));
                        setForm({
                          ...p,
                          sizeUnit: resolveSizeUnit(p.sizeUnit, p.unit),
                          mfgDate: p.mfgDate ? String(p.mfgDate).slice(0, 10) : '',
                          expiryDate: p.expiryDate ? String(p.expiryDate).slice(0, 10) : '',
                        });
                        setOpen(true);
                      }}
                    >
                      Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {data?.total > 50 && (
          <div className="flex justify-end gap-2 mt-4">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button size="sm" variant="outline" disabled={page * 50 >= data.total} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        )}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit Product' : 'New Product'} maxWidth="max-w-3xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          <InputField label={industryProfile.trackInventory ? 'Product Code' : 'Service Code'} required value={form.productCode} onChange={(e) => setForm({ ...form, productCode: e.target.value })} />
          <div className="sm:col-span-2">
            <InputField label={industryProfile.trackInventory ? 'Product Name / Description' : 'Service Description'} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          {industryProfile.enableBarcode && (
            <InputField label="Barcode / EAN" placeholder="Scan or enter barcode" value={form.barcode || ''} onChange={(e) => setForm({ ...form, barcode: e.target.value })} />
          )}
          <InputField label="Brand" list="brand-list" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
          <datalist id="brand-list">
            {brands.map((b: any) => (
              <option key={b._id} value={b.name} />
            ))}
          </datalist>
          <InputField label="Category / Type" value={form.productType} onChange={(e) => setForm({ ...form, productType: e.target.value })} />
          <InputField label={industryProfile.taxCodeLabel} value={form.hsnCode} onChange={(e) => setForm({ ...form, hsnCode: e.target.value })} />
          <SelectField
            label="Unit"
            value={form.unit}
            onChange={(e) => setForm(convertLineItemOnUnitChange(form, e.target.value))}
          >
            <option value="Sq.Ft.">Sq.Ft.</option>
            <option value="Sq.Mtr.">Sq.Mtr.</option>
            <option value="nos">nos</option>
            <option value="PCS">PCS</option>
            <option value="SHEET">SHEET</option>
            <option value="CFT">CFT</option>
            <option value="BOX">BOX</option>
            <option value="HRS">HRS</option>
          </SelectField>
          <InputField label={isSqFtUnit(form.unit) ? 'Purchase Rate (Feet)' : 'Purchase Rate'} type="number" step="0.01" value={form.purchaseRate} onChange={(e) => setForm({ ...form, purchaseRate: e.target.value })} />
          <InputField label={isSqFtUnit(form.unit) ? 'Sales Rate (Feet)' : 'Sales Rate'} type="number" step="0.01" value={form.salesRate} onChange={(e) => setForm({ ...form, salesRate: e.target.value })} />
          {industryProfile.enableMrp && (
            <InputField label="MRP (₹)" type="number" step="0.01" value={form.mrp} onChange={(e) => setForm({ ...form, mrp: e.target.value })} />
          )}
          <SelectField label="GST %" value={form.gstPercent} onChange={(e) => setForm({ ...form, gstPercent: Number(e.target.value) })}>
            <option value={0}>0%</option>
            <option value={5}>5%</option>
            <option value={12}>12%</option>
            <option value={18}>18%</option>
            <option value={28}>28%</option>
          </SelectField>
          {industryProfile.enableDimensions && (
            <>
              <SelectField
                label="Size Unit"
                value={form.sizeUnit || 'm'}
                onChange={(e) => setForm(convertLineItemOnSizeUnitChange(form, e.target.value as 'ft' | 'm'))}
              >
                <option value="ft">Feet (ft)</option>
                <option value="m">Meters (m)</option>
              </SelectField>
              <InputField
                label={`Size A (Length ${form.sizeUnit === 'm' ? 'm' : 'ft'})`}
                type="number"
                step="0.01"
                value={form.sizeA}
                onChange={(e) => setForm({ ...form, sizeA: e.target.value })}
              />
              <InputField
                label={`Size B (Width ${form.sizeUnit === 'm' ? 'm' : 'ft'})`}
                type="number"
                step="0.01"
                value={form.sizeB}
                onChange={(e) => setForm({ ...form, sizeB: e.target.value })}
              />
              <InputField label="Size C / Thickness (mm)" type="number" step="0.01" value={form.mm} onChange={(e) => setForm({ ...form, mm: e.target.value })} />
            </>
          )}
          {industryProfile.enableBatchExpiry && (
            <>
              <InputField label="Batch Number" value={form.batchNo || ''} onChange={(e) => setForm({ ...form, batchNo: e.target.value })} />
              <InputField label="Mfg Date" type="date" value={form.mfgDate || ''} onChange={(e) => setForm({ ...form, mfgDate: e.target.value })} />
              <InputField label="Expiry Date" type="date" value={form.expiryDate || ''} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} />
            </>
          )}
          {industryProfile.enableSerialImei && (
            <>
              <InputField label="Warranty (Months)" type="number" value={form.warrantyMonths || 0} onChange={(e) => setForm({ ...form, warrantyMonths: e.target.value })} />
              <div className="sm:col-span-2">
                <InputField
                  label="Available Serial / IMEI Numbers (comma separated)"
                  placeholder="IMEI001, IMEI002"
                  value={serialText}
                  onChange={(e) => setSerialText(e.target.value)}
                />
              </div>
            </>
          )}
          {industryProfile.trackInventory && (
            <>
              <InputField label="Opening Qty" type="number" step="0.01" value={form.openingQty} onChange={(e) => setForm({ ...form, openingQty: e.target.value })} />
              <InputField label="Min Stock Level" type="number" value={form.minStockLevel} onChange={(e) => setForm({ ...form, minStockLevel: e.target.value })} />
            </>
          )}
          <div className="sm:col-span-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input type="checkbox" checked={Boolean(form.isService)} onChange={(e) => setForm({ ...form, isService: e.target.checked })} />
              Service Item (do not deduct stock on billing)
            </label>
          </div>
          {industryProfile.enableDimensions && (
            <div className="sm:col-span-3 p-2.5 bg-sky-50 border border-sky-200 rounded-lg text-xs text-sky-900">
              {previewArea.sizeUnit === 'ft' ? (
                <>
                  Area per sheet ({Number(form.sizeA || 0)} × {Number(form.sizeB || 0)} ft):{' '}
                  <strong>{previewArea.sqFt.toFixed(2)} Sq.Ft.</strong> ÷ 10.7639 ={' '}
                  <strong>{previewArea.sqMtr.toFixed(3)} Sq.Mtr.</strong>
                </>
              ) : (
                <>
                  Area per sheet ({Number(form.sizeA || 0)} × {Number(form.sizeB || 0)} m):{' '}
                  <strong>{previewArea.sqMtr.toFixed(3)} Sq.Mtr.</strong> ({previewArea.sqFt.toFixed(2)} Sq.Ft.)
                </>
              )}
            </div>
          )}
          <div className="sm:col-span-3 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMut.isPending}>
              Save Product
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ================= BRANDS, TYPES, SIZES, UNITS =================
export const CatalogSubMasterPage: React.FC<{ kind: 'brands' | 'types' | 'sizes' | 'units' }> = ({ kind }) => {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [sizeA, setSizeA] = useState('2.44');
  const [sizeB, setSizeB] = useState('1.22');
  const [mm, setMm] = useState('18');
  const [defaultUnit, setDefaultUnit] = useState('Sq.Mtr.');

  const endpoint = kind === 'brands' ? '/brands' : kind === 'types' ? '/product-types' : '/sizes';
  const { data: items = [] } = useQuery({
    queryKey: [endpoint],
    queryFn: async () => (await api.get(endpoint)).data.data,
  });

  const createMut = useMutation({
    mutationFn: async () => {
      if (kind === 'brands') return api.post('/brands', { name });
      if (kind === 'types') return api.post('/product-types', { name, defaultUnit });
      return api.post('/sizes', { label: name || `${sizeA}x${sizeB} (${mm}mm)`, sizeA: Number(sizeA), sizeB: Number(sizeB), mm: Number(mm) });
    },
    onSuccess: () => {
      setName('');
      qc.invalidateQueries({ queryKey: [endpoint] });
    },
  });

  const delMut = useMutation({
    mutationFn: async (id: string) => api.delete(`${endpoint}/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: [endpoint] }),
  });

  if (kind === 'units') {
    const units = [
      { code: 'Sq.Mtr.', name: 'Square Meter (Plywood / Laminate)', formula: 'SIZEA × SIZEB × Qty' },
      { code: 'nos', name: 'Numbers / Pieces (Hardware / Pipes)', formula: 'Qty × Rate' },
      { code: 'SHEET', name: 'Sheet Count', formula: 'Qty × Rate' },
      { code: 'CFT', name: 'Cubic Feet (Timber)', formula: 'L × W × T × Qty' },
      { code: 'BOX', name: 'Boxes / Cartons', formula: 'Qty × Rate' },
    ];
    return (
      <div>
        <PageHeader title="Units & Measurements" subtitle="Configured measurement formulas and billing units" />
        <PageTabs
          tabs={[
            { label: 'Brands', to: '/masters/brands' },
            { label: 'Product Types', to: '/masters/types' },
            { label: 'Sizes', to: '/masters/sizes' },
            { label: 'Units', to: '/masters/units' },
          ]}
        />
        <Card className="p-4 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
              <tr>
                <th className="py-2.5 px-3">Unit Code</th>
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3">Billing Formula</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {units.map((u) => (
                <tr key={u.code}>
                  <td className="py-2.5 px-3 font-mono font-semibold">{u.code}</td>
                  <td className="py-2.5 px-3">{u.name}</td>
                  <td className="py-2.5 px-3 text-sky-700 font-mono">{u.formula}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={kind === 'brands' ? 'Brand Master' : kind === 'types' ? 'Product Type Master' : 'Size Master'}
        subtitle="Manage reusable catalog attributes"
      />
      <PageTabs
        tabs={[
          { label: 'Brands', to: '/masters/brands' },
          { label: 'Product Types', to: '/masters/types' },
          { label: 'Sizes', to: '/masters/sizes' },
          { label: 'Units', to: '/masters/units' },
        ]}
      />
      <Card className="p-4 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate();
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <div className="w-full sm:w-64">
            <InputField
              label={kind === 'sizes' ? 'Size Label' : 'Name'}
              placeholder={kind === 'sizes' ? 'e.g. 8x4 ft (2.44x1.22)' : 'Enter name'}
              required={kind !== 'sizes'}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          {kind === 'types' && (
            <div className="w-full sm:w-40">
              <InputField label="Default Unit" value={defaultUnit} onChange={(e) => setDefaultUnit(e.target.value)} />
            </div>
          )}
          {kind === 'sizes' && (
            <>
              <div className="w-full sm:w-28">
                <InputField label="Size A (m)" type="number" step="0.01" value={sizeA} onChange={(e) => setSizeA(e.target.value)} />
              </div>
              <div className="w-full sm:w-28">
                <InputField label="Size B (m)" type="number" step="0.01" value={sizeB} onChange={(e) => setSizeB(e.target.value)} />
              </div>
              <div className="w-full sm:w-28">
                <InputField label="Thickness (mm)" type="number" step="0.1" value={mm} onChange={(e) => setMm(e.target.value)} />
              </div>
            </>
          )}
          <Button type="submit">Add</Button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
              <tr>
                <th className="py-2 px-3">Name / Label</th>
                {kind === 'types' && <th className="py-2 px-3">Unit</th>}
                {kind === 'sizes' && <th className="py-2 px-3">Dimensions</th>}
                <th className="py-2 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((it: any) => (
                <tr key={it._id}>
                  <td className="py-2 px-3 font-medium">{it.name || it.label}</td>
                  {kind === 'types' && <td className="py-2 px-3">{it.defaultUnit}</td>}
                  {kind === 'sizes' && (
                    <td className="py-2 px-3">
                      {it.sizeA} × {it.sizeB} ({it.mm}mm)
                    </td>
                  )}
                  <td className="py-2 px-3 text-right">
                    <Button size="sm" variant="ghost" onClick={() => delMut.mutate(it._id)}>
                      <Trash2 className="w-3.5 h-3.5 text-red-500" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
