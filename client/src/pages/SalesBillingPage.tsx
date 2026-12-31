import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Calendar, ChevronDown, ChevronUp, Copy, Eye, FileDown, FileSpreadsheet, ImagePlus, Palette, Pencil, Plus, Printer, QrCode, Search, Trash2, X, XCircle } from 'lucide-react';
import QRCode from 'qrcode';
import { api } from '../lib/api';
import { buildUpiPaymentUri, calculateAreaMetrics, convertLineItemOnSizeUnitChange, convertLineItemOnUnitChange, formatDateIN, formatINR, getRateHeaderLabel, isSqFtUnit, resizeImageFileToDataUrl, resolveSizeUnit, toInputDate } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, Card, InputField, Modal, PageHeader, SearchableOption, SearchableSelect, SelectField, WhatsAppIcon } from '../components/UI';
import {
  BillPrintConfigState,
  BillStyleSelector,
  BillTemplateSplitView,
  BillTemplateStyle,
  BillTemplateToggleButton,
  BillThemeColor,
  InvoicePreviewSheet,
} from '../components/InvoicePreviewSheet';
import {
  canNativeSharePdfFile,
  sharePdfFileDirectly,
  triggerPdfDownload,
} from '../utils/sharePdf';

// ================= SALES INVOICE FORM (frmBill rebuild) =================
export const SalesInvoiceFormPage: React.FC = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { activeCompany, industryProfile, updateCompanyNonGstHeader, updateCompanyUpi } = useAuth();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('edit');
  const duplicateId = searchParams.get('duplicate');
  const fromType = searchParams.get('fromType') as 'QUOTATION' | 'ESTIMATE' | 'CHALLAN' | null;
  const fromId = searchParams.get('fromId');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeMsg, setBarcodeMsg] = useState('');

  const [header, setHeader] = useState<any>({
    invoiceDate: toInputDate(),
    customerId: '',
    customerCode: '',
    customerName: '',
    customerGstin: '',
    billingAddress: '',
    state: 'Maharashtra',
    stateCode: '27',
    billType: 'GST' as 'GST' | 'NON_GST',
    showGstInPrint: true,
    paymentMode: 'CREDIT',
    paymentReference: '',
    paymentSplits: [
      { mode: 'CASH', amount: 0, referenceNo: '' },
      { mode: 'UPI', amount: 0, referenceNo: '' },
    ],
    salesman: '',
    site: '',
    deliveryAddress: '',
    deliveryAt: '',
    vehicleNo: '',
    transport: '',
    cartage: 0,
    dcNo: '',
    dcDate: '',
    consigneeName: '',
    consigneeAddress: '',
    consigneeState: '',
    consigneeGstin: '',
    consigneePlace: '',
    insurancePolicy: '',
    note: '',
    headerDiscountPercent: 0,
    advance: 0,
    isRecurring: false,
    recurrenceInterval: 'MONTHLY',
    nextBillingDate: '',
  });

  const toNumOrEmpty = (v: string) => (v === '' ? '' : Number(v));

  const createEmptyItem = () => ({
    productId: '',
    productCode: '',
    barcode: '',
    productName: '',
    hsnCode: '',
    isService: !industryProfile.trackInventory,
    unit: industryProfile.defaultUnit,
    mrp: '',
    batchNo: '',
    expiryDate: '',
    serialNumbers: [],
    serialInput: '',
    warrantyMonths: 0,
    sizeA: '',
    sizeB: '',
    sizeC: '',
    sizeUnit: resolveSizeUnit(undefined, industryProfile.defaultUnit),
    quantity: '',
    freeQuantity: 0,
    rate: '',
    discountPercent: '',
    additionalDiscountPercent: 0,
    gstPercent: 18,
  });

  const [items, setItems] = useState<any[]>([createEmptyItem()]);
  const [expandedItemIdx, setExpandedItemIdx] = useState<number>(0);

  const [nonGstHeader, setNonGstHeader] = useState<{
    companyName: string;
    companyAddress: string;
    logoUrl: string;
  }>({
    companyName: activeCompany?.nonGstHeader?.companyName || '',
    companyAddress: activeCompany?.nonGstHeader?.companyAddress || '',
    logoUrl: activeCompany?.nonGstHeader?.logoUrl || '',
  });
  const [rememberNonGstHeader, setRememberNonGstHeader] = useState(true);
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  const nonGstDirtyRef = useRef(false);
  const nonGstLogoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (nonGstDirtyRef.current || editId || duplicateId) return;
    if (activeCompany?.nonGstHeader) {
      setNonGstHeader({
        companyName: activeCompany.nonGstHeader.companyName || '',
        companyAddress: activeCompany.nonGstHeader.companyAddress || '',
        logoUrl: activeCompany.nonGstHeader.logoUrl || '',
      });
    }
  }, [activeCompany, editId, duplicateId]);

  const [calcPreview, setCalcPreview] = useState<any>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTemplateOpen, setPreviewTemplateOpen] = useState(false);
  const [previewPaper, setPreviewPaper] = useState<'A4' | 'A5'>('A4');
  const [previewQrUrl, setPreviewQrUrl] = useState('');
  const [previewToggles, setPreviewToggles] = useState({
    showHsn: true,
    showSize: true,
    showConsignee: true,
    showBank: true,
    showCompany: true,
    showQr: true,
  });
  const [previewUpiDraft, setPreviewUpiDraft] = useState({
    upiId: activeCompany?.upiId || '',
    upiName: activeCompany?.upiName || '',
  });
  const [previewUpiErr, setPreviewUpiErr] = useState('');
  const [previewUpiSaving, setPreviewUpiSaving] = useState(false);
  const [templateStyle, setTemplateStyle] = useState<BillTemplateStyle>(
    () => (localStorage.getItem('erp_bill_style') as BillTemplateStyle) || 'CLASSIC',
  );
  const [themeColor, setThemeColor] = useState<BillThemeColor>(
    () => (localStorage.getItem('erp_bill_color') as BillThemeColor) || 'NAVY',
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCustErr, setQuickCustErr] = useState('');
  const [quickCustForm, setQuickCustForm] = useState({
    code: '',
    name: '',
    phone: '',
    gstin: '',
    state: 'Maharashtra',
    stateCode: '27',
    addressLine1: '',
    addressLine2: '',
  });
  const [quickProdOpen, setQuickProdOpen] = useState(false);
  const [quickProdTargetIdx, setQuickProdTargetIdx] = useState<number>(0);
  const [quickProdErr, setQuickProdErr] = useState('');
  const [quickProdForm, setQuickProdForm] = useState({
    productCode: '',
    name: '',
    brand: '',
    hsnCode: '',
    unit: '',
    salesRate: '0',
    purchaseRate: '0',
    mrp: '0',
    gstPercent: '18',
    sizeA: '0',
    sizeB: '0',
    sizeUnit: 'ft' as 'ft' | 'm',
    openingQty: '0',
    minStockLevel: '0',
    barcode: '',
    batchNo: '',
    expiryDate: '',
    warrantyMonths: '0',
    isService: false,
  });

  const { data: subInfo } = useQuery({
    queryKey: ['active-subscription', activeCompany?._id],
    queryFn: async () => (await api.get('/companies/active/subscription')).data.data,
    enabled: Boolean(activeCompany?._id),
    staleTime: 60_000,
  });
  const planUsage = subInfo?.usage;

  const { data: customersData } = useQuery({
    queryKey: ['customers-dropdown'],
    queryFn: async () => (await api.get('/customers?limit=500&activeOnly=true&slim=true')).data.data,
    staleTime: 5 * 60_000,
  });

  const { data: productsData } = useQuery({
    queryKey: ['products-dropdown'],
    queryFn: async () => (await api.get('/products?limit=2000&activeOnly=true&slim=true')).data.data,
    staleTime: 5 * 60_000,
  });

  const productOptions: SearchableOption[] = useMemo(() => {
    const seen = new Set<string>();
    const opts: SearchableOption[] = [];
    for (const p of productsData || []) {
      const dims = p.sizeA > 0 && p.sizeB > 0 ? ` (${p.sizeA}x${p.sizeB})` : '';
      const label = `${p.brand ? `${p.brand} ` : ''}${p.name}${dims}`.replace(/\s+/g, ' ').trim();
      const dedupeKey = label.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      opts.push({
        value: p._id,
        label,
        subLabel: `₹${p.salesRate || 0}`,
        searchText: [p.productCode, p.barcode, p.brand, p.name, p.hsnCode, p.dimensionsText].filter(Boolean).join(' '),
      });
    }
    return opts;
  }, [productsData]);

  // Load source document if editing, duplicating, or converting
  useEffect(() => {
    const loadSource = async () => {
      if (editId || duplicateId) {
        const { data } = await api.get(`/sales/${editId || duplicateId}`);
        const d = data.data;
        setHeader({
          ...d,
          invoiceDate: editId ? toInputDate(d.invoiceDate) : toInputDate(),
          dcDate: d.dcDate ? toInputDate(d.dcDate) : '',
          paymentReference: d.paymentReference || '',
          paymentSplits:
            Array.isArray(d.paymentSplits) && d.paymentSplits.length > 0
              ? d.paymentSplits
              : [
                { mode: 'CASH', amount: 0, referenceNo: '' },
                { mode: 'UPI', amount: 0, referenceNo: '' },
              ],
        });
        setItems(
          (d.items || []).map((it: any) => ({
            ...it,
            sizeUnit: resolveSizeUnit(it.sizeUnit, it.unit),
            useSqMtr: undefined,
          })),
        );
        if (editId && Array.isArray(d.items) && d.items.length > 0) {
          setExpandedItemIdx(d.items.length - 1);
        }
        if (d.salesman || d.dcNo || d.consigneeName || d.consigneeGstin || d.consigneeAddress) {
          setShowMoreDetails(true);
        }
        if (d.printConfig?.templateStyle) setTemplateStyle(d.printConfig.templateStyle);
        if (d.printConfig?.themeColor) setThemeColor(d.printConfig.themeColor);
        if (d.billType === 'NON_GST') {
          const savedName = d.printConfig?.customCompanyName;
          if ((editId && savedName !== undefined && savedName !== null) || (duplicateId && (savedName || '').trim())) {
            nonGstDirtyRef.current = true;
            setNonGstHeader({
              companyName: savedName || '',
              companyAddress: d.printConfig?.customCompanyAddress || '',
              logoUrl: d.printConfig?.customLogo || '',
            });
          }
        }
      } else if (fromType && fromId) {
        const endpoint =
          fromType === 'QUOTATION'
            ? '/sales/quotations/list'
            : fromType === 'ESTIMATE'
              ? '/sales/estimates/list'
              : '/sales/challans/list';
        const { data } = await api.get(endpoint);
        const found = (data.data || []).find((x: any) => x._id === fromId);
        if (found) {
          setHeader((h: any) => ({
            ...h,
            customerId: found.customerId || '',
            customerName: found.customerName,
            customerGstin: found.customerGstin || '',
            billingAddress: found.billingAddress || '',
            deliveryAddress: found.deliveryAddress || '',
            deliveryAt: found.deliveryAt || '',
            vehicleNo: found.vehicleNo || '',
            transport: found.transport || '',
            state: found.state || 'Maharashtra',
            stateCode: found.stateCode || '27',
            site: found.site || '',
            dcNo: found.challanNumber || '',
            sourceDocType: fromType,
            sourceDocId: fromId,
          }));
          setItems(
            (found.items || []).map((it: any) => ({
              ...it,
              sizeUnit: resolveSizeUnit(it.sizeUnit, it.unit),
              useSqMtr: undefined,
            })),
          );
        }
      }
    };
    loadSource().catch(() => { });
  }, [editId, duplicateId, fromType, fromId]);

  // Live calculation preview via backend GST service
  useEffect(() => {
    const validEntries = items
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => Boolean(item.productName?.trim()) && Number(item.quantity) > 0);
    if (validEntries.length === 0) {
      setCalcPreview(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.post('/sales/calculate', {
          items: validEntries.map(({ item }) => ({
            ...item,
            mrp: Number(item.mrp) || 0,
            sizeA: Number(item.sizeA) || 0,
            sizeB: Number(item.sizeB) || 0,
            sizeC: Number(item.sizeC) || 0,
            sizeUnit: resolveSizeUnit(item.sizeUnit, item.unit),
            quantity: Number(item.quantity) || 0,
            freeQuantity: Number(item.freeQuantity) || 0,
            rate: Number(item.rate) || 0,
            discountPercent: Number(item.discountPercent) || 0,
          })),
          billType: header.billType,
          stateCode: header.stateCode,
          headerDiscountPercent: Number(header.headerDiscountPercent) || 0,
          cartage: Number(header.cartage) || 0,
          advance: Number(header.advance) || 0,
        });
        const byRowIdx: Record<number, any> = {};
        (data.data?.items || []).forEach((calcIt: any, pos: number) => {
          const origIdx = validEntries[pos]?.idx;
          if (origIdx !== undefined) byRowIdx[origIdx] = calcIt;
        });
        setCalcPreview({ ...data.data, byRowIdx });
      } catch {
        // ignore transient preview errors
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [items, header.billType, header.stateCode, header.headerDiscountPercent, header.cartage, header.advance]);

  const applyCustomerToHeader = (c: any) => {
    setHeader((h: any) => ({
      ...h,
      customerId: c._id,
      customerCode: c.code,
      customerName: c.name,
      customerGstin: c.gstin || '',
      billingAddress: [c.addressLine1, c.addressLine2].filter(Boolean).join(', '),
      state: c.state || 'Maharashtra',
      stateCode: c.stateCode || '27',
    }));
  };

  const handleCustomerSelect = (customerId: string) => {
    if (!customerId) {
      setHeader((h: any) => ({ ...h, customerId: '', customerCode: '' }));
      return;
    }
    const c = (customersData || []).find((x: any) => x._id === customerId);
    if (!c) return;
    applyCustomerToHeader(c);
  };

  const openQuickCustomerModal = (prefillName = '') => {
    setQuickCustErr('');
    setQuickCustForm({
      code: `C-${Date.now().toString().slice(-5)}`,
      name: prefillName || header.customerName || '',
      phone: '',
      gstin: header.customerGstin || '',
      state: header.state || 'Maharashtra',
      stateCode: header.stateCode || '27',
      addressLine1: header.billingAddress || '',
      addressLine2: '',
    });
    setQuickCustOpen(true);
  };

  const createCustomerMut = useMutation({
    mutationFn: async () => api.post('/customers', quickCustForm),
    onSuccess: (res) => {
      const created = res.data.data;
      qc.setQueryData(['customers-dropdown'], (old: any) => (Array.isArray(old) ? [created, ...old] : [created]));
      qc.invalidateQueries({ queryKey: ['customers-dropdown'] });
      qc.invalidateQueries({ queryKey: ['customers'] });
      applyCustomerToHeader(created);
      setQuickCustOpen(false);
      setQuickCustErr('');
    },
    onError: (err: any) => {
      setQuickCustErr(err.response?.data?.message || 'Failed to create customer');
    },
  });

  const applyProductToRow = (idx: number, p: any) => {
    setItems((prev) =>
      prev.map((row, i) =>
        i === idx
          ? {
            ...row,
            productId: p._id,
            productCode: p.productCode,
            barcode: p.barcode || '',
            productName: `${p.brand ? p.brand + ' ' : ''}${p.name}`.trim(),
            hsnCode: p.hsnCode || '',
            isService: Boolean(p.isService || !industryProfile.trackInventory),
            unit: p.unit || industryProfile.defaultUnit,
            mrp: p.mrp || '',
            batchNo: p.batchNo || '',
            expiryDate: p.expiryDate ? String(p.expiryDate).slice(0, 10) : '',
            warrantyMonths: p.warrantyMonths || 0,
            sizeA: p.sizeA || '',
            sizeB: p.sizeB || '',
            sizeC: p.sizeC || '',
            sizeUnit: resolveSizeUnit(p.sizeUnit, p.unit),
            quantity: Number(row.quantity) > 0 ? row.quantity : 1,
            rate: p.salesRate || '',
            purchaseRate: p.purchaseRate || 0,
            gstPercent: [0, 5, 12, 18, 28].includes(Number(p.gstPercent)) ? Number(p.gstPercent) : 18,
            discountPercent: p.discountPercent || '',
          }
          : row,
      ),
    );
  };

  const handleProductSelect = (idx: number, productId: string) => {
    if (!productId) {
      setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, productId: '', productCode: '' } : row)));
      return;
    }
    const p = (productsData || []).find((x: any) => x._id === productId);
    if (!p) return;
    applyProductToRow(idx, p);
  };

  const openQuickProductModal = (idx: number, prefillName = '') => {
    setQuickProdTargetIdx(idx);
    setQuickProdErr('');
    const currentRow = items[idx];
    setQuickProdForm({
      productCode: `P-${Date.now().toString().slice(-5)}`,
      name: prefillName || currentRow?.productName || '',
      brand: '',
      hsnCode: currentRow?.hsnCode || '',
      unit: currentRow?.unit || industryProfile.defaultUnit || 'Sq.Mtr.',
      salesRate: String(currentRow?.rate || 0),
      purchaseRate: '0',
      mrp: String(currentRow?.mrp || 0),
      gstPercent: String(currentRow?.gstPercent ?? 18),
      sizeA: String(currentRow?.sizeA || 0),
      sizeB: String(currentRow?.sizeB || 0),
      sizeUnit: (currentRow?.sizeUnit as 'ft' | 'm') || 'ft',
      openingQty: '0',
      minStockLevel: '0',
      barcode: currentRow?.barcode || '',
      batchNo: currentRow?.batchNo || '',
      expiryDate: currentRow?.expiryDate || '',
      warrantyMonths: String(currentRow?.warrantyMonths || 0),
      isService: !industryProfile.trackInventory,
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
        unit: quickProdForm.unit || industryProfile.defaultUnit,
        salesRate: Number(quickProdForm.salesRate) || 0,
        purchaseRate: Number(quickProdForm.purchaseRate) || 0,
        mrp: Number(quickProdForm.mrp) || 0,
        gstPercent: Number(quickProdForm.gstPercent) || 0,
        sizeA: Number(quickProdForm.sizeA) || 0,
        sizeB: Number(quickProdForm.sizeB) || 0,
        sizeUnit: quickProdForm.sizeUnit || 'ft',
        openingQty: Number(quickProdForm.openingQty) || 0,
        minStockLevel: Number(quickProdForm.minStockLevel) || 0,
        barcode: quickProdForm.barcode.trim(),
        batchNo: quickProdForm.batchNo.trim(),
        expiryDate: quickProdForm.expiryDate || undefined,
        warrantyMonths: Number(quickProdForm.warrantyMonths) || 0,
        isService: quickProdForm.isService,
      }),
    onSuccess: (res) => {
      const created = res.data.data;
      qc.setQueryData(['products-dropdown'], (old: any) => (Array.isArray(old) ? [created, ...old] : [created]));
      qc.invalidateQueries({ queryKey: ['products-dropdown'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      applyProductToRow(quickProdTargetIdx, created);
      setQuickProdOpen(false);
      setQuickProdErr('');
    },
    onError: (err: any) => {
      setQuickProdErr(err.response?.data?.message || 'Failed to create product');
    },
  });

  const handleBarcodeScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim();
    if (!code) return;
    setBarcodeMsg('');
    try {
      const { data } = await api.get(`/products?barcode=${encodeURIComponent(code)}&activeOnly=true&limit=5`);
      const p = data.data?.[0];
      if (!p) {
        setBarcodeMsg(`No product found with barcode "${code}"`);
        return;
      }
      setItems((prev) => {
        const existingIdx = prev.findIndex((r) => r.productId === p._id);
        if (existingIdx !== -1) {
          return prev.map((r, i) => (i === existingIdx ? { ...r, quantity: Number(r.quantity || 0) + 1 } : r));
        }
        const newRow = {
          productId: p._id,
          productCode: p.productCode,
          barcode: p.barcode || '',
          productName: `${p.brand ? p.brand + ' ' : ''}${p.name}`.trim(),
          hsnCode: p.hsnCode || '',
          isService: Boolean(p.isService || !industryProfile.trackInventory),
          unit: p.unit || industryProfile.defaultUnit,
          mrp: p.mrp || 0,
          batchNo: p.batchNo || '',
          expiryDate: p.expiryDate ? String(p.expiryDate).slice(0, 10) : '',
          warrantyMonths: p.warrantyMonths || 0,
          serialNumbers: [],
          serialInput: '',
          sizeA: p.sizeA || 0,
          sizeB: p.sizeB || 0,
          sizeC: 0,
          sizeUnit: resolveSizeUnit(p.sizeUnit, p.unit),
          quantity: 1,
          freeQuantity: 0,
          rate: p.salesRate || 0,
          purchaseRate: p.purchaseRate || 0,
          gstPercent: p.gstPercent ?? 18,
          discountPercent: p.discountPercent || 0,
          additionalDiscountPercent: 0,
        };
        if (prev.length === 1 && !prev[0].productName) {
          setExpandedItemIdx(0);
          return [newRow];
        }
        setExpandedItemIdx(prev.length);
        return [...prev, newRow];
      });
      setBarcodeInput('');
    } catch {
      setBarcodeMsg('Barcode lookup failed');
    }
  };

  const handleAddItemRow = () => {
    const nextIdx = items.length;
    setItems((prev) => [...prev, createEmptyItem()]);
    setExpandedItemIdx(nextIdx);
  };

  const handleRemoveItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
    setExpandedItemIdx((cur) => {
      if (cur === idx) return Math.max(0, items.length - 2);
      if (cur > idx) return cur - 1;
      return cur;
    });
  };

  const updateItem = (idx: number, field: string, value: any) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (field === 'serialInput') {
          const serialNumbers = String(value)
            .split(/[\n,]+/)
            .map((s) => s.trim())
            .filter(Boolean);
          return { ...row, serialInput: value, serialNumbers };
        }
        if (field === 'unit') {
          return convertLineItemOnUnitChange(row, String(value || ''));
        }
        if (field === 'sizeUnit') {
          return convertLineItemOnSizeUnitChange(row, value as 'ft' | 'm');
        }
        return { ...row, [field]: value };
      }),
    );
  };

  const handleNonGstLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const pngDataUrl = await resizeImageFileToDataUrl(file, 240);
      nonGstDirtyRef.current = true;
      setNonGstHeader((prev) => ({ ...prev, logoUrl: pngDataUrl }));
    } catch {
      // ignore invalid image
    }
  };

  const handleDeleteSavedNonGstPreset = async (name: string) => {
    if (!activeCompany?._id) return;
    try {
      const { data } = await api.delete(`/companies/active/non-gst-header?name=${encodeURIComponent(name)}`);
      if (data?.nonGstHeader) {
        updateCompanyNonGstHeader(activeCompany._id, data.nonGstHeader);
      }
    } catch {
      // ignore preset removal error
    }
  };

  const saveMut = useMutation({
    onMutate: () => {
      setErrorMsg('');
    },
    mutationFn: async (status: 'DRAFT' | 'FINALIZED') => {
      if (!header.customerName?.trim()) {
        throw new Error('Please select or enter Customer / Party Name.');
      }
      const nonEmptyItems = items.filter((it) => Boolean(it.productName?.trim() || it.productId));
      if (nonEmptyItems.length === 0) {
        throw new Error('Please select or enter at least one product before saving the bill.');
      }
      for (let i = 0; i < nonEmptyItems.length; i++) {
        if (!nonEmptyItems[i].productName?.trim()) {
          throw new Error(`Item #${i + 1} is missing a product name or description.`);
        }
        if (!(Number(nonEmptyItems[i].quantity) > 0)) {
          throw new Error(`Item #${i + 1} (${nonEmptyItems[i].productName}) quantity must be greater than 0.`);
        }
      }
      const normalizedItems = nonEmptyItems.map((it) => ({
        ...it,
        productId: it.productId || undefined,
        warehouseId: it.warehouseId || undefined,
        productName: it.productName.trim(),
        mrp: Number(it.mrp) || 0,
        sizeA: Number(it.sizeA) || 0,
        sizeB: Number(it.sizeB) || 0,
        sizeC: Number(it.sizeC) || 0,
        sizeUnit: resolveSizeUnit(it.sizeUnit, it.unit),
        useSqMtr: undefined,
        quantity: Number(it.quantity) || 0,
        freeQuantity: Number(it.freeQuantity) || 0,
        rate: Number(it.rate) || 0,
        discountPercent: Number(it.discountPercent) || 0,
        additionalDiscountPercent: Number(it.additionalDiscountPercent) || 0,
        gstPercent: Number(it.gstPercent || 0),
        expiryDate: it.expiryDate || undefined,
        serialNumbers:
          it.serialNumbers?.length > 0
            ? it.serialNumbers
            : String(it.serialInput || '')
              .split(/[\n,]+/)
              .map((s) => s.trim())
              .filter(Boolean),
      }));
      const isNonGstBill = header.billType === 'NON_GST';
      const hasNonGstHeaderContent = Boolean(
        nonGstHeader.companyName.trim() || nonGstHeader.companyAddress.trim() || nonGstHeader.logoUrl,
      );
      const isSplitMode = header.paymentMode === 'SPLIT';
      const cleanedSplits = isSplitMode
        ? (header.paymentSplits || [])
          .filter((s: any) => Number(s.amount) > 0)
          .map((s: any) => ({
            mode: s.mode,
            amount: Number(s.amount),
            referenceNo: (s.referenceNo || '').trim(),
          }))
        : [];
      const grandEst = Number(calcPreview?.grandTotal || 0);
      if (isSplitMode && cleanedSplits.reduce((sum: number, s: any) => sum + s.amount, 0) > grandEst + 0.01 && grandEst > 0) {
        throw new Error('Split payment total cannot exceed the invoice Grand Total.');
      }
      const {
        _id: _ignoredId,
        __v: _ignoredV,
        createdAt: _ignoredCreatedAt,
        updatedAt: _ignoredUpdatedAt,
        invoiceNumber: _ignoredInvNo,
        invoiceSeq: _ignoredSeq,
        ...cleanHeader
      } = header;
      const payload = {
        ...cleanHeader,
        paymentReference: (header.paymentReference || '').trim(),
        paymentSplits: cleanedSplits,
        customerName: header.customerName.trim(),
        customerId: header.customerId || undefined,
        dcDate: header.dcDate || undefined,
        sourceDocType: header.sourceDocType || undefined,
        sourceDocId: header.sourceDocId || undefined,
        recurrenceInterval: header.isRecurring ? header.recurrenceInterval || 'MONTHLY' : undefined,
        nextBillingDate: header.isRecurring && header.nextBillingDate ? header.nextBillingDate : undefined,
        items: normalizedItems,
        status,
        printConfig: isNonGstBill
          ? {
            showGst: Boolean(header.showGstInPrint),
            showHsn: Boolean(header.showGstInPrint) && previewToggles.showHsn,
            showSize: previewToggles.showSize,
            showConsignee: previewToggles.showConsignee && Boolean(header.consigneeName),
            showBank: Boolean(header.showGstInPrint) && previewToggles.showBank,
            showCompany: previewToggles.showCompany && hasNonGstHeaderContent,
            showQr: previewToggles.showQr && Boolean(previewUpiId),
            templateStyle,
            themeColor,
            customCompanyName: nonGstHeader.companyName,
            customCompanyAddress: nonGstHeader.companyAddress,
            customLogo: nonGstHeader.logoUrl || null,
          }
          : {
            showGst: Boolean(header.showGstInPrint),
            showHsn: Boolean(header.showGstInPrint) && previewToggles.showHsn,
            showSize: previewToggles.showSize,
            showConsignee: previewToggles.showConsignee && Boolean(header.consigneeName),
            showBank: Boolean(header.showGstInPrint) && previewToggles.showBank,
            showCompany: previewToggles.showCompany,
            showQr: previewToggles.showQr && Boolean(previewUpiId),
            templateStyle,
            themeColor,
          },
        ...(isNonGstBill ? { rememberNonGstHeader } : {}),
      };
      if (editId) return api.put(`/sales/${editId}`, payload);
      return api.post('/sales', payload);
    },
    onSuccess: (res) => {
      if (res.data?.nonGstHeader && activeCompany?._id) {
        updateCompanyNonGstHeader(activeCompany._id, res.data.nonGstHeader);
      }
      qc.invalidateQueries({ queryKey: ['sales-invoices'] });
      qc.invalidateQueries({ queryKey: ['sales-invoice'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['active-subscription'] });
      navigate(`/sales/${res.data.data._id}`);
    },
    onError: (err: any) => {
      const details = err?.response?.data?.details;
      if (details?.code === 'PLAN_LIMIT_REACHED' || details?.code === 'PLAN_EXPIRED' || details?.code === 'PLAN_FEATURE_LOCKED') {
        setPreviewOpen(false);
        setErrorMsg(err?.response?.data?.message || 'Subscription limit reached. Please upgrade your plan.');
        return;
      }
      if (Array.isArray(details) && details.length > 0) {
        const msg = details
          .slice(0, 3)
          .map((d: any) => `${d.path ? `${d.path}: ` : ''}${d.message}`)
          .join('; ');
        setErrorMsg(`${err.response?.data?.message || 'Validation failed'}: ${msg}`);
      } else {
        setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to save invoice');
      }
    },
  });

  const isGstBill = header.billType !== 'NON_GST';
  const formTaxRates = Array.from(
    new Set(items.map((it: any) => Number(it.gstPercent || 0)).filter((r: number) => r > 0)),
  );
  const formHalfPct = formTaxRates.length === 1 ? formTaxRates[0] / 2 : 9;
  const cgstLabel = `CGST (${formHalfPct}%)`;
  const sgstLabel = `SGST (${formHalfPct}%)`;
  const savedNonGstPresets = activeCompany?.nonGstHeader?.savedHeaders || [];
  const defaultGstAddress = [activeCompany?.addressLine1, activeCompany?.addressLine2].filter(Boolean).join(', ');

  const selectBillStyle = (nextStyle: BillTemplateStyle) => {
    setTemplateStyle(nextStyle);
    localStorage.setItem('erp_bill_style', nextStyle);
  };
  const selectBillColor = (nextColor: BillThemeColor) => {
    setThemeColor(nextColor);
    localStorage.setItem('erp_bill_color', nextColor);
  };

  useEffect(() => {
    setPreviewUpiDraft({
      upiId: activeCompany?.upiId || '',
      upiName: activeCompany?.upiName || '',
    });
  }, [activeCompany?._id, activeCompany?.upiId, activeCompany?.upiName]);

  const previewUpiId = (previewUpiDraft.upiId || activeCompany?.upiId || '').replace(/\s+/g, '').trim();
  const handleSavePreviewUpi = async () => {
    setPreviewUpiErr('');
    const cleaned = previewUpiDraft.upiId.replace(/\s+/g, '').trim();
    if (cleaned && !/^[\w.\-_]{2,}@[a-zA-Z0-9.\-]{2,}$/.test(cleaned)) {
      setPreviewUpiErr('Enter a valid UPI ID (e.g. yourshop@okaxis or 9876543210@ybl).');
      return;
    }
    setPreviewUpiSaving(true);
    try {
      const res = await api.put('/companies/active/upi', {
        upiId: cleaned,
        upiName: previewUpiDraft.upiName.trim(),
      });
      if (activeCompany?._id) {
        updateCompanyUpi(
          activeCompany._id,
          res.data?.data?.upiId || cleaned,
          res.data?.data?.upiName || previewUpiDraft.upiName.trim(),
        );
      }
      qc.invalidateQueries({ queryKey: ['companies'] });
      if (cleaned) {
        setPreviewToggles((t) => ({ ...t, showQr: true }));
      }
    } catch (err: any) {
      setPreviewUpiErr(err?.response?.data?.message || err?.message || 'Failed to save UPI ID');
    } finally {
      setPreviewUpiSaving(false);
    }
  };
  const previewPayableAmt = useMemo(() => {
    const grand = Number(calcPreview?.grandTotal || 0);
    const paidNow =
      header.paymentMode === 'SPLIT'
        ? (header.paymentSplits || []).reduce((s: number, r: any) => s + (Number(r.amount) || 0), 0)
        : header.paymentMode === 'CREDIT'
          ? Number(header.advance || 0)
          : grand;
    const bal = Math.max(0, grand - paidNow);
    return bal > 0 ? bal : grand;
  }, [calcPreview?.grandTotal, header.paymentMode, header.paymentSplits, header.advance]);

  const previewUpiUri = useMemo(() => {
    if (!previewOpen || !previewUpiId || !(previewPayableAmt > 0)) return '';
    return buildUpiPaymentUri({
      upiId: previewUpiId,
      payeeName:
        (activeCompany?.upiName || '').trim() ||
        (isGstBill ? activeCompany?.name : nonGstHeader.companyName) ||
        'Merchant',
      amount: previewPayableAmt,
      note: 'Bill Preview',
    });
  }, [previewOpen, previewUpiId, previewPayableAmt, activeCompany, isGstBill, nonGstHeader.companyName]);

  useEffect(() => {
    let active = true;
    if (!previewOpen || !previewUpiUri) {
      setPreviewQrUrl('');
      return () => {
        active = false;
      };
    }
    QRCode.toDataURL(previewUpiUri, { width: 200, margin: 2, errorCorrectionLevel: 'M' })
      .then((u) => {
        if (active) setPreviewQrUrl(u);
      })
      .catch(() => {
        if (active) setPreviewQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [previewOpen, previewUpiUri]);

  const previewInvData = useMemo(() => {
    const computedItems = items.map((row: any, idx: number) => {
      const pr = calcPreview?.byRowIdx?.[idx];
      const qty = Number(row.quantity) || 0;
      const area = calculateAreaMetrics(row.sizeA, row.sizeB, qty, row.sizeUnit, row.unit);
      const sqMtr = pr?.sqMtr ?? area.sqMtr;
      const sqFt = pr?.sqFt ?? area.sqFt;
      const baseTotal = pr?.totalAmount ?? qty * (Number(row.rate) || 0);
      return {
        ...row,
        sizeUnit: area.sizeUnit,
        sqFt,
        sqMtr,
        cgstPercent: Number(row.gstPercent || 0) / 2,
        sgstPercent: Number(row.gstPercent || 0) / 2,
        igstPercent: 0,
        cgstAmount: pr?.cgstAmount ?? 0,
        sgstAmount: pr?.sgstAmount ?? 0,
        igstAmount: 0,
        totalAmount: baseTotal,
      };
    });
    const grandTotal = Number(calcPreview?.grandTotal || 0);
    const paidAmount =
      header.paymentMode === 'SPLIT'
        ? (header.paymentSplits || []).reduce((s: number, r: any) => s + (Number(r.amount) || 0), 0)
        : header.paymentMode === 'CREDIT'
          ? Number(header.advance || 0)
          : grandTotal;
    return {
      invoiceNumber: editId ? 'DRAFT EDIT' : 'BILL PREVIEW',
      invoiceDate: header.invoiceDate,
      customerName: header.customerName || 'Walk-in Customer',
      customerGstin: header.customerGstin,
      billingAddress: header.billingAddress,
      state: header.state,
      stateCode: header.stateCode,
      supplyType: 'INTRA_STATE',
      billType: header.billType,
      paymentMode: header.paymentMode,
      paymentReference: header.paymentReference,
      paymentSplits: header.paymentMode === 'SPLIT' ? header.paymentSplits : [],
      consigneeName: header.consigneeName,
      consigneeGstin: header.consigneeGstin,
      site: header.site,
      vehicleNo: header.vehicleNo,
      transport: header.transport,
      dcNo: header.dcNo,
      note: header.note,
      items: computedItems,
      slabBreakdown: calcPreview?.slabBreakdown || [],
      taxableTotal: Number(calcPreview?.taxableTotal || 0),
      cgstTotal: Number(calcPreview?.cgstTotal || 0),
      sgstTotal: Number(calcPreview?.sgstTotal || 0),
      igstTotal: 0,
      cartage: Number(header.cartage || 0),
      roundOff: Number(calcPreview?.roundOff || 0),
      grandTotal,
      paidAmount,
      balanceAmount: Math.max(0, grandTotal - paidAmount),
      amountInWords: calcPreview?.amountInWords || '',
    };
  }, [items, calcPreview, header, editId]);

  const previewPrintCfg: BillPrintConfigState = useMemo(
    () => ({
      showGst: Boolean(header.showGstInPrint),
      showHsn: Boolean(header.showGstInPrint) && previewToggles.showHsn,
      showSize: previewToggles.showSize,
      showConsignee: previewToggles.showConsignee,
      showBank: Boolean(header.showGstInPrint) && previewToggles.showBank,
      showCompany: isGstBill
        ? previewToggles.showCompany
        : previewToggles.showCompany &&
        Boolean(nonGstHeader.companyName.trim() || nonGstHeader.companyAddress.trim() || nonGstHeader.logoUrl),
      showQr: previewToggles.showQr && Boolean(previewUpiId),
      templateStyle,
      themeColor,
      customCompanyName: isGstBill ? null : nonGstHeader.companyName,
      customCompanyAddress: isGstBill ? null : nonGstHeader.companyAddress,
      customLogo: isGstBill ? null : nonGstHeader.logoUrl || null,
    }),
    [header, isGstBill, nonGstHeader, previewUpiId, templateStyle, themeColor, previewToggles],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#0f2942]">
            {editId ? `Edit ${header.invoiceNumber || 'Invoice'}` : isGstBill ? 'Billing · Tax Invoice' : 'Billing · Non-GST Cash Memo'}
          </h1>
          <p className="text-xs text-slate-500">
            Fill the live receipt sheet below directly for your customer
          </p>
        </div>
        <div className="flex items-stretch gap-2 w-full sm:w-auto">
          <div className="inline-flex flex-1 sm:flex-initial items-center rounded-lg border border-slate-300 bg-white p-0.5 shadow-2xs min-w-0">
            <button
              type="button"
              onClick={() => setHeader((h: any) => ({ ...h, billType: 'GST', showGstInPrint: true }))}
              className={`flex-1 sm:flex-initial h-full px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-md whitespace-nowrap transition cursor-pointer ${isGstBill ? 'bg-[#0f2942] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
            >
              GST Tax Invoice
            </button>
            <button
              type="button"
              onClick={() => setHeader((h: any) => ({ ...h, billType: 'NON_GST', showGstInPrint: false }))}
              className={`flex-1 sm:flex-initial h-full px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-md whitespace-nowrap transition cursor-pointer ${!isGstBill ? 'bg-[#0f2942] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
            >
              Non-GST Bill
            </button>
          </div>
          <Link to="/sales" className="shrink-0 flex">
            <Button size="sm" variant="outline" className="h-full whitespace-nowrap px-2.5 sm:px-3 text-[11px] sm:text-xs">
              Sales History
            </Button>
          </Link>
        </div>
      </div>

      {planUsage && (planUsage.isExpired || planUsage.isBillLimitReached || (planUsage.billsRemaining !== null && planUsage.billsRemaining <= 50)) && (
        <div
          className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
            planUsage.isExpired || planUsage.isBillLimitReached
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <span className="font-medium">
            {planUsage.isExpired
              ? `Your ${planUsage.planName} plan has expired. Upgrade or renew your plan to create new bills.`
              : planUsage.isBillLimitReached
                ? `Monthly bill limit reached (${planUsage.billsUsedThisMonth}/${planUsage.maxInvoicesPerMonth} bills used on ${planUsage.planName}). Upgrade your plan for unlimited bills.`
                : `Bill Quota Alert: ${planUsage.billsUsedThisMonth}/${planUsage.maxInvoicesPerMonth} monthly bills used on ${planUsage.planName} (${planUsage.billsRemaining} remaining).`}
          </span>
          <Link to="/settings/subscription">
            <Button size="sm">Upgrade Plan →</Button>
          </Link>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex flex-wrap items-center justify-between gap-2">
          <span>{errorMsg}</span>
          {(errorMsg.toLowerCase().includes('upgrade') || errorMsg.toLowerCase().includes('limit') || errorMsg.toLowerCase().includes('expired')) && (
            <Link to="/settings/subscription">
              <Button size="sm">Upgrade Plan →</Button>
            </Link>
          )}
        </div>
      )}

      {/* Live Interactive Receipt / Bill Sheet */}
      <div className="bg-white border-2 border-[#0f2942] rounded-2xl shadow-md overflow-hidden">
        {/* Receipt Masthead Bar */}
        <div className="bg-[#0f2942] text-white px-3.5 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="px-2.5 py-0.5 rounded bg-white text-[#0f2942] text-xs font-extrabold uppercase tracking-wider">
              {isGstBill ? 'Tax Invoice' : 'Bill / Cash Memo'}
            </span>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(header.showGstInPrint)}
                onChange={(e) => setHeader((h: any) => ({ ...h, showGstInPrint: e.target.checked }))}
              />
              Show GST in Print
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1.5 bg-white/10 border border-white/20 rounded-md px-2 py-1">
              <span className="text-[10px] uppercase tracking-wide text-slate-300">Date:</span>
              <input
                type="date"
                value={header.invoiceDate}
                onChange={(e) => setHeader({ ...header, invoiceDate: e.target.value })}
                className="bg-transparent text-white text-xs font-medium focus:outline-none [color-scheme:dark]"
              />
            </div>
            <div className="flex items-center gap-1.5 bg-white text-[#0f2942] rounded-md px-2 py-1 font-semibold">
              <span className="text-[10px] uppercase tracking-wide text-slate-500">Mode:</span>
              <select
                value={header.paymentMode}
                onChange={(e) => setHeader({ ...header, paymentMode: e.target.value })}
                className="bg-transparent text-[#0f2942] text-xs font-bold focus:outline-none cursor-pointer"
              >
                <option value="CREDIT">CREDIT</option>
                <option value="CASH">CASH</option>
                <option value="UPI">UPI</option>
                <option value="CARD">CARD</option>
                <option value="BANK">BANK TRANSFER</option>
                <option value="CHEQUE">CHEQUE</option>
                <option value="SPLIT">SPLIT PAY</option>
              </select>
            </div>
          </div>
        </div>

        {/* Receipt Letterhead / Supplier Header */}
        <div className="p-3.5 sm:p-5 bg-gradient-to-r from-slate-50 via-white to-sky-50/40 border-b-2 border-[#0f2942]">
          {isGstBill ? (
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                {activeCompany?.logoUrl && (
                  <img
                    src={activeCompany.logoUrl}
                    alt={activeCompany.name}
                    className="w-12 h-12 sm:w-14 sm:h-14 object-contain rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-base sm:text-lg font-extrabold text-[#0f2942] leading-tight truncate">
                    {activeCompany?.name || '-'}
                  </div>
                  {defaultGstAddress && <div className="text-xs text-slate-600 mt-0.5">{defaultGstAddress}</div>}
                  <div className="text-xs text-slate-700 mt-0.5">
                    GSTIN: <strong>{activeCompany?.gstin || 'N/A'}</strong> · State:{' '}
                    {activeCompany?.state || 'Maharashtra'} ({activeCompany?.stateCode || '27'})
                  </div>
                </div>
              </div>
              <span className="hidden sm:inline-block shrink-0 text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded bg-sky-50 text-sky-800 border border-sky-200">
                GST Letterhead
              </span>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-start gap-3">
                <input
                  ref={nonGstLogoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleNonGstLogoUpload}
                />
                {nonGstHeader.logoUrl ? (
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => nonGstLogoInputRef.current?.click()}
                      title="Click to change Non-GST logo"
                      className="block rounded-lg border border-slate-200 bg-white p-1 hover:border-[#0f2942] cursor-pointer"
                    >
                      <img
                        src={nonGstHeader.logoUrl}
                        alt="Non-GST Logo"
                        className="w-12 h-12 object-contain rounded"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        nonGstDirtyRef.current = true;
                        setNonGstHeader((prev) => ({ ...prev, logoUrl: '' }));
                      }}
                      title="Remove logo"
                      className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center shadow cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => nonGstLogoInputRef.current?.click()}
                    className="w-14 h-12 shrink-0 border border-dashed border-slate-300 rounded-lg bg-white flex flex-col items-center justify-center gap-0.5 text-[10px] text-slate-400 hover:border-[#0f2942] hover:text-[#0f2942] cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>Logo</span>
                  </button>
                )}

                <div className="flex-1 min-w-0">
                  <input
                    type="text"
                    placeholder="Enter business name for Non-GST receipt (or leave blank)"
                    value={nonGstHeader.companyName}
                    onChange={(e) => {
                      nonGstDirtyRef.current = true;
                      setNonGstHeader((prev) => ({ ...prev, companyName: e.target.value }));
                    }}
                    className="w-full text-base sm:text-lg font-bold text-[#0f2942] placeholder:text-slate-400 placeholder:font-normal bg-transparent border-b border-dashed border-slate-300 focus:border-[#0f2942] focus:outline-none pb-0.5"
                  />
                  <input
                    type="text"
                    placeholder="Enter address & phone for Non-GST receipt"
                    value={nonGstHeader.companyAddress}
                    onChange={(e) => {
                      nonGstDirtyRef.current = true;
                      setNonGstHeader((prev) => ({ ...prev, companyAddress: e.target.value }));
                    }}
                    className="w-full text-xs text-slate-600 placeholder:text-slate-400 bg-transparent border-b border-dashed border-slate-200 focus:border-[#0f2942] focus:outline-none mt-1 pb-0.5"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                {savedNonGstPresets.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-500">Saved:</span>
                    {savedNonGstPresets.map((preset) => {
                      const active =
                        nonGstHeader.companyName.trim().toLowerCase() === (preset.name || '').trim().toLowerCase();
                      return (
                        <div
                          key={preset.name}
                          className={`inline-flex items-center rounded-full border transition ${active
                            ? 'bg-[#0f2942] text-white border-[#0f2942]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                            }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              nonGstDirtyRef.current = true;
                              setNonGstHeader({
                                companyName: preset.name || '',
                                companyAddress: preset.address || '',
                                logoUrl: preset.logoUrl || '',
                              });
                            }}
                            className="px-2.5 py-0.5 font-medium cursor-pointer"
                          >
                            {preset.name}
                          </button>
                          <button
                            type="button"
                            title={`Remove saved name "${preset.name}"`}
                            onClick={() => handleDeleteSavedNonGstPreset(preset.name)}
                            className={`pr-2 pl-0.5 cursor-pointer ${active ? 'text-slate-300 hover:text-white' : 'text-slate-400 hover:text-red-600'
                              }`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        nonGstDirtyRef.current = true;
                        setNonGstHeader({ companyName: '', companyAddress: '', logoUrl: '' });
                      }}
                      className="px-2.5 py-0.5 rounded-full border border-dashed border-slate-300 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      Blank (No Name)
                    </button>
                  </div>
                ) : (
                  <span className="text-slate-400">Type a Non-GST business name once to auto-reuse across bills</span>
                )}

                <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberNonGstHeader}
                    onChange={(e) => setRememberNonGstHeader(e.target.checked)}
                  />
                  Remember for future bills
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Receipt BILL TO & DISPATCH Boxes */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3.5 sm:p-5 bg-slate-50/70 border-b border-slate-200">
          {/* Bill To Box */}
          <div className="lg:col-span-7 p-3 rounded-xl bg-white border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Bill To (Party)</span>
              <button
                type="button"
                onClick={() => openQuickCustomerModal()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284c7] hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add New Party
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <SearchableSelect
                compact
                placeholder="Pick saved customer (e.g. A.N)..."
                value={header.customerId}
                onChange={handleCustomerSelect}
                onAddNew={(typed) => openQuickCustomerModal(typed)}
                addNewLabel="Add New Customer"
                options={(customersData || []).map((c: any) => ({
                  value: c._id,
                  label: c.name,
                  subLabel: c.code,
                  searchText: [c.name, c.code, c.gstin, c.phone].filter(Boolean).join(' '),
                }))}
              />
              <input
                required
                placeholder="Customer / Party Name *"
                value={header.customerName}
                onChange={(e) => setHeader({ ...header, customerName: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0f2942]"
              />
            </div>

            <input
              placeholder="Billing address / city..."
              value={header.billingAddress}
              onChange={(e) => setHeader({ ...header, billingAddress: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs text-slate-700 placeholder:text-slate-400 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
            />

            {isGstBill && (
              <div className="grid grid-cols-12 gap-2">
                <input
                  placeholder="Party GSTIN"
                  value={header.customerGstin}
                  onChange={(e) => setHeader({ ...header, customerGstin: e.target.value.toUpperCase() })}
                  className="col-span-12 sm:col-span-6 px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
                />
                <input
                  placeholder="State"
                  value={header.state}
                  onChange={(e) => setHeader({ ...header, state: e.target.value })}
                  className="col-span-8 sm:col-span-4 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
                />
                <input
                  placeholder="Code"
                  title="State Code (e.g. 27=MH)"
                  value={header.stateCode}
                  onChange={(e) => setHeader({ ...header, stateCode: e.target.value })}
                  className="col-span-4 sm:col-span-2 px-2.5 py-1.5 text-xs text-center font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
                />
              </div>
            )}
          </div>

          {/* Dispatch / Extra Details Box */}
          <div className="lg:col-span-5 p-3 rounded-xl bg-white border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Dispatch Details</span>
              <button
                type="button"
                onClick={() => setShowMoreDetails((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0284c7] hover:underline cursor-pointer"
              >
                {showMoreDetails ? (
                  <>
                    Hide Extra <ChevronUp className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    More (Salesman, DC, Consignee) <ChevronDown className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Site / Reference"
                value={header.site}
                onChange={(e) => setHeader({ ...header, site: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
              />
              <input
                placeholder="Vehicle No"
                value={header.vehicleNo}
                onChange={(e) => setHeader({ ...header, vehicleNo: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
              />
            </div>

            <input
              placeholder="Transport / Delivery At"
              value={header.transport}
              onChange={(e) => setHeader({ ...header, transport: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
            />

            {showMoreDetails && (
              <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-100">
                <input
                  placeholder="Salesman"
                  value={header.salesman}
                  onChange={(e) => setHeader({ ...header, salesman: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
                />
                <input
                  placeholder="DC No"
                  value={header.dcNo}
                  onChange={(e) => setHeader({ ...header, dcNo: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
                />
                <input
                  placeholder="Consignee Name"
                  value={header.consigneeName}
                  onChange={(e) => setHeader({ ...header, consigneeName: e.target.value })}
                  className="col-span-2 sm:col-span-1 w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
                />
                <input
                  placeholder="Consignee GSTIN"
                  value={header.consigneeGstin}
                  onChange={(e) => setHeader({ ...header, consigneeGstin: e.target.value.toUpperCase() })}
                  className="col-span-2 sm:col-span-1 w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
                />
                <input
                  placeholder="Consignee Address"
                  value={header.consigneeAddress}
                  onChange={(e) => setHeader({ ...header, consigneeAddress: e.target.value })}
                  className="col-span-2 w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2942]"
                />
              </div>
            )}
          </div>
        </div>

        {/* Receipt Line Items / Particulars */}
        <div className="p-3.5 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Particulars / Items
              </span>
              <Badge tone="blue">{items.length}</Badge>
              <Badge tone="slate">{industryProfile.shortLabel}</Badge>
            </div>
            {industryProfile.enableBarcode && (
              <form onSubmit={handleBarcodeScan} className="flex items-center gap-2 flex-1 max-w-sm">
                <input
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder="Scan or type barcode & press Enter..."
                  className="flex-1 px-3 py-1.5 text-xs border border-sky-300 bg-sky-50/40 rounded-lg focus:outline-none focus:border-[#0f2942]"
                />
                <Button type="submit" size="sm" variant="secondary">
                  Add
                </Button>
              </form>
            )}
            <Button size="sm" variant="outline" onClick={handleAddItemRow}>
              <Plus className="w-3.5 h-3.5" /> Add Item
            </Button>
          </div>
          {barcodeMsg && <p className="text-xs text-amber-700">{barcodeMsg}</p>}

          {/* Mobile Line Item Cards (descending newest-first, collapsible accordion) */}
          <div className="md:hidden space-y-2.5">
            {items
              .map((_, i) => i)
              .reverse()
              .map((idx) => {
                const row = items[idx];
                const isExpanded = expandedItemIdx === idx;
                const area = calculateAreaMetrics(row.sizeA, row.sizeB, row.quantity, row.sizeUnit, row.unit);
                const sq = area.sqMtr > 0 ? area.sqMtr.toFixed(3) : '-';
                const sqFtDisp = area.sqFt > 0 ? area.sqFt.toFixed(2) : '';
                const previewRow = calcPreview?.byRowIdx?.[idx];

                if (!isExpanded) {
                  return (
                    <div
                      key={idx}
                      onClick={() => setExpandedItemIdx(idx)}
                      className="p-2.5 rounded-xl border border-slate-200 border-l-4 border-l-sky-500 bg-white hover:bg-sky-50/70 flex items-center justify-between gap-2 text-xs cursor-pointer transition shadow-2xs"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-sky-100 text-[#0f2942] font-mono font-semibold text-[11px] shrink-0">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {row.productName || `Tap to select ${industryProfile.trackInventory ? 'product' : 'service'}...`}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            Qty {row.quantity || 0} × ₹{Number(row.rate || 0).toFixed(2)}
                            {isGstBill
                              ? ` · CGST ${Number(row.gstPercent || 0) / 2}%${previewRow ? ` (₹${Number(previewRow.cgstAmount || 0).toFixed(2)})` : ''} + SGST ${Number(row.gstPercent || 0) / 2}%${previewRow ? ` (₹${Number(previewRow.sgstAmount || 0).toFixed(2)})` : ''}`
                              : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-bold text-[#0f2942]">{formatINR(previewRow?.totalAmount || 0)}</span>
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveItem(idx);
                            }}
                            className="p-1 text-red-500 hover:bg-red-50 rounded"
                            aria-label="Remove item"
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
                    <div
                      onClick={() => setExpandedItemIdx(-1)}
                      className="flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="px-1.5 py-0.5 rounded bg-[#0f2942] text-white font-mono font-semibold text-[11px] shrink-0">
                          Item #{idx + 1}
                        </span>
                        {row.productName && (
                          <span className="font-medium text-slate-700 truncate">{row.productName}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-bold text-[#0f2942]">{formatINR(previewRow?.totalAmount || 0)}</span>
                        <ChevronUp className="w-4 h-4 text-slate-500" />
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveItem(idx);
                            }}
                            className="p-1 text-red-500"
                            aria-label="Remove item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <SearchableSelect
                      label={industryProfile.trackInventory ? 'Product' : 'Service'}
                      placeholder={`Type ${industryProfile.trackInventory ? 'product' : 'service'} name, size or code...`}
                      value={row.productId}
                      onChange={(val) => handleProductSelect(idx, val)}
                      onAddNew={(typed) => openQuickProductModal(idx, typed)}
                      addNewLabel={`Add New ${industryProfile.trackInventory ? 'Product' : 'Service'}`}
                      emptyText={`No matching ${industryProfile.trackInventory ? 'products' : 'services'} found`}
                      options={productOptions}
                    />
                    <input
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                      placeholder="Item description"
                      value={row.productName}
                      onChange={(e) => updateItem(idx, 'productName', e.target.value)}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      {isGstBill && (
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-0.5">{industryProfile.taxCodeLabel}</label>
                          <input
                            className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                            placeholder="HSN"
                            value={row.hsnCode}
                            onChange={(e) => updateItem(idx, 'hsnCode', e.target.value)}
                          />
                        </div>
                      )}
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
                      {industryProfile.enableBatchExpiry && (
                        <>
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-0.5">Batch No</label>
                            <input
                              className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                              value={row.batchNo || ''}
                              onChange={(e) => updateItem(idx, 'batchNo', e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-0.5">Expiry</label>
                            <input
                              type="date"
                              className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                              value={row.expiryDate || ''}
                              onChange={(e) => updateItem(idx, 'expiryDate', e.target.value)}
                            />
                          </div>
                        </>
                      )}
                      {industryProfile.enableSerialImei && (
                        <div className="col-span-2">
                          <label className="block text-[11px] text-slate-500 mb-0.5">Serial / IMEI</label>
                          <input
                            className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                            placeholder="IMEI1, IMEI2"
                            value={row.serialInput ?? (row.serialNumbers || []).join(', ')}
                            onChange={(e) => updateItem(idx, 'serialInput', e.target.value)}
                          />
                        </div>
                      )}
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-0.5">
                          Qty {industryProfile.enableDimensions && sq !== '-' ? `(${sqFtDisp ? `${sqFtDisp} SqFt → ` : ''}${sq} SqM)` : ''}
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
                      {industryProfile.enableMrp && (
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-0.5">MRP</label>
                          <input
                            type="number"
                            step="0.01"
                            placeholder="0"
                            className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                            value={row.mrp}
                            onChange={(e) => updateItem(idx, 'mrp', toNumOrEmpty(e.target.value))}
                          />
                        </div>
                      )}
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
                      {isGstBill && (
                        <>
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
                              <strong>{formatINR(previewRow?.cgstAmount || 0)}</strong>
                            </div>
                            <div className="px-2.5 py-1.5 rounded bg-sky-50/80 border border-sky-200 flex items-center justify-between text-[11px] text-[#0f2942]">
                              <span>SGST ({Number(row.gstPercent || 0) / 2}%)</span>
                              <strong>{formatINR(previewRow?.sgstAmount || 0)}</strong>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-2 pt-1.5 border-t border-sky-200/70">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="flex-1 justify-center"
                        onClick={() => setExpandedItemIdx(-1)}
                      >
                        Minimize
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="flex-1 justify-center"
                        onClick={handleAddItemRow}
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Another
                      </Button>
                    </div>
                  </div>
                );
              })}
          </div>

          {/* Desktop Line Item Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs text-left min-w-[780px]">
              <thead className="bg-slate-50 border-y border-slate-200 text-slate-600 uppercase">
                <tr>
                  <th className="py-2 px-2 w-56">{industryProfile.trackInventory ? 'Product' : 'Service'}</th>
                  {isGstBill && <th className="py-2 px-2 w-24">{industryProfile.taxCodeLabel}</th>}
                  <th className="py-2 px-2 w-20">Unit</th>
                  {industryProfile.enableDimensions && (
                    <>
                      <th className="py-2 px-2 w-16">SizeA</th>
                      <th className="py-2 px-2 w-16">SizeB</th>
                      <th className="py-2 px-1 w-14">ft/m</th>
                    </>
                  )}
                  {industryProfile.enableBatchExpiry && <th className="py-2 px-2 w-32">Batch / Expiry</th>}
                  {industryProfile.enableSerialImei && <th className="py-2 px-2 w-36">Serial / IMEI</th>}
                  <th className="py-2 px-2 w-16">Qty</th>
                  {industryProfile.enableDimensions && (
                    <th className="py-2 px-2 w-20">{items.some((it) => isSqFtUnit(it.unit)) ? 'Sqft/Mtr' : 'Sq.Mtr'}</th>
                  )}
                  {industryProfile.enableMrp && <th className="py-2 px-2 w-20">MRP</th>}
                  <th className="py-2 px-2 w-24">{getRateHeaderLabel(items)}</th>
                  <th className="py-2 px-2 w-16">Dis%</th>
                  {isGstBill && <th className="py-2 px-2 w-16">GST%</th>}
                  {isGstBill && (
                    <>
                      <th className="py-2 px-2 text-right w-24">{cgstLabel}</th>
                      <th className="py-2 px-2 text-right w-24">{sgstLabel}</th>
                    </>
                  )}
                  <th className="py-2 px-2 text-right w-24">Total</th>
                  <th className="py-2 px-1"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row, idx) => {
                  const area = calculateAreaMetrics(row.sizeA, row.sizeB, row.quantity, row.sizeUnit, row.unit);
                  const sq = area.sqMtr > 0 ? area.sqMtr.toFixed(3) : '-';
                  const sqFtDisp = area.sqFt > 0 ? area.sqFt.toFixed(2) : '';
                  const previewRow = calcPreview?.byRowIdx?.[idx];
                  return (
                    <tr key={idx}>
                      <td className="py-2 px-1">
                        <div className="space-y-1">
                          <SearchableSelect
                            compact
                            dropdownMinWidth={320}
                            placeholder={`Search ${industryProfile.trackInventory ? 'product' : 'service'}...`}
                            value={row.productId}
                            onChange={(val) => handleProductSelect(idx, val)}
                            onAddNew={(typed) => openQuickProductModal(idx, typed)}
                            addNewLabel={`Add New ${industryProfile.trackInventory ? 'Product' : 'Service'}`}
                            emptyText={`No matching ${industryProfile.trackInventory ? 'products' : 'services'}`}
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
                      {isGstBill && (
                        <td className="py-2 px-1">
                          <input className="w-full px-2 py-1 border border-slate-300 rounded" placeholder="HSN" value={row.hsnCode} onChange={(e) => updateItem(idx, 'hsnCode', e.target.value)} />
                        </td>
                      )}
                      <td className="py-2 px-1">
                        <select className="w-full px-1.5 py-1 border border-slate-300 rounded" value={row.unit} onChange={(e) => updateItem(idx, 'unit', e.target.value)}>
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
                            <input type="number" step="0.01" placeholder="0" className="w-full px-1.5 py-1 border border-slate-300 rounded" value={row.sizeA} onChange={(e) => updateItem(idx, 'sizeA', toNumOrEmpty(e.target.value))} />
                          </td>
                          <td className="py-2 px-1">
                            <input type="number" step="0.01" placeholder="0" className="w-full px-1.5 py-1 border border-slate-300 rounded" value={row.sizeB} onChange={(e) => updateItem(idx, 'sizeB', toNumOrEmpty(e.target.value))} />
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
                      {industryProfile.enableBatchExpiry && (
                        <td className="py-2 px-1 space-y-1">
                          <input className="w-full px-1.5 py-1 border border-slate-300 rounded" placeholder="Batch" value={row.batchNo || ''} onChange={(e) => updateItem(idx, 'batchNo', e.target.value)} />
                          <input type="date" className="w-full px-1.5 py-1 border border-slate-300 rounded" value={row.expiryDate || ''} onChange={(e) => updateItem(idx, 'expiryDate', e.target.value)} />
                        </td>
                      )}
                      {industryProfile.enableSerialImei && (
                        <td className="py-2 px-1">
                          <input
                            className="w-full px-1.5 py-1 border border-slate-300 rounded"
                            placeholder="IMEI1, IMEI2"
                            value={row.serialInput ?? (row.serialNumbers || []).join(', ')}
                            onChange={(e) => updateItem(idx, 'serialInput', e.target.value)}
                          />
                        </td>
                      )}
                      <td className="py-2 px-1">
                        <input type="number" step="0.01" placeholder="0" className="w-full px-1.5 py-1 border border-slate-300 rounded" value={row.quantity} onChange={(e) => updateItem(idx, 'quantity', toNumOrEmpty(e.target.value))} />
                      </td>
                      {industryProfile.enableDimensions && (
                        <td className="py-2 px-1 font-mono text-slate-600">
                          {isSqFtUnit(row.unit) ? (
                            <>
                              <div>{sqFtDisp || '-'} ft²</div>
                              {sq !== '-' && <div className="text-[10px] text-slate-400">{sq} m²</div>}
                            </>
                          ) : (
                            <>
                              <div>{sq}</div>
                              {area.sizeUnit === 'ft' && sqFtDisp && (
                                <div className="text-[10px] text-slate-400">{sqFtDisp} ft²</div>
                              )}
                            </>
                          )}
                        </td>
                      )}
                      {industryProfile.enableMrp && (
                        <td className="py-2 px-1">
                          <input type="number" step="0.01" placeholder="0" className="w-full px-1.5 py-1 border border-slate-300 rounded" value={row.mrp} onChange={(e) => updateItem(idx, 'mrp', toNumOrEmpty(e.target.value))} />
                        </td>
                      )}
                      <td className="py-2 px-1">
                        <input type="number" step="0.01" placeholder="0" className="w-full px-1.5 py-1 border border-slate-300 rounded" value={row.rate} onChange={(e) => updateItem(idx, 'rate', toNumOrEmpty(e.target.value))} />
                      </td>
                      <td className="py-2 px-1">
                        <input type="number" step="0.1" placeholder="0" className="w-full px-1.5 py-1 border border-slate-300 rounded" value={row.discountPercent} onChange={(e) => updateItem(idx, 'discountPercent', toNumOrEmpty(e.target.value))} />
                      </td>
                      {isGstBill && (
                        <td className="py-2 px-1">
                          <select className="w-full px-1.5 py-1 border border-slate-300 rounded" value={row.gstPercent} onChange={(e) => updateItem(idx, 'gstPercent', Number(e.target.value))}>
                            <option value={0}>0%</option>
                            <option value={5}>5%</option>
                            <option value={12}>12%</option>
                            <option value={18}>18%</option>
                            <option value={28}>28%</option>
                          </select>
                        </td>
                      )}
                      {isGstBill && (
                        <>
                          <td className="py-2 px-2 text-right text-[11px] text-slate-700 whitespace-nowrap">
                            <div>{formatINR(previewRow?.cgstAmount || 0)}</div>
                            <div className="text-[10px] text-slate-400">{Number(row.gstPercent || 0) / 2}%</div>
                          </td>
                          <td className="py-2 px-2 text-right text-[11px] text-slate-700 whitespace-nowrap">
                            <div>{formatINR(previewRow?.sgstAmount || 0)}</div>
                            <div className="text-[10px] text-slate-400">{Number(row.gstPercent || 0) / 2}%</div>
                          </td>
                        </>
                      )}
                      <td className="py-2 px-2 text-right font-semibold">{formatINR(previewRow?.totalAmount || 0)}</td>
                      <td className="py-2 px-1">
                        {items.length > 1 && (
                          <button onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))} className="p-1 text-red-500">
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

        {/* Receipt Footer: Charges & Live Bill Totals */}
        <div className="p-3.5 sm:p-5 bg-slate-50/90 border-t-2 border-slate-200">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <InputField label="Cartage / Freight (₹)" type="number" step="0.01" value={header.cartage} onChange={(e) => setHeader({ ...header, cartage: e.target.value })} />
              <InputField label="Extra Discount %" type="number" step="0.1" value={header.headerDiscountPercent} onChange={(e) => setHeader({ ...header, headerDiscountPercent: e.target.value })} />
              {header.paymentMode === 'CREDIT' ? (
                <InputField label="Advance Paid (₹)" type="number" step="0.01" value={header.advance} onChange={(e) => setHeader({ ...header, advance: e.target.value })} />
              ) : header.paymentMode === 'SPLIT' ? (
                <div className="flex flex-col justify-end text-xs">
                  <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold text-center">
                    Split Paid:{' '}
                    {formatINR(
                      (header.paymentSplits || []).reduce((s: number, r: any) => s + (Number(r.amount) || 0), 0),
                    )}
                  </div>
                </div>
              ) : (
                <InputField
                  label={`${header.paymentMode} Ref / Txn #`}
                  placeholder="Optional ref / UTR / cheque #"
                  value={header.paymentReference || ''}
                  onChange={(e) => setHeader({ ...header, paymentReference: e.target.value })}
                />
              )}

              {/* Payment Mode & Split Payment Selector */}
              <div className="sm:col-span-3 p-3 bg-white rounded-xl border border-slate-200 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Payment Mode
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {[
                      { value: 'CREDIT', label: 'Credit' },
                      { value: 'CASH', label: 'Cash' },
                      { value: 'UPI', label: 'UPI' },
                      { value: 'CARD', label: 'Card' },
                      { value: 'BANK', label: 'Bank' },
                      { value: 'CHEQUE', label: 'Cheque' },
                      { value: 'SPLIT', label: planUsage && !planUsage.features?.allowSplitPayment ? 'Split Pay (Growth+)' : 'Split Pay' },
                    ].map((pm) => {
                      const active = header.paymentMode === pm.value;
                      const splitLocked = pm.value === 'SPLIT' && Boolean(planUsage && !planUsage.features?.allowSplitPayment);
                      return (
                        <button
                          key={pm.value}
                          type="button"
                          onClick={() => {
                            if (splitLocked) {
                              setErrorMsg(`Split Payment requires Business Growth or Enterprise Suite plan (current: ${planUsage?.planName}). Upgrade your plan to unlock Split Pay.`);
                              return;
                            }
                            setHeader({ ...header, paymentMode: pm.value });
                          }}
                          className={`px-2.5 py-1 rounded-md font-semibold border transition cursor-pointer ${active
                            ? 'bg-[#0f2942] text-white border-[#0f2942]'
                            : splitLocked
                              ? 'bg-slate-100 text-slate-400 border-slate-200'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-sky-50'
                            }`}
                        >
                          {pm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {header.paymentMode === 'SPLIT' && (() => {
                  const splits: any[] = header.paymentSplits || [];
                  const totalBill = Number(calcPreview?.grandTotal || 0);
                  const splitPaid = splits.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
                  const remCredit = Math.max(0, totalBill - splitPaid);
                  return (
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      {splits.map((sp, sIdx) => (
                        <div key={sIdx} className="grid grid-cols-12 gap-1.5 items-center">
                          <select
                            value={sp.mode}
                            onChange={(e) =>
                              setHeader((h: any) => ({
                                ...h,
                                paymentSplits: (h.paymentSplits || []).map((r: any, i: number) =>
                                  i === sIdx ? { ...r, mode: e.target.value } : r,
                                ),
                              }))
                            }
                            className="col-span-4 sm:col-span-3 px-2 py-1.5 border border-slate-300 rounded-md bg-white text-xs font-semibold"
                          >
                            <option value="CASH">Cash</option>
                            <option value="UPI">UPI</option>
                            <option value="CARD">Card</option>
                            <option value="BANK">Bank Transfer</option>
                            <option value="CHEQUE">Cheque</option>
                          </select>
                          <input
                            type="number"
                            step="0.01"
                            placeholder="Amount ₹"
                            value={sp.amount}
                            onChange={(e) =>
                              setHeader((h: any) => ({
                                ...h,
                                paymentSplits: (h.paymentSplits || []).map((r: any, i: number) =>
                                  i === sIdx ? { ...r, amount: Number(e.target.value) } : r,
                                ),
                              }))
                            }
                            className="col-span-4 sm:col-span-3 px-2 py-1.5 border border-slate-300 rounded-md bg-white text-xs font-semibold"
                          />
                          <input
                            placeholder="Ref / Txn #"
                            value={sp.referenceNo || ''}
                            onChange={(e) =>
                              setHeader((h: any) => ({
                                ...h,
                                paymentSplits: (h.paymentSplits || []).map((r: any, i: number) =>
                                  i === sIdx ? { ...r, referenceNo: e.target.value } : r,
                                ),
                              }))
                            }
                            className="col-span-4 sm:col-span-4 px-2 py-1.5 border border-slate-200 rounded-md bg-white text-xs"
                          />
                          <div className="col-span-12 sm:col-span-2 flex items-center justify-end gap-1">
                            {remCredit > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setHeader((h: any) => ({
                                    ...h,
                                    paymentSplits: (h.paymentSplits || []).map((r: any, i: number) =>
                                      i === sIdx
                                        ? { ...r, amount: Number((Number(r.amount || 0) + remCredit).toFixed(2)) }
                                        : r,
                                    ),
                                  }))
                                }
                                className="px-1.5 py-1 rounded bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-semibold hover:bg-sky-100 cursor-pointer"
                              >
                                Fill Bal
                              </button>
                            )}
                            {splits.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setHeader((h: any) => ({
                                    ...h,
                                    paymentSplits: (h.paymentSplits || []).filter((_: any, i: number) => i !== sIdx),
                                  }))
                                }
                                className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer"
                                aria-label="Remove payment split"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setHeader((h: any) => ({
                              ...h,
                              paymentSplits: [
                                ...(h.paymentSplits || []),
                                { mode: 'CARD', amount: 0, referenceNo: '' },
                              ],
                            }))
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0284c7] hover:underline cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Payment Mode
                        </button>
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="text-emerald-700 font-semibold">Paid: {formatINR(splitPaid)}</span>
                          <span className={remCredit > 0 ? 'text-amber-700 font-semibold' : 'text-slate-500'}>
                            {remCredit > 0 ? `Credit Due: ${formatINR(remCredit)}` : 'Settled in Full'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
              <div className="sm:col-span-3">
                <InputField label="Remarks / Note on Receipt" placeholder="Optional note printed on receipt..." value={header.note} onChange={(e) => setHeader({ ...header, note: e.target.value })} />
              </div>
              {industryProfile.enableRecurring && (
                <div className="sm:col-span-3 p-3 bg-sky-50 border border-sky-200 rounded-lg space-y-2 text-xs">
                  <label className="inline-flex items-center gap-2 font-semibold text-sky-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(header.isRecurring)}
                      onChange={(e) => setHeader({ ...header, isRecurring: e.target.checked })}
                    />
                    Recurring Retainer / Subscription Invoice
                  </label>
                  {header.isRecurring && (
                    <div className="grid grid-cols-2 gap-2">
                      <SelectField
                        label="Interval"
                        value={header.recurrenceInterval || 'MONTHLY'}
                        onChange={(e) => setHeader({ ...header, recurrenceInterval: e.target.value })}
                      >
                        <option value="MONTHLY">Monthly</option>
                        <option value="QUARTERLY">Quarterly</option>
                        <option value="YEARLY">Yearly</option>
                      </SelectField>
                      <InputField
                        label="Next Billing Date"
                        type="date"
                        value={header.nextBillingDate || ''}
                        onChange={(e) => setHeader({ ...header, nextBillingDate: e.target.value })}
                      />
                    </div>
                  )}
                </div>
              )}
              {isGstBill && calcPreview?.slabBreakdown?.length > 0 && (
                <div className="sm:col-span-3 p-2.5 bg-white rounded-lg border border-slate-200 overflow-x-auto">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    GST Tax Breakdown (CGST + SGST)
                  </div>
                  <table className="w-full text-[11px] text-left">
                    <thead className="text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-1 pr-2">Slab</th>
                        <th className="py-1 px-2 text-right">Taxable</th>
                        <th className="py-1 px-2 text-right">{cgstLabel}</th>
                        <th className="py-1 px-2 text-right">{sgstLabel}</th>
                        <th className="py-1 pl-2 text-right">Total GST</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {calcPreview.slabBreakdown.map((s: any, i: number) => (
                        <tr key={i}>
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
              )}
              {calcPreview?.amountInWords && (
                <div className="sm:col-span-3 p-2.5 bg-white rounded-lg border border-slate-200 text-xs text-slate-700">
                  <strong>Amount in Words:</strong> {calcPreview.amountInWords}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white rounded-xl border-2 border-[#0f2942]/20 overflow-hidden text-xs shadow-2xs">
              <div className="p-3.5 space-y-1.5">
                <div className="flex justify-between items-center pb-1.5 border-b border-slate-100">
                  <span className="font-bold uppercase tracking-wider text-[10px] text-slate-500">Bill Summary</span>
                  <Badge tone={header.showGstInPrint ? 'blue' : 'slate'}>
                    {header.showGstInPrint ? 'GST Tax Invoice' : 'Non-GST Memo'}
                  </Badge>
                </div>
                {isGstBill ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Tax Type:</span>
                      <Badge tone="blue">CGST + SGST</Badge>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Taxable Value:</span>
                      <span className="font-medium">{formatINR(calcPreview?.taxableTotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">{cgstLabel}:</span>
                      <span className="font-medium">{formatINR(calcPreview?.cgstTotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">{sgstLabel}:</span>
                      <span className="font-medium">{formatINR(calcPreview?.sgstTotal)}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-slate-800">
                      <span>Total GST:</span>
                      <span>{formatINR(calcPreview?.taxTotal)}</span>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between">
                    <span className="text-slate-600">Sub Total (No GST):</span>
                    <span className="font-medium">{formatINR(calcPreview?.taxableTotal)}</span>
                  </div>
                )}
                {Number(calcPreview?.roundOff || 0) !== 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">Round Off:</span>
                    <span>{formatINR(calcPreview?.roundOff)}</span>
                  </div>
                )}
              </div>
              <div className="bg-[#0f2942] text-white px-3.5 py-2.5 flex justify-between items-center text-base font-bold">
                <span>Grand Total</span>
                <span>{formatINR(calcPreview?.grandTotal)}</span>
              </div>
              <div className="p-3 bg-slate-50 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full sm:w-auto justify-center"
                  disabled={saveMut.isPending}
                  onClick={() => saveMut.mutate('DRAFT')}
                >
                  Save Draft
                </Button>
                <Button
                  type="button"
                  className="w-full sm:w-auto justify-center"
                  onClick={() => {
                    setErrorMsg('');
                    setPreviewTemplateOpen(false);
                    setPreviewOpen(true);
                  }}
                >
                  <Eye className="w-4 h-4" /> Preview Bill
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <Modal open={quickCustOpen} onClose={() => setQuickCustOpen(false)} title="Add New Customer">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createCustomerMut.mutate();
          }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          <InputField
            label="Customer Code *"
            required
            value={quickCustForm.code}
            onChange={(e) => setQuickCustForm({ ...quickCustForm, code: e.target.value })}
          />
          <InputField
            label="Customer / Party Name *"
            required
            autoFocus
            value={quickCustForm.name}
            onChange={(e) => setQuickCustForm({ ...quickCustForm, name: e.target.value })}
          />
          <InputField
            label="Phone"
            value={quickCustForm.phone}
            onChange={(e) => setQuickCustForm({ ...quickCustForm, phone: e.target.value })}
          />
          <InputField
            label="GSTIN"
            value={quickCustForm.gstin}
            onChange={(e) => {
              const gstin = e.target.value.toUpperCase();
              const inferredCode = /^\d{2}/.test(gstin) ? gstin.slice(0, 2) : quickCustForm.stateCode;
              setQuickCustForm({ ...quickCustForm, gstin, stateCode: inferredCode });
            }}
          />
          <InputField
            label="State"
            value={quickCustForm.state}
            onChange={(e) => setQuickCustForm({ ...quickCustForm, state: e.target.value })}
          />
          <InputField
            label="State Code (27=MH)"
            value={quickCustForm.stateCode}
            onChange={(e) => setQuickCustForm({ ...quickCustForm, stateCode: e.target.value })}
          />
          <InputField
            label="Address Line 1"
            value={quickCustForm.addressLine1}
            onChange={(e) => setQuickCustForm({ ...quickCustForm, addressLine1: e.target.value })}
          />
          <InputField
            label="Address Line 2"
            value={quickCustForm.addressLine2}
            onChange={(e) => setQuickCustForm({ ...quickCustForm, addressLine2: e.target.value })}
          />
          {quickCustErr && (
            <div className="sm:col-span-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {quickCustErr}
            </div>
          )}
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setQuickCustOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createCustomerMut.isPending}>
              {createCustomerMut.isPending ? 'Saving...' : 'Save & Select Customer'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={quickProdOpen}
        onClose={() => setQuickProdOpen(false)}
        title={`Add New ${industryProfile.trackInventory ? 'Product' : 'Service'}`}
      >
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
            onChange={(e) => setQuickProdForm({ ...quickProdForm, productCode: e.target.value })}
          />
          <InputField
            label={`${industryProfile.trackInventory ? 'Product' : 'Service'} Name *`}
            required
            autoFocus
            value={quickProdForm.name}
            onChange={(e) => setQuickProdForm({ ...quickProdForm, name: e.target.value })}
          />
          <InputField
            label="Brand / Category"
            value={quickProdForm.brand}
            onChange={(e) => setQuickProdForm({ ...quickProdForm, brand: e.target.value })}
          />
          <InputField
            label={industryProfile.taxCodeLabel}
            value={quickProdForm.hsnCode}
            onChange={(e) => setQuickProdForm({ ...quickProdForm, hsnCode: e.target.value })}
          />
          <SelectField
            label="Unit"
            value={quickProdForm.unit}
            onChange={(e) => setQuickProdForm(convertLineItemOnUnitChange(quickProdForm, e.target.value))}
          >
            <option value="Sq.Ft.">Sq.Ft.</option>
            <option value="Sq.Mtr.">Sq.Mtr.</option>
            <option value="nos">nos</option>
            <option value="PCS">PCS</option>
            <option value="BOX">BOX</option>
            <option value="HRS">HRS</option>
            <option value="Kg">Kg</option>
          </SelectField>
          <InputField
            label={isSqFtUnit(quickProdForm.unit) ? 'Sales Rate in Feet (₹) *' : 'Sales Rate (₹) *'}
            type="number"
            step="0.01"
            required
            value={quickProdForm.salesRate}
            onChange={(e) => setQuickProdForm({ ...quickProdForm, salesRate: e.target.value })}
          />
          <InputField
            label={isSqFtUnit(quickProdForm.unit) ? 'Purchase Rate in Feet (₹)' : 'Purchase Rate (₹)'}
            type="number"
            step="0.01"
            value={quickProdForm.purchaseRate}
            onChange={(e) => setQuickProdForm({ ...quickProdForm, purchaseRate: e.target.value })}
          />
          <SelectField
            label="GST %"
            value={quickProdForm.gstPercent}
            onChange={(e) => setQuickProdForm({ ...quickProdForm, gstPercent: e.target.value })}
          >
            <option value="0">0%</option>
            <option value="5">5%</option>
            <option value="12">12%</option>
            <option value="18">18%</option>
            <option value="28">28%</option>
          </SelectField>
          {industryProfile.enableDimensions && (
            <>
              <SelectField
                label="Size Unit"
                value={quickProdForm.sizeUnit || 'm'}
                onChange={(e) => setQuickProdForm(convertLineItemOnSizeUnitChange(quickProdForm, e.target.value as 'ft' | 'm'))}
              >
                <option value="ft">Feet (ft)</option>
                <option value="m">Meters (m)</option>
              </SelectField>
              <InputField
                label={`Size A (Length ${quickProdForm.sizeUnit === 'm' ? 'm' : 'ft'})`}
                type="number"
                step="0.01"
                value={quickProdForm.sizeA}
                onChange={(e) => setQuickProdForm({ ...quickProdForm, sizeA: e.target.value })}
              />
              <InputField
                label={`Size B (Width ${quickProdForm.sizeUnit === 'm' ? 'm' : 'ft'})`}
                type="number"
                step="0.01"
                value={quickProdForm.sizeB}
                onChange={(e) => setQuickProdForm({ ...quickProdForm, sizeB: e.target.value })}
              />
            </>
          )}
          {industryProfile.enableMrp && (
            <InputField
              label="MRP (₹)"
              type="number"
              step="0.01"
              value={quickProdForm.mrp}
              onChange={(e) => setQuickProdForm({ ...quickProdForm, mrp: e.target.value })}
            />
          )}
          {industryProfile.enableBarcode && (
            <InputField
              label="Barcode"
              value={quickProdForm.barcode}
              onChange={(e) => setQuickProdForm({ ...quickProdForm, barcode: e.target.value })}
            />
          )}
          {industryProfile.enableBatchExpiry && (
            <>
              <InputField
                label="Batch No"
                value={quickProdForm.batchNo}
                onChange={(e) => setQuickProdForm({ ...quickProdForm, batchNo: e.target.value })}
              />
              <InputField
                label="Expiry Date"
                type="date"
                value={quickProdForm.expiryDate}
                onChange={(e) => setQuickProdForm({ ...quickProdForm, expiryDate: e.target.value })}
              />
            </>
          )}
          {industryProfile.enableSerialImei && (
            <InputField
              label="Warranty (Months)"
              type="number"
              value={quickProdForm.warrantyMonths}
              onChange={(e) => setQuickProdForm({ ...quickProdForm, warrantyMonths: e.target.value })}
            />
          )}
          {industryProfile.trackInventory && (
            <InputField
              label="Opening Stock Qty"
              type="number"
              step="0.01"
              value={quickProdForm.openingQty}
              onChange={(e) => setQuickProdForm({ ...quickProdForm, openingQty: e.target.value })}
            />
          )}
          {quickProdErr && (
            <div className="sm:col-span-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {quickProdErr}
            </div>
          )}
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setQuickProdOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createProductMut.isPending}>
              {createProductMut.isPending ? 'Saving...' : `Save & Select ${industryProfile.trackInventory ? 'Product' : 'Service'}`}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Pre-Save Bill Preview & Theme Styler Modal */}
      <Modal
        open={previewOpen}
        onClose={() => {
          setPreviewOpen(false);
          setPreviewTemplateOpen(false);
        }}
        title={previewTemplateOpen ? 'Preview & Customize Template' : 'Preview Bill'}
        maxWidth={previewTemplateOpen ? 'max-w-7xl' : 'max-w-5xl'}
        bodyClassName="p-3 sm:p-4 flex flex-col gap-2.5 overflow-hidden"
        footer={
          <div className="space-y-2">
            {errorMsg && (
              <div className="p-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">{errorMsg}</div>
            )}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-between sm:items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto justify-center"
                onClick={() => setPreviewOpen(false)}
              >
                Back to Edit
              </Button>
              <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full sm:w-auto justify-center"
                  disabled={saveMut.isPending}
                  onClick={() => saveMut.mutate('DRAFT')}
                >
                  Save Draft
                </Button>
                <Button
                  type="button"
                  className="w-full sm:w-auto justify-center"
                  disabled={saveMut.isPending}
                  onClick={() => saveMut.mutate('FINALIZED')}
                >
                  {saveMut.isPending ? 'Generating...' : 'Generate Bill'}
                </Button>
              </div>
            </div>
          </div>
        }
      >
        {/* Static Top Bar: Size + Template Toggle */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
          <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setPreviewPaper('A4')}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${previewPaper === 'A4' ? 'bg-[#0f2942] text-white' : 'text-slate-600'
                }`}
            >
              A4 Size
            </button>
            <button
              type="button"
              onClick={() => setPreviewPaper('A5')}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${previewPaper === 'A5' ? 'bg-[#0f2942] text-white' : 'text-slate-600'
                }`}
            >
              A5 Compact
            </button>
          </div>
          <button
            type="button"
            onClick={() => setPreviewTemplateOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${previewTemplateOpen
              ? 'bg-[#0f2942] text-white border-[#0f2942]'
              : 'bg-white text-[#0f2942] border-slate-300 hover:bg-slate-50'
              }`}
          >
            <Palette className="w-3.5 h-3.5" />
            {previewTemplateOpen ? 'Hide Template' : 'Template'}
          </button>
        </div>

        {/* One-View Split Layout: Scrollable Bill in background/left, Template drawer from right on mobile / right column on desktop */}
        <div
          className={`flex-1 min-h-0 relative overflow-hidden ${previewTemplateOpen
            ? 'min-h-[300px] lg:min-h-0 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-4 lg:items-stretch'
            : 'flex flex-col'
            }`}
        >
          {/* Left / Background Compartment: Live Bill Preview */}
          <div className="h-full bg-slate-100/80 p-2 sm:p-4 rounded-xl border border-slate-200 overflow-auto">
            <InvoicePreviewSheet
              inv={previewInvData}
              company={activeCompany}
              printCfg={previewPrintCfg}
              paperSize={previewPaper}
              displayCompanyName={isGstBill ? activeCompany?.name || '' : nonGstHeader.companyName}
              displayCompanyAddress={isGstBill ? defaultGstAddress : nonGstHeader.companyAddress}
              effectiveLogo={isGstBill ? activeCompany?.logoUrl || '' : nonGstHeader.logoUrl || ''}
              qrDataUrl={previewQrUrl}
              effectiveUpiId={previewUpiId}
              qrPayableAmount={previewPayableAmt}
              upiUri={previewUpiUri}
            />
          </div>

          {previewTemplateOpen && (
            <div
              onClick={() => setPreviewTemplateOpen(false)}
              className="lg:hidden absolute inset-0 z-20 bg-slate-900/35 rounded-xl"
            />
          )}

          {/* Right Compartment: Slides from right over background bill on mobile; right column on desktop */}
          {previewTemplateOpen && (
            <div className="absolute inset-y-0 right-0 z-30 w-[86%] max-w-[330px] overflow-y-auto p-3 bg-slate-50 border border-slate-200 rounded-xl shadow-2xl space-y-3 lg:static lg:z-auto lg:w-auto lg:max-w-none lg:h-full lg:shadow-none">
              <div className="flex items-center justify-between lg:hidden pb-2 border-b border-slate-200">
                <span className="text-xs font-bold text-[#0f2942] uppercase tracking-wider">Choose Template</span>
                <button
                  type="button"
                  onClick={() => setPreviewTemplateOpen(false)}
                  className="p-1 rounded-md text-slate-500 hover:bg-slate-200"
                  aria-label="Close templates"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <BillStyleSelector
                templateStyle={templateStyle}
                themeColor={themeColor}
                onChangeStyle={(style) => {
                  selectBillStyle(style);
                  if (window.innerWidth < 1024) setPreviewTemplateOpen(false);
                }}
                onChangeColor={selectBillColor}
                compact
                sidebar
              />

              <div className="pt-2.5 border-t border-slate-200 space-y-2.5 text-xs">
                <div className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                  Show in Bill:
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(header.showGstInPrint)}
                      onChange={(e) => setHeader((h: any) => ({ ...h, showGstInPrint: e.target.checked }))}
                    />
                    GST (CGST + SGST)
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={previewToggles.showHsn}
                      onChange={(e) => setPreviewToggles((t) => ({ ...t, showHsn: e.target.checked }))}
                    />
                    HSN
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={previewToggles.showSize}
                      onChange={(e) => setPreviewToggles((t) => ({ ...t, showSize: e.target.checked }))}
                    />
                    Size / Sq.Mtr
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={previewToggles.showBank}
                      onChange={(e) => setPreviewToggles((t) => ({ ...t, showBank: e.target.checked }))}
                    />
                    Bank Details
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={previewToggles.showConsignee}
                      onChange={(e) => setPreviewToggles((t) => ({ ...t, showConsignee: e.target.checked }))}
                    />
                    Consignee
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={previewToggles.showCompany}
                      onChange={(e) => setPreviewToggles((t) => ({ ...t, showCompany: e.target.checked }))}
                    />
                    Company Header
                  </label>
                  <label className="col-span-2 inline-flex items-center gap-1.5 cursor-pointer font-semibold text-[#0f2942]">
                    <input
                      type="checkbox"
                      checked={previewToggles.showQr}
                      onChange={(e) => setPreviewToggles((t) => ({ ...t, showQr: e.target.checked }))}
                    />
                    UPI Payment QR
                  </label>
                </div>

                <div className="space-y-2 p-2.5 rounded-lg bg-white border border-slate-200">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                    <QrCode className="w-4 h-4 text-emerald-600" />
                    <span>UPI ID for QR:</span>
                  </div>
                  <input
                    type="text"
                    placeholder="e.g. yourshop@okaxis or 9876543210@ybl"
                    value={previewUpiDraft.upiId}
                    onChange={(e) => setPreviewUpiDraft((d) => ({ ...d, upiId: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:border-[#0f2942]"
                  />
                  <input
                    type="text"
                    placeholder="Payee Name (optional)"
                    value={previewUpiDraft.upiName}
                    onChange={(e) => setPreviewUpiDraft((d) => ({ ...d, upiName: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:border-[#0f2942]"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full justify-center"
                    disabled={previewUpiSaving}
                    onClick={handleSavePreviewUpi}
                  >
                    {previewUpiSaving ? 'Saving...' : 'Save UPI ID'}
                  </Button>
                </div>
                {previewUpiErr && <p className="text-xs text-red-600">{previewUpiErr}</p>}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};

// ================= SALES REGISTER =================
const toYMD = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const SalesRegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { industryProfile } = useAuth();
  const [search, setSearch] = useState('');
  const [customerFilter, setCustomerFilter] = useState('');
  const [status, setStatus] = useState('');
  const [billTypeFilter, setBillTypeFilter] = useState('');
  const [periodMode, setPeriodMode] = useState<'ALL' | 'MONTHLY' | 'WEEKLY' | 'CUSTOM'>('ALL');
  const [monthValue, setMonthValue] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [weekPreset, setWeekPreset] = useState<'THIS_WEEK' | 'LAST_7' | 'LAST_WEEK'>('THIS_WEEK');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [combinedBusy, setCombinedBusy] = useState(false);
  const [excelBusy, setExcelBusy] = useState(false);
  const [combinedErr, setCombinedErr] = useState('');

  const periodRange = useMemo(() => {
    if (periodMode === 'MONTHLY' && /^\d{4}-\d{2}$/.test(monthValue)) {
      const [y, m] = monthValue.split('-').map(Number);
      const start = new Date(y, m - 1, 1);
      const end = new Date(y, m, 0);
      const monthName = start.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
      return {
        from: toYMD(start),
        to: toYMD(end),
        label: `Monthly (${monthName})`,
      };
    }
    if (periodMode === 'WEEKLY') {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (weekPreset === 'LAST_7') {
        const start = new Date(today);
        start.setDate(today.getDate() - 6);
        return {
          from: toYMD(start),
          to: toYMD(today),
          label: `Weekly (${formatDateIN(start)} - ${formatDateIN(today)})`,
        };
      }
      const dayOfWeek = today.getDay();
      const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      const monday = new Date(today);
      monday.setDate(today.getDate() - diffToMon);
      if (weekPreset === 'LAST_WEEK') {
        const prevMon = new Date(monday);
        prevMon.setDate(monday.getDate() - 7);
        const prevSun = new Date(prevMon);
        prevSun.setDate(prevMon.getDate() + 6);
        return {
          from: toYMD(prevMon),
          to: toYMD(prevSun),
          label: `Last Week (${formatDateIN(prevMon)} - ${formatDateIN(prevSun)})`,
        };
      }
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      return {
        from: toYMD(monday),
        to: toYMD(sunday),
        label: `This Week (${formatDateIN(monday)} - ${formatDateIN(sunday)})`,
      };
    }
    if (periodMode === 'CUSTOM') {
      return {
        from: customFrom,
        to: customTo,
        label:
          customFrom || customTo
            ? `${customFrom || 'Start'} to ${customTo || 'Today'}`
            : 'Custom Dates',
      };
    }
    return { from: '', to: '', label: 'All Dates' };
  }, [periodMode, monthValue, weekPreset, customFrom, customTo]);

  const { data: customersList = [] } = useQuery({
    queryKey: ['customers-history-dropdown'],
    queryFn: async () => (await api.get('/customers?limit=200')).data.data,
  });

  const { data } = useQuery({
    queryKey: [
      'sales-invoices',
      search,
      customerFilter,
      status,
      billTypeFilter,
      periodRange.from,
      periodRange.to,
    ],
    queryFn: async () =>
      (
        await api.get(
          `/sales?search=${encodeURIComponent(search)}&customerId=${encodeURIComponent(customerFilter)}&status=${status}&billType=${billTypeFilter}&from=${encodeURIComponent(periodRange.from)}&to=${encodeURIComponent(periodRange.to)}&limit=150`,
        )
      ).data,
  });

  const rows: any[] = data?.data || [];
  const exportableRows = useMemo(
    () => (status === 'CANCELLED' ? rows : rows.filter((r) => r.status !== 'CANCELLED')),
    [rows, status],
  );
  const visibleIds = useMemo(() => rows.map((r) => r._id), [rows]);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleIds);
    }
  };

  const targetCount = selectedIds.length > 0 ? selectedIds.length : exportableRows.length;

  const handleCombinedPdf = async (mode: 'download' | 'share') => {
    if (targetCount === 0) return;
    setCombinedErr('');
    setCombinedBusy(true);
    try {
      const selectedCustomer = customersList.find((c: any) => c._id === customerFilter);
      const customerTag = (selectedCustomer?.name || 'All_Customers')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 28);
      const periodLabel =
        selectedIds.length > 0
          ? `${periodRange.label} · ${selectedIds.length} Selected`
          : periodRange.label;
      const resp = await api.post(
        '/sales/combined-pdf',
        {
          ...(selectedIds.length > 0 ? { invoiceIds: selectedIds } : {}),
          customerId: customerFilter || undefined,
          status: status || undefined,
          billType: billTypeFilter || undefined,
          from: periodRange.from || undefined,
          to: periodRange.to || undefined,
          search: search || undefined,
          periodLabel,
        },
        { responseType: 'blob' },
      );
      const fileName = `${customerTag}_Combined_${targetCount}_Bills.pdf`;
      const pdfBlob = new Blob([resp.data], { type: 'application/pdf' });
      if (mode === 'share' && canNativeSharePdfFile()) {
        const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
        const result = await sharePdfFileDirectly(file);
        if (result === 'unsupported') {
          triggerPdfDownload(pdfBlob, fileName);
        }
      } else {
        triggerPdfDownload(pdfBlob, fileName);
      }
    } catch (err: any) {
      setCombinedErr(err?.response?.data?.message || 'Failed to generate combined PDF');
    } finally {
      setCombinedBusy(false);
    }
  };

  const handleExportExcel = async () => {
    if (targetCount === 0) return;
    setCombinedErr('');
    setExcelBusy(true);
    try {
      const selectedCustomer = customersList.find((c: any) => c._id === customerFilter);
      const customerTag = (selectedCustomer?.name || 'All_Customers')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 28);
      const periodLabel =
        selectedIds.length > 0
          ? `${periodRange.label} · ${selectedIds.length} Selected`
          : periodRange.label;
      const resp = await api.post(
        '/sales/export-excel',
        {
          ...(selectedIds.length > 0 ? { invoiceIds: selectedIds } : {}),
          customerId: customerFilter || undefined,
          status: status || undefined,
          billType: billTypeFilter || undefined,
          from: periodRange.from || undefined,
          to: periodRange.to || undefined,
          search: search || undefined,
          periodLabel,
        },
        { responseType: 'blob' },
      );
      const fileName = `${customerTag}_Sale_Register.xlsx`;
      const xlsxBlob = new Blob([resp.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      triggerPdfDownload(xlsxBlob, fileName);
    } catch (err: any) {
      setCombinedErr(err?.response?.data?.message || 'Failed to export Excel');
    } finally {
      setExcelBusy(false);
    }
  };

  const { data: dueRecurring = [] } = useQuery({
    queryKey: ['recurring-due'],
    queryFn: async () => (await api.get('/sales/recurring/due')).data.data,
    enabled: industryProfile.enableRecurring,
  });

  const genRecurringMut = useMutation({
    mutationFn: async (id: string) => api.post(`/sales/recurring/generate/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['recurring-due'] });
      qc.invalidateQueries({ queryKey: ['sales-invoices'] });
    },
  });

  return (
    <div>
      <PageHeader
        title="Sales History"
        subtitle="View past invoices, generate consolidated Monthly/Weekly/Selected PDFs with summary page, or share via WhatsApp"
        actions={
          <Link to="/sales/new" className="w-full sm:w-auto">
            <Button className="w-full sm:w-auto justify-center">
              <Plus className="w-4 h-4" /> New Sales Invoice
            </Button>
          </Link>
        }
      />

      {industryProfile.enableRecurring && dueRecurring.length > 0 && (
        <Card className="p-4 mb-4 bg-sky-50 border-sky-200 space-y-2">
          <div className="text-xs font-bold text-sky-900">
            Due Recurring Invoices ({dueRecurring.length})
          </div>
          <div className="space-y-1.5">
            {dueRecurring.map((r: any) => (
              <div key={r._id} className="flex items-center justify-between bg-white p-2 rounded border border-sky-100 text-xs">
                <span>
                  <strong>{r.customerName}</strong> ({r.recurrenceInterval}) · {formatINR(r.grandTotal)}
                </span>
                <Button size="sm" onClick={() => genRecurringMut.mutate(r._id)}>
                  Generate Next Invoice
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <div className="w-full sm:w-72">
            <SearchableSelect
              placeholder="Filter by Customer (type to search)..."
              value={customerFilter}
              onChange={(val) => {
                setCustomerFilter(val);
                setSelectedIds([]);
              }}
              options={customersList.map((c: any) => ({
                value: c._id,
                label: c.name,
                subLabel: c.code,
                searchText: [c.name, c.code, c.gstin, c.phone].filter(Boolean).join(' '),
              }))}
            />
          </div>
          <div className="relative flex-1 min-w-0 w-full sm:min-w-[200px] sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelectedIds([]);
              }}
              placeholder="Search invoice #, customer, GSTIN..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f2942]/20 focus:border-[#0f2942]"
            />
          </div>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setSelectedIds([]);
            }}
            className="w-full sm:w-auto px-3 py-2 text-sm border border-slate-200 rounded-lg"
          >
            <option value="">All Statuses</option>
            <option value="FINALIZED">Finalized</option>
            <option value="DRAFT">Draft</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          <select
            value={billTypeFilter}
            onChange={(e) => {
              setBillTypeFilter(e.target.value);
              setSelectedIds([]);
            }}
            className="w-full sm:w-auto px-3 py-2 text-sm border border-slate-200 rounded-lg"
          >
            <option value="">All Bill Types</option>
            <option value="GST">GST Tax Invoices</option>
            <option value="NON_GST">Non-GST Bills</option>
          </select>
        </div>

        {/* Period & Combined PDF Statement Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3 mb-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-700 mr-1">
              <Calendar className="w-3.5 h-3.5 text-[#0f2942]" /> Period:
            </span>
            {(['ALL', 'MONTHLY', 'WEEKLY', 'CUSTOM'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setPeriodMode(m);
                  setSelectedIds([]);
                }}
                className={`px-2.5 py-1 rounded-md font-semibold border transition cursor-pointer ${
                  periodMode === m
                    ? 'bg-[#0f2942] text-white border-[#0f2942]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {m === 'ALL' ? 'All Dates' : m === 'MONTHLY' ? 'Monthly' : m === 'WEEKLY' ? 'Weekly' : 'Custom Dates'}
              </button>
            ))}

            {periodMode === 'MONTHLY' && (
              <input
                type="month"
                value={monthValue}
                onChange={(e) => {
                  setMonthValue(e.target.value);
                  setSelectedIds([]);
                }}
                className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-md"
              />
            )}

            {periodMode === 'WEEKLY' && (
              <select
                value={weekPreset}
                onChange={(e) => {
                  setWeekPreset(e.target.value as any);
                  setSelectedIds([]);
                }}
                className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="THIS_WEEK">This Week (Mon–Sun)</option>
                <option value="LAST_7">Last 7 Days</option>
                <option value="LAST_WEEK">Last Week</option>
              </select>
            )}

            {periodMode === 'CUSTOM' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => {
                    setCustomFrom(e.target.value);
                    setSelectedIds([]);
                  }}
                  className="px-2 py-1 text-xs bg-white border border-slate-300 rounded-md"
                />
                <span className="text-slate-400">to</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => {
                    setCustomTo(e.target.value);
                    setSelectedIds([]);
                  }}
                  className="px-2 py-1 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                Clear ({selectedIds.length})
              </button>
            )}
            <Button
              size="sm"
              disabled={combinedBusy || excelBusy || targetCount === 0}
              onClick={() => handleCombinedPdf('download')}
              className="justify-center"
              title="Download consolidated summary PDF for all matching/selected invoices"
            >
              <FileDown className="w-4 h-4" />
              {combinedBusy
                ? 'Building PDF...'
                : selectedIds.length > 0
                  ? `Combined PDF (${selectedIds.length} Selected)`
                  : `Combined PDF (${targetCount})`}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={combinedBusy || excelBusy || targetCount === 0}
              onClick={handleExportExcel}
              className="justify-center border-emerald-300 text-emerald-700 hover:bg-emerald-50"
              title="Export matching/selected invoices as Sale Register Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {excelBusy
                ? 'Exporting...'
                : selectedIds.length > 0
                  ? `Export Excel (${selectedIds.length})`
                  : 'Export Excel'}
            </Button>
            {canNativeSharePdfFile() && (
              <Button
                size="sm"
                variant="outline"
                disabled={combinedBusy || targetCount === 0}
                onClick={() => handleCombinedPdf('share')}
                className="justify-center border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                title="Share combined PDF directly to WhatsApp"
              >
                <WhatsAppIcon className="w-4 h-4" />
                Share
              </Button>
            )}
          </div>
        </div>

        {combinedErr && (
          <div className="mb-3 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {combinedErr}
          </div>
        )}

        {/* Mobile Select All + Card View */}
        <div className="md:hidden space-y-2.5">
          {rows.length > 0 && (
            <div className="flex items-center justify-between px-1 pb-1 text-xs text-slate-600">
              <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleSelectAll}
                  className="rounded border-slate-300"
                />
                Select All ({rows.length})
              </label>
              <span>{periodRange.label}</span>
            </div>
          )}
          {rows.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">No invoices found.</div>
          ) : (
            rows.map((inv: any) => (
              <div
                key={inv._id}
                onClick={() => navigate(`/sales/${inv._id}`)}
                className={`p-3 rounded-xl border border-slate-200 border-l-4 bg-gradient-to-r from-slate-50/80 to-white hover:from-sky-50/60 hover:border-sky-300 space-y-2 text-xs cursor-pointer transition ${inv.status === 'FINALIZED'
                  ? 'border-l-emerald-500'
                  : inv.status === 'DRAFT'
                    ? 'border-l-amber-400'
                    : 'border-l-rose-500'
                  }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(inv._id)}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => toggleSelectOne(inv._id)}
                      aria-label={`Select ${inv.invoiceNumber}`}
                      className="rounded border-slate-300 cursor-pointer"
                    />
                    <Link to={`/sales/${inv._id}`} className="font-mono font-bold text-[#0f2942] hover:underline">
                      {inv.invoiceNumber}
                    </Link>
                    <Badge tone={inv.billType === 'NON_GST' ? 'slate' : 'blue'}>
                      {inv.billType === 'NON_GST' ? 'Non-GST' : 'GST'}
                    </Badge>
                    {inv.printConfig?.customCompanyName && (
                      <Badge tone="slate">{inv.printConfig.customCompanyName}</Badge>
                    )}
                    {inv.printConfig?.showCompany === false && !inv.printConfig?.customCompanyName && (
                      <Badge tone="slate">No Header</Badge>
                    )}
                  </div>
                  <Badge tone={inv.status === 'FINALIZED' ? 'green' : inv.status === 'DRAFT' ? 'amber' : 'red'}>
                    {inv.status}
                  </Badge>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <div className="font-semibold text-slate-900 truncate">{inv.customerName}</div>
                  <div className="font-bold text-sm text-[#0f2942] shrink-0">{formatINR(inv.grandTotal)}</div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    {formatDateIN(inv.invoiceDate)} · {inv.paymentMode}
                  </span>
                  <span>
                    Taxable {formatINR(inv.taxableTotal)} + GST {formatINR(inv.taxTotal)}
                  </span>
                </div>

                <div className="flex items-center gap-2 pt-1 border-t border-slate-200/80" onClick={(e) => e.stopPropagation()}>
                  <Link to={`/sales/${inv._id}`} className="flex-1">
                    <Button size="sm" variant="outline" className="w-full justify-center">
                      View / Print
                    </Button>
                  </Link>
                  {inv.status === 'DRAFT' && (
                    <Link to={`/sales/new?edit=${inv._id}`} className="flex-1">
                      <Button size="sm" variant="secondary" className="w-full justify-center">
                        Edit
                      </Button>
                    </Link>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs text-left min-w-[720px]">
            <thead className="bg-slate-50 border-y border-slate-200 uppercase text-slate-600">
              <tr>
                <th className="py-2.5 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all invoices"
                    className="rounded border-slate-300 cursor-pointer"
                  />
                </th>
                <th className="py-2.5 px-3">Invoice #</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">Mode</th>
                <th className="py-2.5 px-3 text-right">Taxable</th>
                <th className="py-2.5 px-3 text-right">GST</th>
                <th className="py-2.5 px-3 text-right">Grand Total</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((inv: any) => (
                <tr
                  key={inv._id}
                  onClick={() => navigate(`/sales/${inv._id}`)}
                  className={`hover:bg-sky-50/60 cursor-pointer transition-colors ${
                    selectedIds.includes(inv._id) ? 'bg-sky-50/80' : ''
                  }`}
                >
                  <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(inv._id)}
                      onChange={() => toggleSelectOne(inv._id)}
                      aria-label={`Select ${inv.invoiceNumber}`}
                      className="rounded border-slate-300 cursor-pointer"
                    />
                  </td>
                  <td className="py-2.5 px-3 font-mono font-semibold text-[#0f2942]">
                    <Link to={`/sales/${inv._id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">
                      {inv.invoiceNumber}
                    </Link>{' '}
                    <Badge tone={inv.billType === 'NON_GST' ? 'slate' : 'blue'}>
                      {inv.billType === 'NON_GST' ? 'Non-GST' : 'GST'}
                    </Badge>
                    {inv.printConfig?.customCompanyName && (
                      <Badge tone="slate">{inv.printConfig.customCompanyName}</Badge>
                    )}
                    {inv.printConfig?.showCompany === false && !inv.printConfig?.customCompanyName && (
                      <Badge tone="slate">No Header</Badge>
                    )}
                  </td>
                  <td className="py-2.5 px-3">{formatDateIN(inv.invoiceDate)}</td>
                  <td className="py-2.5 px-3 font-medium">{inv.customerName}</td>
                  <td className="py-2.5 px-3">{inv.paymentMode}</td>
                  <td className="py-2.5 px-3 text-right">{formatINR(inv.taxableTotal)}</td>
                  <td className="py-2.5 px-3 text-right">{formatINR(inv.taxTotal)}</td>
                  <td className="py-2.5 px-3 text-right font-bold">{formatINR(inv.grandTotal)}</td>
                  <td className="py-2.5 px-3">
                    <Badge tone={inv.status === 'FINALIZED' ? 'green' : inv.status === 'DRAFT' ? 'amber' : 'red'}>
                      {inv.status}
                    </Badge>
                  </td>
                  <td className="py-2.5 px-3 text-right space-x-1 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <Link to={`/sales/${inv._id}`}>
                      <Button size="sm" variant="outline">
                        View / Print
                      </Button>
                    </Link>
                    {inv.status === 'DRAFT' && (
                      <Link to={`/sales/new?edit=${inv._id}`}>
                        <Button size="sm" variant="secondary">
                          Edit
                        </Button>
                      </Link>
                    )}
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

// ================= INVOICE DETAIL / PRINT / PDF / WHATSAPP / CANCEL =================
export const InvoiceDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { companies, activeCompanyId, updateCompanyNonGstHeader, updateCompanyUpi } = useAuth();
  const company = companies.find((c) => c._id === activeCompanyId);

  const paperSize = 'A4' as const;
  const [printCfg, setPrintCfg] = useState<BillPrintConfigState>({
    showGst: true,
    showHsn: true,
    showSize: true,
    showConsignee: true,
    showBank: true,
    showCompany: true,
    showQr: Boolean(company?.upiId),
    templateStyle: (localStorage.getItem('erp_bill_style') as BillTemplateStyle) || 'CLASSIC',
    themeColor: (localStorage.getItem('erp_bill_color') as BillThemeColor) || 'NAVY',
    customCompanyName: null,
    customCompanyAddress: null,
    customLogo: null,
  });
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [upiModal, setUpiModal] = useState(false);
  const [upiDraft, setUpiDraft] = useState({ upiId: company?.upiId || '', upiName: company?.upiName || '' });
  const [upiErr, setUpiErr] = useState('');
  const [printSaveState, setPrintSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const loadedInvIdRef = useRef<string>('');
  const dirtyPrintRef = useRef(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [waModal, setWaModal] = useState(false);
  const [waPhone, setWaPhone] = useState('');
  const [waErr, setWaErr] = useState('');
  const cachedPdfRef = useRef<{ key: string; file: File; blob: Blob } | null>(null);
  const [pdfCacheKey, setPdfCacheKey] = useState('');
  const [preparingPdf, setPreparingPdf] = useState(false);
  const [cancelModal, setCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [templateOpen, setTemplateOpen] = useState(false);

  const { data: inv } = useQuery({
    queryKey: ['sales-invoice', id],
    queryFn: async () => (await api.get(`/sales/${id}`)).data.data,
    enabled: Boolean(id),
  });

  useEffect(() => {
    if (!inv) return;
    if (loadedInvIdRef.current === inv._id) return;
    loadedInvIdRef.current = inv._id;
    dirtyPrintRef.current = false;
    const gstOn = inv.billType !== 'NON_GST' && inv.showGstInPrint !== false;
    const saved = inv.printConfig || {};
    const savedCustomName =
      saved.customCompanyName !== undefined ? saved.customCompanyName : null;
    setPrintCfg({
      showGst: typeof saved.showGst === 'boolean' ? saved.showGst : gstOn,
      showHsn: typeof saved.showHsn === 'boolean' ? saved.showHsn : gstOn,
      showSize: typeof saved.showSize === 'boolean' ? saved.showSize : true,
      showConsignee:
        typeof saved.showConsignee === 'boolean' ? saved.showConsignee : Boolean(inv.consigneeName),
      showBank: typeof saved.showBank === 'boolean' ? saved.showBank : gstOn,
      showCompany:
        typeof saved.showCompany === 'boolean'
          ? saved.showCompany
          : gstOn || Boolean((savedCustomName || '').trim()),
      showQr: typeof saved.showQr === 'boolean' ? saved.showQr : Boolean(company?.upiId),
      templateStyle: saved.templateStyle || (localStorage.getItem('erp_bill_style') as BillTemplateStyle) || 'CLASSIC',
      themeColor: saved.themeColor || (localStorage.getItem('erp_bill_color') as BillThemeColor) || 'NAVY',
      customCompanyName: savedCustomName,
      customCompanyAddress:
        saved.customCompanyAddress !== undefined ? saved.customCompanyAddress : null,
      customLogo: typeof saved.customLogo === 'string' ? saved.customLogo : null,
    });
    setPrintSaveState('idle');
  }, [inv]);

  type PrintCfgState = typeof printCfg;
  const updatePrintCfg = (updater: (prev: PrintCfgState) => PrintCfgState) => {
    dirtyPrintRef.current = true;
    setPrintCfg(updater);
  };

  useEffect(() => {
    if (!id || !dirtyPrintRef.current) return;
    setPrintSaveState('saving');
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.patch(`/sales/${id}/print-config`, printCfg);
        dirtyPrintRef.current = false;
        setPrintSaveState('saved');
        qc.setQueryData(['sales-invoice', id], data.data);
        if (data.nonGstHeader && company?._id) {
          updateCompanyNonGstHeader(company._id, data.nonGstHeader);
        }
        qc.invalidateQueries({ queryKey: ['sales-invoices'] });
        qc.invalidateQueries({ queryKey: ['dashboard'] });
      } catch {
        setPrintSaveState('idle');
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [id, printCfg, qc]);

  const cancelMut = useMutation({
    mutationFn: async () => api.post(`/sales/${id}/cancel`, { reason: cancelReason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sales-invoice', id] });
      qc.invalidateQueries({ queryKey: ['sales-invoices'] });
      setCancelModal(false);
    },
  });

  const trimmedCustomName = (printCfg.customCompanyName ?? '').trim();
  const isCustomCompany = Boolean(trimmedCustomName && trimmedCustomName !== (company?.name || '').trim());
  const displayCompanyName =
    printCfg.customCompanyName !== null ? printCfg.customCompanyName : company?.name || '';
  const defaultCompanyAddress = [company?.addressLine1, company?.addressLine2].filter(Boolean).join(', ');
  const displayCompanyAddress =
    printCfg.customCompanyAddress !== null
      ? printCfg.customCompanyAddress
      : isCustomCompany
        ? ''
        : defaultCompanyAddress;
  const effectiveLogo =
    printCfg.customLogo !== null
      ? printCfg.customLogo
      : inv?.billType === 'NON_GST' || isCustomCompany
        ? ''
        : company?.logoUrl || '';

  const buildPdfParams = (size: 'A4' | 'A5' | '80MM' | '58MM', includeAuth = true) => {
    const qs = new URLSearchParams({
      size,
      showGst: String(printCfg.showGst),
      showHsn: String(printCfg.showHsn),
      showBank: String(printCfg.showBank),
      showConsignee: String(printCfg.showConsignee),
      showSize: String(printCfg.showSize),
      showCompany: String(printCfg.showCompany),
      showQr: String(printCfg.showQr),
      templateStyle: printCfg.templateStyle,
      themeColor: printCfg.themeColor,
      ...(printCfg.customCompanyName !== null
        ? { customCompanyName: printCfg.customCompanyName.trim() }
        : {}),
      ...(printCfg.customCompanyAddress !== null
        ? { customCompanyAddress: printCfg.customCompanyAddress }
        : {}),
    });
    if (includeAuth) {
      qs.set('token', localStorage.getItem('erp_token') || '');
      qs.set('x-company-id', localStorage.getItem('erp_company_id') || '');
    }
    return qs.toString();
  };

  const flushPrintConfig = async () => {
    if (!id || !dirtyPrintRef.current) return;
    setPrintSaveState('saving');
    try {
      const { data } = await api.patch(`/sales/${id}/print-config`, printCfg);
      dirtyPrintRef.current = false;
      setPrintSaveState('saved');
      qc.setQueryData(['sales-invoice', id], data.data);
      if (data.nonGstHeader && company?._id) {
        updateCompanyNonGstHeader(company._id, data.nonGstHeader);
      }
      qc.invalidateQueries({ queryKey: ['sales-invoices'] });
      qc.invalidateQueries({ queryKey: ['sales-invoice'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    } catch {
      setPrintSaveState('idle');
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const pngDataUrl = await resizeImageFileToDataUrl(file, 240);
      updatePrintCfg((c) => ({
        ...c,
        customLogo: pngDataUrl,
        customCompanyName: c.showCompany ? c.customCompanyName : c.customCompanyName ?? '',
        showCompany: true,
      }));
    } catch {
      // ignore invalid image
    }
  };

  const downloadPdfFile = async (size: 'A4' | 'A5' | '80MM' | '58MM') => {
    await flushPrintConfig();
    const resp = await api.get(`/sales/${id}/pdf?${buildPdfParams(size, false)}&download=1`, {
      responseType: 'blob',
    });
    const pdfBlob = new Blob([resp.data], { type: 'application/pdf' });
    triggerPdfDownload(pdfBlob, `${inv?.invoiceNumber || 'invoice'}.pdf`);
  };

  const pdfReqQuery = inv ? buildPdfParams(paperSize, false) : '';

  useEffect(() => {
    if (!inv || !id || !pdfReqQuery) return;
    if (cachedPdfRef.current?.key === pdfReqQuery) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setPreparingPdf(true);
        await flushPrintConfig();
        const resp = await api.get(`/sales/${id}/pdf?${pdfReqQuery}`, { responseType: 'blob' });
        if (cancelled) return;
        const fileName = `${(inv.invoiceNumber || 'invoice').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
        const blob = new Blob([resp.data], { type: 'application/pdf' });
        const file = new File([blob], fileName, { type: 'application/pdf' });
        cachedPdfRef.current = { key: pdfReqQuery, file, blob };
        setPdfCacheKey(pdfReqQuery);
      } catch {
        // ignore prefetch failure
      } finally {
        if (!cancelled) setPreparingPdf(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [inv, id, pdfReqQuery]);

  const handleWhatsAppClick = async () => {
    setWaErr('');
    if (canNativeSharePdfFile() && cachedPdfRef.current?.key === pdfReqQuery) {
      const status = await sharePdfFileDirectly(cachedPdfRef.current.file);
      if (status === 'shared' || status === 'cancelled') return;
    }
    setWaModal(true);
    if (canNativeSharePdfFile() && cachedPdfRef.current?.key !== pdfReqQuery && !preparingPdf && id && inv) {
      setPreparingPdf(true);
      try {
        await flushPrintConfig();
        const resp = await api.get(`/sales/${id}/pdf?${pdfReqQuery}`, { responseType: 'blob' });
        const fileName = `${(inv.invoiceNumber || 'invoice').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
        const blob = new Blob([resp.data], { type: 'application/pdf' });
        const file = new File([blob], fileName, { type: 'application/pdf' });
        cachedPdfRef.current = { key: pdfReqQuery, file, blob };
        setPdfCacheKey(pdfReqQuery);
      } catch {
        setWaErr('Could not prepare PDF. Try again.');
      } finally {
        setPreparingPdf(false);
      }
    }
  };

  const waMut = useMutation({
    mutationFn: async () => {
      setWaErr('');
      const { data } = await api.post(`/sales/${id}/whatsapp`, {
        phone: waPhone,
        size: paperSize,
        showGst: printCfg.showGst,
        showHsn: printCfg.showHsn,
        showBank: printCfg.showBank,
        showConsignee: printCfg.showConsignee,
        showSize: printCfg.showSize,
        showCompany: printCfg.showCompany,
        showQr: printCfg.showQr,
        templateStyle: printCfg.templateStyle,
        themeColor: printCfg.themeColor,
        ...(printCfg.customCompanyName !== null
          ? { customCompanyName: printCfg.customCompanyName.trim() }
          : {}),
        ...(printCfg.customCompanyAddress !== null
          ? { customCompanyAddress: printCfg.customCompanyAddress }
          : {}),
        ...(printCfg.customLogo !== null ? { customLogo: printCfg.customLogo } : {}),
      });
      return data;
    },
    onSuccess: async (res) => {
      if (res.mode === 'CLOUD_API') {
        setWaModal(false);
        return;
      }

      try {
        const fileName = res.fileName || `${inv?.invoiceNumber || 'invoice'}.pdf`;
        let pdfBlob = cachedPdfRef.current?.key === pdfReqQuery ? cachedPdfRef.current.blob : null;
        if (!pdfBlob) {
          const pdfResp = await api.get(`/sales/${id}/pdf?${buildPdfParams(paperSize, false)}`, {
            responseType: 'blob',
          });
          pdfBlob = new Blob([pdfResp.data], { type: 'application/pdf' });
        }

        triggerPdfDownload(pdfBlob, fileName);
      } catch {
        // ignore download error if chat still opens
      }
      if (res.whatsappUrl) {
        window.open(res.whatsappUrl, '_blank');
      }
      setWaModal(false);
    },
    onError: (err: any) => {
      setWaErr(err?.response?.data?.message || 'Failed to prepare WhatsApp PDF');
    },
  });

  const effectiveUpiId = (company?.upiId || '').replace(/\s+/g, '').trim();
  const qrPayableAmount =
    inv && typeof inv.balanceAmount === 'number' && inv.balanceAmount > 0
      ? inv.balanceAmount
      : inv?.grandTotal || 0;
  const effectiveUpiName =
    (company?.upiName || '').trim() || displayCompanyName.trim() || company?.name || 'Merchant';
  const upiUri = useMemo(() => {
    if (!inv || !effectiveUpiId || !(qrPayableAmount > 0)) return '';
    return buildUpiPaymentUri({
      upiId: effectiveUpiId,
      payeeName: effectiveUpiName,
      amount: qrPayableAmount,
      note: `Bill ${inv.invoiceNumber}`,
    });
  }, [inv, effectiveUpiId, effectiveUpiName, qrPayableAmount]);

  useEffect(() => {
    let active = true;
    if (!printCfg.showQr || !upiUri) {
      setQrDataUrl('');
      return () => {
        active = false;
      };
    }
    QRCode.toDataURL(upiUri, { width: 240, margin: 2, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [printCfg.showQr, upiUri]);

  const saveUpiMut = useMutation({
    mutationFn: async () => {
      setUpiErr('');
      const cleanedId = upiDraft.upiId.replace(/\s+/g, '').trim();
      if (cleanedId && !/^[\w.\-_]{2,}@[a-zA-Z0-9.\-]{2,}$/.test(cleanedId)) {
        throw new Error('Please enter a valid UPI ID (e.g. yourname@okaxis or 9876543210@ybl).');
      }
      return api.put('/companies/active/upi', { upiId: cleanedId, upiName: upiDraft.upiName.trim() });
    },
    onSuccess: (res) => {
      if (company?._id) {
        updateCompanyUpi(company._id, res.data?.data?.upiId || upiDraft.upiId.trim(), res.data?.data?.upiName || upiDraft.upiName.trim());
      }
      qc.invalidateQueries({ queryKey: ['companies'] });
      updatePrintCfg((c) => ({ ...c, showQr: Boolean(upiDraft.upiId.trim()) }));
      setUpiModal(false);
    },
    onError: (err: any) => {
      setUpiErr(err?.response?.data?.message || err?.message || 'Failed to save UPI details');
    },
  });

  if (!inv) return <div className="p-6 text-sm text-slate-500">Loading invoice...</div>;

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Invoice ${inv.invoiceNumber}`}
        subtitle={`${inv.customerName} · ${formatDateIN(inv.invoiceDate)} · Status: ${inv.status}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {[
              {
                key: 'print',
                label: 'Print',
                tileClass: 'bg-sky-100 hover:bg-sky-200/80 text-sky-700 border border-sky-200 shadow-xs',
                icon: <Printer className="w-[18px] h-[18px]" />,
                onClick: () => window.print(),
              },
              {
                key: 'download',
                label: 'Download',
                tileClass: 'bg-teal-100 hover:bg-teal-200/80 text-teal-700 border border-teal-200 shadow-xs',
                icon: <FileDown className="w-[18px] h-[18px]" />,
                onClick: () => downloadPdfFile(paperSize),
              },
              {
                key: 'whatsapp',
                label: 'WhatsApp',
                tileClass: 'bg-gradient-to-b from-[#60FC7C] to-[#22B627] text-white shadow-xs',
                icon: <WhatsAppIcon bare className="w-6 h-6" />,
                onClick: handleWhatsAppClick,
              },
              ...(inv.status !== 'CANCELLED'
                ? [
                  {
                    key: 'edit',
                    label: 'Edit',
                    tileClass: 'bg-amber-100 hover:bg-amber-200/80 text-amber-700 border border-amber-200 shadow-xs',
                    icon: <Pencil className="w-[18px] h-[18px]" />,
                    onClick: () => navigate(`/sales/new?edit=${inv._id}`),
                  },
                ]
                : []),
              {
                key: 'duplicate',
                label: 'Duplicate',
                tileClass: 'bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 shadow-xs',
                icon: <Copy className="w-[18px] h-[18px]" />,
                onClick: () => navigate(`/sales/new?duplicate=${inv._id}`),
              },
              ...(inv.status !== 'CANCELLED'
                ? [
                  {
                    key: 'cancel',
                    label: 'Cancel',
                    tileClass: 'bg-gradient-to-b from-rose-500 to-red-600 text-white shadow-xs',
                    icon: <XCircle className="w-[18px] h-[18px]" />,
                    onClick: () => setCancelModal(true),
                  },
                ]
                : []),
            ].map((act) => (
              <div key={act.key} className="relative group flex items-center">
                <button
                  type="button"
                  aria-label={act.label}
                  onClick={act.onClick}
                  className={`flex w-9 h-9 rounded-[9px] items-center justify-center transition hover:brightness-95 active:scale-95 cursor-pointer ${act.tileClass}`}
                >
                  {act.icon}
                </button>
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-1/2 -translate-x-1/2 -bottom-7 z-30 px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow">
                  {act.label}
                </span>
              </div>
            ))}
            <BillTemplateToggleButton open={templateOpen} onToggle={() => setTemplateOpen((v) => !v)} />
          </div>
        }
      />

      {/* Tally-style F12 Print Configuration & Bill Styles (at the top) */}
      <Card className="no-print p-3 bg-slate-50 flex flex-wrap items-center gap-4 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-700 uppercase tracking-wider">Tally Print Configuration:</span>
          {printSaveState === 'saving' && <span className="text-[11px] text-amber-600 font-medium">Saving...</span>}
          {printSaveState === 'saved' && <span className="text-[11px] text-emerald-700 font-medium">Auto-saved</span>}
        </div>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={printCfg.showGst}
            onChange={(e) => {
              const on = e.target.checked;
              updatePrintCfg((c) => ({
                ...c,
                showGst: on,
                showHsn: on,
                showBank: on,
                showCompany: on || Boolean((c.customCompanyName ?? '').trim()),
              }));
            }}
          />
          Show GST Details (GSTIN, Tax %, CGST + SGST)
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={printCfg.showCompany}
            onChange={(e) => updatePrintCfg((c) => ({ ...c, showCompany: e.target.checked }))}
          />
          Show Company Name
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={printCfg.showHsn} onChange={(e) => updatePrintCfg((c) => ({ ...c, showHsn: e.target.checked }))} />
          Show HSN
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={printCfg.showSize} onChange={(e) => updatePrintCfg((c) => ({ ...c, showSize: e.target.checked }))} />
          Show Size / Sq.Mtr
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={printCfg.showConsignee} onChange={(e) => updatePrintCfg((c) => ({ ...c, showConsignee: e.target.checked }))} />
          Show Consignee
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={printCfg.showBank} onChange={(e) => updatePrintCfg((c) => ({ ...c, showBank: e.target.checked }))} />
          Show Bank Details
        </label>
        {effectiveUpiId ? (
          <div className="inline-flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={printCfg.showQr}
                onChange={(e) => updatePrintCfg((c) => ({ ...c, showQr: e.target.checked }))}
              />
              Show UPI QR
            </label>
            <button
              type="button"
              onClick={() => {
                setUpiErr('');
                setUpiDraft({ upiId: company?.upiId || '', upiName: company?.upiName || '' });
                setUpiModal(true);
              }}
              className="text-[11px] font-semibold text-[#0284c7] hover:underline cursor-pointer"
            >
              Edit UPI
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setUpiErr('');
              setUpiDraft({ upiId: '', upiName: '' });
              setUpiModal(true);
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold hover:bg-emerald-100 cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5" /> + Add UPI QR
          </button>
        )}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto lg:ml-auto">
          {inv.billType === 'NON_GST' && (company?.nonGstHeader?.savedHeaders?.length || 0) > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 w-full pb-1">
              <span className="font-medium text-slate-600">Saved Non-GST:</span>
              {company!.nonGstHeader!.savedHeaders!.map((preset) => {
                const isSelected =
                  printCfg.showCompany &&
                  (printCfg.customCompanyName ?? '').trim().toLowerCase() === (preset.name || '').trim().toLowerCase();
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() =>
                      updatePrintCfg((c) => ({
                        ...c,
                        showCompany: true,
                        customCompanyName: preset.name || '',
                        customCompanyAddress: preset.address || '',
                        customLogo: preset.logoUrl || null,
                      }))
                    }
                    className={`px-2 py-0.5 rounded-full border text-[11px] font-medium cursor-pointer transition ${isSelected
                      ? 'bg-[#0f2942] text-white border-[#0f2942]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                  >
                    {preset.name}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  updatePrintCfg((c) => ({
                    ...c,
                    showCompany: false,
                    customCompanyName: '',
                    customCompanyAddress: '',
                    customLogo: '',
                  }))
                }
                className="px-2 py-0.5 rounded-full border border-dashed border-slate-300 bg-white text-slate-600 hover:bg-slate-100 text-[11px] cursor-pointer"
              >
                Blank
              </button>
            </div>
          )}
          <div className="flex items-center gap-1.5 w-full sm:w-auto">
            <span className="font-medium text-slate-600 shrink-0">Business Name:</span>
            <input
              type="text"
              placeholder="Enter your business name"
              value={printCfg.customCompanyName ?? ''}
              onChange={(e) => {
                const val = e.target.value;
                updatePrintCfg((c) => ({
                  ...c,
                  customCompanyName: val,
                  showCompany: val.trim() ? true : c.showCompany,
                }));
              }}
              className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-md w-full sm:w-48 focus:outline-none focus:border-[#0f2942]"
            />
          </div>
          <div className="flex items-center gap-1.5 w-full sm:w-auto">
            <span className="font-medium text-slate-600 shrink-0">Business Address:</span>
            <input
              type="text"
              placeholder="Enter your address"
              value={printCfg.customCompanyAddress ?? ''}
              onChange={(e) => {
                const val = e.target.value;
                updatePrintCfg((c) => ({
                  ...c,
                  customCompanyName: c.showCompany ? c.customCompanyName : c.customCompanyName ?? '',
                  customCompanyAddress: val,
                  showCompany: val.trim() ? true : c.showCompany,
                }));
              }}
              className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-md w-full sm:w-52 focus:outline-none focus:border-[#0f2942]"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleLogoUpload}
            />
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5 text-[#0f2942]" />
              {effectiveLogo ? 'Change Logo' : 'Add Logo'}
            </button>
            {effectiveLogo && (
              <button
                type="button"
                onClick={() => updatePrintCfg((c) => ({ ...c, customLogo: '' }))}
                title="Remove logo from this invoice"
                className="inline-flex items-center gap-0.5 px-2 py-1 text-xs text-red-600 bg-white border border-red-200 rounded-md hover:bg-red-50 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Remove
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* Print-Friendly GST Tax Invoice / Tally-style Cash Memo + Slide-out Template Panel */}
      <BillTemplateSplitView
        open={templateOpen}
        onClose={() => setTemplateOpen(false)}
        templateStyle={printCfg.templateStyle}
        themeColor={printCfg.themeColor}
        onChangeStyle={(style) => {
          localStorage.setItem('erp_bill_style', style);
          updatePrintCfg((c) => ({ ...c, templateStyle: style }));
        }}
        onChangeColor={(color) => {
          localStorage.setItem('erp_bill_color', color);
          updatePrintCfg((c) => ({ ...c, themeColor: color }));
        }}
      >
        <InvoicePreviewSheet
          inv={inv}
          company={company}
          printCfg={printCfg}
          paperSize={paperSize}
          displayCompanyName={displayCompanyName}
          displayCompanyAddress={displayCompanyAddress}
          effectiveLogo={effectiveLogo}
          qrDataUrl={qrDataUrl}
          effectiveUpiId={effectiveUpiId}
          qrPayableAmount={qrPayableAmount}
          upiUri={upiUri}
          editableHeader={{
            onChangeName: (val) =>
              updatePrintCfg((c) => ({
                ...c,
                customCompanyName: val,
                showCompany: val.trim() ? true : c.showCompany,
              })),
            onChangeAddress: (val) =>
              updatePrintCfg((c) => ({
                ...c,
                customCompanyName: c.showCompany ? c.customCompanyName : c.customCompanyName ?? '',
                customCompanyAddress: val,
                showCompany: val.trim() ? true : c.showCompany,
              })),
            onClickLogo: () => logoInputRef.current?.click(),
            onRemoveLogo: () => updatePrintCfg((c) => ({ ...c, customLogo: '' })),
          }}
        />
      </BillTemplateSplitView>

      <Modal open={upiModal} onClose={() => setUpiModal(false)} title="Configure UPI Payment QR Code" maxWidth="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveUpiMut.mutate();
          }}
          className="space-y-3"
        >
          <p className="text-xs text-slate-500">
            Save your business UPI ID once to display a dynamic Scan &amp; Pay QR code on all your receipts and PDFs.
          </p>
          <InputField
            label="UPI ID (VPA)"
            placeholder="e.g. yourshop@okaxis or 9876543210@ybl"
            value={upiDraft.upiId}
            onChange={(e) => setUpiDraft((prev) => ({ ...prev, upiId: e.target.value }))}
          />
          <InputField
            label="UPI Payee Name (Optional)"
            placeholder="Defaults to your Business Name"
            value={upiDraft.upiName}
            onChange={(e) => setUpiDraft((prev) => ({ ...prev, upiName: e.target.value }))}
          />
          {upiErr && <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{upiErr}</div>}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setUpiModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveUpiMut.isPending}>
              {saveUpiMut.isPending ? 'Saving...' : 'Save UPI QR Settings'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={waModal} onClose={() => setWaModal(false)} title="Send PDF via WhatsApp" maxWidth="max-w-md">
        <div className="space-y-3">
          {canNativeSharePdfFile() ? (
            <Button
              className="w-full"
              disabled={preparingPdf || pdfCacheKey !== pdfReqQuery || !cachedPdfRef.current}
              onClick={async () => {
                if (!cachedPdfRef.current) return;
                const status = await sharePdfFileDirectly(cachedPdfRef.current.file);
                if (status === 'shared') {
                  setWaModal(false);
                } else if (status === 'unsupported') {
                  setWaErr('Direct file share unavailable. Enter number below.');
                }
              }}
            >
              {preparingPdf || pdfCacheKey !== pdfReqQuery ? 'Preparing PDF...' : `Send ${inv.invoiceNumber}.pdf`}
            </Button>
          ) : (
            <>
              <InputField
                label="WhatsApp Mobile Number"
                placeholder="Leave blank to use customer's saved phone"
                value={waPhone}
                onChange={(e) => setWaPhone(e.target.value)}
              />
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setWaModal(false)}>
                  Cancel
                </Button>
                <Button disabled={waMut.isPending} onClick={() => waMut.mutate()}>
                  {waMut.isPending ? 'Sending...' : 'Send PDF'}
                </Button>
              </div>
            </>
          )}
          {waErr && <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{waErr}</div>}
        </div>
      </Modal>

      <Modal open={cancelModal} onClose={() => setCancelModal(false)} title="Cancel Sales Invoice" maxWidth="max-w-md">
        <div className="space-y-3">
          <p className="text-xs text-slate-600">
            Cancelling will post atomic reversal entries for stock and the customer ledger without deleting financial history.
          </p>
          <InputField
            label="Cancellation Reason"
            required
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCancelModal(false)}>
              Back
            </Button>
            <Button variant="danger" onClick={() => cancelMut.mutate()}>
              Confirm Cancellation
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
