import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { FileDown, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatDateIN, formatINR, toInputDate } from '../lib/format';
import { Badge, Button, Card, InputField, Modal, PageHeader, SelectField } from '../components/UI';

export const PurchaseFormPage: React.FC = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [form, setForm] = useState<any>({
    supplierInvoiceNo: '',
    purchaseDate: toInputDate(),
    supplierId: '',
    supplierName: '',
    supplierGstin: '',
    supplierAddress: '',
    state: 'Maharashtra',
    stateCode: '27',
    paymentMode: 'CREDIT',
    transport: '',
    cartage: 0,
    note: '',
  });
  const [items, setItems] = useState<any[]>([
    { productId: '', productName: '', hsnCode: '', unit: 'Sq.Mtr.', sizeA: '', sizeB: '', quantity: '', rate: '', gstPercent: 18 },
  ]);
  const [err, setErr] = useState('');

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers-dropdown'],
    queryFn: async () => (await api.get('/suppliers?limit=500&activeOnly=true&slim=true')).data.data,
    staleTime: 5 * 60_000,
  });
  const { data: products = [] } = useQuery({
    queryKey: ['products-dropdown'],
    queryFn: async () => (await api.get('/products?limit=2000&activeOnly=true&slim=true')).data.data,
    staleTime: 5 * 60_000,
  });

  const saveMut = useMutation({
    mutationFn: async () =>
      api.post('/purchases', {
        ...form,
        items: items
          .filter((it) => it.productName.trim() && Number(it.quantity) > 0)
          .map((it) => ({
            ...it,
            productId: it.productId || undefined,
            sizeA: Number(it.sizeA) || 0,
            sizeB: Number(it.sizeB) || 0,
            quantity: Number(it.quantity) || 0,
            rate: Number(it.rate) || 0,
            gstPercent: Number(it.gstPercent || 0),
          })),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['purchases'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      navigate('/purchases');
    },
    onError: (e: any) => setErr(e.response?.data?.message || 'Failed to save purchase'),
  });

  return (
    <div className="space-y-4">
      <PageHeader title="New Purchase Invoice" subtitle="Record supplier purchase bills, update godown stock inward, and post ITC/ledger" />
      {err && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">{err}</div>}
      <Card className="p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <SelectField
            label="Select Supplier"
            value={form.supplierId}
            onChange={(e) => {
              const s = suppliers.find((x: any) => x._id === e.target.value);
              if (s) {
                setForm({
                  ...form,
                  supplierId: s._id,
                  supplierName: s.name,
                  supplierGstin: s.gstin || '',
                  supplierAddress: [s.addressLine1, s.addressLine2].filter(Boolean).join(', '),
                  state: s.state || 'Maharashtra',
                  stateCode: s.stateCode || '27',
                });
              }
            }}
          >
            <option value="">-- Choose Supplier --</option>
            {suppliers.map((s: any) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </SelectField>
          <InputField label="Supplier Name *" required value={form.supplierName} onChange={(e) => setForm({ ...form, supplierName: e.target.value })} />
          <InputField label="Supplier Bill No" value={form.supplierInvoiceNo} onChange={(e) => setForm({ ...form, supplierInvoiceNo: e.target.value })} />
          <InputField label="Purchase Date" type="date" value={form.purchaseDate} onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })} />
          <InputField label="Supplier GSTIN" value={form.supplierGstin} onChange={(e) => setForm({ ...form, supplierGstin: e.target.value.toUpperCase() })} />
          <InputField label="State Code" value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })} />
          <SelectField label="Payment Mode" value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value })}>
            <option value="CREDIT">CREDIT</option>
            <option value="CASH">CASH</option>
          </SelectField>
          <InputField label="Cartage (₹)" type="number" step="0.01" value={form.cartage} onChange={(e) => setForm({ ...form, cartage: e.target.value })} />
        </div>

        <div className="space-y-2 pt-3 border-t border-slate-200">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-semibold">Purchase Items</h3>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setItems((prev) => [
                  ...prev,
                  { productId: '', productName: '', hsnCode: '', unit: 'Sq.Mtr.', sizeA: '', sizeB: '', quantity: '', rate: '', gstPercent: 18 },
                ])
              }
            >
              + Add Row
            </Button>
          </div>
          {items.map((it, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs p-2.5 sm:p-0 bg-slate-50 sm:bg-transparent rounded-lg sm:rounded-none border sm:border-0 border-slate-200"
            >
              <select
                className="sm:col-span-3 px-2 py-1.5 border border-slate-300 rounded bg-white"
                value={it.productId}
                onChange={(e) => {
                  const p = products.find((x: any) => x._id === e.target.value);
                  if (p) {
                    setItems((prev) =>
                      prev.map((r, i) =>
                        i === idx
                          ? {
                              ...r,
                              productId: p._id,
                              productName: p.name,
                              hsnCode: p.hsnCode || '',
                              unit: p.unit,
                              sizeA: p.sizeA || '',
                              sizeB: p.sizeB || '',
                              quantity: Number(r.quantity) > 0 ? r.quantity : 1,
                              rate: p.purchaseRate || p.salesRate || '',
                              gstPercent: p.gstPercent,
                            }
                          : r,
                      ),
                    );
                  }
                }}
              >
                <option value="">Select Product...</option>
                {products.map((p: any) => (
                  <option key={p._id} value={p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input className="sm:col-span-3 px-2 py-1.5 border border-slate-300 rounded bg-white" placeholder="Description" value={it.productName} onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, productName: e.target.value } : r)))} />
              <div className="grid grid-cols-3 gap-2 sm:contents">
                <input type="number" step="0.01" className="sm:col-span-2 px-2 py-1.5 border border-slate-300 rounded bg-white" placeholder="Qty" value={it.quantity} onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value === '' ? '' : Number(e.target.value) } : r)))} />
                <input type="number" step="0.01" className="sm:col-span-2 px-2 py-1.5 border border-slate-300 rounded bg-white" placeholder="Rate" value={it.rate} onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, rate: e.target.value === '' ? '' : Number(e.target.value) } : r)))} />
                <select className="sm:col-span-1 px-1.5 py-1.5 border border-slate-300 rounded bg-white" value={it.gstPercent} onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, gstPercent: Number(e.target.value) } : r)))}>
                  <option value={0}>0%</option>
                  <option value={5}>5%</option>
                  <option value={12}>12%</option>
                  <option value={18}>18%</option>
                  <option value={28}>28%</option>
                </select>
              </div>
              <button type="button" className="sm:col-span-1 text-red-500 justify-self-end sm:justify-self-center p-1" onClick={() => items.length > 1 && setItems((prev) => prev.filter((_, i) => i !== idx))}>
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-200">
          <Button variant="outline" className="w-full sm:w-auto" onClick={() => navigate('/purchases')}>
            Cancel
          </Button>
          <Button className="w-full sm:w-auto" disabled={saveMut.isPending} onClick={() => saveMut.mutate()}>
            {saveMut.isPending ? 'Saving...' : 'Save Purchase Invoice'}
          </Button>
        </div>
      </Card>
    </div>
  );
};

export const PurchaseRegisterPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const { data: list = [] } = useQuery({
    queryKey: ['purchases', search],
    queryFn: async () => (await api.get(`/purchases?search=${encodeURIComponent(search)}`)).data.data,
  });

  const downloadPdf = (id: string) => {
    const token = localStorage.getItem('erp_token');
    const comp = localStorage.getItem('erp_company_id');
    window.open(`/api/purchases/${id}/pdf?token=${token}&x-company-id=${comp}`, '_blank');
  };

  return (
    <div>
      <PageHeader
        title="Purchase Register"
        subtitle="Supplier purchase bills, input GST, and PDF printouts"
        actions={
          <Link to="/purchases/new">
            <Button>
              <Plus className="w-4 h-4" /> New Purchase
            </Button>
          </Link>
        }
      />
      <Card className="p-4">
        <div className="relative max-w-sm mb-4">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search purchase # or supplier..." className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
              <tr>
                <th className="py-2.5 px-3">Purchase #</th>
                <th className="py-2.5 px-3">Supp Inv #</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Supplier</th>
                <th className="py-2.5 px-3 text-right">Taxable</th>
                <th className="py-2.5 px-3 text-right">GST</th>
                <th className="py-2.5 px-3 text-right">Total</th>
                <th className="py-2.5 px-3 text-right">PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((p: any) => (
                <tr key={p._id}>
                  <td className="py-2.5 px-3 font-mono font-semibold">{p.purchaseNumber}</td>
                  <td className="py-2.5 px-3">{p.supplierInvoiceNo || '-'}</td>
                  <td className="py-2.5 px-3">{formatDateIN(p.purchaseDate)}</td>
                  <td className="py-2.5 px-3 font-medium">{p.supplierName}</td>
                  <td className="py-2.5 px-3 text-right">{formatINR(p.taxableTotal)}</td>
                  <td className="py-2.5 px-3 text-right">{formatINR(p.taxTotal)}</td>
                  <td className="py-2.5 px-3 text-right font-bold">{formatINR(p.grandTotal)}</td>
                  <td className="py-2.5 px-3 text-right">
                    <Button size="sm" variant="outline" onClick={() => downloadPdf(p._id)}>
                      <FileDown className="w-3.5 h-3.5" /> PDF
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

export const PurchaseReturnsPage: React.FC = () => {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selectedPurId, setSelectedPurId] = useState('');
  const [reason, setReason] = useState('Defective stock returned');
  const [retItems, setRetItems] = useState<any[]>([]);

  const { data: returns = [] } = useQuery({
    queryKey: ['purchase-returns'],
    queryFn: async () => (await api.get('/purchases/returns/list')).data.data,
  });
  const { data: purchases = [] } = useQuery({
    queryKey: ['purchases-for-return'],
    queryFn: async () => (await api.get('/purchases')).data.data,
  });

  const createMut = useMutation({
    mutationFn: async () => {
      const pur = purchases.find((p: any) => p._id === selectedPurId);
      if (!pur) throw new Error('Select purchase');
      return api.post('/purchases/returns', {
        originalPurchaseId: pur._id,
        originalPurchaseNumber: pur.purchaseNumber,
        supplierId: pur.supplierId || undefined,
        supplierName: pur.supplierName,
        supplierGstin: pur.supplierGstin || '',
        state: pur.state || 'Maharashtra',
        stateCode: pur.stateCode || '27',
        reason,
        items: retItems.filter((i) => Number(i.returnQty) > 0).map((i) => ({ ...i, quantity: Number(i.returnQty) })),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['purchase-returns'] });
      setOpen(false);
    },
  });

  return (
    <div>
      <PageHeader
        title="Purchase Returns (Debit Notes)"
        subtitle="Return goods to suppliers with automatic stock outward and supplier debit notes"
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="w-4 h-4" /> New Debit Note
          </Button>
        }
      />
      <Card className="p-4 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
            <tr>
              <th className="py-2.5 px-3">Debit Note #</th>
              <th className="py-2.5 px-3">Date</th>
              <th className="py-2.5 px-3">Supplier</th>
              <th className="py-2.5 px-3">Orig. Purchase</th>
              <th className="py-2.5 px-3 text-right">Debit Total</th>
              <th className="py-2.5 px-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {returns.map((r: any) => (
              <tr key={r._id}>
                <td className="py-2.5 px-3 font-mono font-semibold">{r.debitNoteNumber}</td>
                <td className="py-2.5 px-3">{formatDateIN(r.returnDate)}</td>
                <td className="py-2.5 px-3 font-medium">{r.supplierName}</td>
                <td className="py-2.5 px-3">{r.originalPurchaseNumber || '-'}</td>
                <td className="py-2.5 px-3 text-right font-bold">{formatINR(r.grandTotal)}</td>
                <td className="py-2.5 px-3">
                  <Badge tone="green">{r.status}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="New Purchase Return / Debit Note" maxWidth="max-w-2xl">
        <div className="space-y-3">
          <SelectField
            label="Original Purchase Invoice"
            value={selectedPurId}
            onChange={(e) => {
              setSelectedPurId(e.target.value);
              const pur = purchases.find((x: any) => x._id === e.target.value);
              if (pur) setRetItems(pur.items.map((it: any) => ({ ...it, returnQty: it.quantity })));
            }}
          >
            <option value="">-- Choose Purchase --</option>
            {purchases.map((p: any) => (
              <option key={p._id} value={p._id}>
                {p.purchaseNumber} — {p.supplierName} ({formatINR(p.grandTotal)})
              </option>
            ))}
          </SelectField>
          <InputField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          {retItems.map((it, idx) => (
            <div key={idx} className="flex items-center justify-between text-xs border p-2 rounded">
              <span>{it.productName}</span>
              <input
                type="number"
                max={it.quantity}
                min={0}
                value={it.returnQty}
                onChange={(e) => setRetItems((prev) => prev.map((r, i) => (i === idx ? { ...r, returnQty: e.target.value } : r)))}
                className="w-20 px-2 py-1 border rounded text-right"
              />
            </div>
          ))}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button disabled={!selectedPurId} onClick={() => createMut.mutate()}>
              Save Debit Note
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
