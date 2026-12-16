import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ICustomerLedger extends Document {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  customerId?: Types.ObjectId;
  customerName: string;
  date: Date;
  entryType: 'Dr' | 'Cr';
  debit: number;
  credit: number;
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
  createdBy?: Types.ObjectId;
  legacyRef?: string;
}

const CustomerLedgerSchema = new Schema<ICustomerLedger>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', index: true },
    customerName: { type: String, required: true },
    date: { type: Date, required: true, index: true },
    entryType: { type: String, enum: ['Dr', 'Cr'], required: true },
    debit: { type: Number, default: 0 },
    credit: { type: Number, default: 0 },
    referenceType: { type: String, required: true },
    referenceId: { type: Schema.Types.ObjectId },
    referenceNo: { type: String, required: true },
    paymentMode: { type: String, default: '' },
    site: { type: String, default: '' },
    bankName: { type: String, default: '' },
    chequeNo: { type: String, default: '' },
    chequeDate: { type: Date },
    chequeDepositDate: { type: Date },
    narration: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    legacyRef: { type: String, index: true },
  },
  { timestamps: true },
);
export const CustomerLedger = mongoose.model<ICustomerLedger>('CustomerLedger', CustomerLedgerSchema);

export interface ISupplierLedger extends Document {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  supplierId?: Types.ObjectId;
  supplierName: string;
  date: Date;
  entryType: 'Dr' | 'Cr';
  debit: number;
  credit: number;
  referenceType: 'PURCHASE_INVOICE' | 'PURCHASE_RETURN' | 'PAYMENT' | 'OPENING' | 'ADJUSTMENT' | 'CANCELLATION';
  referenceId?: Types.ObjectId;
  referenceNo: string;
  paymentMode?: string;
  bankName?: string;
  chequeNo?: string;
  chequeDate?: Date;
  narration?: string;
  createdBy?: Types.ObjectId;
  legacyRef?: string;
}

const SupplierLedgerSchema = new Schema<ISupplierLedger>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true, index: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', index: true },
    supplierName: { type: String, required: true },
    date: { type: Date, required: true, index: true },
    entryType: { type: String, enum: ['Dr', 'Cr'], required: true },
    debit: { type: Number, default: 0 },
    credit: { type: Number, default: 0 },
    referenceType: { type: String, required: true },
    referenceId: { type: Schema.Types.ObjectId },
    referenceNo: { type: String, required: true },
    paymentMode: { type: String, default: '' },
    bankName: { type: String, default: '' },
    chequeNo: { type: String, default: '' },
    chequeDate: { type: Date },
    narration: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    legacyRef: { type: String, index: true },
  },
  { timestamps: true },
);
export const SupplierLedger = mongoose.model<ISupplierLedger>('SupplierLedger', SupplierLedgerSchema);

export interface IPayment extends Document {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  paymentNumber: string;
  paymentDate: Date;
  partyType: 'SUPPLIER' | 'CUSTOMER' | 'EXPENSE';
  supplierId?: Types.ObjectId;
  customerId?: Types.ObjectId;
  partyName: string;
  amount: number;
  paymentMode: 'CASH' | 'BANK' | 'CHEQUE' | 'UPI' | 'NEFT_RTGS' | 'CARD';
  bankName?: string;
  chequeNo?: string;
  chequeDate?: Date;
  chequeDepositDate?: Date;
  referenceNo?: string;
  purchaseInvoiceId?: Types.ObjectId;
  narration?: string;
  createdBy?: Types.ObjectId;
  legacyRef?: string;
}

const PaymentSchema = new Schema<IPayment>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true, index: true },
    paymentNumber: { type: String, required: true, trim: true },
    paymentDate: { type: Date, required: true, index: true },
    partyType: { type: String, enum: ['SUPPLIER', 'CUSTOMER', 'EXPENSE'], default: 'SUPPLIER' },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier' },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer' },
    partyName: { type: String, required: true },
    amount: { type: Number, required: true },
    paymentMode: { type: String, enum: ['CASH', 'BANK', 'CHEQUE', 'UPI', 'NEFT_RTGS', 'CARD'], default: 'CASH' },
    bankName: { type: String, default: '' },
    chequeNo: { type: String, default: '' },
    chequeDate: { type: Date },
    chequeDepositDate: { type: Date },
    referenceNo: { type: String, default: '' },
    purchaseInvoiceId: { type: Schema.Types.ObjectId, ref: 'PurchaseInvoice' },
    narration: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    legacyRef: { type: String, index: true },
  },
  { timestamps: true },
);
PaymentSchema.index({ companyId: 1, financialYearId: 1, paymentNumber: 1 }, { unique: true });
export const Payment = mongoose.model<IPayment>('Payment', PaymentSchema);

export interface IReceipt extends Document {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  receiptNumber: string;
  receiptDate: Date;
  customerId?: Types.ObjectId;
  partyName: string;
  amount: number;
  paymentMode: 'CASH' | 'BANK' | 'CHEQUE' | 'UPI' | 'NEFT_RTGS' | 'CARD';
  bankName?: string;
  chequeNo?: string;
  chequeDate?: Date;
  chequeDepositDate?: Date;
  referenceNo?: string;
  salesInvoiceId?: Types.ObjectId;
  site?: string;
  narration?: string;
  createdBy?: Types.ObjectId;
  legacyRef?: string;
}

const ReceiptSchema = new Schema<IReceipt>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true, index: true },
    receiptNumber: { type: String, required: true, trim: true },
    receiptDate: { type: Date, required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer' },
    partyName: { type: String, required: true },
    amount: { type: Number, required: true },
    paymentMode: { type: String, enum: ['CASH', 'BANK', 'CHEQUE', 'UPI', 'NEFT_RTGS', 'CARD'], default: 'CASH' },
    bankName: { type: String, default: '' },
    chequeNo: { type: String, default: '' },
    chequeDate: { type: Date },
    chequeDepositDate: { type: Date },
    referenceNo: { type: String, default: '' },
    salesInvoiceId: { type: Schema.Types.ObjectId, ref: 'SalesInvoice' },
    site: { type: String, default: '' },
    narration: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    legacyRef: { type: String, index: true },
  },
  { timestamps: true },
);
ReceiptSchema.index({ companyId: 1, financialYearId: 1, receiptNumber: 1 }, { unique: true });
export const Receipt = mongoose.model<IReceipt>('Receipt', ReceiptSchema);

export interface IVoucher extends Document {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  voucherNumber: string;
  voucherDate: Date;
  voucherType: 'PAYMENT' | 'RECEIPT' | 'CONTRA' | 'JOURNAL' | 'EXPENSE';
  debitAccount: string;
  creditAccount: string;
  amount: number;
  narration?: string;
  createdBy?: Types.ObjectId;
}

const VoucherSchema = new Schema<IVoucher>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true, index: true },
    voucherNumber: { type: String, required: true, trim: true },
    voucherDate: { type: Date, required: true },
    voucherType: { type: String, enum: ['PAYMENT', 'RECEIPT', 'CONTRA', 'JOURNAL', 'EXPENSE'], default: 'JOURNAL' },
    debitAccount: { type: String, required: true },
    creditAccount: { type: String, required: true },
    amount: { type: Number, required: true },
    narration: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
VoucherSchema.index({ companyId: 1, financialYearId: 1, voucherNumber: 1 }, { unique: true });
export const Voucher = mongoose.model<IVoucher>('Voucher', VoucherSchema);

export interface IJournalLine {
  accountName: string;
  accountType: 'ASSET' | 'LIABILITY' | 'INCOME' | 'EXPENSE' | 'TAX';
  debit: number;
  credit: number;
}

export interface IJournalEntry extends Document {
  companyId: Types.ObjectId;
  financialYearId: Types.ObjectId;
  entryNumber: string;
  date: Date;
  sourceModule: string;
  sourceId?: Types.ObjectId;
  narration?: string;
  lines: IJournalLine[];
  totalDebit: number;
  totalCredit: number;
  createdBy?: Types.ObjectId;
}

const JournalEntrySchema = new Schema<IJournalEntry>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    financialYearId: { type: Schema.Types.ObjectId, ref: 'FinancialYear', required: true, index: true },
    entryNumber: { type: String, required: true },
    date: { type: Date, required: true },
    sourceModule: { type: String, required: true },
    sourceId: { type: Schema.Types.ObjectId },
    narration: { type: String, default: '' },
    lines: [
      {
        accountName: { type: String, required: true },
        accountType: { type: String, enum: ['ASSET', 'LIABILITY', 'INCOME', 'EXPENSE', 'TAX'], required: true },
        debit: { type: Number, default: 0 },
        credit: { type: Number, default: 0 },
      },
    ],
    totalDebit: { type: Number, required: true },
    totalCredit: { type: Number, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
export const JournalEntry = mongoose.model<IJournalEntry>('JournalEntry', JournalEntrySchema);
