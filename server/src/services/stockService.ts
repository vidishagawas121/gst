import { ClientSession, Types } from 'mongoose';
import { Product } from '../models/Product.js';
import { Warehouse } from '../models/CatalogMasters.js';
import { StockMovement, StockTxType } from '../models/StockMovement.js';
import { AppError } from '../utils/errors.js';
import { round3 } from '../utils/gstCalculator.js';

export interface StockAdjustmentItem {
  productId?: Types.ObjectId | string;
  warehouseId?: Types.ObjectId | string;
  quantity: number;
  sqMtr?: number;
}

export async function applyStockChanges(params: {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  items: StockAdjustmentItem[];
  direction: 'IN' | 'OUT';
  transactionType: StockTxType;
  referenceType: string;
  referenceId?: Types.ObjectId;
  referenceNo: string;
  date?: Date;
  remarks?: string;
  userId?: Types.ObjectId;
  allowNegativeStock?: boolean;
  session?: ClientSession;
}): Promise<void> {
  const defaultWh = await Warehouse.findOne({ companyId: params.companyId, isDefault: true })
    .session(params.session || null)
    .lean();

  for (const item of params.items) {
    if (!item.productId || !Types.ObjectId.isValid(String(item.productId))) continue;
    const qty = Number(item.quantity) || 0;
    if (qty <= 0) continue;

    const product = await Product.findOne({ _id: item.productId, companyId: params.companyId }).session(
      params.session || null,
    );
    if (!product) continue;

    const prevStock = Number(product.currentStock) || 0;
    const delta = params.direction === 'IN' ? qty : -qty;
    const nextStock = round3(prevStock + delta);

    if (params.direction === 'OUT' && !params.allowNegativeStock && nextStock < 0) {
      throw new AppError(
        `Insufficient stock for ${product.name} (available: ${prevStock}, requested: ${qty})`,
        400,
      );
    }

    const sqDelta =
      params.direction === 'IN' ? Number(item.sqMtr) || 0 : -(Number(item.sqMtr) || 0);
    product.currentStock = nextStock;
    product.currentSqMtr = round3((Number(product.currentSqMtr) || 0) + sqDelta);

    const whId = item.warehouseId ? new Types.ObjectId(String(item.warehouseId)) : defaultWh?._id;
    let whName = defaultWh?.name || 'Showroom';
    if (whId) {
      const whDoc = await Warehouse.findById(whId).session(params.session || null).lean();
      if (whDoc) whName = whDoc.name;
      const existingWh = product.warehouseStocks.find((w) => String(w.warehouseId) === String(whId));
      if (existingWh) {
        existingWh.quantity = round3(existingWh.quantity + delta);
      } else {
        product.warehouseStocks.push({
          warehouseId: whId as Types.ObjectId,
          warehouseName: whName,
          quantity: delta,
          rack: '',
          thappi: '',
        });
      }
    }

    await product.save({ session: params.session });

    await StockMovement.create(
      [
        {
          companyId: params.companyId,
          financialYearId: params.financialYearId,
          productId: product._id,
          warehouseId: whId,
          warehouseName: whName,
          transactionType: params.transactionType,
          referenceType: params.referenceType,
          referenceId: params.referenceId,
          referenceNo: params.referenceNo,
          quantityIn: params.direction === 'IN' ? qty : 0,
          quantityOut: params.direction === 'OUT' ? qty : 0,
          sqMtrIn: params.direction === 'IN' ? Number(item.sqMtr) || 0 : 0,
          sqMtrOut: params.direction === 'OUT' ? Number(item.sqMtr) || 0 : 0,
          previousStock: prevStock,
          updatedStock: nextStock,
          remarks: params.remarks || '',
          date: params.date || new Date(),
          createdBy: params.userId,
        },
      ],
      params.session ? { session: params.session } : undefined,
    );
  }
}
