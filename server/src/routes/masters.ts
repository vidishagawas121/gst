import { Router } from 'express';
import { z } from 'zod';
import { Customer } from '../models/Customer.js';
import { Supplier } from '../models/Supplier.js';
import { Product } from '../models/Product.js';
import { Brand, ProductType, Size, Warehouse } from '../models/CatalogMasters.js';
import { CustomerLedger, SupplierLedger } from '../models/AccountingModels.js';
import { SalesInvoice } from '../models/SalesInvoice.js';
import { PurchaseInvoice } from '../models/PurchaseInvoice.js';
import { authenticate, requireContext, requirePermission } from '../middleware/auth.js';
import { logAudit } from '../services/auditService.js';
import { generateExcelBuffer } from '../services/excelService.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { assertCanAddWarehouse } from '../services/planLimitsService.js';
import { calculateSqMtr, round2 } from '../utils/gstCalculator.js';

const router = Router();
router.use(authenticate, requireContext);

const partySchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  addressLine1: z.string().optional().default(''),
  addressLine2: z.string().optional().default(''),
  phone: z.string().optional().default(''),
  whatsappNo: z.string().optional().default(''),
  email: z.string().optional().default(''),
  gstin: z.string().optional().default(''),
  state: z.string().optional().default('Maharashtra'),
  stateCode: z.string().optional().default('27'),
  partyGroup: z.string().optional().default('General'),
  openingDebit: z.coerce.number().optional().default(0),
  openingCredit: z.coerce.number().optional().default(0),
  creditPeriodDays: z.coerce.number().optional().default(0),
  creditLimit: z.coerce.number().optional().default(0),
  isActive: z.boolean().optional().default(true),
});

// ================= CUSTOMERS =================
router.get(
  '/customers',
  requirePermission('masters', 'view'),
  asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(5000, Math.max(1, Number(req.query.limit) || 50));
    const filter: Record<string, unknown> = { companyId: req.companyId };
    if (req.query.activeOnly === 'true') filter.isActive = true;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
        { gstin: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }

    const slim = req.query.slim === 'true';
    if (slim) {
      const items = await Customer.find(filter)
        .select('code name phone whatsappNo gstin state stateCode addressLine1 addressLine2 isActive')
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean();
      res.json({ success: true, data: items, total: items.length, page, limit });
      return;
    }

    const [items, total] = await Promise.all([
      Customer.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      Customer.countDocuments(filter),
    ]);

    // Compute outstanding balances per customer from CustomerLedger
    const custIds = items.map((c) => c._id);
    const balances = await CustomerLedger.aggregate([
      { $match: { companyId: req.companyId, customerId: { $in: custIds } } },
      { $group: { _id: '$customerId', debit: { $sum: '$debit' }, credit: { $sum: '$credit' } } },
    ]);
    const balMap = new Map(balances.map((b) => [String(b._id), b]));

    const enriched = items.map((c) => {
      const b = balMap.get(String(c._id));
      const outstanding = round2((c.openingDebit || 0) - (c.openingCredit || 0) + (b?.debit || 0) - (b?.credit || 0));
      return { ...c, outstandingBalance: outstanding };
    });

    res.json({ success: true, data: enriched, total, page, limit });
  }),
);

router.get(
  '/customers/export',
  requirePermission('masters', 'export'),
  asyncHandler(async (req, res) => {
    const list = await Customer.find({ companyId: req.companyId }).sort({ name: 1 }).lean();
    const buf = await generateExcelBuffer(
      'Customers',
      [
        { header: 'Code', key: 'code', width: 12 },
        { header: 'Customer Name', key: 'name', width: 28 },
        { header: 'Phone', key: 'phone', width: 16 },
        { header: 'GSTIN', key: 'gstin', width: 18 },
        { header: 'State', key: 'state', width: 16 },
        { header: 'State Code', key: 'stateCode', width: 12 },
        { header: 'Opening Dr', key: 'openingDebit', width: 14 },
        { header: 'Opening Cr', key: 'openingCredit', width: 14 },
      ],
      list,
    );
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="customers.xlsx"');
    res.send(buf);
  }),
);

router.get(
  '/customers/:id',
  requirePermission('masters', 'view'),
  asyncHandler(async (req, res) => {
    const customer = await Customer.findOne({ _id: req.params.id, companyId: req.companyId }).lean();
    if (!customer) throw new AppError('Customer not found', 404);
    const [invoices, ledger] = await Promise.all([
      SalesInvoice.find({ companyId: req.companyId, customerId: customer._id }).sort({ invoiceDate: -1 }).limit(50).lean(),
      CustomerLedger.find({ companyId: req.companyId, customerId: customer._id }).sort({ date: -1 }).limit(100).lean(),
    ]);
    res.json({ success: true, data: { ...customer, invoices, ledger } });
  }),
);

router.post(
  '/customers',
  requirePermission('masters', 'create'),
  asyncHandler(async (req, res) => {
    const body = partySchema.parse(req.body);
    const customer = await Customer.create({ ...body, companyId: req.companyId });
    await logAudit({ req, action: 'CREATE', module: 'customers', recordId: String(customer._id), updatedValues: body });
    res.status(201).json({ success: true, data: customer });
  }),
);

router.put(
  '/customers/:id',
  requirePermission('masters', 'edit'),
  asyncHandler(async (req, res) => {
    const body = partySchema.partial().parse(req.body);
    const prev = await Customer.findOne({ _id: req.params.id, companyId: req.companyId }).lean();
    if (!prev) throw new AppError('Customer not found', 404);
    const updated = await Customer.findByIdAndUpdate(req.params.id, body, { new: true });
    await logAudit({ req, action: 'UPDATE', module: 'customers', recordId: String(req.params.id), previousValues: prev, updatedValues: body });
    res.json({ success: true, data: updated });
  }),
);

router.delete(
  '/customers/:id',
  requirePermission('masters', 'delete'),
  asyncHandler(async (req, res) => {
    const updated = await Customer.findOneAndUpdate(
      { _id: req.params.id, companyId: req.companyId },
      { isActive: false },
      { new: true },
    );
    if (!updated) throw new AppError('Customer not found', 404);
    await logAudit({ req, action: 'DEACTIVATE', module: 'customers', recordId: String(req.params.id) });
    res.json({ success: true, data: updated });
  }),
);

// ================= SUPPLIERS =================
router.get(
  '/suppliers',
  requirePermission('masters', 'view'),
  asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(5000, Math.max(1, Number(req.query.limit) || 50));
    const filter: Record<string, unknown> = { companyId: req.companyId };
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
        { gstin: { $regex: search, $options: 'i' } },
      ];
    }
    if (req.query.slim === 'true') {
      const items = await Supplier.find(filter)
        .select('code name phone whatsappNo gstin state stateCode addressLine1 addressLine2 isActive')
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean();
      res.json({ success: true, data: items, total: items.length, page, limit });
      return;
    }
    const [items, total] = await Promise.all([
      Supplier.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      Supplier.countDocuments(filter),
    ]);
    const supIds = items.map((s) => s._id);
    const balances = await SupplierLedger.aggregate([
      { $match: { companyId: req.companyId, supplierId: { $in: supIds } } },
      { $group: { _id: '$supplierId', debit: { $sum: '$debit' }, credit: { $sum: '$credit' } } },
    ]);
    const balMap = new Map(balances.map((b) => [String(b._id), b]));
    const enriched = items.map((s) => {
      const b = balMap.get(String(s._id));
      const payable = round2((s.openingCredit || 0) - (s.openingDebit || 0) + (b?.credit || 0) - (b?.debit || 0));
      return { ...s, outstandingPayable: payable };
    });
    res.json({ success: true, data: enriched, total, page, limit });
  }),
);

router.get(
  '/suppliers/export',
  requirePermission('masters', 'export'),
  asyncHandler(async (req, res) => {
    const list = await Supplier.find({ companyId: req.companyId }).sort({ name: 1 }).lean();
    const buf = await generateExcelBuffer(
      'Suppliers',
      [
        { header: 'Code', key: 'code', width: 12 },
        { header: 'Supplier Name', key: 'name', width: 28 },
        { header: 'Phone', key: 'phone', width: 16 },
        { header: 'GSTIN', key: 'gstin', width: 18 },
        { header: 'State', key: 'state', width: 16 },
      ],
      list,
    );
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="suppliers.xlsx"');
    res.send(buf);
  }),
);

router.get(
  '/suppliers/:id',
  requirePermission('masters', 'view'),
  asyncHandler(async (req, res) => {
    const supplier = await Supplier.findOne({ _id: req.params.id, companyId: req.companyId }).lean();
    if (!supplier) throw new AppError('Supplier not found', 404);
    const [purchases, ledger] = await Promise.all([
      PurchaseInvoice.find({ companyId: req.companyId, supplierId: supplier._id }).sort({ purchaseDate: -1 }).limit(50).lean(),
      SupplierLedger.find({ companyId: req.companyId, supplierId: supplier._id }).sort({ date: -1 }).limit(100).lean(),
    ]);
    res.json({ success: true, data: { ...supplier, purchases, ledger } });
  }),
);

router.post(
  '/suppliers',
  requirePermission('masters', 'create'),
  asyncHandler(async (req, res) => {
    const body = partySchema.parse(req.body);
    const supplier = await Supplier.create({ ...body, companyId: req.companyId });
    await logAudit({ req, action: 'CREATE', module: 'suppliers', recordId: String(supplier._id) });
    res.status(201).json({ success: true, data: supplier });
  }),
);

router.put(
  '/suppliers/:id',
  requirePermission('masters', 'edit'),
  asyncHandler(async (req, res) => {
    const body = partySchema.partial().parse(req.body);
    const updated = await Supplier.findOneAndUpdate({ _id: req.params.id, companyId: req.companyId }, body, { new: true });
    if (!updated) throw new AppError('Supplier not found', 404);
    await logAudit({ req, action: 'UPDATE', module: 'suppliers', recordId: String(req.params.id) });
    res.json({ success: true, data: updated });
  }),
);

// ================= PRODUCTS =================
const productSchema = z.object({
  productCode: z.string().min(1),
  barcode: z.string().optional().default(''),
  name: z.string().min(1),
  brand: z.string().optional().default(''),
  productType: z.string().optional().default(''),
  description: z.string().optional().default(''),
  hsnCode: z.string().optional().default(''),
  isService: z.boolean().optional().default(false),
  unit: z.string().optional().default('Sq.Mtr.'),
  purchaseRate: z.coerce.number().optional().default(0),
  salesRate: z.coerce.number().optional().default(0),
  mrp: z.coerce.number().optional().default(0),
  discountPercent: z.coerce.number().optional().default(0),
  gstPercent: z.coerce.number().optional().default(18),
  marginPercent: z.coerce.number().optional().default(0),
  sizeA: z.coerce.number().optional().default(0),
  sizeB: z.coerce.number().optional().default(0),
  sizeC: z.coerce.number().optional().default(0),
  sizeUnit: z.enum(['ft', 'm']).optional(),
  mm: z.coerce.number().optional().default(0),
  dimensionsText: z.string().optional().default(''),
  batchNo: z.string().optional().default(''),
  mfgDate: z.string().optional().or(z.date()).optional(),
  expiryDate: z.string().optional().or(z.date()).optional(),
  warrantyMonths: z.coerce.number().optional().default(0),
  serialNumbers: z.array(z.string()).optional().default([]),
  openingQty: z.coerce.number().optional().default(0),
  openingBalance: z.coerce.number().optional().default(0),
  minStockLevel: z.coerce.number().optional().default(0),
  isActive: z.boolean().optional().default(true),
});

router.get(
  '/products',
  requirePermission('masters', 'view'),
  asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim();
    const barcode = String(req.query.barcode || '').trim();
    const brand = String(req.query.brand || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(5000, Math.max(1, Number(req.query.limit) || 50));
    const filter: Record<string, unknown> = { companyId: req.companyId };
    if (brand) filter.brand = brand;
    if (barcode) filter.barcode = barcode;
    if (req.query.activeOnly === 'true') filter.isActive = true;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { productCode: { $regex: search, $options: 'i' } },
        { barcode: { $regex: search, $options: 'i' } },
        { brand: { $regex: search, $options: 'i' } },
        { hsnCode: { $regex: search, $options: 'i' } },
        { dimensionsText: { $regex: search, $options: 'i' } },
        { batchNo: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }
    if (req.query.slim === 'true') {
      const items = await Product.find(filter)
        .select('productCode barcode name brand productType hsnCode unit purchaseRate salesRate mrp discountPercent gstPercent sizeA sizeB sizeC sizeUnit dimensionsText currentStock minStockLevel isService batchNo expiryDate warrantyMonths isActive')
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean();
      res.json({ success: true, data: items, total: items.length, page, limit });
      return;
    }
    const [items, total] = await Promise.all([
      Product.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      Product.countDocuments(filter),
    ]);
    res.json({ success: true, data: items, total, page, limit });
  }),
);

router.post(
  '/products',
  requirePermission('masters', 'create'),
  asyncHandler(async (req, res) => {
    const body = productSchema.parse(req.body);
    const sq = calculateSqMtr(body.sizeA, body.sizeB, body.openingQty, body.sizeUnit, body.unit);
    const product = await Product.create({
      ...body,
      mfgDate: body.mfgDate ? new Date(body.mfgDate) : undefined,
      expiryDate: body.expiryDate ? new Date(body.expiryDate) : undefined,
      companyId: req.companyId,
      currentStock: body.isService ? 0 : body.openingQty,
      currentSqMtr: body.isService ? 0 : sq,
    });
    await logAudit({ req, action: 'CREATE', module: 'products', recordId: String(product._id) });
    res.status(201).json({ success: true, data: product });
  }),
);

router.put(
  '/products/:id',
  requirePermission('masters', 'edit'),
  asyncHandler(async (req, res) => {
    const body = productSchema.partial().parse(req.body);
    const prev = await Product.findOne({ _id: req.params.id, companyId: req.companyId }).lean();
    if (!prev) throw new AppError('Product not found', 404);
    const updateData: Record<string, unknown> = { ...body };
    if (body.mfgDate !== undefined) updateData.mfgDate = body.mfgDate ? new Date(body.mfgDate) : undefined;
    if (body.expiryDate !== undefined) updateData.expiryDate = body.expiryDate ? new Date(body.expiryDate) : undefined;
    const updated = await Product.findByIdAndUpdate(req.params.id, updateData, { new: true });
    await logAudit({ req, action: 'UPDATE', module: 'products', recordId: String(req.params.id), previousValues: prev, updatedValues: body });
    res.json({ success: true, data: updated });
  }),
);

router.delete(
  '/products/:id',
  requirePermission('masters', 'delete'),
  asyncHandler(async (req, res) => {
    const updated = await Product.findOneAndUpdate(
      { _id: req.params.id, companyId: req.companyId },
      { isActive: false },
      { new: true },
    );
    if (!updated) throw new AppError('Product not found', 404);
    await logAudit({ req, action: 'DEACTIVATE', module: 'products', recordId: String(req.params.id) });
    res.json({ success: true, data: updated });
  }),
);

// ================= BRANDS, TYPES, SIZES, WAREHOUSES =================
router.get('/brands', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await Brand.find({ companyId: req.companyId }).sort({ name: 1 }).lean() });
}));
router.post('/brands', requirePermission('masters', 'create'), asyncHandler(async (req, res) => {
  const { name } = z.object({ name: z.string().min(1) }).parse(req.body);
  const doc = await Brand.create({ companyId: req.companyId, name });
  res.status(201).json({ success: true, data: doc });
}));
router.delete('/brands/:id', requirePermission('masters', 'delete'), asyncHandler(async (req, res) => {
  await Brand.findOneAndDelete({ _id: req.params.id, companyId: req.companyId });
  res.json({ success: true });
}));

router.get('/product-types', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await ProductType.find({ companyId: req.companyId }).sort({ name: 1 }).lean() });
}));
router.post('/product-types', requirePermission('masters', 'create'), asyncHandler(async (req, res) => {
  const body = z.object({ name: z.string().min(1), defaultUnit: z.string().optional() }).parse(req.body);
  const doc = await ProductType.create({ companyId: req.companyId, ...body });
  res.status(201).json({ success: true, data: doc });
}));
router.delete('/product-types/:id', requirePermission('masters', 'delete'), asyncHandler(async (req, res) => {
  await ProductType.findOneAndDelete({ _id: req.params.id, companyId: req.companyId });
  res.json({ success: true });
}));

router.get('/sizes', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await Size.find({ companyId: req.companyId }).sort({ label: 1 }).lean() });
}));
router.post('/sizes', requirePermission('masters', 'create'), asyncHandler(async (req, res) => {
  const body = z.object({
    label: z.string().min(1),
    sizeA: z.coerce.number().default(0),
    sizeB: z.coerce.number().default(0),
    sizeC: z.coerce.number().default(0),
    mm: z.coerce.number().default(0),
    productType: z.string().optional(),
  }).parse(req.body);
  const doc = await Size.create({ companyId: req.companyId, ...body });
  res.status(201).json({ success: true, data: doc });
}));
router.delete('/sizes/:id', requirePermission('masters', 'delete'), asyncHandler(async (req, res) => {
  await Size.findOneAndDelete({ _id: req.params.id, companyId: req.companyId });
  res.json({ success: true });
}));

router.get('/warehouses', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await Warehouse.find({ companyId: req.companyId }).sort({ name: 1 }).lean() });
}));
router.post('/warehouses', requirePermission('masters', 'create'), asyncHandler(async (req, res) => {
  await assertCanAddWarehouse(req.companyId!);
  const body = z.object({
    code: z.string().min(1),
    name: z.string().min(1),
    type: z.enum(['SHOWROOM', 'GODOWN', 'RACK', 'THAPPI']).default('GODOWN'),
    address: z.string().optional(),
  }).parse(req.body);
  const doc = await Warehouse.create({ companyId: req.companyId, ...body });
  res.status(201).json({ success: true, data: doc });
}));

export default router;
