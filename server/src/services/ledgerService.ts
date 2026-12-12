import { ClientSession, Types } from 'mongoose';
import { CustomerLedger, JournalEntry, SupplierLedger } from '../models/AccountingModels.js';
import { getNextSequence } from './counterService.js';
import { round2 } from '../utils/gstCalculator.js';

export async function recordCustomerLedger(params: {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  customerId?: Types.ObjectId;
  customerName: string;
  date: Date;
  entryType: 'Dr' | 'Cr';
  amount: number;
  referenceType: 'SALES_INVOICE' | 'SALES_RETURN' | 'RECEIPT' | 'OPENING' | 'ADJUSTMENT' | 'CANCELLATION';
  referenceId?: Types.ObjectId;
  referenceNo: string;
  paymentMode?: string;
  site?: string;
  bankName?: string;
  chequeNo?: string;
  chequeDate?: Date;
  chequeDepositDate?: Date;
  narration?: string;
  userId?: Types.ObjectId;
  session?: ClientSession;
}): Promise<void> {
  const amt = round2(params.amount);
  await CustomerLedger.create(
    [
      {
        companyId: params.companyId,
        financialYearId: params.financialYearId,
        customerId: params.customerId,
        customerName: params.customerName,
        date: params.date,
        entryType: params.entryType,
        debit: params.entryType === 'Dr' ? amt : 0,
        credit: params.entryType === 'Cr' ? amt : 0,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        referenceNo: params.referenceNo,
        paymentMode: params.paymentMode || '',
        site: params.site || '',
        bankName: params.bankName || '',
        chequeNo: params.chequeNo || '',
        chequeDate: params.chequeDate,
        chequeDepositDate: params.chequeDepositDate,
        narration: params.narration || '',
        createdBy: params.userId,
      },
    ],
    params.session ? { session: params.session } : undefined,
  );
}

export async function recordSupplierLedger(params: {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  supplierId?: Types.ObjectId;
  supplierName: string;
  date: Date;
  entryType: 'Dr' | 'Cr';
  amount: number;
  referenceType: 'PURCHASE_INVOICE' | 'PURCHASE_RETURN' | 'PAYMENT' | 'OPENING' | 'ADJUSTMENT' | 'CANCELLATION';
  referenceId?: Types.ObjectId;
  referenceNo: string;
  paymentMode?: string;
  bankName?: string;
  chequeNo?: string;
  chequeDate?: Date;
  narration?: string;
  userId?: Types.ObjectId;
  session?: ClientSession;
}): Promise<void> {
  const amt = round2(params.amount);
  await SupplierLedger.create(
    [
      {
        companyId: params.companyId,
        financialYearId: params.financialYearId,
        supplierId: params.supplierId,
        supplierName: params.supplierName,
        date: params.date,
        entryType: params.entryType,
        debit: params.entryType === 'Dr' ? amt : 0,
        credit: params.entryType === 'Cr' ? amt : 0,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        referenceNo: params.referenceNo,
        paymentMode: params.paymentMode || '',
        bankName: params.bankName || '',
        chequeNo: params.chequeNo || '',
        chequeDate: params.chequeDate,
        narration: params.narration || '',
        createdBy: params.userId,
      },
    ],
    params.session ? { session: params.session } : undefined,
  );
}

export async function recordBalancedJournal(params: {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  date: Date;
  sourceModule: string;
  sourceId?: Types.ObjectId;
  narration: string;
  lines: Array<{
    accountName: string;
    accountType: 'ASSET' | 'LIABILITY' | 'INCOME' | 'EXPENSE' | 'TAX';
    debit: number;
    credit: number;
  }>;
  userId?: Types.ObjectId;
  session?: ClientSession;
}): Promise<void> {
  const cleanLines = params.lines
    .map((l) => ({ ...l, debit: round2(l.debit), credit: round2(l.credit) }))
    .filter((l) => l.debit > 0 || l.credit > 0);
  if (cleanLines.length === 0) return;

  const totalDebit = round2(cleanLines.reduce((sum, l) => sum + l.debit, 0));
  const totalCredit = round2(cleanLines.reduce((sum, l) => sum + l.credit, 0));
  if (Math.abs(totalDebit - totalCredit) > 0.01) {
    throw new Error(`Unbalanced journal entry: debit=${totalDebit} credit=${totalCredit}`);
  }

  const { formattedNumber } = await getNextSequence(
    params.companyId,
    params.financialYearId,
    'JOURNAL',
    'JRN',
    params.session,
  );

  await JournalEntry.create(
    [
      {
        companyId: params.companyId,
        financialYearId: params.financialYearId,
        entryNumber: formattedNumber,
        date: params.date,
        sourceModule: params.sourceModule,
        sourceId: params.sourceId,
        narration: params.narration,
        lines: cleanLines,
        totalDebit,
        totalCredit,
        createdBy: params.userId,
      },
    ],
    params.session ? { session: params.session } : undefined,
  );
}
