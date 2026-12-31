import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FileSpreadsheet, MessageCircle, Plus, Search, Trash2, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { formatDateIN, formatINR, toInputDate } from '../lib/format';
import { triggerPdfDownload } from '../utils/sharePdf';
import { Badge, Button, Card, InputField, PageHeader, PageTabs, SelectField } from '../components/UI';
import { PaymentReminderModal, PaymentReminderTarget } from '../components/PaymentReminderModal';

// ================= PARTY LEDGER (CUSTOMER & SUPPLIER) =================
export const PartyLedgerPage: React.FC<{ kind: 'customer' | 'supplier' }> = ({ kind }) => {
  const [params] = useSearchParams();
  const [partyId, setPartyId] = useState(params.get('id') || '');
  const [allYears, setAllYears] = useState(true);
  const [excelBusy, setExcelBusy] = useState(false);
  const [excelErr, setExcelErr] = useState('');
  const [reminderTarget, setReminderTarget] = useState<PaymentReminderTarget | null>(null);

  const handleExportCustomerExcel = async () => {
    if (!partyId || kind !== 'customer') return;
    setExcelErr('');
    setExcelBusy(true);
    try {
      const custName = ledger?.customer?.name || 'Customer';
      const resp = await api.post(
        '/sales/export-excel',
        {
          customerId: partyId,
          allYears,
          periodLabel: allYears ? 'All Financial Years' : 'Current Financial Year',
        },
        { responseType: 'blob' },
      );
      const slug = custName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 28) || 'Customer';
      const xlsxBlob = new Blob([resp.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      triggerPdfDownload(xlsxBlob, `${slug}_Sale_Register.xlsx`);
    } catch (err: any) {
      setExcelErr(err?.response?.data?.message || 'No sales invoices found to export for this customer');
    } finally {
      setExcelBusy(false);
    }
  };

  const { data: parties = [] } = useQuery({
    queryKey: [kind === 'customer' ? 'customers-dropdown' : 'suppliers-dropdown'],
    queryFn: async () => (await api.get(`/${kind}s?limit=200`)).data.data,
  });

  const { data: ledger } = useQuery({
    queryKey: [`${kind}-ledger`, partyId, allYears],
    queryFn: async () => (await api.get(`/accounts/${kind}-ledger/${partyId}?allYears=${allYears}`)).data,
    enabled: Boolean(partyId),
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title={kind === 'customer' ? 'Customer Ledger' : 'Supplier Ledger'}
        subtitle="Statement of account with running debit/credit balances"
      />
      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-full sm:w-80">
            <SelectField label={`Select ${kind === 'customer' ? 'Customer' : 'Supplier'}`} value={partyId} onChange={(e) => setPartyId(e.target.value)}>
              <option value="">-- Choose Party --</option>
              {parties.map((p: any) => (
                <option key={p._id} value={p._id}>
                  {p.name} ({p.code})
                </option>
              ))}
            </SelectField>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 pb-2">
            <input type="checkbox" checked={allYears} onChange={(e) => setAllYears(e.target.checked)} />
            Include all Financial Years
          </label>
          {kind === 'customer' && partyId && (
            <div className="pb-0.5 ml-auto">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={excelBusy}
                onClick={handleExportCustomerExcel}
                className="border-emerald-300 text-emerald-700 hover:bg-emerald-50"
              >
                <FileSpreadsheet className="w-4 h-4" />
                {excelBusy ? 'Exporting...' : 'Export Excel'}
              </Button>
            </div>
          )}
        </div>
        {excelErr && (
          <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {excelErr}
          </div>
        )}

        {ledger && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-lg border">
                <div className="text-slate-500">Opening Balance</div>
                <div className="font-bold text-sm">{formatINR(ledger.openingBalance)}</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border">
                <div className="text-slate-500">Total Debit</div>
                <div className="font-bold text-sm">{formatINR(ledger.totalDebit)}</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border">
                <div className="text-slate-500">Total Credit</div>
                <div className="font-bold text-sm">{formatINR(ledger.totalCredit)}</div>
              </div>
              <div className="p-3 bg-sky-50 rounded-lg border border-sky-200 flex items-center justify-between gap-2">
                <div>
                  <div className="text-sky-700">Closing Balance</div>
                  <div className="font-bold text-sm text-sky-900">{formatINR(ledger.closingBalance)}</div>
                </div>
                {kind === 'customer' && ledger.closingBalance > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setReminderTarget({
                        customerId: ledger.customer?._id,
                        customerName: ledger.customer?.name || 'Customer',
                        phone: ledger.customer?.whatsappNo || ledger.customer?.phone || '',
                        amount: ledger.closingBalance,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Remind
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
                  <tr>
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3">Ref #</th>
                    <th className="py-2 px-3">Type</th>
                    <th className="py-2 px-3">Narration</th>
                    <th className="py-2 px-3 text-right">Debit</th>
                    <th className="py-2 px-3 text-right">Credit</th>
                    <th className="py-2 px-3 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledger.data.map((row: any) => (
                    <tr key={row._id}>
                      <td className="py-2 px-3">{formatDateIN(row.date)}</td>
                      <td className="py-2 px-3 font-mono">{row.referenceNo}</td>
                      <td className="py-2 px-3">{row.referenceType}</td>
                      <td className="py-2 px-3">{row.narration || '-'}</td>
                      <td className="py-2 px-3 text-right">{row.debit ? formatINR(row.debit) : '-'}</td>
                      <td className="py-2 px-3 text-right">{row.credit ? formatINR(row.credit) : '-'}</td>
                      <td className="py-2 px-3 text-right font-semibold">{formatINR(row.runningBalance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>
      <PaymentReminderModal target={reminderTarget} onClose={() => setReminderTarget(null)} />
    </div>
  );
};

// ================= PAYMENT & RECEIPT ENTRY =================
export const PaymentReceiptFormPage: React.FC<{ mode: 'payment' | 'receipt' }> = ({ mode }) => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isRec = mode === 'receipt';
  const [err, setErr] = useState('');
  const [form, setForm] = useState<any>({
    date: toInputDate(),
    partyId: '',
    partyName: '',
    partyType: 'SUPPLIER',
    amount: 0,
    paymentMode: 'CASH',
    bankName: '',
    chequeNo: '',
    chequeDate: '',
    chequeDepositDate: '',
    referenceNo: '',
    site: '',
    narration: '',
  });

  const { data: parties = [] } = useQuery({
    queryKey: [isRec ? 'customers-dropdown' : 'suppliers-dropdown'],
    queryFn: async () => (await api.get(`/${isRec ? 'customers' : 'suppliers'}?limit=200`)).data.data,
  });

  const saveMut = useMutation({
    mutationFn: async () => {
      setErr('');
      if (isRec) {
        return api.post('/accounts/receipts', {
          ...form,
          receiptDate: form.date,
          customerId: form.partyId,
        });
      }
      return api.post('/accounts/payments', {
        ...form,
        paymentDate: form.date,
        supplierId: form.partyType === 'SUPPLIER' && form.partyId ? form.partyId : undefined,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [isRec ? 'receipts' : 'payments'] });
      navigate(isRec ? '/accounts/receipts' : '/accounts/payments');
    },
    onError: (e: any) => setErr(e?.response?.data?.message || e?.message || `Failed to save ${isRec ? 'receipt' : 'payment'}`),
  });

  return (
    <div>
      <PageHeader
        title={isRec ? 'New Receipt Entry' : 'New Payment Entry'}
        subtitle={isRec ? 'Record customer payments (Cash, Bank, Cheque, UPI)' : 'Record supplier or expense payments'}
      />
      <Card className="p-5 max-w-3xl">
        {err && <div className="mb-3 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">{err}</div>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <InputField label="Date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          {!isRec && (
            <SelectField label="Payment For" value={form.partyType} onChange={(e) => setForm({ ...form, partyType: e.target.value })}>
              <option value="SUPPLIER">Supplier</option>
              <option value="EXPENSE">Expense Account</option>
            </SelectField>
          )}
          <SelectField
            label={isRec ? 'Customer *' : 'Supplier'}
            required={isRec}
            value={form.partyId}
            onChange={(e) => {
              const p = parties.find((x: any) => x._id === e.target.value);
              setForm({ ...form, partyId: e.target.value, partyName: p?.name || form.partyName });
            }}
          >
            <option value="">-- Choose Party --</option>
            {parties.map((p: any) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </SelectField>
          <InputField label="Party / Account Name *" required value={form.partyName} onChange={(e) => setForm({ ...form, partyName: e.target.value })} />
          <InputField label="Amount (INR) *" type="number" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          <SelectField label="Mode" value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value })}>
            <option value="CASH">CASH</option>
            <option value="UPI">UPI</option>
            <option value="CARD">CARD</option>
            <option value="BANK">BANK</option>
            <option value="CHEQUE">CHEQUE</option>
            <option value="NEFT_RTGS">NEFT / RTGS</option>
          </SelectField>
          <InputField label="Bank Name" value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
          <InputField label="Cheque / Ref No" value={form.chequeNo} onChange={(e) => setForm({ ...form, chequeNo: e.target.value })} />
          <InputField label="Cheque Date" type="date" value={form.chequeDate} onChange={(e) => setForm({ ...form, chequeDate: e.target.value })} />
          <InputField label="Narration" value={form.narration} onChange={(e) => setForm({ ...form, narration: e.target.value })} />
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Saving...' : `Save ${isRec ? 'Receipt' : 'Payment'}`}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};

// ================= PAYMENT & RECEIPT REGISTERS =================
export const PaymentReceiptRegisterPage: React.FC<{ mode: 'payments' | 'receipts' }> = ({ mode }) => {
  const isRec = mode === 'receipts';
  const { data: list = [] } = useQuery({
    queryKey: [mode],
    queryFn: async () => (await api.get(`/accounts/${mode}`)).data.data,
  });

  return (
    <div>
      <PageHeader
        title={isRec ? 'Receipt Register' : 'Payment Register'}
        subtitle={isRec ? 'Customer receipts and cheque collections' : 'Supplier and expense payments'}
        actions={
          <Link to={`/accounts/${mode}/new`}>
            <Button>
              <Plus className="w-4 h-4" /> New {isRec ? 'Receipt' : 'Payment'}
            </Button>
          </Link>
        }
      />
      <Card className="p-4 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
            <tr>
              <th className="py-2.5 px-3">Number</th>
              <th className="py-2.5 px-3">Date</th>
              <th className="py-2.5 px-3">Party</th>
              <th className="py-2.5 px-3">Mode</th>
              <th className="py-2.5 px-3">Bank / Cheque</th>
              <th className="py-2.5 px-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.map((r: any) => (
              <tr key={r._id}>
                <td className="py-2.5 px-3 font-mono font-semibold">{isRec ? r.receiptNumber : r.paymentNumber}</td>
                <td className="py-2.5 px-3">{formatDateIN(isRec ? r.receiptDate : r.paymentDate)}</td>
                <td className="py-2.5 px-3 font-medium">{r.partyName}</td>
                <td className="py-2.5 px-3">
                  <Badge tone="blue">{r.paymentMode}</Badge>
                </td>
                <td className="py-2.5 px-3">{[r.bankName, r.chequeNo].filter(Boolean).join(' · ') || '-'}</td>
                <td className="py-2.5 px-3 text-right font-bold">{formatINR(r.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
};

// ================= OUTSTANDING BILLS & KHATA REMINDERS =================
export const OutstandingBillsPage: React.FC = () => {
  const [reminderTarget, setReminderTarget] = useState<PaymentReminderTarget | null>(null);
  const { data } = useQuery({
    queryKey: ['outstanding-bills'],
    queryFn: async () => (await api.get('/accounts/outstanding')).data,
  });

  const customerSummary = data?.customerSummary || [];
  const totalReceivable = (data?.receivables || []).reduce((s: number, b: any) => s + (Number(b.balanceAmount) || 0), 0);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Outstanding Bills & Khata Collect"
        subtitle="Track pending dues and send one-tap WhatsApp payment reminders with your UPI ID"
      />

      {customerSummary.length > 0 && (
        <Card className="p-4 space-y-3 border-t-2 border-t-emerald-600">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Party-wise Udhaar Collect</h3>
              <p className="text-xs text-slate-500">Tap Remind to send a WhatsApp balance reminder to any customer</p>
            </div>
            <Badge tone="red">Total Receivable: {formatINR(totalReceivable)}</Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {customerSummary.map((p: any) => (
              <div
                key={`${p.customerId || p.customerName}`}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">{p.customerName}</div>
                  <div className="text-[11px] text-slate-500">
                    {p.billCount} {p.billCount === 1 ? 'bill' : 'bills'} · Oldest {formatDateIN(p.oldestInvoiceDate)}
                  </div>
                  <div className="font-bold text-sm text-rose-700 mt-0.5">{formatINR(p.totalDue)}</div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setReminderTarget({
                      customerId: p.customerId || undefined,
                      customerName: p.customerName,
                      phone: p.customerPhone || '',
                      amount: p.totalDue,
                      invoiceNumber: p.billCount === 1 ? p.invoiceNumbers?.[0] || '' : '',
                      billCount: p.billCount,
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer shrink-0 shadow-2xs"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Remind
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 overflow-x-auto">
          <h3 className="text-sm font-semibold mb-3">Receivable Bills (Customers)</h3>
          <div className="sm:hidden space-y-2">
            {(data?.receivables || []).map((b: any) => (
              <div key={b._id} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50 text-xs flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-[#0f2942]">{b.invoiceNumber}</div>
                  <div className="text-slate-700 truncate">{b.customerName}</div>
                  <div className="text-[11px] text-slate-500">
                    Due: <strong className="text-rose-700">{formatINR(b.balanceAmount)}</strong> of {formatINR(b.grandTotal)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setReminderTarget({
                      customerId: b.customerId || undefined,
                      customerName: b.customerName,
                      phone: b.customerPhone || '',
                      amount: b.balanceAmount,
                      invoiceNumber: b.invoiceNumber,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Remind
                </button>
              </div>
            ))}
          </div>
          <table className="hidden sm:table w-full text-xs text-left">
            <thead className="bg-slate-50 border-y">
              <tr>
                <th className="py-2 px-2">Invoice</th>
                <th className="py-2 px-2">Customer</th>
                <th className="py-2 px-2 text-right">Total</th>
                <th className="py-2 px-2 text-right">Balance Due</th>
                <th className="py-2 px-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(data?.receivables || []).map((b: any) => (
                <tr key={b._id}>
                  <td className="py-2 px-2 font-mono">{b.invoiceNumber}</td>
                  <td className="py-2 px-2">{b.customerName}</td>
                  <td className="py-2 px-2 text-right">{formatINR(b.grandTotal)}</td>
                  <td className="py-2 px-2 text-right font-bold text-rose-700">{formatINR(b.balanceAmount)}</td>
                  <td className="py-2 px-2 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setReminderTarget({
                          customerId: b.customerId || undefined,
                          customerName: b.customerName,
                          phone: b.customerPhone || '',
                          amount: b.balanceAmount,
                          invoiceNumber: b.invoiceNumber,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 font-semibold cursor-pointer"
                    >
                      <MessageCircle className="w-3 h-3" /> Remind
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card className="p-4 overflow-x-auto">
          <h3 className="text-sm font-semibold mb-3">Payable Bills (Suppliers)</h3>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-y">
              <tr>
                <th className="py-2 px-2">Purchase #</th>
                <th className="py-2 px-2">Supplier</th>
                <th className="py-2 px-2 text-right">Total</th>
                <th className="py-2 px-2 text-right">Balance Due</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(data?.payables || []).map((b: any) => (
                <tr key={b._id}>
                  <td className="py-2 px-2 font-mono">{b.purchaseNumber}</td>
                  <td className="py-2 px-2">{b.supplierName}</td>
                  <td className="py-2 px-2 text-right">{formatINR(b.grandTotal)}</td>
                  <td className="py-2 px-2 text-right font-bold text-amber-700">{formatINR(b.balanceAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
      <PaymentReminderModal target={reminderTarget} onClose={() => setReminderTarget(null)} />
    </div>
  );
};

// ================= VOUCHERS, TRIAL BALANCE, P&L, BALANCE SHEET =================
export const VouchersPage: React.FC = () => {
  const qc = useQueryClient();
  const [form, setForm] = useState({ voucherDate: toInputDate(), voucherType: 'EXPENSE', debitAccount: '', creditAccount: 'Cash-in-Hand', amount: 0, narration: '' });
  const { data: list = [] } = useQuery({
    queryKey: ['vouchers'],
    queryFn: async () => (await api.get('/accounts/vouchers')).data.data,
  });
  const createMut = useMutation({
    mutationFn: async () => api.post('/accounts/vouchers', form),
    onSuccess: () => {
      setForm({ voucherDate: toInputDate(), voucherType: 'EXPENSE', debitAccount: '', creditAccount: 'Cash-in-Hand', amount: 0, narration: '' });
      qc.invalidateQueries({ queryKey: ['vouchers'] });
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Accounting Vouchers" subtitle="Post balanced double-entry Journal, Contra, and Expense vouchers" />
      <Card className="p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
        >
          <InputField label="Date" type="date" value={form.voucherDate} onChange={(e) => setForm({ ...form, voucherDate: e.target.value })} />
          <SelectField label="Type" value={form.voucherType} onChange={(e) => setForm({ ...form, voucherType: e.target.value })}>
            <option value="EXPENSE">EXPENSE</option>
            <option value="JOURNAL">JOURNAL</option>
            <option value="CONTRA">CONTRA</option>
            <option value="PAYMENT">PAYMENT</option>
            <option value="RECEIPT">RECEIPT</option>
          </SelectField>
          <InputField label="Debit Account" required placeholder="e.g. Shop Rent" value={form.debitAccount} onChange={(e) => setForm({ ...form, debitAccount: e.target.value })} />
          <InputField label="Credit Account" required value={form.creditAccount} onChange={(e) => setForm({ ...form, creditAccount: e.target.value })} />
          <InputField label="Amount" type="number" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} />
          <Button type="submit">Post Voucher</Button>
        </form>
      </Card>
      <Card className="p-4 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-y">
            <tr>
              <th className="py-2 px-3">Voucher #</th>
              <th className="py-2 px-3">Date</th>
              <th className="py-2 px-3">Type</th>
              <th className="py-2 px-3">Debit</th>
              <th className="py-2 px-3">Credit</th>
              <th className="py-2 px-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {list.map((v: any) => (
              <tr key={v._id}>
                <td className="py-2 px-3 font-mono font-semibold">{v.voucherNumber}</td>
                <td className="py-2 px-3">{formatDateIN(v.voucherDate)}</td>
                <td className="py-2 px-3">{v.voucherType}</td>
                <td className="py-2 px-3">{v.debitAccount}</td>
                <td className="py-2 px-3">{v.creditAccount}</td>
                <td className="py-2 px-3 text-right font-bold">{formatINR(v.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
};

export const TrialBalancePage: React.FC = () => {
  const { data } = useQuery({
    queryKey: ['trial-balance'],
    queryFn: async () => (await api.get('/accounts/trial-balance')).data,
  });
  return (
    <div>
      <PageHeader title="Trial Balance" subtitle="Balanced double-entry summary across all ledger accounts" />
      <PageTabs
        tabs={[
          { label: 'Trial Balance', to: '/accounts/trial-balance' },
          { label: 'Profit & Loss', to: '/accounts/profit-loss' },
          { label: 'Balance Sheet', to: '/accounts/balance-sheet' },
        ]}
      />
      <Card className="p-4 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-y uppercase text-slate-600">
            <tr>
              <th className="py-2.5 px-3">Account</th>
              <th className="py-2.5 px-3">Category</th>
              <th className="py-2.5 px-3 text-right">Debit</th>
              <th className="py-2.5 px-3 text-right">Credit</th>
              <th className="py-2.5 px-3 text-right">Net</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {(data?.data || []).map((r: any, i: number) => (
              <tr key={i}>
                <td className="py-2 px-3 font-medium">{r.accountName}</td>
                <td className="py-2 px-3">{r.accountType}</td>
                <td className="py-2 px-3 text-right">{formatINR(r.debit)}</td>
                <td className="py-2 px-3 text-right">{formatINR(r.credit)}</td>
                <td className="py-2 px-3 text-right font-semibold">{formatINR(r.netBalance)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-slate-100 font-bold border-t-2 border-slate-300">
            <tr>
              <td colSpan={2} className="py-2.5 px-3">
                TOTAL
              </td>
              <td className="py-2.5 px-3 text-right">{formatINR(data?.totalDebit)}</td>
              <td className="py-2.5 px-3 text-right">{formatINR(data?.totalCredit)}</td>
              <td className="py-2.5 px-3 text-right">{formatINR((data?.totalDebit || 0) - (data?.totalCredit || 0))}</td>
            </tr>
          </tfoot>
        </table>
      </Card>
    </div>
  );
};

export const FinancialStatementsPage: React.FC<{ mode: 'pl' | 'bs' }> = ({ mode }) => {
  const { data } = useQuery({
    queryKey: ['financial-statements'],
    queryFn: async () => (await api.get('/accounts/financial-statements')).data,
  });

  if (!data) return <div className="p-6 text-sm text-slate-500">Loading financial statement...</div>;
  const pl = data.profitAndLoss;
  const bs = data.balanceSheet;

  if (mode === 'pl') {
    return (
      <div>
        <PageHeader title="Profit & Loss Statement" subtitle="Trading & P&L computed from finalized sales, purchases, expenses, and closing stock" />
        <PageTabs
          tabs={[
            { label: 'Trial Balance', to: '/accounts/trial-balance' },
            { label: 'Profit & Loss', to: '/accounts/profit-loss' },
            { label: 'Balance Sheet', to: '/accounts/balance-sheet' },
          ]}
        />
        <Card className="p-6 max-w-2xl space-y-3 text-sm">
          <div className="flex justify-between py-2 border-b">
            <span>Total Sales (Taxable)</span>
            <strong className="text-emerald-700">{formatINR(pl.totalSales)}</strong>
          </div>
          <div className="flex justify-between py-2 border-b">
            <span>Closing Stock Valuation</span>
            <strong>{formatINR(pl.closingStockValue)}</strong>
          </div>
          <div className="flex justify-between py-2 border-b">
            <span>Less: Total Purchases (Taxable)</span>
            <strong className="text-rose-700">({formatINR(pl.totalPurchases)})</strong>
          </div>
          <div className="flex justify-between py-2 border-b bg-slate-50 px-2 rounded font-semibold">
            <span>Gross Profit</span>
            <span>{formatINR(pl.grossProfit)}</span>
          </div>
          <div className="flex justify-between py-2 border-b items-center">
            <span>
              Less: Operating Expenses{' '}
              <Link to="/accounts/expenses" className="text-xs font-semibold text-[#0284c7] hover:underline ml-1">
                (Manage Expenses →)
              </Link>
            </span>
            <span className="text-rose-700 font-medium">({formatINR(pl.totalExpenses)})</span>
          </div>
          <div className="flex justify-between py-3 bg-[#0f2942] text-white px-3 rounded-lg font-bold text-base">
            <span>Net Profit</span>
            <span>{formatINR(pl.netProfit)}</span>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Balance Sheet" subtitle="Summary of Assets, Liabilities, and Retained Profit" />
      <PageTabs
        tabs={[
          { label: 'Trial Balance', to: '/accounts/trial-balance' },
          { label: 'Profit & Loss', to: '/accounts/profit-loss' },
          { label: 'Balance Sheet', to: '/accounts/balance-sheet' },
        ]}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-4xl">
        <Card className="p-5 space-y-2 text-sm">
          <h3 className="font-bold text-slate-900 border-b pb-2">Assets</h3>
          <div className="flex justify-between py-1.5">
            <span>Closing Stock</span>
            <span>{formatINR(bs.assets.closingStockValue)}</span>
          </div>
          <div className="flex justify-between py-1.5">
            <span>Accounts Receivable</span>
            <span>{formatINR(bs.assets.accountsReceivable)}</span>
          </div>
          <div className="flex justify-between py-1.5">
            <span>Input GST Credit</span>
            <span>{formatINR(bs.assets.inputGstCredit)}</span>
          </div>
          <div className="flex justify-between py-2 border-t font-bold">
            <span>Total Assets</span>
            <span>{formatINR(bs.assets.totalAssets)}</span>
          </div>
        </Card>
        <Card className="p-5 space-y-2 text-sm">
          <h3 className="font-bold text-slate-900 border-b pb-2">Liabilities & Equity</h3>
          <div className="flex justify-between py-1.5">
            <span>Accounts Payable</span>
            <span>{formatINR(bs.liabilitiesAndEquity.accountsPayable)}</span>
          </div>
          <div className="flex justify-between py-1.5">
            <span>Output GST Payable</span>
            <span>{formatINR(bs.liabilitiesAndEquity.outputGstPayable)}</span>
          </div>
          <div className="flex justify-between py-1.5">
            <span>Retained Profit</span>
            <span>{formatINR(bs.liabilitiesAndEquity.retainedProfit)}</span>
          </div>
          <div className="flex justify-between py-2 border-t font-bold">
            <span>Total Liabilities & Equity</span>
            <span>{formatINR(bs.liabilitiesAndEquity.totalLiabilitiesAndEquity)}</span>
          </div>
        </Card>
      </div>
    </div>
  );
};

// ================= SIMPLE DAILY EXPENSE TRACKER (VYAPAR STYLE) =================
const EXPENSE_CATEGORIES = [
  'Rent',
  'Electricity',
  'Tea / Staff',
  'Transport / Hamali',
  'Petrol / Fuel',
  'Maintenance',
  'Stationery / Office',
  'Phone / Internet',
  'Packaging',
  'Other',
];

export const ExpensesPage: React.FC = () => {
  const qc = useQueryClient();
  const [form, setForm] = useState<{
    expenseDate: string;
    category: string;
    amount: string;
    paymentMode: 'CASH' | 'UPI' | 'BANK';
    notes: string;
  }>({
    expenseDate: toInputDate(),
    category: 'Tea / Staff',
    amount: '',
    paymentMode: 'CASH',
    notes: '',
  });
  const [filterCat, setFilterCat] = useState('');
  const [search, setSearch] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['expenses', filterCat, search],
    queryFn: async () =>
      (
        await api.get(
          `/accounts/expenses?category=${encodeURIComponent(filterCat)}&search=${encodeURIComponent(search)}`,
        )
      ).data,
  });

  const invalidateExpenseQueries = () => {
    qc.invalidateQueries({ queryKey: ['expenses'] });
    qc.invalidateQueries({ queryKey: ['financial-statements'] });
    qc.invalidateQueries({ queryKey: ['trial-balance'] });
    qc.invalidateQueries({ queryKey: ['vouchers'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const saveMut = useMutation({
    onMutate: () => setErrMsg(''),
    mutationFn: async () => {
      if (!form.category.trim()) throw new Error('Please choose or enter an expense category.');
      if (!(Number(form.amount) > 0)) throw new Error('Please enter an amount greater than 0.');
      return api.post('/accounts/expenses', {
        expenseDate: form.expenseDate,
        category: form.category.trim(),
        amount: Number(form.amount),
        paymentMode: form.paymentMode,
        notes: form.notes.trim(),
      });
    },
    onSuccess: () => {
      setForm((prev) => ({ ...prev, amount: '', notes: '' }));
      invalidateExpenseQueries();
    },
    onError: (err: any) => {
      setErrMsg(err?.response?.data?.message || err?.message || 'Failed to record expense');
    },
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => api.delete(`/accounts/expenses/${id}`),
    onSuccess: invalidateExpenseQueries,
  });

  const summary = data?.summary || {
    todayExpenses: 0,
    monthExpenses: 0,
    totalExpenses: 0,
    cashInHand: 0,
    bankBalance: 0,
  };
  const breakdown: Array<{ category: string; amount: number; count: number }> = data?.categoryBreakdown || [];
  const rows: any[] = data?.data || [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Daily Expenses"
        subtitle="Record shop & operating expenses (Rent, Electricity, Tea/Staff, Hamali, Fuel) — auto-updates Cash-in-Hand & Net Profit"
        actions={
          <Link to="/accounts/profit-loss">
            <Button variant="outline" size="sm">
              View Net Profit in P&amp;L →
            </Button>
          </Link>
        }
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <Card className="p-3 border-t-2 border-t-rose-500 bg-gradient-to-br from-rose-50/70 to-white">
          <div className="text-[11px] font-medium text-slate-500">Today&apos;s Expenses</div>
          <div className="text-base sm:text-lg font-bold text-rose-700 mt-0.5">{formatINR(summary.todayExpenses)}</div>
          <div className="text-[10px] text-slate-400">Current day</div>
        </Card>
        <Card className="p-3 border-t-2 border-t-amber-500 bg-gradient-to-br from-amber-50/70 to-white">
          <div className="text-[11px] font-medium text-slate-500">This Month</div>
          <div className="text-base sm:text-lg font-bold text-amber-800 mt-0.5">{formatINR(summary.monthExpenses)}</div>
          <div className="text-[10px] text-slate-400">Monthly spend</div>
        </Card>
        <Card className="p-3 border-t-2 border-t-indigo-500 bg-gradient-to-br from-indigo-50/70 to-white">
          <div className="text-[11px] font-medium text-slate-500">Total FY Expenses</div>
          <div className="text-base sm:text-lg font-bold text-[#0f2942] mt-0.5">{formatINR(summary.totalExpenses)}</div>
          <div className="text-[10px] text-slate-400">Deducted in P&amp;L</div>
        </Card>
        <Card className="p-3 border-t-2 border-t-emerald-500 bg-gradient-to-br from-emerald-50/70 to-white">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium text-slate-500">Cash-in-Hand</span>
            <Wallet className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="text-base sm:text-lg font-bold text-emerald-700 mt-0.5">{formatINR(summary.cashInHand)}</div>
          <div className="text-[10px] text-slate-400">Bank/UPI: {formatINR(summary.bankBalance)}</div>
        </Card>
      </div>

      {/* Vyapar-style Simple Expense Entry */}
      <Card className="p-4 space-y-3 border-t-2 border-t-[#0284c7]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Record New Expense</h3>
          <span className="text-[11px] text-slate-500">No journal codes needed — updates Cash &amp; P&amp;L automatically</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {EXPENSE_CATEGORIES.map((cat) => {
            const active = form.category.trim().toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, category: cat === 'Other' ? '' : cat }))}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                  active
                    ? 'bg-[#0f2942] text-white border-[#0f2942]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-sky-50 hover:border-sky-300'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {errMsg && <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{errMsg}</div>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <InputField
            label="Category *"
            required
            placeholder="e.g. Tea / Staff, Rent..."
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          />
          <InputField
            label="Amount (₹) *"
            type="number"
            step="0.01"
            required
            placeholder="0.00"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
          />
          <InputField
            label="Expense Date"
            type="date"
            value={form.expenseDate}
            onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
          />
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Paid From</label>
            <div className="grid grid-cols-3 rounded-lg border border-slate-300 bg-slate-50 p-0.5 text-xs">
              {(['CASH', 'UPI', 'BANK'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setForm({ ...form, paymentMode: m })}
                  className={`py-1.5 font-semibold rounded-md cursor-pointer transition ${
                    form.paymentMode === m ? 'bg-[#0f2942] text-white' : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <InputField
            label="Notes / Paid To"
            placeholder="e.g. Auto hamali, tea bill..."
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
          <Button type="submit" disabled={saveMut.isPending} className="w-full justify-center">
            <Plus className="w-4 h-4" />
            {saveMut.isPending ? 'Saving...' : 'Add Expense'}
          </Button>
        </form>
      </Card>

      {/* Category Breakdown */}
      {breakdown.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-600">By Category:</span>
          <button
            type="button"
            onClick={() => setFilterCat('')}
            className={`px-2.5 py-1 rounded-full border cursor-pointer ${
              filterCat === '' ? 'bg-[#0f2942] text-white border-[#0f2942]' : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            All ({formatINR(summary.totalExpenses)})
          </button>
          {breakdown.map((b) => (
            <button
              key={b.category}
              type="button"
              onClick={() => setFilterCat(filterCat === b.category ? '' : b.category)}
              className={`px-2.5 py-1 rounded-full border cursor-pointer transition ${
                filterCat === b.category
                  ? 'bg-[#0f2942] text-white border-[#0f2942]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {b.category}: <strong>{formatINR(b.amount)}</strong>
            </button>
          ))}
        </div>
      )}

      {/* Expense Register (Mobile Cards + Desktop Table) */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-0 w-full sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search category or notes..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#0f2942]"
            />
          </div>
          <span className="text-xs text-slate-500">{rows.length} entries</span>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden space-y-2">
          {isLoading ? (
            <div className="py-6 text-center text-xs text-slate-400">Loading expenses...</div>
          ) : rows.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">No expenses recorded yet.</div>
          ) : (
            rows.map((r) => (
              <div
                key={r._id}
                className="p-3 rounded-xl border border-slate-200 border-l-4 border-l-rose-500 bg-slate-50/60 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-semibold text-slate-900">{r.debitAccount}</span>
                    <Badge tone="slate">{r.creditAccount}</Badge>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                    {formatDateIN(r.voucherDate)}
                    {r.narration ? ` · ${r.narration}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold text-sm text-rose-700">{formatINR(r.amount)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Delete expense "${r.debitAccount}" (${formatINR(r.amount)})?`)) {
                        deleteMut.mutate(r._id);
                      }
                    }}
                    className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer"
                    aria-label="Delete expense"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Notes</th>
                <th className="py-2.5 px-3">Paid From</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    No expenses recorded yet.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3">{formatDateIN(r.voucherDate)}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{r.debitAccount}</td>
                    <td className="py-2.5 px-3 text-slate-600">{r.narration || '-'}</td>
                    <td className="py-2.5 px-3">
                      <Badge tone="slate">{r.creditAccount}</Badge>
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-rose-700">{formatINR(r.amount)}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Delete expense "${r.debitAccount}" (${formatINR(r.amount)})?`)) {
                            deleteMut.mutate(r._id);
                          }
                        }}
                        className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer"
                        aria-label="Delete expense"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
