import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { api } from '../lib/api';
import { formatDateIN, formatINR } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, Card, InputField, PageHeader, PageTabs, SelectField } from '../components/UI';

export const InventoryOverviewPage: React.FC<{ alertsOnly?: boolean }> = ({ alertsOnly = false }) => {
  const { industryProfile } = useAuth();
  const [search, setSearch] = useState('');
  const [serialQuery, setSerialQuery] = useState('');
  const [warrantyResults, setWarrantyResults] = useState<any[] | null>(null);
  const { data } = useQuery({
    queryKey: [alertsOnly ? 'low-stock' : 'inventory-overview', search],
    queryFn: async () =>
      alertsOnly
        ? { data: (await api.get('/inventory/low-stock')).data.data }
        : (await api.get(`/inventory?search=${encodeURIComponent(search)}`)).data,
  });

  const { data: expiring = [] } = useQuery({
    queryKey: ['expiring-batches'],
    queryFn: async () => (await api.get('/inventory/expiring?days=60')).data.data,
    enabled: industryProfile.enableBatchExpiry,
  });

  const handleWarrantyLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialQuery.trim()) return;
    const res = await api.get(`/sales/warranty-lookup?serial=${encodeURIComponent(serialQuery.trim())}`);
    setWarrantyResults(res.data.data || []);
  };

  const summary = data?.summary;
  const rows = data?.data || [];

  return (
    <div className="space-y-4">
      <PageHeader
        title={alertsOnly ? 'Minimum Stock Alerts' : 'Stock Overview & Valuation'}
        subtitle="Real-time inventory levels, godown stock distribution, and valuation"
      />
      <PageTabs
        tabs={[
          { label: 'All Stock', to: '/inventory' },
          { label: 'Low Stock Alerts', to: '/inventory/alerts' },
        ]}
      />

      {summary && !alertsOnly && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <Card className="p-3.5">
            <div className="text-xs text-slate-500">Total Products</div>
            <div className="text-lg font-bold">{summary.totalProducts}</div>
          </Card>
          <Card className="p-3.5">
            <div className="text-xs text-slate-500">Total Stock Qty</div>
            <div className="text-lg font-bold">{summary.totalQuantity}</div>
          </Card>
          <Card className="p-3.5">
            <div className="text-xs text-slate-500">Total Stock Value</div>
            <div className="text-lg font-bold">{formatINR(summary.totalValue)}</div>
          </Card>
          <Card className="p-3.5">
            <div className="text-xs text-slate-500">Low Stock Items</div>
            <div className="text-lg font-bold text-amber-600">{summary.lowStockCount}</div>
          </Card>
          <Card className="p-3.5">
            <div className="text-xs text-slate-500">Out of Stock</div>
            <div className="text-lg font-bold text-red-600">{summary.outOfStockCount}</div>
          </Card>
        </div>
      )}

      {industryProfile.enableBatchExpiry && (
        <Card className="p-4 border-amber-200 bg-amber-50/40 space-y-2">
          <h3 className="text-sm font-semibold text-amber-900">
            Near-Expiry &amp; Expired Batches (Next 60 Days) — {expiring.length} items
          </h3>
          {expiring.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
              {expiring.map((p: any) => (
                <div key={p._id} className="bg-white p-2.5 rounded border border-amber-200 flex justify-between">
                  <div>
                    <div className="font-semibold">{p.name}</div>
                    <div className="text-slate-500">Batch: {p.batchNo || '-'}</div>
                  </div>
                  <div className="text-right">
                    <Badge tone="red">{formatDateIN(p.expiryDate)}</Badge>
                    <div className="text-[11px] mt-0.5">Qty: {p.currentStock}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">No batches expiring within 60 days.</p>
          )}
        </Card>
      )}

      {industryProfile.enableSerialImei && (
        <Card className="p-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-800">Serial / IMEI Warranty Lookup</h3>
          <form onSubmit={handleWarrantyLookup} className="flex gap-2 max-w-md">
            <input
              value={serialQuery}
              onChange={(e) => setSerialQuery(e.target.value)}
              placeholder="Enter Serial or IMEI number..."
              className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <Button type="submit" size="sm">Lookup</Button>
          </form>
          {warrantyResults && (
            <div className="text-xs space-y-1.5">
              {warrantyResults.length === 0 && <p className="text-slate-500">No sold invoice found for that Serial/IMEI.</p>}
              {warrantyResults.map((inv: any) => (
                <div key={inv._id} className="p-2 bg-slate-50 border rounded flex justify-between">
                  <span>
                    <strong>{inv.invoiceNumber}</strong> — {inv.customerName} ({formatDateIN(inv.invoiceDate)})
                  </span>
                  <span className="font-medium">Total: {formatINR(inv.grandTotal)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <Card className="p-4">
        {!alertsOnly && (
          <div className="relative max-w-sm mb-4">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product or brand..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
              <tr>
                <th className="py-2.5 px-3">Code</th>
                <th className="py-2.5 px-3">Product</th>
                <th className="py-2.5 px-3">Brand</th>
                <th className="py-2.5 px-3 text-right">Min Level</th>
                <th className="py-2.5 px-3 text-right">Current Stock</th>
                <th className="py-2.5 px-3 text-right">Valuation</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.slice(0, 150).map((p: any) => {
                const val = Math.max(0, p.currentStock || 0) * (p.purchaseRate || p.salesRate || 0);
                return (
                  <tr key={p._id}>
                    <td className="py-2 px-3 font-mono">{p.productCode}</td>
                    <td className="py-2 px-3 font-medium">{p.name}</td>
                    <td className="py-2 px-3">{p.brand || '-'}</td>
                    <td className="py-2 px-3 text-right">{p.minStockLevel}</td>
                    <td className="py-2 px-3 text-right font-bold">{p.currentStock}</td>
                    <td className="py-2 px-3 text-right">{formatINR(val)}</td>
                    <td className="py-2 px-3">
                      <Badge tone={p.currentStock <= 0 ? 'red' : p.currentStock <= p.minStockLevel ? 'amber' : 'green'}>
                        {p.currentStock <= 0 ? 'Out of Stock' : p.currentStock <= p.minStockLevel ? 'Low Stock' : 'In Stock'}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

export const StockLedgerPage: React.FC<{ title?: string }> = ({ title = 'Stock Movement Ledger' }) => {
  const { data: movements = [] } = useQuery({
    queryKey: ['stock-ledger'],
    queryFn: async () => (await api.get('/inventory/ledger')).data.data,
  });

  return (
    <div>
      <PageHeader title={title} subtitle="Immutable audit trail of all stock inward, outward, adjustments, and transfers" />
      <Card className="p-4 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
            <tr>
              <th className="py-2.5 px-3">Date</th>
              <th className="py-2.5 px-3">Product</th>
              <th className="py-2.5 px-3">Type</th>
              <th className="py-2.5 px-3">Reference</th>
              <th className="py-2.5 px-3">Warehouse</th>
              <th className="py-2.5 px-3 text-right">In</th>
              <th className="py-2.5 px-3 text-right">Out</th>
              <th className="py-2.5 px-3 text-right">Prev</th>
              <th className="py-2.5 px-3 text-right">Updated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {movements.map((m: any) => (
              <tr key={m._id}>
                <td className="py-2 px-3">{formatDateIN(m.date)}</td>
                <td className="py-2 px-3 font-medium">{m.productId?.name || '-'}</td>
                <td className="py-2 px-3">
                  <Badge tone={m.quantityIn > 0 ? 'green' : 'amber'}>{m.transactionType}</Badge>
                </td>
                <td className="py-2 px-3 font-mono">{m.referenceNo}</td>
                <td className="py-2 px-3">{m.warehouseName}</td>
                <td className="py-2 px-3 text-right text-emerald-700 font-semibold">{m.quantityIn || '-'}</td>
                <td className="py-2 px-3 text-right text-rose-700 font-semibold">{m.quantityOut || '-'}</td>
                <td className="py-2 px-3 text-right">{m.previousStock}</td>
                <td className="py-2 px-3 text-right font-bold">{m.updatedStock}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
};

export const WarehousesPage: React.FC<{ focusType?: 'GODOWN' | 'RACK' }> = ({ focusType }) => {
  const qc = useQueryClient();
  const [form, setForm] = useState({ code: '', name: '', type: focusType || 'GODOWN', address: '' });
  const [whErr, setWhErr] = useState('');
  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: async () => (await api.get('/warehouses')).data.data,
  });
  const createMut = useMutation({
    mutationFn: async () => {
      setWhErr('');
      return api.post('/warehouses', form);
    },
    onSuccess: () => {
      setForm({ code: '', name: '', type: focusType || 'GODOWN', address: '' });
      qc.invalidateQueries({ queryKey: ['warehouses'] });
    },
    onError: (err: any) => setWhErr(err?.response?.data?.message || 'Failed to add location'),
  });

  return (
    <div>
      <PageHeader
        title={focusType === 'RACK' ? 'Rack & Thappi Management' : 'Godown & Showroom Management'}
        subtitle="Configure physical storage locations for your business inventory"
      />
      {whErr && (
        <div className="mb-3 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex flex-wrap items-center justify-between gap-2">
          <span>{whErr}</span>
          <Link to="/settings/subscription">
            <Button size="sm">Upgrade Plan →</Button>
          </Link>
        </div>
      )}
      <Card className="p-4 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        >
          <InputField label="Code" required placeholder="e.g. GODOWN3" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
          <InputField label="Name" required placeholder="e.g. Godown 3" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <SelectField label="Type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as any })}>
            <option value="SHOWROOM">SHOWROOM</option>
            <option value="GODOWN">GODOWN</option>
            <option value="RACK">RACK</option>
            <option value="THAPPI">THAPPI</option>
          </SelectField>
          <InputField label="Address / Zone" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <Button type="submit">Add Location</Button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
              <tr>
                <th className="py-2 px-3">Code</th>
                <th className="py-2 px-3">Location Name</th>
                <th className="py-2 px-3">Type</th>
                <th className="py-2 px-3">Address / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {warehouses.map((w: any) => (
                <tr key={w._id}>
                  <td className="py-2 px-3 font-mono font-semibold">{w.code}</td>
                  <td className="py-2 px-3 font-medium">{w.name}</td>
                  <td className="py-2 px-3">
                    <Badge tone="blue">{w.type}</Badge>
                  </td>
                  <td className="py-2 px-3 text-slate-500">{w.address || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

export const StockAdjustmentPage: React.FC = () => {
  const qc = useQueryClient();
  const [adj, setAdj] = useState({ productId: '', warehouseId: '', direction: 'IN', quantity: 1, remarks: 'Physical count verification' });
  const [trf, setTrf] = useState({ productId: '', fromWarehouseId: '', toWarehouseId: '', quantity: 1, remarks: 'Inter-godown transfer' });
  const [msg, setMsg] = useState('');

  const { data: products = [] } = useQuery({
    queryKey: ['products-dropdown'],
    queryFn: async () => (await api.get('/products?limit=200&activeOnly=true')).data.data,
  });
  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: async () => (await api.get('/warehouses')).data.data,
  });

  const adjMut = useMutation({
    mutationFn: async () => api.post('/inventory/adjustment', adj),
    onSuccess: () => {
      setMsg('Physical stock adjustment saved.');
      qc.invalidateQueries({ queryKey: ['stock-ledger'] });
      qc.invalidateQueries({ queryKey: ['inventory-overview'] });
    },
  });

  const trfMut = useMutation({
    mutationFn: async () => api.post('/inventory/transfer', trf),
    onSuccess: () => {
      setMsg('Stock transfer completed.');
      qc.invalidateQueries({ queryKey: ['stock-ledger'] });
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Physical Stock Adjustment & Transfer" subtitle="Adjust inventory counts or move stock between showroom, godowns, racks, and thappi" />
      {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-700">{msg}</div>}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-3">
          <h3 className="text-sm font-semibold">Physical Stock Adjustment</h3>
          <SelectField label="Product" value={adj.productId} onChange={(e) => setAdj({ ...adj, productId: e.target.value })}>
            <option value="">-- Select Product --</option>
            {products.map((p: any) => (
              <option key={p._id} value={p._id}>
                {p.name} (Stock: {p.currentStock})
              </option>
            ))}
          </SelectField>
          <SelectField label="Warehouse" value={adj.warehouseId} onChange={(e) => setAdj({ ...adj, warehouseId: e.target.value })}>
            <option value="">Default Warehouse</option>
            {warehouses.map((w: any) => (
              <option key={w._id} value={w._id}>
                {w.name}
              </option>
            ))}
          </SelectField>
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="Direction" value={adj.direction} onChange={(e) => setAdj({ ...adj, direction: e.target.value })}>
              <option value="IN">Stock Add (+)</option>
              <option value="OUT">Stock Deduct (-)</option>
            </SelectField>
            <InputField label="Quantity" type="number" step="0.01" value={adj.quantity} onChange={(e) => setAdj({ ...adj, quantity: Number(e.target.value) })} />
          </div>
          <InputField label="Remarks" value={adj.remarks} onChange={(e) => setAdj({ ...adj, remarks: e.target.value })} />
          <Button disabled={!adj.productId || adjMut.isPending} onClick={() => adjMut.mutate()}>
            Apply Adjustment
          </Button>
        </Card>

        <Card className="p-4 space-y-3">
          <h3 className="text-sm font-semibold">Inter-Location Stock Transfer</h3>
          <SelectField label="Product" value={trf.productId} onChange={(e) => setTrf({ ...trf, productId: e.target.value })}>
            <option value="">-- Select Product --</option>
            {products.map((p: any) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </SelectField>
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="From Location" value={trf.fromWarehouseId} onChange={(e) => setTrf({ ...trf, fromWarehouseId: e.target.value })}>
              <option value="">-- Select --</option>
              {warehouses.map((w: any) => (
                <option key={w._id} value={w._id}>
                  {w.name}
                </option>
              ))}
            </SelectField>
            <SelectField label="To Location" value={trf.toWarehouseId} onChange={(e) => setTrf({ ...trf, toWarehouseId: e.target.value })}>
              <option value="">-- Select --</option>
              {warehouses.map((w: any) => (
                <option key={w._id} value={w._id}>
                  {w.name}
                </option>
              ))}
            </SelectField>
          </div>
          <InputField label="Quantity" type="number" step="0.01" value={trf.quantity} onChange={(e) => setTrf({ ...trf, quantity: Number(e.target.value) })} />
          <InputField label="Remarks" value={trf.remarks} onChange={(e) => setTrf({ ...trf, remarks: e.target.value })} />
          <Button disabled={!trf.productId || !trf.fromWarehouseId || !trf.toWarehouseId || trfMut.isPending} onClick={() => trfMut.mutate()}>
            Transfer Stock
          </Button>
        </Card>
      </div>
    </div>
  );
};
