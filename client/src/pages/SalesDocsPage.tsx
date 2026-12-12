import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { formatDateIN, formatINR } from '../lib/format';
import { Badge, Button, Card, InputField, Modal, PageHeader, PageTabs, SelectField } from '../components/UI';

// ================= SALES RETURNS (CREDIT NOTES) =================
export const SalesReturnsPage: React.FC = () => {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selectedInvId, setSelectedInvId] = useState('');
  const [reason, setReason] = useState('Damaged / Returned goods');
  const [retItems, setRetItems] = useState<any[]>([]);
  const [err, setErr] = useState('');

  const { data: returns = [] } = useQuery({
    queryKey: ['sales-returns'],
    queryFn: async () => (await api.get('/sales/returns/list')).data.data,
  });

  const { data: invoices = [] } = useQuery({
    queryKey: ['sales-for-return'],
    queryFn: async () => (await api.get('/sales?status=FINALIZED&limit=100')).data.data,
  });

  const handleSelectInvoice = (id: string) => {
    setSelectedInvId(id);
    const inv = invoices.find((i: any) => i._id === id);
    if (inv) {
      setRetItems(
        inv.items.map((it: any) => ({
          ...it,
          returnQty: it.quantity,
        })),
      );
    }
  };

  const createMut = useMutation({
    mutationFn: async () => {
      const inv = invoices.find((i: any) => i._id === selectedInvId);
      if (!inv) throw new Error('Select an invoice');
      const itemsToReturn = retItems
        .filter((i) => Number(i.returnQty) > 0)
        .map((i) => ({ ...i, quantity: Number(i.returnQty) }));
      return api.post('/sales/returns', {
        originalInvoiceId: inv._id,
        originalInvoiceNumber: inv.invoiceNumber,
        customerId: inv.customerId,
        customerName: inv.customerName,
        customerGstin: inv.customerGstin,
        state: inv.state,
        stateCode: inv.stateCode,
        reason,
        items: itemsToReturn,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sales-returns'] });
      setOpen(false);
      setErr('');
    },
    onError: (e: any) => setErr(e.response?.data?.message || e.message),
  });

  return (
    <div>
      <PageHeader
        title="Sales Returns (Credit Notes)"
        subtitle="Return goods against finalized sales invoices with stock restoration and GST reversal"
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="w-4 h-4" /> New Credit Note
          </Button>
        }
      />

      <Card className="p-4 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
            <tr>
              <th className="py-2.5 px-3">Credit Note #</th>
              <th className="py-2.5 px-3">Date</th>
              <th className="py-2.5 px-3">Customer</th>
              <th className="py-2.5 px-3">Orig. Invoice</th>
              <th className="py-2.5 px-3 text-right">Taxable</th>
              <th className="py-2.5 px-3 text-right">GST</th>
              <th className="py-2.5 px-3 text-right">Credit Total</th>
              <th className="py-2.5 px-3">Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {returns.map((r: any) => (
              <tr key={r._id}>
                <td className="py-2.5 px-3 font-mono font-semibold">{r.creditNoteNumber}</td>
                <td className="py-2.5 px-3">{formatDateIN(r.returnDate)}</td>
                <td className="py-2.5 px-3 font-medium">{r.customerName}</td>
                <td className="py-2.5 px-3">{r.originalInvoiceNumber || '-'}</td>
                <td className="py-2.5 px-3 text-right">{formatINR(r.taxableTotal)}</td>
                <td className="py-2.5 px-3 text-right">{formatINR(r.taxTotal)}</td>
                <td className="py-2.5 px-3 text-right font-bold">{formatINR(r.grandTotal)}</td>
                <td className="py-2.5 px-3">{r.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Create Sales Return / Credit Note" maxWidth="max-w-3xl">
        <div className="space-y-4">
          <SelectField label="Original Sales Invoice" value={selectedInvId} onChange={(e) => handleSelectInvoice(e.target.value)}>
            <option value="">-- Select Finalized Sales Invoice --</option>
            {invoices.map((inv: any) => (
              <option key={inv._id} value={inv._id}>
                {inv.invoiceNumber} — {inv.customerName} ({formatINR(inv.grandTotal)})
              </option>
            ))}
          </SelectField>
          <InputField label="Return Reason" value={reason} onChange={(e) => setReason(e.target.value)} />

          {retItems.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border border-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="p-2 text-left">Item</th>
                  <th className="p-2 text-right">Invoiced Qty</th>
                  <th className="p-2 text-right">Return Qty</th>
                  <th className="p-2 text-right">Rate</th>
                </tr>
              </thead>
              <tbody>
                {retItems.map((it, idx) => (
                  <tr key={idx} className="border-t border-slate-100">
                    <td className="p-2">{it.productName}</td>
                    <td className="p-2 text-right">{it.quantity}</td>
                    <td className="p-2 text-right">
                      <input
                        type="number"
                        min={0}
                        max={it.quantity}
                        value={it.returnQty}
                        onChange={(e) =>
                          setRetItems((prev) => prev.map((r, i) => (i === idx ? { ...r, returnQty: e.target.value } : r)))
                        }
                        className="w-20 px-2 py-1 border border-slate-300 rounded text-right"
                      />
                    </td>
                    <td className="p-2 text-right">{formatINR(it.rate)}</td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          )}
          {err && <p className="text-xs text-red-600">{err}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button disabled={!selectedInvId || createMut.isPending} onClick={() => createMut.mutate()}>
              Create Credit Note
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

// ================= QUOTATIONS & ESTIMATES =================
export const SalesDocsPage: React.FC<{ kind: 'quotations' | 'estimates' }> = ({ kind }) => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({
    customerId: '',
    customerName: '',
    customerGstin: '',
    billingAddress: '',
    vehicleNo: '',
    transport: '',
    site: '',
    note: '',
  });
  const [items, setItems] = useState<any[]>([
    { productId: '', productName: '', hsnCode: '44123190', unit: 'Sq.Mtr.', sizeA: 2.44, sizeB: 1.22, quantity: 1, rate: 0, gstPercent: 18 },
  ]);

  const titles = {
    quotations: { title: 'Quotations', single: 'Quotation', fromType: 'QUOTATION', numField: 'quotationNumber', dateField: 'quotationDate' },
    estimates: { title: 'Estimates', single: 'Estimate', fromType: 'ESTIMATE', numField: 'estimateNumber', dateField: 'estimateDate' },
  }[kind];

  const { data: list = [] } = useQuery({
    queryKey: [kind],
    queryFn: async () => (await api.get(`/sales/${kind}/list`)).data.data,
  });
  const { data: customers = [] } = useQuery({
    queryKey: ['customers-dropdown'],
    queryFn: async () => (await api.get('/customers?limit=200&activeOnly=true')).data.data,
  });
  const { data: products = [] } = useQuery({
    queryKey: ['products-dropdown'],
    queryFn: async () => (await api.get('/products?limit=200&activeOnly=true')).data.data,
  });

  const createMut = useMutation({
    mutationFn: async () => api.post(`/sales/${kind}`, { ...form, items }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [kind] });
      setOpen(false);
    },
  });

  return (
    <div>
      <PageHeader
        title={titles.title}
        subtitle={`Create ${titles.title.toLowerCase()} and convert directly into GST Sales Invoices`}
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="w-4 h-4" /> New {titles.single}
          </Button>
        }
      />
      <PageTabs
        tabs={[
          { label: 'Quotations', to: '/sales/quotations' },
          { label: 'Estimates', to: '/sales/estimates' },
        ]}
      />

      <Card className="p-4 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
            <tr>
              <th className="py-2.5 px-3">Number</th>
              <th className="py-2.5 px-3">Date</th>
              <th className="py-2.5 px-3">Customer</th>
              <th className="py-2.5 px-3">Site / Vehicle</th>
              <th className="py-2.5 px-3 text-right">Total</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.map((d: any) => (
              <tr key={d._id}>
                <td className="py-2.5 px-3 font-mono font-semibold">{d[titles.numField]}</td>
                <td className="py-2.5 px-3">{formatDateIN(d[titles.dateField])}</td>
                <td className="py-2.5 px-3 font-medium">{d.customerName}</td>
                <td className="py-2.5 px-3">{d.site || d.vehicleNo || '-'}</td>
                <td className="py-2.5 px-3 text-right font-bold">{formatINR(d.grandTotal)}</td>
                <td className="py-2.5 px-3">
                  <Badge tone={d.status === 'CONVERTED' ? 'green' : 'blue'}>{d.status}</Badge>
                </td>
                <td className="py-2.5 px-3 text-right">
                  {d.status !== 'CONVERTED' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => navigate(`/sales/new?fromType=${titles.fromType}&fromId=${d._id}`)}
                    >
                      Convert to Invoice <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title={`New ${titles.single}`} maxWidth="max-w-3xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="Customer"
              value={form.customerId}
              onChange={(e) => {
                const c = customers.find((x: any) => x._id === e.target.value);
                if (c) {
                  setForm({
                    ...form,
                    customerId: c._id,
                    customerName: c.name,
                    customerGstin: c.gstin || '',
                    billingAddress: [c.addressLine1, c.addressLine2].filter(Boolean).join(', '),
                  });
                }
              }}
            >
              <option value="">-- Choose Customer --</option>
              {customers.map((c: any) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </SelectField>
            <InputField label="Customer Name" required value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} />
            <InputField label="Site" value={form.site} onChange={(e) => setForm({ ...form, site: e.target.value })} />
            <InputField label="Note" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>

          <div className="space-y-2">
            {items.map((it, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs p-2.5 sm:p-0 bg-slate-50 sm:bg-transparent rounded-lg sm:rounded-none border sm:border-0 border-slate-200"
              >
                <select
                  className="sm:col-span-4 px-2 py-1.5 border border-slate-300 rounded bg-white"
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
                                sizeA: p.sizeA,
                                sizeB: p.sizeB,
                                rate: p.salesRate,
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
                <input
                  className="sm:col-span-3 px-2 py-1.5 border border-slate-300 rounded bg-white"
                  placeholder="Description"
                  value={it.productName}
                  onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, productName: e.target.value } : r)))}
                />
                <div className="grid grid-cols-2 gap-2 sm:contents">
                  <input
                    type="number"
                    className="sm:col-span-2 px-2 py-1.5 border border-slate-300 rounded bg-white"
                    placeholder="Qty"
                    value={it.quantity}
                    onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: Number(e.target.value) } : r)))}
                  />
                  <input
                    type="number"
                    className="sm:col-span-2 px-2 py-1.5 border border-slate-300 rounded bg-white"
                    placeholder="Rate"
                    value={it.rate}
                    onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, rate: Number(e.target.value) } : r)))}
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setItems((prev) => [
                      ...prev,
                      { productId: '', productName: '', hsnCode: '44123190', unit: 'Sq.Mtr.', sizeA: 2.44, sizeB: 1.22, quantity: 1, rate: 0, gstPercent: 18 },
                    ])
                  }
                  className="sm:col-span-1 text-[#0f2942] font-bold justify-self-end sm:justify-self-center px-2 py-1 bg-sky-50 sm:bg-transparent rounded"
                >
                  + Add
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMut.isPending}>
              Save {titles.single}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
