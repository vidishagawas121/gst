/**
 * Decimal-safe monetary and plywood measurement calculator using integer paise (1 INR = 100 paise)
 * to eliminate IEEE-754 floating-point drift.
 */

export const toPaise = (rupees: number): number => Math.round((Number(rupees) || 0) * 100);
export const fromPaise = (paise: number): number => Math.round(paise) / 100;
export const round2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;
export const round3 = (n: number): number => Math.round((Number(n) || 0) * 1000) / 1000;

export type SizeUnit = 'ft' | 'm';

export interface LineItemInput {
  productId?: string;
  productCode?: string;
  barcode?: string;
  productName: string;
  hsnCode?: string;
  isService?: boolean;
  unit?: string;
  mrp?: number;
  batchNo?: string;
  expiryDate?: string | Date;
  serialNumbers?: string[];
  warrantyMonths?: number;
  sizeA?: number;
  sizeB?: number;
  sizeC?: number;
  sizeUnit?: SizeUnit;
  quantity: number;
  freeQuantity?: number;
  useSqMtr?: boolean;
  rate: number;
  discountPercent?: number;
  discountAmount?: number;
  additionalDiscountPercent?: number;
  additionalDiscountAmount?: number;
  gstPercent: number;
  purchaseRate?: number;
  warehouseId?: string;
}

export interface ComputedLineItem extends LineItemInput {
  sqFt: number;
  sqMtr: number;
  billableQty: number;
  grossAmount: number;
  discountAmount: number;
  additionalDiscountAmount: number;
  taxableValue: number;
  cgstPercent: number;
  sgstPercent: number;
  igstPercent: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  taxAmount: number;
  totalAmount: number;
  lineProfit: number;
}

export interface InvoiceCalculationInput {
  items: LineItemInput[];
  companyStateCode: string;
  placeOfSupplyStateCode?: string;
  headerDiscountPercent?: number;
  headerDiscountAmount?: number;
  cartage?: number;
  advance?: number;
  autoRoundOff?: boolean;
}

export interface TaxSlabSummary {
  gstPercent: number;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  taxAmount: number;
}

export interface InvoiceCalculationResult {
  supplyType: 'INTRA_STATE' | 'INTER_STATE';
  items: ComputedLineItem[];
  grossTotal: number;
  itemDiscountTotal: number;
  headerDiscountAmount: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  cartage: number;
  roundOff: number;
  grandTotal: number;
  advance: number;
  balancePayable: number;
  estimatedProfit: number;
  slabBreakdown: TaxSlabSummary[];
}

export const SQFT_TO_SQMTR = 10.7639;

export function isSqFtUnit(unit?: string): boolean {
  if (!unit) return false;
  const u = unit.toLowerCase().replace(/[^a-z]/g, '');
  return u === 'sqft' || u === 'sft' || u === 'sqfeet';
}

export function isSqMtrUnit(unit?: string): boolean {
  if (!unit) return false;
  const u = unit.toLowerCase().replace(/[^a-z]/g, '');
  return u === 'sqmtr' || u === 'sqm' || u === 'sqmt';
}

export function isAreaBillingUnit(unit?: string): boolean {
  return isSqMtrUnit(unit) || isSqFtUnit(unit);
}

export function resolveSizeUnit(sizeUnit?: string, unit?: string): SizeUnit {
  if (sizeUnit === 'ft' || sizeUnit === 'm') return sizeUnit;
  return isSqFtUnit(unit) ? 'ft' : 'm';
}

export function calculateAreaMetrics(
  sizeA = 0,
  sizeB = 0,
  quantity = 0,
  sizeUnit?: string,
  unit?: string,
): { sqFt: number; sqMtr: number; sizeUnit: SizeUnit } {
  const a = Number(sizeA) || 0;
  const b = Number(sizeB) || 0;
  const qty = Number(quantity) || 0;
  const resolved = resolveSizeUnit(sizeUnit, unit);

  if (a > 0 && b > 0 && qty > 0) {
    if (resolved === 'ft') {
      const sqFt = round3(a * b * qty);
      const sqMtr = round3(sqFt / SQFT_TO_SQMTR);
      return { sqFt, sqMtr, sizeUnit: resolved };
    }
    const sqMtr = round3(a * b * qty);
    const sqFt = round3(sqMtr * SQFT_TO_SQMTR);
    return { sqFt, sqMtr, sizeUnit: resolved };
  }

  if (qty > 0 && isSqFtUnit(unit)) {
    const sqFt = round3(qty);
    const sqMtr = round3(sqFt / SQFT_TO_SQMTR);
    return { sqFt, sqMtr, sizeUnit: 'ft' };
  }

  return { sqFt: 0, sqMtr: 0, sizeUnit: resolved };
}

export function calculateSqMtr(
  sizeA = 0,
  sizeB = 0,
  quantity = 0,
  sizeUnit?: string,
  unit?: string,
): number {
  return calculateAreaMetrics(sizeA, sizeB, quantity, sizeUnit, unit).sqMtr;
}

export function calculateInvoiceTotals(input: InvoiceCalculationInput): InvoiceCalculationResult {
  // Always split GST equally into CGST + SGST (e.g. 9% CGST + 9% SGST = 18% Total GST)
  const supplyType: 'INTRA_STATE' | 'INTER_STATE' = 'INTRA_STATE';

  let grossTotalPaise = 0;
  let itemDiscountTotalPaise = 0;
  let taxableTotalPaise = 0;
  let cgstTotalPaise = 0;
  let sgstTotalPaise = 0;
  let igstTotalPaise = 0;
  let totalCostPaise = 0;

  const slabMap = new Map<
    number,
    { taxablePaise: number; cgstPaise: number; sgstPaise: number; igstPaise: number }
  >();

  const computedItems: ComputedLineItem[] = input.items.map((item) => {
    const qty = Number(item.quantity) || 0;
    const sizeA = Number(item.sizeA) || 0;
    const sizeB = Number(item.sizeB) || 0;
    const area = calculateAreaMetrics(sizeA, sizeB, qty, item.sizeUnit, item.unit);
    const sqMtr = area.sqMtr;
    const sqFt = area.sqFt;
    const useSqFt = isSqFtUnit(item.unit) && sqFt > 0;
    const useSqMtr = !useSqFt && isSqMtrUnit(item.unit) && sqMtr > 0;
    const useSq = useSqFt || useSqMtr;
    const billableQty = useSqFt ? sqFt : useSqMtr ? sqMtr : qty;

    const grossPaise = Math.round(billableQty * toPaise(item.rate));
    const dis1Paise =
      item.discountAmount && item.discountAmount > 0
        ? toPaise(item.discountAmount)
        : Math.round((grossPaise * (Number(item.discountPercent) || 0)) / 100);
    const afterDis1Paise = Math.max(0, grossPaise - dis1Paise);

    const dis2Paise =
      item.additionalDiscountAmount && item.additionalDiscountAmount > 0
        ? toPaise(item.additionalDiscountAmount)
        : Math.round((afterDis1Paise * (Number(item.additionalDiscountPercent) || 0)) / 100);

    const taxablePaise = Math.max(0, afterDis1Paise - dis2Paise);
    const gstPct = Number(item.gstPercent) || 0;

    const cgstPct = round2(gstPct / 2);
    const sgstPct = round2(gstPct / 2);
    const igstPct = 0;
    const totalLineTaxPaise = Math.round((taxablePaise * gstPct) / 100);
    const cgstPaise = Math.floor(totalLineTaxPaise / 2);
    const sgstPaise = totalLineTaxPaise - cgstPaise;
    const igstPaise = 0;

    const taxPaise = cgstPaise + sgstPaise + igstPaise;
    const totalPaise = taxablePaise + taxPaise;
    const costPaise = Math.round(billableQty * toPaise(item.purchaseRate || 0));
    const profitPaise = item.purchaseRate ? taxablePaise - costPaise : 0;

    grossTotalPaise += grossPaise;
    itemDiscountTotalPaise += dis1Paise + dis2Paise;
    taxableTotalPaise += taxablePaise;
    cgstTotalPaise += cgstPaise;
    sgstTotalPaise += sgstPaise;
    igstTotalPaise += igstPaise;
    totalCostPaise += costPaise;

    const existingSlab = slabMap.get(gstPct) || {
      taxablePaise: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
    };
    existingSlab.taxablePaise += taxablePaise;
    existingSlab.cgstPaise += cgstPaise;
    existingSlab.sgstPaise += sgstPaise;
    existingSlab.igstPaise += igstPaise;
    slabMap.set(gstPct, existingSlab);

    return {
      ...item,
      sizeUnit: area.sizeUnit,
      sqFt: area.sqFt,
      sqMtr,
      useSqMtr: useSq,
      billableQty: round3(billableQty),
      grossAmount: fromPaise(grossPaise),
      discountAmount: fromPaise(dis1Paise),
      additionalDiscountAmount: fromPaise(dis2Paise),
      taxableValue: fromPaise(taxablePaise),
      cgstPercent: cgstPct,
      sgstPercent: sgstPct,
      igstPercent: igstPct,
      cgstAmount: fromPaise(cgstPaise),
      sgstAmount: fromPaise(sgstPaise),
      igstAmount: fromPaise(igstPaise),
      taxAmount: fromPaise(taxPaise),
      totalAmount: fromPaise(totalPaise),
      lineProfit: fromPaise(profitPaise),
    };
  });

  const headerDiscountPaise =
    input.headerDiscountAmount && input.headerDiscountAmount > 0
      ? toPaise(input.headerDiscountAmount)
      : Math.round((taxableTotalPaise * (Number(input.headerDiscountPercent) || 0)) / 100);

  const cartagePaise = toPaise(input.cartage || 0);
  const taxTotalPaise = cgstTotalPaise + sgstTotalPaise + igstTotalPaise;
  const preRoundPaise = Math.max(0, taxableTotalPaise - headerDiscountPaise + taxTotalPaise + cartagePaise);

  const shouldRound = input.autoRoundOff === true;
  const roundedPaise = shouldRound ? Math.round(preRoundPaise / 100) * 100 : preRoundPaise;
  const roundOffPaise = roundedPaise - preRoundPaise;
  const advancePaise = toPaise(input.advance || 0);
  const balancePaise = Math.max(0, roundedPaise - advancePaise);
  const estimatedProfitPaise = totalCostPaise > 0 ? taxableTotalPaise - headerDiscountPaise - totalCostPaise : 0;

  const slabBreakdown: TaxSlabSummary[] = Array.from(slabMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([gstPercent, s]) => ({
      gstPercent,
      taxableValue: fromPaise(s.taxablePaise),
      cgstAmount: fromPaise(s.cgstPaise),
      sgstAmount: fromPaise(s.sgstPaise),
      igstAmount: fromPaise(s.igstPaise),
      taxAmount: fromPaise(s.cgstPaise + s.sgstPaise + s.igstPaise),
    }));

  return {
    supplyType,
    items: computedItems,
    grossTotal: fromPaise(grossTotalPaise),
    itemDiscountTotal: fromPaise(itemDiscountTotalPaise),
    headerDiscountAmount: fromPaise(headerDiscountPaise),
    taxableTotal: fromPaise(taxableTotalPaise),
    cgstTotal: fromPaise(cgstTotalPaise),
    sgstTotal: fromPaise(sgstTotalPaise),
    igstTotal: fromPaise(igstTotalPaise),
    taxTotal: fromPaise(taxTotalPaise),
    cartage: fromPaise(cartagePaise),
    roundOff: fromPaise(roundOffPaise),
    grandTotal: fromPaise(roundedPaise),
    advance: fromPaise(advancePaise),
    balancePayable: fromPaise(balancePaise),
    estimatedProfit: fromPaise(estimatedProfitPaise),
    slabBreakdown,
  };
}
