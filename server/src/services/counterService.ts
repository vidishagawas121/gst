import { ClientSession, Types } from 'mongoose';
import { InvoiceCounter, IInvoiceCounter } from '../models/StockMovement.js';

const DEFAULT_PREFIX: Record<IInvoiceCounter['docType'], string> = {
  SALES_INVOICE: 'INV',
  SALES_RETURN: 'CN',
  PURCHASE_INVOICE: 'PUR',
  PURCHASE_RETURN: 'DN',
  QUOTATION: 'QTN',
  ESTIMATE: 'EST',
  CHALLAN: 'DC',
  PAYMENT: 'PAY',
  RECEIPT: 'REC',
  VOUCHER: 'VCH',
  JOURNAL: 'JRN',
};

export async function getNextSequence(
  companyId: Types.ObjectId,
  financialYearId: Types.ObjectId,
  docType: IInvoiceCounter['docType'],
  customPrefix?: string,
  session?: ClientSession,
): Promise<{ seq: number; formattedNumber: string }> {
  const prefix = customPrefix || DEFAULT_PREFIX[docType];
  const counter = await InvoiceCounter.findOneAndUpdate(
    { companyId, financialYearId, docType },
    { $inc: { seq: 1 }, $setOnInsert: { prefix } },
    { upsert: true, new: true, session },
  );
  const seq = counter.seq;
  const activePrefix = counter.prefix || prefix;
  const formattedNumber = `${activePrefix}-${String(seq).padStart(4, '0')}`;
  return { seq, formattedNumber };
}
