import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { Product } from '../models/Product.js';
import { Warehouse } from '../models/CatalogMasters.js';
import { StockMovement } from '../models/StockMovement.js';
import { authenticate, requireContext, requirePermission } from '../middleware/auth.js';
import { runWithTransaction } from '../config/db.js';
import { applyStockChanges } from '../services/stockService.js';
import { logAudit } from '../services/auditService.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { calculateSqMtr, round2, round3 } from '../utils/gstCalculator.js';

const router = Router();
router.use(authenticate, requireContext);

router.get(
  '/',
  requirePermission('inventory', 'view'),
  asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim();
    const filter: Record<string, unknown> = { companyId: req.companyId, isActive: true };
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { productCode: { $regex: search, $options: 'i' } },
        { brand: { $regex: search, $options: 'i' } },
      ];
    }

    const products = await Product.find(filter).sort({ name: 1 }).lean();
    const totalProducts = products.length;
    const totalQuantity = round3(products.reduce((s, p) => s + (p.currentStock || 0), 0));
    const totalValue = round2(
      products.reduce((s, p) => s + Math.max(0, p.currentStock || 0) * (p.purchaseRate || p.salesRate || 0), 0),
    );
    const lowStockItems = products.filter((p) => p.minStockLevel > 0 && p.currentStock <= p.minStockLevel);
    const outOfStockItems = products.filter((p) => (p.currentStock || 0) <= 0);

    res.json({
      success: true,
      summary: {
        totalProducts,
        totalQuantity,
        totalValue,
        lowStockCount: lowStockItems.length,
        outOfStockCount: outOfStockItems.length,
      },
      data: products,
    });
  }),
);

router.get(
  '/low-stock',
  requirePermission('inventory', 'view'),
  asyncHandler(async (req, res) => {
    const products = await Product.find({
      companyId: req.companyId,
      isActive: true,
      isService: { $ne: true },
      $or: [
        { currentStock: { $lte: 0 } },
        { $expr: { $and: [{ $gt: ['$minStockLevel', 0] }, { $lte: ['$currentStock', '$minStockLevel'] }] } },
      ],
    })
      .select('_id productCode name brand currentStock minStockLevel unit')
      .sort({ currentStock: 1 })
      .lean();
    res.json({ success: true, data: products });
  }),
);

router.get(
  '/expiring',
  requirePermission('inventory', 'view'),
  asyncHandler(async (req, res) => {
    const days = Math.max(1, Number(req.query.days) || 60);
    const cutoff = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    const products = await Product.find({
      companyId: req.companyId,
      isActive: true,
      expiryDate: { $exists: true, $ne: null, $lte: cutoff },
    })
      .sort({ expiryDate: 1 })
      .lean();
    res.json({ success: true, data: products });
  }),
);

router.get(
  '/ledger',
  requirePermission('inventory', 'view'),
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = { companyId: req.companyId };
    if (req.query.productId) filter.productId = req.query.productId;
    if (req.query.warehouseId) filter.warehouseId = req.query.warehouseId;
    const movements = await StockMovement.find(filter)
      .populate('productId', 'productCode name unit brand')
      .sort({ date: -1, createdAt: -1 })
      .limit(200)
      .lean();
    res.json({ success: true, data: movements });
  }),
);

router.post(
  '/adjustment',
  requirePermission('inventory', 'create'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      productId: z.string(),
      warehouseId: z.string().optional(),
      direction: z.enum(['IN', 'OUT']),
      quantity: z.coerce.number().positive(),
      remarks: z.string().optional().default('Physical Stock Adjustment'),
      date: z.string().optional(),
    });
    const body = schema.parse(req.body);
    const prod = await Product.findOne({ _id: body.productId, companyId: req.companyId }).lean();
    if (!prod) throw new AppError('Product not found', 404);
    const sq = calculateSqMtr(prod.sizeA, prod.sizeB, body.quantity, prod.sizeUnit, prod.unit);

    await runWithTransaction(async (session) => {
      await applyStockChanges({
        companyId: req.companyId!,
        financialYearId: req.financialYearId!,
        items: [{ productId: body.productId, warehouseId: body.warehouseId, quantity: body.quantity, sqMtr: sq }],
        direction: body.direction,
        transactionType: body.direction === 'IN' ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
        referenceType: 'PHYSICAL_ADJUSTMENT',
        referenceNo: `ADJ-${Date.now()}`,
        date: body.date ? new Date(body.date) : new Date(),
        remarks: body.remarks,
        userId: new Types.ObjectId(req.user!.userId),
        allowNegativeStock: true,
        session,
      });

      await logAudit({ req, action: 'STOCK_ADJUSTMENT', module: 'inventory', recordId: body.productId, updatedValues: body, session });
    });

    res.json({ success: true, message: 'Stock adjusted successfully' });
  }),
);

router.post(
  '/transfer',
  requirePermission('inventory', 'create'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      productId: z.string(),
      fromWarehouseId: z.string(),
      toWarehouseId: z.string(),
      quantity: z.coerce.number().positive(),
      remarks: z.string().optional().default('Warehouse Transfer'),
    });
    const body = schema.parse(req.body);
    if (body.fromWarehouseId === body.toWarehouseId) {
      throw new AppError('Source and destination warehouses must differ', 400);
    }

    const [prod, fromWh, toWh] = await Promise.all([
      Product.findOne({ _id: body.productId, companyId: req.companyId }),
      Warehouse.findById(body.fromWarehouseId).lean(),
      Warehouse.findById(body.toWarehouseId).lean(),
    ]);
    if (!prod || !fromWh || !toWh) throw new AppError('Product or warehouse not found', 404);

    const refNo = `TRF-${Date.now()}`;
    await runWithTransaction(async (session) => {
      const fromStock = prod.warehouseStocks.find((w) => String(w.warehouseId) === body.fromWarehouseId);
      if (fromStock) fromStock.quantity = round3(fromStock.quantity - body.quantity);
      else prod.warehouseStocks.push({ warehouseId: fromWh._id as Types.ObjectId, warehouseName: fromWh.name, quantity: -body.quantity });

      const toStock = prod.warehouseStocks.find((w) => String(w.warehouseId) === body.toWarehouseId);
      if (toStock) toStock.quantity = round3(toStock.quantity + body.quantity);
      else prod.warehouseStocks.push({ warehouseId: toWh._id as Types.ObjectId, warehouseName: toWh.name, quantity: body.quantity });

      await prod.save({ session });

      await StockMovement.insertMany(
        [
          {
            companyId: req.companyId,
            financialYearId: req.financialYearId,
            productId: prod._id,
            warehouseId: fromWh._id,
            warehouseName: fromWh.name,
            transactionType: 'TRANSFER_OUT',
            referenceType: 'STOCK_TRANSFER',
            referenceNo: refNo,
            quantityOut: body.quantity,
            previousStock: prod.currentStock,
            updatedStock: prod.currentStock,
            remarks: `Transfer to ${toWh.name}: ${body.remarks}`,
            createdBy: new Types.ObjectId(req.user!.userId),
          },
          {
            companyId: req.companyId,
            financialYearId: req.financialYearId,
            productId: prod._id,
            warehouseId: toWh._id,
            warehouseName: toWh.name,
            transactionType: 'TRANSFER_IN',
            referenceType: 'STOCK_TRANSFER',
            referenceNo: refNo,
            quantityIn: body.quantity,
            previousStock: prod.currentStock,
            updatedStock: prod.currentStock,
            remarks: `Transfer from ${fromWh.name}: ${body.remarks}`,
            createdBy: new Types.ObjectId(req.user!.userId),
          },
        ],
        session ? { session } : {},
      );

      await logAudit({ req, action: 'STOCK_TRANSFER', module: 'inventory', recordId: String(prod._id), updatedValues: body, session });
    });

    res.json({ success: true, message: 'Stock transferred successfully' });
  }),
);

export default router;
