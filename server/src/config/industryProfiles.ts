export type BusinessType =
  | 'PLYWOOD_TIMBER'
  | 'STATIONERY'
  | 'RETAIL_POS'
  | 'PHARMA_FMCG'
  | 'ELECTRONICS'
  | 'SERVICES';

export interface IndustryProfileConfig {
  id: BusinessType;
  label: string;
  shortLabel: string;
  description: string;
  defaultUnit: string;
  taxCodeLabel: 'HSN Code' | 'SAC Code';
  trackInventory: boolean;
  enableDimensions: boolean;
  enableBarcode: boolean;
  enableMrp: boolean;
  enableBatchExpiry: boolean;
  enableSerialImei: boolean;
  enableThermalPrint: boolean;
  enableRecurring: boolean;
}

export const INDUSTRY_PROFILES: Record<BusinessType, IndustryProfileConfig> = {
  PLYWOOD_TIMBER: {
    id: 'PLYWOOD_TIMBER',
    label: 'Plywood, Timber, Tiles & Hardware',
    shortLabel: 'Plywood & Timber',
    description: 'Length × Width × Thickness (Sq.Mtr / CFT) calculations, godown/rack/thappi stock, and HSN billing.',
    defaultUnit: 'Sq.Mtr.',
    taxCodeLabel: 'HSN Code',
    trackInventory: true,
    enableDimensions: true,
    enableBarcode: false,
    enableMrp: false,
    enableBatchExpiry: false,
    enableSerialImei: false,
    enableThermalPrint: false,
    enableRecurring: false,
  },
  STATIONERY: {
    id: 'STATIONERY',
    label: 'Stationery, Books & Office Supplies',
    shortLabel: 'Stationery & Books',
    description: 'Books, notebooks, pens, paper reams & school/office supplies with MRP, barcode, and GST billing.',
    defaultUnit: 'PCS',
    taxCodeLabel: 'HSN Code',
    trackInventory: true,
    enableDimensions: false,
    enableBarcode: true,
    enableMrp: true,
    enableBatchExpiry: false,
    enableSerialImei: false,
    enableThermalPrint: true,
    enableRecurring: false,
  },
  RETAIL_POS: {
    id: 'RETAIL_POS',
    label: 'Retail, Supermarket & General Store (POS)',
    shortLabel: 'Retail / POS',
    description: 'Barcode scanning, MRP billing, fast POS counter entry, and 58mm / 80mm thermal receipts.',
    defaultUnit: 'PCS',
    taxCodeLabel: 'HSN Code',
    trackInventory: true,
    enableDimensions: false,
    enableBarcode: true,
    enableMrp: true,
    enableBatchExpiry: false,
    enableSerialImei: false,
    enableThermalPrint: true,
    enableRecurring: false,
  },
  PHARMA_FMCG: {
    id: 'PHARMA_FMCG',
    label: 'Pharmacy, FMCG & Food Distribution',
    shortLabel: 'Pharma / FMCG',
    description: 'Batch Number, Manufacturing & Expiry Date tracking, MRP, and near-expiry alerts.',
    defaultUnit: 'BOX',
    taxCodeLabel: 'HSN Code',
    trackInventory: true,
    enableDimensions: false,
    enableBarcode: true,
    enableMrp: true,
    enableBatchExpiry: true,
    enableSerialImei: false,
    enableThermalPrint: true,
    enableRecurring: false,
  },
  ELECTRONICS: {
    id: 'ELECTRONICS',
    label: 'Electronics, Mobiles & Appliances',
    shortLabel: 'Electronics / IMEI',
    description: 'Serial / IMEI number tracking per unit sold, warranty months, and warranty lookup.',
    defaultUnit: 'nos',
    taxCodeLabel: 'HSN Code',
    trackInventory: true,
    enableDimensions: false,
    enableBarcode: true,
    enableMrp: true,
    enableBatchExpiry: false,
    enableSerialImei: true,
    enableThermalPrint: false,
    enableRecurring: false,
  },
  SERVICES: {
    id: 'SERVICES',
    label: 'Service Business, Agency & Consulting',
    shortLabel: 'Services / Agency',
    description: 'SAC codes without stock deduction, milestone/retainer billing, and recurring monthly invoices.',
    defaultUnit: 'nos',
    taxCodeLabel: 'SAC Code',
    trackInventory: false,
    enableDimensions: false,
    enableBarcode: false,
    enableMrp: false,
    enableBatchExpiry: false,
    enableSerialImei: false,
    enableThermalPrint: false,
    enableRecurring: true,
  },
};

export function resolveIndustryProfile(
  businessType?: string,
  overrides?: Partial<IndustryProfileConfig>,
): IndustryProfileConfig {
  const base =
    INDUSTRY_PROFILES[(businessType as BusinessType) || 'PLYWOOD_TIMBER'] ||
    INDUSTRY_PROFILES.PLYWOOD_TIMBER;
  return overrides ? { ...base, ...overrides } : base;
}
