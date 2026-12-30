import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { api, apiUrl } from '../lib/api';
import { formatDateIN, formatINR } from '../lib/format';
import { Badge, Button, Card, InputField, PageHeader, PageTabs } from '../components/UI';

// ================= GST & TAX MODULE =================
export const GstModulePage: React.FC<{
  section: 'dashboard' | 'gstr3b' | 'b2b' | 'b2c' | 'hsn' | 'sales' | 'purchases' | 'slabs';
}> = ({ section }) => {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['gst-summary', from, to],
    queryFn: async () => (await api.get(`/reports/gst/summary?from=${from}&to=${to}`)).data,
  });

  if (isLoading || !data) return <div className="p-6 text-sm text-slate-500">Computing GST returns and HSN summaries...</div>;

  const { gstr3b, b2b, b2c, hsnSales, hsnPurchases, salesSlabs, purchaseSlabs, gstSalesRegister, gstPurchaseRegister } = data;

  const titles: Record<string, string> = {
    dashboard: 'GST Compliance Dashboard',
    gstr3b: 'GSTR-3B Summary (Preparation)',
    b2b: 'B2B Sales (Registered GSTIN)',
    b2c: 'B2C Sales (Unregistered)',
    hsn: 'HSN Summary (Sales & Purchases)',
    sales: 'GST Sales Register',
    purchases: 'GST Purchase Register',
    slabs: 'Tax Slab-wise Reports (5% / 12% / 18% / 28%)',
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={titles[section]}
        subtitle="Computed from finalized invoices and credit/debit adjustments. Note: Preparation & reconciliation report (not government-filed)."
      />
      <PageTabs
        tabs={[
          { label: 'GSTR-3B', to: '/gst/gstr3b' },
          { label: 'GST Overview', to: '/gst' },
          { label: 'B2B', to: '/gst/b2b' },
          { label: 'B2C', to: '/gst/b2c' },
          { label: 'HSN Summary', to: '/gst/hsn' },
          { label: 'GST Sales', to: '/gst/sales' },
          { label: 'GST Purchases', to: '/gst/purchases' },
          { label: 'Tax Slabs', to: '/gst/slabs' },
        ]}
      />

      <Card className="p-4 flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-44">
          <InputField label="From Date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="w-full sm:w-44">
          <InputField label="To Date" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <Button
          variant="outline"
          onClick={() => {
            setFrom('');
            setTo('');
          }}
        >
          Reset Dates
        </Button>
      </Card>

      {(section === 'dashboard' || section === 'gstr3b') && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="p-4 space-y-2 text-xs">
            <h3 className="font-bold text-sm text-slate-900">3.1 Outward Taxable Supplies</h3>
            <div className="flex justify-between"><span>Taxable Value:</span><strong>{formatINR(gstr3b.outwardSupplies.taxableValue)}</strong></div>
            <div className="flex justify-between"><span>CGST:</span><span>{formatINR(gstr3b.outwardSupplies.cgst)}</span></div>
            <div className="flex justify-between"><span>SGST:</span><span>{formatINR(gstr3b.outwardSupplies.sgst)}</span></div>
            <div className="flex justify-between"><span>IGST:</span><span>{formatINR(gstr3b.outwardSupplies.igst)}</span></div>
            <div className="flex justify-between border-t pt-1.5 font-bold"><span>Total Output Tax:</span><span>{formatINR(gstr3b.outwardSupplies.totalTax)}</span></div>
          </Card>
          <Card className="p-4 space-y-2 text-xs">
            <h3 className="font-bold text-sm text-slate-900">4. Eligible ITC (Purchases)</h3>
            <div className="flex justify-between"><span>Taxable Value:</span><strong>{formatINR(gstr3b.eligibleItc.taxableValue)}</strong></div>
            <div className="flex justify-between"><span>CGST:</span><span>{formatINR(gstr3b.eligibleItc.cgst)}</span></div>
            <div className="flex justify-between"><span>SGST:</span><span>{formatINR(gstr3b.eligibleItc.sgst)}</span></div>
            <div className="flex justify-between"><span>IGST:</span><span>{formatINR(gstr3b.eligibleItc.igst)}</span></div>
            <div className="flex justify-between border-t pt-1.5 font-bold"><span>Total ITC:</span><span>{formatINR(gstr3b.eligibleItc.totalTax)}</span></div>
          </Card>
          <Card className="p-4 space-y-2 text-xs bg-sky-50/50 border-sky-200">
            <h3 className="font-bold text-sm text-[#0f2942]">Net GST Liability (Output - ITC)</h3>
            <div className="flex justify-between"><span>Net CGST:</span><strong>{formatINR(gstr3b.netTaxPayable.cgst)}</strong></div>
            <div className="flex justify-between"><span>Net SGST:</span><strong>{formatINR(gstr3b.netTaxPayable.sgst)}</strong></div>
            <div className="flex justify-between"><span>Net IGST:</span><strong>{formatINR(gstr3b.netTaxPayable.igst)}</strong></div>
          </Card>
        </div>
      )}

      {(section === 'dashboard' || section === 'b2b') && (
        <Card className="p-4 overflow-x-auto">
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-sm font-semibold">B2B Sales Invoices ({b2b.summary.count})</h3>
            <Badge tone="blue">Total: {formatINR(b2b.summary.invoiceTotal)}</Badge>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-y">
              <tr>
                <th className="py-2 px-2">Invoice #</th>
                <th className="py-2 px-2">Date</th>
                <th className="py-2 px-2">Customer</th>
                <th className="py-2 px-2">GSTIN</th>
                <th className="py-2 px-2 text-right">Taxable</th>
                <th className="py-2 px-2 text-right">CGST</th>
                <th className="py-2 px-2 text-right">SGST</th>
                <th className="py-2 px-2 text-right">IGST</th>
                <th className="py-2 px-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {b2b.invoices.map((inv: any) => (
                <tr key={inv._id}>
                  <td className="py-2 px-2 font-mono">{inv.invoiceNumber}</td>
                  <td className="py-2 px-2">{formatDateIN(inv.invoiceDate)}</td>
                  <td className="py-2 px-2">{inv.customerName}</td>
                  <td className="py-2 px-2 font-mono">{inv.customerGstin}</td>
                  <td className="py-2 px-2 text-right">{formatINR(inv.taxableTotal)}</td>
                  <td className="py-2 px-2 text-right">{formatINR(inv.cgstTotal)}</td>
                  <td className="py-2 px-2 text-right">{formatINR(inv.sgstTotal)}</td>
                  <td className="py-2 px-2 text-right">{formatINR(inv.igstTotal)}</td>
                  <td className="py-2 px-2 text-right font-bold">{formatINR(inv.grandTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {(section === 'dashboard' || section === 'b2c') && (
        <Card className="p-4 overflow-x-auto">
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-sm font-semibold">B2C Sales Invoices ({b2c.summary.count})</h3>
            <Badge tone="slate">Total: {formatINR(b2c.summary.invoiceTotal)}</Badge>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-y">
              <tr>
                <th className="py-2 px-2">Invoice #</th>
                <th className="py-2 px-2">Date</th>
                <th className="py-2 px-2">Customer</th>
                <th className="py-2 px-2 text-right">Taxable</th>
                <th className="py-2 px-2 text-right">Tax</th>
                <th className="py-2 px-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {b2c.invoices.slice(0, 100).map((inv: any) => (
                <tr key={inv._id}>
                  <td className="py-2 px-2 font-mono">{inv.invoiceNumber}</td>
                  <td className="py-2 px-2">{formatDateIN(inv.invoiceDate)}</td>
                  <td className="py-2 px-2">{inv.customerName}</td>
                  <td className="py-2 px-2 text-right">{formatINR(inv.taxableTotal)}</td>
                  <td className="py-2 px-2 text-right">{formatINR(inv.taxTotal)}</td>
                  <td className="py-2 px-2 text-right font-bold">{formatINR(inv.grandTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {(section === 'dashboard' || section === 'hsn') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-4 overflow-x-auto">
            <h3 className="text-sm font-semibold mb-3">HSN Sales Summary</h3>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-y">
                <tr>
                  <th className="py-2 px-2">HSN</th>
                  <th className="py-2 px-2">GST%</th>
                  <th className="py-2 px-2 text-right">Qty</th>
                  <th className="py-2 px-2 text-right">Taxable</th>
                  <th className="py-2 px-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {hsnSales.map((h: any, i: number) => (
                  <tr key={i}>
                    <td className="py-2 px-2 font-mono">{h.hsnCode}</td>
                    <td className="py-2 px-2">{h.gstPercent}%</td>
                    <td className="py-2 px-2 text-right">{h.totalQty}</td>
                    <td className="py-2 px-2 text-right">{formatINR(h.taxableValue)}</td>
                    <td className="py-2 px-2 text-right font-bold">{formatINR(h.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card className="p-4 overflow-x-auto">
            <h3 className="text-sm font-semibold mb-3">HSN Purchase Summary</h3>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-y">
                <tr>
                  <th className="py-2 px-2">HSN</th>
                  <th className="py-2 px-2">GST%</th>
                  <th className="py-2 px-2 text-right">Qty</th>
                  <th className="py-2 px-2 text-right">Taxable</th>
                  <th className="py-2 px-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {hsnPurchases.map((h: any, i: number) => (
                  <tr key={i}>
                    <td className="py-2 px-2 font-mono">{h.hsnCode}</td>
                    <td className="py-2 px-2">{h.gstPercent}%</td>
                    <td className="py-2 px-2 text-right">{h.totalQty}</td>
                    <td className="py-2 px-2 text-right">{formatINR(h.taxableValue)}</td>
                    <td className="py-2 px-2 text-right font-bold">{formatINR(h.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {section === 'slabs' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="p-4 overflow-x-auto">
            <h3 className="text-sm font-semibold mb-3">Tax Slab-wise Sales</h3>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-y">
                <tr><th className="py-2 px-2">Slab</th><th className="py-2 px-2 text-right">Taxable</th><th className="py-2 px-2 text-right">Tax</th><th className="py-2 px-2 text-right">Total</th></tr>
              </thead>
              <tbody className="divide-y">
                {salesSlabs.map((s: any) => (
                  <tr key={s.gstPercent}>
                    <td className="py-2 px-2 font-bold">{s.gstPercent}% GST</td>
                    <td className="py-2 px-2 text-right">{formatINR(s.taxableValue)}</td>
                    <td className="py-2 px-2 text-right">{formatINR(s.totalTax)}</td>
                    <td className="py-2 px-2 text-right font-bold">{formatINR(s.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card className="p-4 overflow-x-auto">
            <h3 className="text-sm font-semibold mb-3">Tax Slab-wise Purchases</h3>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-y">
                <tr><th className="py-2 px-2">Slab</th><th className="py-2 px-2 text-right">Taxable</th><th className="py-2 px-2 text-right">Tax</th><th className="py-2 px-2 text-right">Total</th></tr>
              </thead>
              <tbody className="divide-y">
                {purchaseSlabs.map((s: any) => (
                  <tr key={s.gstPercent}>
                    <td className="py-2 px-2 font-bold">{s.gstPercent}% GST</td>
                    <td className="py-2 px-2 text-right">{formatINR(s.taxableValue)}</td>
                    <td className="py-2 px-2 text-right">{formatINR(s.totalTax)}</td>
                    <td className="py-2 px-2 text-right font-bold">{formatINR(s.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {section === 'sales' && (
        <Card className="p-4 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-y">
              <tr><th className="py-2 px-2">Invoice</th><th className="py-2 px-2">Date</th><th className="py-2 px-2">Party</th><th className="py-2 px-2">GSTIN</th><th className="py-2 px-2 text-right">Taxable</th><th className="py-2 px-2 text-right">Tax</th><th className="py-2 px-2 text-right">Total</th></tr>
            </thead>
            <tbody className="divide-y">
              {gstSalesRegister.map((d: any) => (
                <tr key={d._id}>
                  <td className="py-2 px-2 font-mono">{d.invoiceNumber}</td>
                  <td className="py-2 px-2">{formatDateIN(d.invoiceDate)}</td>
                  <td className="py-2 px-2">{d.customerName}</td>
                  <td className="py-2 px-2 font-mono">{d.customerGstin || '-'}</td>
                  <td className="py-2 px-2 text-right">{formatINR(d.taxableTotal)}</td>
                  <td className="py-2 px-2 text-right">{formatINR(d.taxTotal)}</td>
                  <td className="py-2 px-2 text-right font-bold">{formatINR(d.grandTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {section === 'purchases' && (
        <Card className="p-4 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-y">
              <tr><th className="py-2 px-2">Purchase #</th><th className="py-2 px-2">Date</th><th className="py-2 px-2">Supplier</th><th className="py-2 px-2">GSTIN</th><th className="py-2 px-2 text-right">Taxable</th><th className="py-2 px-2 text-right">Tax</th><th className="py-2 px-2 text-right">Total</th></tr>
            </thead>
            <tbody className="divide-y">
              {gstPurchaseRegister.map((d: any) => (
                <tr key={d._id}>
                  <td className="py-2 px-2 font-mono">{d.purchaseNumber}</td>
                  <td className="py-2 px-2">{formatDateIN(d.purchaseDate)}</td>
                  <td className="py-2 px-2">{d.supplierName}</td>
                  <td className="py-2 px-2 font-mono">{d.supplierGstin || '-'}</td>
                  <td className="py-2 px-2 text-right">{formatINR(d.taxableTotal)}</td>
                  <td className="py-2 px-2 text-right">{formatINR(d.taxTotal)}</td>
                  <td className="py-2 px-2 text-right font-bold">{formatINR(d.grandTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
};

// ================= GENERAL REPORTS MODULE =================
export const ReportsModulePage: React.FC<{ reportType: 'sales' | 'purchases' | 'stock' | 'site-wise' | 'vouchers' | 'profit' }> = ({
  reportType,
}) => {
  const apiType = reportType === 'profit' ? 'sales' : reportType;
  const { data } = useQuery({
    queryKey: ['report', apiType],
    queryFn: async () => (await api.get(`/reports/${apiType}`)).data,
  });

  const download = (format: 'xlsx' | 'csv') => {
    const token = localStorage.getItem('erp_token');
    const comp = localStorage.getItem('erp_company_id');
    const fy = localStorage.getItem('erp_fy_id');
    window.open(apiUrl(`/reports/${apiType}?format=${format}&token=${token}&x-company-id=${comp}&x-fy-id=${fy}`), '_blank');
  };

  const cols = data?.columns || [];
  const rows = data?.data || [];

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${reportType.replace('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase())} Report`}
        subtitle="Live database report with Excel (.xlsx) and CSV exports"
        actions={
          <>
            <Button variant="outline" onClick={() => download('csv')}>
              <Download className="w-4 h-4" /> Export CSV
            </Button>
            <Button onClick={() => download('xlsx')}>
              <Download className="w-4 h-4" /> Export Excel
            </Button>
          </>
        }
      />
      <PageTabs
        tabs={[
          { label: 'Sales', to: '/reports/sales' },
          { label: 'Purchases', to: '/reports/purchases' },
          { label: 'Stock', to: '/reports/stock' },
          { label: 'Site-wise', to: '/reports/site-wise' },
          { label: 'Vouchers', to: '/reports/vouchers' },
        ]}
      />

      <Card className="p-4 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
            <tr>
              {cols.map((c: any) => (
                <th key={c.key} className="py-2.5 px-3">
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.slice(0, 150).map((r: any, i: number) => (
              <tr key={i} className="hover:bg-slate-50">
                {cols.map((c: any) => (
                  <td key={c.key} className="py-2 px-3">
                    {typeof r[c.key] === 'number' && !['invoices', 'currentStock', 'minStockLevel'].includes(c.key)
                      ? formatINR(r[c.key])
                      : String(r[c.key] ?? '-')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
};
