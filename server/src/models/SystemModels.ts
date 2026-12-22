import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IAuditLog extends Document {
  companyId?: Types.ObjectId;
  userId?: Types.ObjectId;
  username?: string;
  action: string;
  module: string;
  recordId?: string;
  previousValues?: unknown;
  updatedValues?: unknown;
  ipAddress?: string;
  timestamp: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    username: { type: String },
    action: { type: String, required: true, index: true },
    module: { type: String, required: true, index: true },
    recordId: { type: String },
    previousValues: { type: Schema.Types.Mixed },
    updatedValues: { type: Schema.Types.Mixed },
    ipAddress: { type: String },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false },
);
export const AuditLog = mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);

export interface IBackup extends Document {
  fileName: string;
  filePath: string;
  sizeBytes: number;
  collectionCounts: Record<string, number>;
  type: 'MANUAL' | 'SCHEDULED';
  status: 'COMPLETED' | 'RESTORED' | 'FAILED';
  createdBy?: Types.ObjectId;
  createdByName?: string;
  notes?: string;
  createdAt: Date;
}

const BackupSchema = new Schema<IBackup>(
  {
    fileName: { type: String, required: true },
    filePath: { type: String, required: true },
    sizeBytes: { type: Number, default: 0 },
    collectionCounts: { type: Schema.Types.Mixed, default: {} },
    type: { type: String, enum: ['MANUAL', 'SCHEDULED'], default: 'MANUAL' },
    status: { type: String, enum: ['COMPLETED', 'RESTORED', 'FAILED'], default: 'COMPLETED' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    createdByName: { type: String },
    notes: { type: String },
  },
  { timestamps: true },
);
export const Backup = mongoose.model<IBackup>('Backup', BackupSchema);

export interface INotificationLog extends Document {
  companyId?: Types.ObjectId;
  channel: 'WHATSAPP_LINK' | 'WHATSAPP_API' | 'SYSTEM';
  recipientName: string;
  recipientPhone: string;
  documentType: string;
  documentNo: string;
  messagePreview: string;
  status: 'SENT' | 'LINK_GENERATED' | 'FAILED';
  createdBy?: Types.ObjectId;
  createdAt: Date;
}

const NotificationLogSchema = new Schema<INotificationLog>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', index: true },
    channel: { type: String, enum: ['WHATSAPP_LINK', 'WHATSAPP_API', 'SYSTEM'], default: 'WHATSAPP_LINK' },
    recipientName: { type: String, required: true },
    recipientPhone: { type: String, required: true },
    documentType: { type: String, required: true },
    documentNo: { type: String, required: true },
    messagePreview: { type: String, required: true },
    status: { type: String, enum: ['SENT', 'LINK_GENERATED', 'FAILED'], default: 'LINK_GENERATED' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
export const NotificationLog = mongoose.model<INotificationLog>('NotificationLog', NotificationLogSchema);

export interface ISetting extends Document {
  companyId: Types.ObjectId;
  invoiceSettings: {
    prefix: string;
    autoRoundOff: boolean;
    defaultTerms: string;
    showBankDetails: boolean;
    showConsigneeByDefault: boolean;
    defaultPrintSize: 'A4' | 'A5';
  };
  gstSettings: {
    defaultGstRate: number;
    enableReverseCharge: boolean;
    slabs: number[];
  };
  inventorySettings: {
    deductStockOnChallan: boolean;
    allowNegativeStock: boolean;
    defaultWarehouseCode: string;
  };
  printSettings: {
    paperSize: 'A4' | 'A5';
    showLogo: boolean;
    headerColor: string;
    footerNote: string;
  };
  notificationSettings: {
    whatsappEnabled: boolean;
    whatsappMode: 'CLICK_TO_CHAT' | 'CLOUD_API';
    defaultCountryCode: string;
  };
}

const SettingSchema = new Schema<ISetting>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, unique: true },
    invoiceSettings: {
      prefix: { type: String, default: 'INV' },
      autoRoundOff: { type: Boolean, default: false },
      defaultTerms: { type: String, default: 'Goods once sold will not be taken back. Subject to local jurisdiction.' },
      showBankDetails: { type: Boolean, default: true },
      showConsigneeByDefault: { type: Boolean, default: false },
      defaultPrintSize: { type: String, enum: ['A4', 'A5'], default: 'A4' },
    },
    gstSettings: {
      defaultGstRate: { type: Number, default: 18 },
      enableReverseCharge: { type: Boolean, default: false },
      slabs: { type: [Number], default: [0, 5, 12, 18, 28] },
    },
    inventorySettings: {
      deductStockOnChallan: { type: Boolean, default: false },
      allowNegativeStock: { type: Boolean, default: true },
      defaultWarehouseCode: { type: String, default: 'SHOWROOM' },
    },
    printSettings: {
      paperSize: { type: String, enum: ['A4', 'A5'], default: 'A4' },
      showLogo: { type: Boolean, default: true },
      headerColor: { type: String, default: '#0f2942' },
      footerNote: { type: String, default: 'Thank you for your business!' },
    },
    notificationSettings: {
      whatsappEnabled: { type: Boolean, default: true },
      whatsappMode: { type: String, enum: ['CLICK_TO_CHAT', 'CLOUD_API'], default: 'CLICK_TO_CHAT' },
      defaultCountryCode: { type: String, default: '91' },
    },
  },
  { timestamps: true },
);
export const Setting = mongoose.model<ISetting>('Setting', SettingSchema);
