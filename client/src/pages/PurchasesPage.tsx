import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronUp, FileDown, Plus, Search, Trash2 } from 'lucide-react';
import { api, apiUrl } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { calculateAreaMetrics, convertLineItemOnSizeUnitChange, convertLineItemOnUnitChange, formatDateIN, formatINR, getRateHeaderLabel, isSqFtUnit, isSqMtrUnit, resolveSizeUnit, toInputDate } from '../lib/format';
import {
  Badge,
  Button,
  Card,
  InputField,
  Modal,
  PageHeader,
  SearchableOption,
  SearchableSelect,
  SelectField,
} from '../components/UI';

const toNumOrEmpty = (v: string) => (v === '' ? '' : Number(v));

export const PurchaseFormPage: React.FC = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { industryProfile } = useAuth();

  const makeBlankItem = () => ({
    productId: '',
    productName: '',
    hsnCode: '',
    unit: industryProfile.defaultUnit || 'Sq.Mtr.',
    sizeA: '',
    sizeB: '',
    sizeUnit: resolveSizeUnit(undefined, industryProfile.defaultUnit),
    quantity: '',
    rate: '',
    discountPercent: '',
    gstPercent: 18,
  });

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
    cartage: '',
    note: '',
  });
  const [items, setItems] = useState<any[]>([makeBlankItem()]);
  const [expandedItemIdx, setExpandedItemIdx] = useState<number>(0);
  const [err, setErr] = useState('');

  // Quick Add Supplier Modal
  const [quickSuppOpen, setQuickSuppOpen] = useState(false);
  const [quickSuppErr, setQuickSuppErr] = useState('');
  const [quickSuppForm, setQuickSuppForm] = useState({
    code: '',
    name: '',
    phone: '',
    gstin: '',
    state: 'Maharashtra',
    stateCode: '27',
    addressLine1: '',
    addressLine2: '',
  });

  // Quick Add Product Modal
  const [quickProdOpen, setQuickProdOpen] = useState(false);
  const [quickProdTargetIdx, setQuickProdTargetIdx] = useState(0);
  const [quickProdErr, setQuickProdErr] = useState('');
  const [quickProdForm, setQuickProdForm] = useState({
    productCode: '',
    name: '',
    brand: '',
    hsnCode: '',
    unit: industryProfile.defaultUnit || 'Sq.Mtr.',
    purchaseRate: '0',
    salesRate: '0',
    gstPercent: '18',
    sizeA: '0',
    sizeB: '0',
    sizeUnit: resolveSizeUnit(undefined, industryProfile.defaultUnit),
    openingQty: '0',
  });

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

  const supplierOptions: SearchableOption[] = useMemo(
    () =>
      (suppliers || []).map((s: any) => ({
        value: s._id,
        label: s.name,
        subLabel: s.gstin || s.phone || s.code || '',
        searchText: [s.name, s.code, s.gstin, s.phone, s.state].filter(Boolean).join(' '),
      })),
    [suppliers],
  );

  const productOptions: SearchableOption[] = useMemo(() => {
    const seen = new Set<string>();
    const opts: SearchableOption[] = [];
    for (const p of products || []) {
      const dims = p.sizeA > 0 && p.sizeB > 0 ? ` (${p.sizeA}x${p.sizeB})` : '';
      const label = `${p.brand ? `${p.brand} ` : ''}${p.name}${dims}`.replace(/\s+/g, ' ').trim();
      const dedupeKey = label.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      opts.push({
        value: p._id,
        label,
        subLabel: `₹${p.purchaseRate || p.salesRate || 0}`,
        searchText: [p.productCode, p.brand, p.name, p.hsnCode, p.dimensionsText].filter(Boolean).join(' '),
      });
    }
    return opts;
  }, [products]);

  const applySupplier = (s: any) => {
    setForm((f: any) => ({
      ...f,
      supplierId: s._id,
      supplierName: s.name,
      supplierGstin: s.gstin || '',
      supplierAddress: [s.addressLine1, s.addressLine2].filter(Boolean).join(', '),
      state: s.state || 'Maharashtra',
      stateCode: s.stateCode || '27',
    }));
  };

  const handleSupplierSelect = (supplierId: string) => {
    if (!supplierId) {
      setForm((f: any) => ({ ...f, supplierId: '' }));
      return;
    }
    const s = suppliers.find((x: any) => x._id === supplierId);
    if (s) applySupplier(s);
  };

  const openQuickSupplierModal = (prefillName = '') => {
    setQuickSuppErr('');
    setQuickSuppForm({
      code: `S-${Date.now().toString().slice(-5)}`,
      name: prefillName || form.supplierName || '',
      phone: '',
      gstin: form.supplierGstin || '',
      state: form.state || 'Maharashtra',
      stateCode: form.stateCode || '27',
      addressLine1: form.supplierAddress || '',
      addressLine2: '',
    });
    setQuickSuppOpen(true);
  };

  const createSupplierMut = useMutation({
    mutationFn: async () => api.post('/suppliers', { ...quickSuppForm, isActive: true }),
    onSuccess: (res) => {
      const created = res.data.data;
      qc.setQueryData(['suppliers-dropdown'], (old: any) => (Array.isArray(old) ? [created, ...old] : [created]));
      qc.invalidateQueries({ queryKey: ['suppliers-dropdown'] });
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      applySupplier(created);
      setQuickSuppOpen(false);
    },
    onError: (e: any) => setQuickSuppErr(e?.response?.data?.message || 'Failed to create supplier'),
  });

  const applyProduct = (idx: number, p: any) => {
    setItems((prev) =>
      prev.map((row, i) =>
        i === idx
          ? {
              ...row,
              productId: p._id,
              productName: `${p.brand ? `${p.brand} ` : ''}${p.name}`.trim(),
              hsnCode: p.hsnCode || '',
              unit: p.unit || industryProfile.defaultUnit || 'Sq.Mtr.',
              sizeA: p.sizeA || '',
              sizeB: p.sizeB || '',
              sizeUnit: resolveSizeUnit(p.sizeUnit, p.unit),
              quantity: Number(row.quantity) > 0 ? row.quantity : 1,
              rate: p.purchaseRate || p.salesRate || '',
              gstPercent: [0, 5, 12, 18, 28].includes(Number(p.gstPercent)) ? Number(p.gstPercent) : 18,
            }
          : row,
      ),
    );
  };

  const handleProductSelect = (idx: number, productId: string) => {
    if (!productId) {
      setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, productId: '' } : row)));
      return;
    }
    const p = products.find((x: any) => x._id === productId);
    if (p) applyProduct(idx, p);
  };

  const openQuickProductModal = (idx: number, prefillName = '') => {
    setQuickProdTargetIdx(idx);
    setQuickProdErr('');
    const row = items[idx];
    setQuickProdForm({
      productCode: `P-${Date.now().toString().slice(-5)}`,
      name: prefillName || row?.productName || '',
      brand: '',
      hsnCode: row?.hsnCode || '',
      unit: row?.unit || industryProfile.defaultUnit || 'Sq.Mtr.',
      purchaseRate: String(row?.rate || 0),
      salesRate: String(row?.rate || 0),
      gstPercent: String(row?.gstPercent ?? 18),
      sizeA: String(row?.sizeA || 0),
      sizeB: String(row?.sizeB || 0),
      sizeUnit: resolveSizeUnit(row?.sizeUnit, row?.unit),
      openingQty: '0',
    });
    setQuickProdOpen(true);
  };

  const createProductMut = useMutation({
    mutationFn: async () =>
      api.post('/products', {
        productCode: quickProdForm.productCode.trim(),
        name: quickProdForm.name.trim(),
        brand: quickProdForm.brand.trim(),
        hsnCode: quickProdForm.hsnCode.trim(),
        unit: quickProdForm.unit || industryProfile.defaultUnit || 'Sq.Mtr.',
        purchaseRate: Number(quickProdForm.purchaseRate) || 0,
        salesRate: Number(quickProdForm.salesRate) || 0,
        gstPercent: Number(quickProdForm.gstPercent) || 18,
        sizeA: Number(quickProdForm.sizeA) || 0,
        sizeB: Number(quickProdForm.sizeB) || 0,
        sizeUnit: quickProdForm.sizeUnit || 'ft',
        openingQty: Number(quickProdForm.openingQty) || 0,
        isService: !industryProfile.trackInventory,
        isActive: true,
      }),
    onSuccess: (res) => {
      const created = res.data.data;
      qc.setQueryData(['products-dropdown'], (old: any) => (Array.isArray(old) ? [created, ...old] : [created]));
      qc.invalidateQueries({ queryKey: ['products-dropdown'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      applyProduct(quickProdTargetIdx, created);
      setQuickProdOpen(false);
    },
    onError: (e: any) => setQuickProdErr(e?.response?.data?.message || 'Failed to create product'),
  });

  const updateItem = (idx: number, field: string, value: any) => {
    setItems((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        if (field === 'unit') {
          return convertLineItemOnUnitChange(r, String(value || ''));
        }
        if (field === 'sizeUnit') {
          return convertLineItemOnSizeUnitChange(r, value as 'ft' | 'm');
        }
        return { ...r, [field]: value };
      }),
    );
  };

  const handleAddItemRow = () => {
    const newIndex = items.length;
    setItems((prev) => [...prev, makeBlankItem()]);
    setExpandedItemIdx(newIndex);
  };

  const handleRemoveItem = (idx: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
    setExpandedItemIdx((prevIdx) => {
      if (prevIdx === idx) return Math.max(0, items.length - 2);
      if (prevIdx > idx) return prevIdx - 1;
      return prevIdx;
    });
  };

  // Instant integer-paise calculation preview matching backend GST calculator
  const calc = useMemo(() => {
    let taxablePaise = 0;
    let cgstPaise = 0;
    let sgstPaise = 0;
    const slabMap = new Map<number, { taxablePaise: number; cgstPaise: number; sgstPaise: number }>();

    const byRowIdx = items.map((row) => {
      const qty = Number(row.quantity) || 0;
      const area = calculateAreaMetrics(row.sizeA, row.sizeB, qty, row.sizeUnit, row.unit);
      const sqMtr = area.sqMtr;
      const useSqFt = isSqFtUnit(row.unit) && area.sqFt > 0;
      const useSqMtr = !useSqFt && isSqMtrUnit(row.unit) && sqMtr > 0;
      const billableQty = useSqFt ? area.sqFt : useSqMtr ? sqMtr : qty;
      const ratePaise = Math.round((Number(row.rate) || 0) * 100);
      const grossPaise = Math.round(billableQty * ratePaise);
      const discPaise = Math.round((grossPaise * (Number(row.discountPercent) || 0)) / 100);
      const lineTaxablePaise = Math.max(0, grossPaise - discPaise);
      const gstPct = Number(row.gstPercent) || 0;
      const lineTaxPaise = Math.round((lineTaxablePaise * gstPct) / 100);
      const lineCgstPaise = Math.floor(lineTaxPaise / 2);
      const lineSgstPaise = lineTaxPaise - lineCgstPaise;
      const lineTotalPaise = lineTaxablePaise + lineTaxPaise;

      if (qty > 0 && (row.productName?.trim() || ratePaise > 0)) {
        taxablePaise += lineTaxablePaise;
        cgstPaise += lineCgstPaise;
        sgstPaise += lineSgstPaise;
        const slab = slabMap.get(gstPct) || { taxablePaise: 0, cgstPaise: 0, sgstPaise: 0 };
        slab.taxablePaise += lineTaxablePaise;
        slab.cgstPaise += lineCgstPaise;
        slab.sgstPaise += lineSgstPaise;
        slabMap.set(gstPct, slab);
      }

      return {
        sqFt: area.sqFt,
        sqMtr,
        sizeUnit: area.sizeUnit,
        taxable: lineTaxablePaise / 100,
        cgst: lineCgstPaise / 100,
        sgst: lineSgstPaise / 100,
        total: lineTotalPaise / 100,
      };
    });

    const cartagePaise = Math.round((Number(form.cartage) || 0) * 100);
    const totalGstPaise = cgstPaise + sgstPaise;
    const grandTotalPaise = taxablePaise + totalGstPaise + cartagePaise;

    return {
      byRowIdx,
      taxableTotal: taxablePaise / 100,
      cgstTotal: cgstPaise / 100,
      sgstTotal: sgstPaise / 100,
      taxTotal: totalGstPaise / 100,
      cartage: cartagePaise / 100,
      grandTotal: grandTotalPaise / 100,
      slabs: Array.from(slabMap.entries())
        .sort(([a], [b]) => a - b)
        .map(([gstPercent, s]) => ({
          gstPercent,
          taxableValue: s.taxablePaise / 100,
          cgstAmount: s.cgstPaise / 100,
          sgstAmount: s.sgstPaise / 100,
          taxAmount: (s.cgstPaise + s.sgstPaise) / 100,
        })),
    };
  }, [items, form.cartage]);

  const formTaxRates = Array.from(new Set(items.map((it) => Number(it.gstPercent || 0)).filter((r) => r > 0)));
  const halfPct = formTaxRates.length === 1 ? formTaxRates[0] / 2 : 9;

  const saveMut = useMutation({
    mutationFn: async () => {
      setErr('');
      if (!form.supplierName.trim()) {
        throw new Error('Please select or enter a supplier name.');
      }
      const normalizedItems = items
        .filter((it) => it.productName.trim() && Number(it.quantity) > 0)
        .map((it) => ({
          ...it,
          productId: it.productId || undefined,
          productName: it.productName.trim(),
          sizeA: Number(it.sizeA) || 0,
          sizeB: Number(it.sizeB) || 0,
          sizeUnit: resolveSizeUnit(it.sizeUnit, it.unit),
          quantity: Number(it.quantity) || 0,
          rate: Number(it.rate) || 0,
          discountPercent: Number(it.discountPercent) || 0,
          gstPercent: Number(it.gstPercent || 0),
        }));
      if (normalizedItems.length === 0) {
        throw new Error('Please add at least one item with quantity greater than 0.');
      }
      return api.post('/purchases', {
        ...form,
        supplierId: form.supplierId || undefined,
        supplierName: form.supplierName.trim(),
        cartage: Number(form.cartage) || 0,
        items: normalizedItems,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['purchases'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      navigate('/purchases');
    },
    onError: (e: any) => setErr(e?.response?.data?.message || e?.message || 'Failed to save purchase'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#0f2942]">Purchases · Purchase Invoice</h1>
          <p className="text-xs text-slate-500">
            Record supplier purchase bills, calculate Input GST (ITC), and update supplier ledger
          </p>
        </div>
        <Link to="/purchases">
          <Button size="sm" variant="outline">
            Purchase History
          </Button>
        </Link>
      </div>

      {err && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">{err}</div>}

      {/* Live Purchase Receipt Sheet */}
      <div className="bg-white border-2 border-[#0f2942] rounded-2xl shadow-md overflow-hidden">
        {/* Masthead Bar */}
        <div className="bg-[#0f2942] text-white px-3.5 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-0.5 rounded bg-white text-[#0f2942] text-xs font-extrabold uppercase tracking-wider">
              Purchase Bill
            </span>
            <span className="text-xs text-sky-200 hidden sm:inline">ITC &amp; Supplier Ledger Entry</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1.5 bg-white/10 rounded-lg px-2 py-1 border border-white/15">
              <span className="text-[11px] text-sky-200">SUPP BILL #:</span>
              <input
                placeholder="Optional"
                value={form.supplierInvoiceNo}
                onChange={(e) => setForm({ ...form, supplierInvoiceNo: e.target.value })}
                className="bg-transparent text-white placeholder:text-sky-200/50 text-xs font-semibold w-24 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1.5 bg-white/10 rounded-lg px-2 py-1 border border-white/15">
              <span className="text-[11px] text-sky-200">DATE:</span>
              <input
                type="date"
                value={form.purchaseDate}
                onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                className="bg-transparent text-white text-xs font-semibold focus:outline-none [color-scheme:dark]"
              />
            </div>
          </div>
        </div>

        {/* Supplier & Logistics Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3.5 sm:p-5 bg-slate-50/70 border-b border-slate-200">
          <div className="lg:col-span-7 p-3 rounded-xl bg-white border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Purchase From (Supplier)
              </span>
              <button
                type="button"
                onClick={() => openQuickSupplierModal()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284c7] hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add New Supplier
              </button>
            </div>
            <SearchableSelect
              placeholder="Search supplier by name, GSTIN, code or phone..."
              value={form.supplierId}
              onChange={handleSupplierSelect}
              onAddNew={(typed) => openQuickSupplierModal(typed)}
              addNewLabel="Add New Supplier"
              emptyText="No matching suppliers found"
              options={supplierOptions}
            />
            <input
              placeholder="Supplier / Party Name *"
              required
              value={form.supplierName}
              onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0f2942]"
            />
            <input
              placeholder="Supplier address / city..."
              value={form.supplierAddress}
              onChange={(e) => setForm({ ...form, supplierAddress: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs text-slate-700 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
            />
            <div className="grid grid-cols-12 gap-2">
              <input
                placeholder="Supplier GSTIN"
                value={form.supplierGstin}
                onChange={(e) => setForm({ ...form, supplierGstin: e.target.value.toUpperCase() })}
                className="col-span-12 sm:col-span-6 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
              />
              <input
                placeholder="State"
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="col-span-8 sm:col-span-4 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
              />
              <input
                placeholder="Code"
                value={form.stateCode}
                onChange={(e) => setForm({ ...form, stateCode: e.target.value })}
                className="col-span-4 sm:col-span-2 px-2.5 py-1.5 text-xs text-center font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
              />
            </div>
          </div>

          <div className="lg:col-span-5 p-3 rounded-xl bg-white border border-slate-200 space-y-2.5 text-xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
              Payment &amp; Logistics
            </span>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-slate-600 font-medium">Payment Mode:</span>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                {(['CREDIT', 'CASH'] as const).map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setForm({ ...form, paymentMode: pm })}
                    className={`px-3 py-1 rounded-md font-semibold cursor-pointer transition ${
                      form.paymentMode === pm ? 'bg-[#0f2942] text-white' : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    {pm === 'CREDIT' ? 'Credit' : 'Cash'}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <InputField
                label="Transport / L.R. No"
                placeholder="Optional"
                value={form.transport}
                onChange={(e) => setForm({ ...form, transport: e.target.value })}
              />
              <InputField
                label="Cartage / Freight (₹)"
                type="number"
                step="0.01"
                placeholder="0"
                value={form.cartage}
                onChange={(e) => setForm({ ...form, cartage: toNumOrEmpty(e.target.value) })}
              />
            </div>
            <InputField
              label="Remarks / Note"
              placeholder="Optional purchase note..."
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
            />
          </div>
        </div>

        {/* Purchase Line Items / Particulars */}
        <div className="p-3.5 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">Purchase Items</span>
              <Badge tone="blue">{items.length}</Badge>
              <Badge tone="slate">{industryProfile.shortLabel}</Badge>
            </div>
            <Button size="sm" variant="outline" onClick={handleAddItemRow}>
              <Plus className="w-3.5 h-3.5" /> Add Item
            </Button>
          </div>

          {/* Mobile Collapsible Cards (descending newest-first) */}
          <div className="md:hidden space-y-2.5">
            {items
              .map((_, i) => i)
              .reverse()
              .map((idx) => {
                const row = items[idx];
                const isExpanded = expandedItemIdx === idx;
                const rowCalc = calc.byRowIdx[idx];
                const sq = rowCalc?.sqMtr > 0 ? rowCalc.sqMtr.toFixed(3) : '-';

                if (!isExpanded) {
                  return (
                    <div
                      key={idx}
                      onClick={() => setExpandedItemIdx(idx)}
                      className="p-2.5 rounded-xl border border-slate-200 border-l-4 border-l-sky-500 bg-white flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-sky-100 text-[#0f2942] font-mono font-semibold text-[11px] shrink-0">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {row.productName || 'Tap to select product...'}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            Qty {row.quantity || 0} × ₹{Number(row.rate || 0).toFixed(2)} · GST {row.gstPercent}%
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-bold text-[#0f2942]">{formatINR(rowCalc?.total || 0)}</span>
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveItem(idx);
                            }}
                            className="p-1 text-red-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={idx} className="p-3 rounded-xl border border-sky-200 border-t-2 border-t-[#0284c7] bg-sky-50/30 space-y-2.5 text-xs">
                    <div onClick={() => setExpandedItemIdx(-1)} className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="px-1.5 py-0.5 rounded bg-[#0f2942] text-white font-mono font-semibold text-[11px]">
                        Item #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-[#0f2942]">{formatINR(rowCalc?.total || 0)}</span>
                        <ChevronUp className="w-4 h-4 text-slate-500" />
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveItem(idx);
                            }}
                            className="p-1 text-red-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <SearchableSelect
                      label="Product"
                      placeholder="Type product name, size or code..."
                      value={row.productId}
                      onChange={(val) => handleProductSelect(idx, val)}
                      onAddNew={(typed) => openQuickProductModal(idx, typed)}
                      addNewLabel="Add New Product"
                      emptyText="No matching products found"
                      options={productOptions}
                    />
                    <input
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                      placeholder="Item description"
                      value={row.productName}
                      onChange={(e) => updateItem(idx, 'productName', e.target.value)}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-0.5">HSN</label>
                        <input
                          placeholder="HSN"
                          className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                          value={row.hsnCode}
                          onChange={(e) => updateItem(idx, 'hsnCode', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-0.5">Unit</label>
                        <select
                          className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                          value={row.unit}
                          onChange={(e) => updateItem(idx, 'unit', e.target.value)}
                        >
                          <option value="Sq.Ft.">Sq.Ft.</option>
                          <option value="Sq.Mtr.">Sq.Mtr.</option>
                          <option value="nos">nos</option>
                          <option value="PCS">PCS</option>
                          <option value="BOX">BOX</option>
                          <option value="HRS">HRS</option>
                        </select>
                      </div>
                      {industryProfile.enableDimensions && (
                        <>
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-0.5">
                              Size A ({resolveSizeUnit(row.sizeUnit, row.unit)})
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              placeholder="0"
                              className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                              value={row.sizeA}
                              onChange={(e) => updateItem(idx, 'sizeA', toNumOrEmpty(e.target.value))}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-0.5">
                              Size B ({resolveSizeUnit(row.sizeUnit, row.unit)})
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              placeholder="0"
                              className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                              value={row.sizeB}
                              onChange={(e) => updateItem(idx, 'sizeB', toNumOrEmpty(e.target.value))}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-0.5">Size Unit</label>
                            <select
                              className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                              value={resolveSizeUnit(row.sizeUnit, row.unit)}
                              onChange={(e) => updateItem(idx, 'sizeUnit', e.target.value as 'ft' | 'm')}
                            >
                              <option value="ft">Feet (÷10.7639)</option>
                              <option value="m">Meters (m)</option>
                            </select>
                          </div>
                        </>
                      )}
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-0.5">
                          Qty {industryProfile.enableDimensions && sq !== '-' ? `(${rowCalc?.sqFt > 0 ? `${rowCalc.sqFt.toFixed(2)} SqFt → ` : ''}${sq} SqM)` : ''}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="0"
                          className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                          value={row.quantity}
                          onChange={(e) => updateItem(idx, 'quantity', toNumOrEmpty(e.target.value))}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-0.5">
                          {isSqFtUnit(row.unit) ? 'Rate in Feet (₹)' : 'Rate (₹)'}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="0"
                          className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                          value={row.rate}
                          onChange={(e) => updateItem(idx, 'rate', toNumOrEmpty(e.target.value))}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-0.5">Discount %</label>
                        <input
                          type="number"
                          step="0.1"
                          placeholder="0"
                          className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                          value={row.discountPercent}
                          onChange={(e) => updateItem(idx, 'discountPercent', toNumOrEmpty(e.target.value))}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-0.5">GST %</label>
                        <select
                          className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                          value={row.gstPercent}
                          onChange={(e) => updateItem(idx, 'gstPercent', Number(e.target.value))}
                        >
                          <option value={0}>0%</option>
                          <option value={5}>5%</option>
                          <option value={12}>12%</option>
                          <option value={18}>18%</option>
                          <option value={28}>28%</option>
                        </select>
                      </div>
                      <div className="col-span-2 grid grid-cols-2 gap-2">
                        <div className="px-2.5 py-1.5 rounded bg-sky-50/80 border border-sky-200 flex items-center justify-between text-[11px] text-[#0f2942]">
                          <span>CGST ({Number(row.gstPercent || 0) / 2}%)</span>
                          <strong>{formatINR(rowCalc?.cgst || 0)}</strong>
                        </div>
                        <div className="px-2.5 py-1.5 rounded bg-sky-50/80 border border-sky-200 flex items-center justify-between text-[11px] text-[#0f2942]">
                          <span>SGST ({Number(row.gstPercent || 0) / 2}%)</span>
                          <strong>{formatINR(rowCalc?.sgst || 0)}</strong>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pt-1.5 border-t border-sky-200/70">
                      <Button type="button" size="sm" variant="outline" className="flex-1 justify-center" onClick={() => setExpandedItemIdx(-1)}>
                        Minimize
                      </Button>
                      <Button type="button" size="sm" variant="secondary" className="flex-1 justify-center" onClick={handleAddItemRow}>
                        <Plus className="w-3.5 h-3.5" /> Add Another
                      </Button>
                    </div>
                  </div>
                );
              })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs text-left min-w-[780px]">
              <thead className="bg-slate-50 border-y border-slate-200 text-slate-600 uppercase">
                <tr>
                  <th className="py-2 px-2 w-56">Product</th>
                  <th className="py-2 px-2 w-24">HSN</th>
                  <th className="py-2 px-2 w-20">Unit</th>
                  {industryProfile.enableDimensions && (
                    <>
                      <th className="py-2 px-2 w-16">SizeA</th>
                      <th className="py-2 px-2 w-16">SizeB</th>
                      <th className="py-2 px-1 w-14">ft/m</th>
                    </>
                  )}
                  <th className="py-2 px-2 w-16">Qty</th>
                  {industryProfile.enableDimensions && (
                    <th className="py-2 px-2 w-20">{items.some((it) => isSqFtUnit(it.unit)) ? 'Sqft/Mtr' : 'Sq.Mtr'}</th>
                  )}
                  <th className="py-2 px-2 w-24">{getRateHeaderLabel(items)}</th>
                  <th className="py-2 px-2 w-16">Dis%</th>
                  <th className="py-2 px-2 w-16">GST%</th>
                  <th className="py-2 px-2 text-right w-24">CGST ({halfPct}%)</th>
                  <th className="py-2 px-2 text-right w-24">SGST ({halfPct}%)</th>
                  <th className="py-2 px-2 text-right w-24">Total</th>
                  <th className="py-2 px-1"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row, idx) => {
                  const rowCalc = calc.byRowIdx[idx];
                  const sq = rowCalc?.sqMtr > 0 ? rowCalc.sqMtr.toFixed(3) : '-';
                  return (
                    <tr key={idx}>
                      <td className="py-2 px-1">
                        <div className="space-y-1">
                          <SearchableSelect
                            compact
                            dropdownMinWidth={320}
                            placeholder="Search product..."
                            value={row.productId}
                            onChange={(val) => handleProductSelect(idx, val)}
                            onAddNew={(typed) => openQuickProductModal(idx, typed)}
                            addNewLabel="Add New Product"
                            emptyText="No matching products"
                            options={productOptions}
                          />
                          <input
                            className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                            placeholder="Item description"
                            value={row.productName}
                            onChange={(e) => updateItem(idx, 'productName', e.target.value)}
                          />
                        </div>
                      </td>
                      <td className="py-2 px-1">
                        <input
                          placeholder="HSN"
                          className="w-full px-2 py-1 border border-slate-300 rounded"
                          value={row.hsnCode}
                          onChange={(e) => updateItem(idx, 'hsnCode', e.target.value)}
                        />
                      </td>
                      <td className="py-2 px-1">
                        <select
                          className="w-full px-1.5 py-1 border border-slate-300 rounded"
                          value={row.unit}
                          onChange={(e) => updateItem(idx, 'unit', e.target.value)}
                        >
                          <option value="Sq.Ft.">Sq.Ft.</option>
                          <option value="Sq.Mtr.">Sq.Mtr.</option>
                          <option value="nos">nos</option>
                          <option value="PCS">PCS</option>
                          <option value="BOX">BOX</option>
                          <option value="HRS">HRS</option>
                        </select>
                      </td>
                      {industryProfile.enableDimensions && (
                        <>
                          <td className="py-2 px-1">
                            <input
                              type="number"
                              step="0.01"
                              placeholder="0"
                              className="w-full px-1.5 py-1 border border-slate-300 rounded"
                              value={row.sizeA}
                              onChange={(e) => updateItem(idx, 'sizeA', toNumOrEmpty(e.target.value))}
                            />
                          </td>
                          <td className="py-2 px-1">
                            <input
                              type="number"
                              step="0.01"
                              placeholder="0"
                              className="w-full px-1.5 py-1 border border-slate-300 rounded"
                              value={row.sizeB}
                              onChange={(e) => updateItem(idx, 'sizeB', toNumOrEmpty(e.target.value))}
                            />
                          </td>
                          <td className="py-2 px-1">
                            <select
                              className="w-full px-1 py-1 border border-slate-300 rounded bg-white text-[11px]"
                              value={resolveSizeUnit(row.sizeUnit, row.unit)}
                              onChange={(e) => updateItem(idx, 'sizeUnit', e.target.value as 'ft' | 'm')}
                              title="Dimension Unit (Feet converts via ÷10.7639)"
                            >
                              <option value="ft">ft</option>
                              <option value="m">m</option>
                            </select>
                          </td>
                        </>
                      )}
                      <td className="py-2 px-1">
                        <input
                          type="number"
                          step="0.01"
                          placeholder="0"
                          className="w-full px-1.5 py-1 border border-slate-300 rounded"
                          value={row.quantity}
                          onChange={(e) => updateItem(idx, 'quantity', toNumOrEmpty(e.target.value))}
                        />
                      </td>
                      {industryProfile.enableDimensions && (
                        <td className="py-2 px-1 font-mono text-slate-600">
                          {isSqFtUnit(row.unit) ? (
                            <>
                              <div>{rowCalc?.sqFt > 0 ? rowCalc.sqFt.toFixed(2) : '-'} ft²</div>
                              {sq !== '-' && <div className="text-[10px] text-slate-400">{sq} m²</div>}
                            </>
                          ) : (
                            <>
                              <div>{sq}</div>
                              {rowCalc?.sizeUnit === 'ft' && rowCalc?.sqFt > 0 && (
                                <div className="text-[10px] text-slate-400">{rowCalc.sqFt.toFixed(2)} ft²</div>
                              )}
                            </>
                          )}
                        </td>
                      )}
                      <td className="py-2 px-1">
                        <input
                          type="number"
                          step="0.01"
                          placeholder="0"
                          className="w-full px-1.5 py-1 border border-slate-300 rounded"
                          value={row.rate}
                          onChange={(e) => updateItem(idx, 'rate', toNumOrEmpty(e.target.value))}
                        />
                      </td>
                      <td className="py-2 px-1">
                        <input
                          type="number"
                          step="0.1"
                          placeholder="0"
                          className="w-full px-1.5 py-1 border border-slate-300 rounded"
                          value={row.discountPercent}
                          onChange={(e) => updateItem(idx, 'discountPercent', toNumOrEmpty(e.target.value))}
                        />
                      </td>
                      <td className="py-2 px-1">
                        <select
                          className="w-full px-1.5 py-1 border border-slate-300 rounded"
                          value={row.gstPercent}
                          onChange={(e) => updateItem(idx, 'gstPercent', Number(e.target.value))}
                        >
                          <option value={0}>0%</option>
                          <option value={5}>5%</option>
                          <option value={12}>12%</option>
                          <option value={18}>18%</option>
                          <option value={28}>28%</option>
                        </select>
                      </td>
                      <td className="py-2 px-2 text-right text-[11px] text-slate-700 whitespace-nowrap">
                        <div>{formatINR(rowCalc?.cgst || 0)}</div>
                        <div className="text-[10px] text-slate-400">{Number(row.gstPercent || 0) / 2}%</div>
                      </td>
                      <td className="py-2 px-2 text-right text-[11px] text-slate-700 whitespace-nowrap">
                        <div>{formatINR(rowCalc?.sgst || 0)}</div>
                        <div className="text-[10px] text-slate-400">{Number(row.gstPercent || 0) / 2}%</div>
                      </td>
                      <td className="py-2 px-2 text-right font-semibold">{formatINR(rowCalc?.total || 0)}</td>
                      <td className="py-2 px-1">
                        {items.length > 1 && (
                          <button type="button" onClick={() => handleRemoveItem(idx)} className="p-1 text-red-500 cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Receipt Footer: ITC Slab Breakdown & Grand Total Summary */}
        <div className="p-3.5 sm:p-5 bg-slate-50/90 border-t-2 border-slate-200">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7">
              {calc.slabs.length > 0 ? (
                <div className="p-3 bg-white rounded-xl border border-slate-200 overflow-x-auto">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Input GST (ITC) Breakdown
                  </div>
                  <table className="w-full text-[11px] text-left">
                    <thead className="text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-1 pr-2">Slab</th>
                        <th className="py-1 px-2 text-right">Taxable</th>
                        <th className="py-1 px-2 text-right">CGST ({halfPct}%)</th>
                        <th className="py-1 px-2 text-right">SGST ({halfPct}%)</th>
                        <th className="py-1 pl-2 text-right">Total GST</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {calc.slabs.map((s) => (
                        <tr key={s.gstPercent}>
                          <td className="py-1 pr-2 font-semibold">{s.gstPercent}%</td>
                          <td className="py-1 px-2 text-right">{formatINR(s.taxableValue)}</td>
                          <td className="py-1 px-2 text-right">{formatINR(s.cgstAmount)}</td>
                          <td className="py-1 px-2 text-right">{formatINR(s.sgstAmount)}</td>
                          <td className="py-1 pl-2 text-right font-semibold">{formatINR(s.taxAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-3 bg-white rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                  Add purchase items above to view live Input GST (CGST + SGST) and bill total.
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white rounded-xl border-2 border-[#0f2942]/20 overflow-hidden text-xs shadow-2xs">
              <div className="p-3.5 space-y-1.5">
                <div className="flex justify-between items-center pb-1.5 border-b border-slate-100">
                  <span className="font-bold uppercase tracking-wider text-[10px] text-slate-500">Purchase Summary</span>
                  <Badge tone="blue">{form.paymentMode}</Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Taxable Value:</span>
                  <span className="font-medium">{formatINR(calc.taxableTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">CGST ({halfPct}%):</span>
                  <span className="font-medium">{formatINR(calc.cgstTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">SGST ({halfPct}%):</span>
                  <span className="font-medium">{formatINR(calc.sgstTotal)}</span>
                </div>
                <div className="flex justify-between font-semibold text-slate-800">
                  <span>Total Input GST:</span>
                  <span>{formatINR(calc.taxTotal)}</span>
                </div>
                {calc.cartage > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">Cartage / Freight:</span>
                    <span className="font-medium">{formatINR(calc.cartage)}</span>
                  </div>
                )}
              </div>
              <div className="bg-[#0f2942] text-white px-3.5 py-2.5 flex justify-between items-center text-base font-bold">
                <span>Grand Total</span>
                <span>{formatINR(calc.grandTotal)}</span>
              </div>
              <div className="p-3 bg-slate-50 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <Button variant="outline" className="w-full sm:w-auto justify-center" onClick={() => navigate('/purchases')}>
                  Cancel
                </Button>
                <Button className="w-full sm:w-auto justify-center" disabled={saveMut.isPending} onClick={() => saveMut.mutate()}>
                  {saveMut.isPending ? 'Saving...' : 'Save Purchase Invoice'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Add Supplier Modal */}
      <Modal open={quickSuppOpen} onClose={() => setQuickSuppOpen(false)} title="Add New Supplier">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createSupplierMut.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <InputField
            label="Supplier Code *"
            required
            value={quickSuppForm.code}
            onChange={(e) => setQuickSuppForm((f) => ({ ...f, code: e.target.value }))}
          />
          <InputField
            label="Supplier Name *"
            required
            value={quickSuppForm.name}
            onChange={(e) => setQuickSuppForm((f) => ({ ...f, name: e.target.value }))}
          />
          <InputField
            label="Phone / Mobile"
            value={quickSuppForm.phone}
            onChange={(e) => setQuickSuppForm((f) => ({ ...f, phone: e.target.value }))}
          />
          <InputField
            label="GSTIN (15-digit)"
            value={quickSuppForm.gstin}
            onChange={(e) => setQuickSuppForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))}
          />
          <InputField
            label="State"
            value={quickSuppForm.state}
            onChange={(e) => setQuickSuppForm((f) => ({ ...f, state: e.target.value }))}
          />
          <InputField
            label="State Code"
            value={quickSuppForm.stateCode}
            onChange={(e) => setQuickSuppForm((f) => ({ ...f, stateCode: e.target.value }))}
          />
          <div className="sm:col-span-2">
            <InputField
              label="Address"
              value={quickSuppForm.addressLine1}
              onChange={(e) => setQuickSuppForm((f) => ({ ...f, addressLine1: e.target.value }))}
            />
          </div>
          {quickSuppErr && (
            <div className="sm:col-span-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {quickSuppErr}
            </div>
          )}
          <div className="sm:col-span-2 flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setQuickSuppOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createSupplierMut.isPending}>
              {createSupplierMut.isPending ? 'Saving...' : 'Save & Select Supplier'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Quick Add Product Modal */}
      <Modal open={quickProdOpen} onClose={() => setQuickProdOpen(false)} title="Add New Product">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createProductMut.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <InputField
            label="Product Code *"
            required
            value={quickProdForm.productCode}
            onChange={(e) => setQuickProdForm((f) => ({ ...f, productCode: e.target.value }))}
          />
          <InputField
            label="Product Name *"
            required
            value={quickProdForm.name}
            onChange={(e) => setQuickProdForm((f) => ({ ...f, name: e.target.value }))}
          />
          <InputField
            label="Brand / Category"
            value={quickProdForm.brand}
            onChange={(e) => setQuickProdForm((f) => ({ ...f, brand: e.target.value }))}
          />
          <InputField
            label="HSN Code"
            value={quickProdForm.hsnCode}
            onChange={(e) => setQuickProdForm((f) => ({ ...f, hsnCode: e.target.value }))}
          />
          <SelectField
            label="Unit"
            value={quickProdForm.unit}
            onChange={(e) => setQuickProdForm((f) => convertLineItemOnUnitChange(f, e.target.value))}
          >
            <option value="Sq.Ft.">Sq.Ft.</option>
            <option value="Sq.Mtr.">Sq.Mtr.</option>
            <option value="nos">nos</option>
            <option value="PCS">PCS</option>
            <option value="BOX">BOX</option>
            <option value="HRS">HRS</option>
          </SelectField>
          <SelectField
            label="GST %"
            value={quickProdForm.gstPercent}
            onChange={(e) => setQuickProdForm((f) => ({ ...f, gstPercent: e.target.value }))}
          >
            <option value="0">0%</option>
            <option value="5">5%</option>
            <option value="12">12%</option>
            <option value="18">18%</option>
            <option value="28">28%</option>
          </SelectField>
          <InputField
            label={isSqFtUnit(quickProdForm.unit) ? 'Purchase Rate in Feet (₹)' : 'Purchase Rate (₹)'}
            type="number"
            step="0.01"
            value={quickProdForm.purchaseRate}
            onChange={(e) => setQuickProdForm((f) => ({ ...f, purchaseRate: e.target.value }))}
          />
          <InputField
            label={isSqFtUnit(quickProdForm.unit) ? 'Sales Rate in Feet (₹)' : 'Sales Rate (₹)'}
            type="number"
            step="0.01"
            value={quickProdForm.salesRate}
            onChange={(e) => setQuickProdForm((f) => ({ ...f, salesRate: e.target.value }))}
          />
          {industryProfile.enableDimensions && (
            <>
              <SelectField
                label="Size Unit"
                value={quickProdForm.sizeUnit || 'm'}
                onChange={(e) => setQuickProdForm((f) => convertLineItemOnSizeUnitChange(f, e.target.value as 'ft' | 'm'))}
              >
                <option value="ft">Feet (ft)</option>
                <option value="m">Meters (m)</option>
              </SelectField>
              <InputField
                label={`Size A (${quickProdForm.sizeUnit === 'm' ? 'm' : 'ft'})`}
                type="number"
                step="0.01"
                value={quickProdForm.sizeA}
                onChange={(e) => setQuickProdForm((f) => ({ ...f, sizeA: e.target.value }))}
              />
              <InputField
                label={`Size B (${quickProdForm.sizeUnit === 'm' ? 'm' : 'ft'})`}
                type="number"
                step="0.01"
                value={quickProdForm.sizeB}
                onChange={(e) => setQuickProdForm((f) => ({ ...f, sizeB: e.target.value }))}
              />
            </>
          )}
          {quickProdErr && (
            <div className="sm:col-span-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {quickProdErr}
            </div>
          )}
          <div className="sm:col-span-2 flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setQuickProdOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createProductMut.isPending}>
              {createProductMut.isPending ? 'Saving...' : 'Save & Add Product'}
            </Button>
          </div>
        </form>
      </Modal>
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
    window.open(apiUrl(`/purchases/${id}/pdf?token=${token}&x-company-id=${comp}`), '_blank');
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
