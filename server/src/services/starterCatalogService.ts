import { Types } from 'mongoose';
import { BusinessType } from '../config/industryProfiles.js';
import { Brand, ProductType } from '../models/CatalogMasters.js';
import { Product } from '../models/Product.js';
import { calculateSqMtr } from '../utils/gstCalculator.js';

interface StarterProductSpec {
  productCode: string;
  name: string;
  brand: string;
  productType: string;
  hsnCode: string;
  unit: string;
  purchaseRate: number;
  salesRate: number;
  mrp?: number;
  gstPercent: number;
  openingQty: number;
  minStockLevel?: number;
  sizeA?: number;
  sizeB?: number;
  batchNo?: string;
  expiryDaysFromNow?: number;
  warrantyMonths?: number;
  isService?: boolean;
}

const STARTER_CATALOGS: Record<BusinessType, StarterProductSpec[]> = {
  STATIONERY: [
    { productCode: 'STN-001', name: 'HB Graphite Pencil (Pack of 10)', brand: 'Apsara', productType: 'Writing', hsnCode: '96091000', unit: 'BOX', purchaseRate: 35, salesRate: 50, mrp: 55, gstPercent: 12, openingQty: 60, minStockLevel: 10 },
    { productCode: 'STN-002', name: 'Dust-Free White Eraser (Box of 20)', brand: 'Nataraj', productType: 'Writing', hsnCode: '40169200', unit: 'BOX', purchaseRate: 65, salesRate: 95, mrp: 100, gstPercent: 12, openingQty: 45, minStockLevel: 10 },
    { productCode: 'STN-003', name: 'A4 Single Line Notebook 172 Pages', brand: 'Classmate', productType: 'Books & Notebooks', hsnCode: '48201090', unit: 'PCS', purchaseRate: 42, salesRate: 60, mrp: 65, gstPercent: 12, openingQty: 120, minStockLevel: 20 },
    { productCode: 'STN-004', name: 'Ballpoint Pen Blue (Pack of 10)', brand: 'Cello', productType: 'Writing', hsnCode: '96081019', unit: 'BOX', purchaseRate: 70, salesRate: 100, mrp: 110, gstPercent: 18, openingQty: 80, minStockLevel: 15 },
    { productCode: 'STN-005', name: 'A4 Copier Paper 75 GSM (500 Sheets)', brand: 'JK Copier', productType: 'Paper', hsnCode: '48025690', unit: 'BOX', purchaseRate: 220, salesRate: 285, mrp: 310, gstPercent: 12, openingQty: 50, minStockLevel: 10 },
    { productCode: 'STN-006', name: 'Transparent Ruler Scale 30cm', brand: 'Camlin', productType: 'Geometry & Art', hsnCode: '90178090', unit: 'PCS', purchaseRate: 12, salesRate: 20, mrp: 25, gstPercent: 18, openingQty: 90, minStockLevel: 15 },
    { productCode: 'STN-007', name: 'Mathematical Geometry Box Set', brand: 'Faber-Castell', productType: 'Geometry & Art', hsnCode: '90172010', unit: 'PCS', purchaseRate: 95, salesRate: 135, mrp: 150, gstPercent: 18, openingQty: 35, minStockLevel: 8 },
    { productCode: 'STN-008', name: 'Permanent Marker Black', brand: 'Luxor', productType: 'Office Supplies', hsnCode: '96082000', unit: 'PCS', purchaseRate: 18, salesRate: 28, mrp: 30, gstPercent: 18, openingQty: 75, minStockLevel: 15 },
    { productCode: 'STN-009', name: 'Desk Stapler No.10 with Pins', brand: 'Kangaroo', productType: 'Office Supplies', hsnCode: '84729010', unit: 'PCS', purchaseRate: 68, salesRate: 95, mrp: 110, gstPercent: 18, openingQty: 30, minStockLevel: 5 },
    { productCode: 'STN-010', name: 'Glue Stick 15g Adhesive', brand: 'Fevistik', productType: 'Craft & Adhesives', hsnCode: '35061000', unit: 'PCS', purchaseRate: 25, salesRate: 38, mrp: 40, gstPercent: 18, openingQty: 65, minStockLevel: 10 },
  ],
  ELECTRONICS: [
    { productCode: 'ELC-001', name: '5G Smartphone 128GB', brand: 'Samsung', productType: 'Smartphones', hsnCode: '85171300', unit: 'nos', purchaseRate: 16500, salesRate: 18999, mrp: 20999, gstPercent: 18, openingQty: 12, minStockLevel: 3, warrantyMonths: 12 },
    { productCode: 'ELC-002', name: '43" 4K Smart LED TV', brand: 'LG', productType: 'Television', hsnCode: '85287219', unit: 'nos', purchaseRate: 26000, salesRate: 31500, mrp: 35990, gstPercent: 28, openingQty: 6, minStockLevel: 2, warrantyMonths: 24 },
    { productCode: 'ELC-003', name: 'TWS Wireless Earbuds', brand: 'boAt', productType: 'Audio', hsnCode: '85183000', unit: 'nos', purchaseRate: 950, salesRate: 1399, mrp: 1999, gstPercent: 18, openingQty: 30, minStockLevel: 6, warrantyMonths: 12 },
    { productCode: 'ELC-004', name: '33W Fast USB-C Charger Adapter', brand: 'Realme', productType: 'Accessories', hsnCode: '85044090', unit: 'nos', purchaseRate: 480, salesRate: 799, mrp: 999, gstPercent: 18, openingQty: 40, minStockLevel: 8, warrantyMonths: 6 },
    { productCode: 'ELC-005', name: '20000mAh Fast Power Bank', brand: 'Mi', productType: 'Accessories', hsnCode: '85076000', unit: 'nos', purchaseRate: 1250, salesRate: 1699, mrp: 2199, gstPercent: 18, openingQty: 22, minStockLevel: 5, warrantyMonths: 6 },
    { productCode: 'ELC-006', name: '15.6" Core i5 Laptop 16GB/512GB', brand: 'HP', productType: 'Computers', hsnCode: '84713010', unit: 'nos', purchaseRate: 46000, salesRate: 52500, mrp: 58990, gstPercent: 18, openingQty: 5, minStockLevel: 2, warrantyMonths: 12 },
    { productCode: 'ELC-007', name: '1.5 Ton 5-Star Inverter Split AC', brand: 'Voltas', productType: 'Appliances', hsnCode: '84151010', unit: 'nos', purchaseRate: 31000, salesRate: 36990, mrp: 42990, gstPercent: 28, openingQty: 4, minStockLevel: 1, warrantyMonths: 12 },
    { productCode: 'ELC-008', name: '190L Direct Cool Refrigerator', brand: 'Whirlpool', productType: 'Appliances', hsnCode: '84182100', unit: 'nos', purchaseRate: 13500, salesRate: 16200, mrp: 18500, gstPercent: 18, openingQty: 8, minStockLevel: 2, warrantyMonths: 12 },
    { productCode: 'ELC-009', name: 'AMOLED BT Calling Smartwatch', brand: 'Noise', productType: 'Wearables', hsnCode: '85176290', unit: 'nos', purchaseRate: 1850, salesRate: 2499, mrp: 3999, gstPercent: 18, openingQty: 18, minStockLevel: 4, warrantyMonths: 12 },
    { productCode: 'ELC-010', name: 'Dual Band Wi-Fi 6 Router', brand: 'TP-Link', productType: 'Networking', hsnCode: '85176290', unit: 'nos', purchaseRate: 2100, salesRate: 2799, mrp: 3499, gstPercent: 18, openingQty: 15, minStockLevel: 4, warrantyMonths: 24 },
  ],
  PHARMA_FMCG: [
    { productCode: 'PHM-001', name: 'Paracetamol 650mg Tablets (15s)', brand: 'Dolo', productType: 'Tablets', hsnCode: '30049099', unit: 'BOX', purchaseRate: 24, salesRate: 33, mrp: 35, gstPercent: 12, openingQty: 120, minStockLevel: 25, batchNo: 'DL2601', expiryDaysFromNow: 365 },
    { productCode: 'PHM-002', name: 'Azithromycin 500mg Tablets (5s)', brand: 'Azee', productType: 'Tablets', hsnCode: '30042034', unit: 'BOX', purchaseRate: 88, salesRate: 118, mrp: 125, gstPercent: 12, openingQty: 60, minStockLevel: 15, batchNo: 'AZ2604', expiryDaysFromNow: 420 },
    { productCode: 'PHM-003', name: 'Amoxicillin Clavulanate 625mg (10s)', brand: 'Augmentin', productType: 'Tablets', hsnCode: '30041090', unit: 'BOX', purchaseRate: 155, salesRate: 202, mrp: 220, gstPercent: 12, openingQty: 50, minStockLevel: 10, batchNo: 'AG2608', expiryDaysFromNow: 300 },
    { productCode: 'PHM-004', name: 'Pantoprazole 40mg Capsules (15s)', brand: 'Pan-40', productType: 'Capsules', hsnCode: '30049039', unit: 'BOX', purchaseRate: 110, salesRate: 152, mrp: 165, gstPercent: 12, openingQty: 85, minStockLevel: 20, batchNo: 'PN2602', expiryDaysFromNow: 500 },
    { productCode: 'PHM-005', name: 'Cetirizine 10mg Tablets (10s)', brand: 'Cetzine', productType: 'Tablets', hsnCode: '30049099', unit: 'BOX', purchaseRate: 14, salesRate: 21, mrp: 24, gstPercent: 12, openingQty: 140, minStockLevel: 30, batchNo: 'CT2605', expiryDaysFromNow: 450 },
    { productCode: 'PHM-006', name: 'Cough Syrup Ambroxol 100ml', brand: 'Ascoril', productType: 'Syrups', hsnCode: '30049099', unit: 'PCS', purchaseRate: 82, salesRate: 112, mrp: 124, gstPercent: 12, openingQty: 45, minStockLevel: 10, batchNo: 'AS2603', expiryDaysFromNow: 280 },
    { productCode: 'PHM-007', name: 'ORS Hydration Powder 21g Sachet', brand: 'Electral', productType: 'Supplements', hsnCode: '30049099', unit: 'PCS', purchaseRate: 15, salesRate: 21, mrp: 23, gstPercent: 12, openingQty: 200, minStockLevel: 40, batchNo: 'EL2607', expiryDaysFromNow: 365 },
    { productCode: 'PHM-008', name: 'Vitamin D3 60000 IU Softgels (4s)', brand: 'Uprise D3', productType: 'Supplements', hsnCode: '21069099', unit: 'BOX', purchaseRate: 92, salesRate: 126, mrp: 140, gstPercent: 18, openingQty: 70, minStockLevel: 15, batchNo: 'UP2601', expiryDaysFromNow: 400 },
    { productCode: 'PHM-009', name: 'Antiseptic Liquid 500ml', brand: 'Dettol', productType: 'OTC & Hygiene', hsnCode: '30049099', unit: 'PCS', purchaseRate: 145, salesRate: 188, mrp: 205, gstPercent: 12, openingQty: 40, minStockLevel: 10, batchNo: 'DT2609', expiryDaysFromNow: 540 },
    { productCode: 'PHM-010', name: 'Digital Clinical Thermometer', brand: 'Dr Morepen', productType: 'Devices', hsnCode: '90251110', unit: 'PCS', purchaseRate: 135, salesRate: 195, mrp: 230, gstPercent: 18, openingQty: 25, minStockLevel: 5, batchNo: 'DM2602', expiryDaysFromNow: 730 },
  ],
  RETAIL_POS: [
    { productCode: 'RTL-001', name: 'Premium Basmati Rice 5kg', brand: 'India Gate', productType: 'Staples', hsnCode: '10063020', unit: 'PCS', purchaseRate: 460, salesRate: 565, mrp: 620, gstPercent: 5, openingQty: 40, minStockLevel: 8 },
    { productCode: 'RTL-002', name: 'Refined Sunflower Oil 1L Pouch', brand: 'Fortune', productType: 'Oils', hsnCode: '15121910', unit: 'PCS', purchaseRate: 118, salesRate: 138, mrp: 155, gstPercent: 5, openingQty: 90, minStockLevel: 20 },
    { productCode: 'RTL-003', name: 'Chakki Fresh Atta 10kg Bag', brand: 'Aashirvaad', productType: 'Staples', hsnCode: '11010000', unit: 'PCS', purchaseRate: 355, salesRate: 415, mrp: 460, gstPercent: 5, openingQty: 35, minStockLevel: 8 },
    { productCode: 'RTL-004', name: 'Assam CTC Tea Gold 500g', brand: 'Tata Tea', productType: 'Beverages', hsnCode: '09024020', unit: 'PCS', purchaseRate: 210, salesRate: 255, mrp: 280, gstPercent: 5, openingQty: 55, minStockLevel: 12 },
    { productCode: 'RTL-005', name: 'Butter Rich Biscuits Family Pack', brand: 'Britannia', productType: 'Snacks', hsnCode: '19053100', unit: 'PCS', purchaseRate: 38, salesRate: 48, mrp: 55, gstPercent: 18, openingQty: 100, minStockLevel: 20 },
    { productCode: 'RTL-006', name: 'Masala Instant Noodles (12 Pack)', brand: 'Maggi', productType: 'Snacks', hsnCode: '19023010', unit: 'BOX', purchaseRate: 132, salesRate: 158, mrp: 168, gstPercent: 12, openingQty: 50, minStockLevel: 10 },
    { productCode: 'RTL-007', name: 'Cream Beauty Bath Soap (Pack of 4)', brand: 'Dove', productType: 'Personal Care', hsnCode: '34011190', unit: 'BOX', purchaseRate: 195, salesRate: 245, mrp: 275, gstPercent: 18, openingQty: 45, minStockLevel: 10 },
    { productCode: 'RTL-008', name: 'Laundry Detergent Powder 2kg', brand: 'Surf Excel', productType: 'Home Care', hsnCode: '34025090', unit: 'PCS', purchaseRate: 230, salesRate: 279, mrp: 310, gstPercent: 18, openingQty: 40, minStockLevel: 8 },
    { productCode: 'RTL-009', name: 'Unpolished Toor Dal 1kg', brand: 'Tata Sampann', productType: 'Staples', hsnCode: '07136000', unit: 'PCS', purchaseRate: 148, salesRate: 178, mrp: 199, gstPercent: 5, openingQty: 65, minStockLevel: 15 },
    { productCode: 'RTL-010', name: 'Strong Teeth Toothpaste 200g', brand: 'Colgate', productType: 'Personal Care', hsnCode: '33061020', unit: 'PCS', purchaseRate: 88, salesRate: 112, mrp: 125, gstPercent: 18, openingQty: 80, minStockLevel: 15 },
  ],
  PLYWOOD_TIMBER: [
    { productCode: 'PLY-001', name: '19mm BWP Marine Plywood (8x4)', brand: 'Plywood', productType: 'Plywood', hsnCode: '44123190', unit: 'Sq.Mtr.', purchaseRate: 920, salesRate: 1150, gstPercent: 18, openingQty: 45, minStockLevel: 10, sizeA: 2.44, sizeB: 1.22 },
    { productCode: 'PLY-002', name: '18mm Commercial MR Plywood (8x4)', brand: 'Plywood', productType: 'Plywood', hsnCode: '44123190', unit: 'Sq.Mtr.', purchaseRate: 780, salesRate: 960, gstPercent: 18, openingQty: 55, minStockLevel: 12, sizeA: 2.44, sizeB: 1.22 },
    { productCode: 'PLY-003', name: '12mm Commercial MR Plywood (8x4)', brand: 'Plywood', productType: 'Plywood', hsnCode: '44123190', unit: 'Sq.Mtr.', purchaseRate: 610, salesRate: 760, gstPercent: 18, openingQty: 60, minStockLevel: 12, sizeA: 2.44, sizeB: 1.22 },
    { productCode: 'PLY-004', name: '6mm Backing Plywood (8x4)', brand: 'Plywood', productType: 'Plywood', hsnCode: '44123190', unit: 'Sq.Mtr.', purchaseRate: 390, salesRate: 490, gstPercent: 18, openingQty: 50, minStockLevel: 10, sizeA: 2.44, sizeB: 1.22 },
    { productCode: 'LAM-001', name: '1mm Decorative Laminate Sheet (8x4)', brand: 'Laminate', productType: 'Laminate', hsnCode: '48239019', unit: 'PCS', purchaseRate: 980, salesRate: 1280, gstPercent: 18, openingQty: 80, minStockLevel: 15, sizeA: 2.44, sizeB: 1.22 },
    { productCode: 'LAM-002', name: '0.8mm Textured Liner Laminate (8x4)', brand: 'Laminate', productType: 'Laminate', hsnCode: '48239019', unit: 'PCS', purchaseRate: 680, salesRate: 890, gstPercent: 18, openingQty: 65, minStockLevel: 12, sizeA: 2.44, sizeB: 1.22 },
    { productCode: 'FEV-001', name: 'Fevicol SH Wood Adhesive 5kg Bucket', brand: 'Fevicol', productType: 'Fevicol', hsnCode: '35069999', unit: 'BOX', purchaseRate: 1050, salesRate: 1320, gstPercent: 18, openingQty: 25, minStockLevel: 5 },
    { productCode: 'FEV-002', name: 'Fevicol SR 998 Contact Adhesive 1L', brand: 'Fevicol', productType: 'Fevicol', hsnCode: '35069999', unit: 'PCS', purchaseRate: 310, salesRate: 410, gstPercent: 18, openingQty: 40, minStockLevel: 8 },
    { productCode: 'HRD-001', name: 'Soft Close Hydraulic Hinges (Pair)', brand: 'Hardware', productType: 'Hardware', hsnCode: '83021010', unit: 'nos', purchaseRate: 185, salesRate: 260, gstPercent: 18, openingQty: 90, minStockLevel: 15 },
    { productCode: 'HRD-002', name: '18" Heavy Drawer Channel Pair', brand: 'Hardware', productType: 'Hardware', hsnCode: '83024200', unit: 'nos', purchaseRate: 360, salesRate: 490, gstPercent: 18, openingQty: 65, minStockLevel: 12 },
    { productCode: 'LIP-001', name: 'Wooden Lipping Patti 1.5" x 0.5" (8 ft)', brand: 'Lipping', productType: 'Lipping', hsnCode: '44091090', unit: 'nos', purchaseRate: 95, salesRate: 140, gstPercent: 18, openingQty: 150, minStockLevel: 25 },
    { productCode: 'LIP-002', name: 'PVC Edge Banding Lipping 22mm x 2mm', brand: 'Lipping', productType: 'Lipping', hsnCode: '39209999', unit: 'nos', purchaseRate: 180, salesRate: 250, gstPercent: 18, openingQty: 120, minStockLevel: 20 },
  ],
  SERVICES: [
    { productCode: 'SRV-001', name: 'Monthly GST Return Filing (GSTR-1 & 3B)', brand: 'Tax Advisory', productType: 'Compliance', hsnCode: '998232', unit: 'HRS', purchaseRate: 0, salesRate: 1500, gstPercent: 18, openingQty: 0, isService: true },
    { productCode: 'SRV-002', name: 'Website Design & Development Package', brand: 'Digital Studio', productType: 'Web & App', hsnCode: '998314', unit: 'nos', purchaseRate: 0, salesRate: 18000, gstPercent: 18, openingQty: 0, isService: true },
    { productCode: 'SRV-003', name: 'Annual Maintenance Contract (AMC)', brand: 'Support Desk', productType: 'Support', hsnCode: '998713', unit: 'nos', purchaseRate: 0, salesRate: 12000, gstPercent: 18, openingQty: 0, isService: true },
    { productCode: 'SRV-004', name: 'Cloud Server & Hosting Management', brand: 'CloudOps', productType: 'Cloud', hsnCode: '998315', unit: 'nos', purchaseRate: 0, salesRate: 3500, gstPercent: 18, openingQty: 0, isService: true },
    { productCode: 'SRV-005', name: 'Bookkeeping & Accounting Retainer', brand: 'FinServe', productType: 'Accounting', hsnCode: '998222', unit: 'HRS', purchaseRate: 0, salesRate: 4500, gstPercent: 18, openingQty: 0, isService: true },
    { productCode: 'SRV-006', name: 'SEO & Digital Marketing Campaign', brand: 'Growth Lab', productType: 'Marketing', hsnCode: '998361', unit: 'nos', purchaseRate: 0, salesRate: 8500, gstPercent: 18, openingQty: 0, isService: true },
    { productCode: 'SRV-007', name: 'IT Security & Network Audit', brand: 'CyberShield', productType: 'Security', hsnCode: '998313', unit: 'HRS', purchaseRate: 0, salesRate: 6000, gstPercent: 18, openingQty: 0, isService: true },
    { productCode: 'SRV-008', name: 'UI/UX Product Design Consultation', brand: 'Design Studio', productType: 'Design', hsnCode: '998391', unit: 'HRS', purchaseRate: 0, salesRate: 2000, gstPercent: 18, openingQty: 0, isService: true },
    { productCode: 'SRV-009', name: 'Mobile App Support & Maintenance', brand: 'AppCare', productType: 'Web & App', hsnCode: '998314', unit: 'HRS', purchaseRate: 0, salesRate: 1200, gstPercent: 18, openingQty: 0, isService: true },
    { productCode: 'SRV-010', name: 'Team Training & Software Onboarding', brand: 'EduTech', productType: 'Training', hsnCode: '999293', unit: 'nos', purchaseRate: 0, salesRate: 5000, gstPercent: 18, openingQty: 0, isService: true },
  ],
};

export async function seedStarterCatalogForCompany(
  companyId: Types.ObjectId | string,
  businessType: BusinessType,
): Promise<void> {
  const existingCount = await Product.countDocuments({ companyId });
  if (existingCount > 0) return;

  const specs = STARTER_CATALOGS[businessType] || STARTER_CATALOGS.RETAIL_POS;
  const uniqueBrands = Array.from(new Set(specs.map((s) => s.brand).filter(Boolean)));
  const uniqueTypes = Array.from(
    new Map(specs.filter((s) => s.productType).map((s) => [s.productType, s.unit])).entries(),
  );

  const productDocs = specs.map((item) => {
    const sizeA = item.sizeA || 0;
    const sizeB = item.sizeB || 0;
    const sizeUnit = sizeA > 0 && sizeB > 0 ? ('m' as const) : undefined;
    const sqMtr = item.isService ? 0 : calculateSqMtr(sizeA, sizeB, item.openingQty, sizeUnit, item.unit);
    const expiryDate = item.expiryDaysFromNow
      ? new Date(Date.now() + item.expiryDaysFromNow * 24 * 60 * 60 * 1000)
      : undefined;

    return {
      companyId,
      productCode: item.productCode,
      name: item.name,
      brand: item.brand,
      productType: item.productType,
      hsnCode: item.hsnCode,
      isService: Boolean(item.isService),
      unit: item.unit,
      purchaseRate: item.purchaseRate,
      salesRate: item.salesRate,
      mrp: item.mrp || 0,
      gstPercent: item.gstPercent,
      sizeA,
      sizeB,
      sizeUnit,
      batchNo: item.batchNo || '',
      expiryDate,
      warrantyMonths: item.warrantyMonths || 0,
      openingQty: item.isService ? 0 : item.openingQty,
      currentStock: item.isService ? 0 : item.openingQty,
      currentSqMtr: sqMtr,
      minStockLevel: item.minStockLevel || 0,
      isActive: true,
    };
  });

  await Promise.all([
    Product.insertMany(productDocs, { ordered: false }),
    Brand.insertMany(
      uniqueBrands.map((name) => ({ companyId, name, isActive: true })),
      { ordered: false },
    ).catch(() => {}),
    ProductType.insertMany(
      uniqueTypes.map(([name, defaultUnit]) => ({ companyId, name, defaultUnit, isActive: true })),
      { ordered: false },
    ).catch(() => {}),
  ]);
}
