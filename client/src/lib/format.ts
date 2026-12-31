export const SQFT_TO_SQMTR = 10.7639;
export const METERS_TO_FEET = 3.28084;
export type SizeUnit = 'ft' | 'm';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const round3 = (n: number) => Math.round((Number(n) || 0) * 1000) / 1000;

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

export function getDisplayArea(item: {
  unit?: string;
  sqFt?: number;
  sqMtr?: number;
}): number {
  if (isSqFtUnit(item.unit)) {
    const sf = Number(item.sqFt || 0);
    if (sf > 0) return sf;
    const sm = Number(item.sqMtr || 0);
    return sm > 0 ? round2(sm * SQFT_TO_SQMTR) : 0;
  }
  return Number(item.sqMtr || 0);
}

export function getRateHeaderLabel(items: Array<{ unit?: string }>): string {
  const hasSqFt = (items || []).some((it) => isSqFtUnit(it.unit));
  const hasSqMtr = (items || []).some((it) => isSqMtrUnit(it.unit));
  if (hasSqFt && !hasSqMtr) return 'Rate (Feet)';
  if (hasSqFt && hasSqMtr) return 'Rate (Ft/Mtr)';
  return 'Rate';
}

export function convertLineItemOnUnitChange<
  T extends {
    unit?: string;
    sizeA?: number | string;
    sizeB?: number | string;
    sizeUnit?: SizeUnit | string;
    rate?: number | string;
    salesRate?: number | string;
    purchaseRate?: number | string;
  },
>(row: T, nextUnit: string): T {
  const prevUnit = row.unit;
  const prevSizeUnit = resolveSizeUnit(row.sizeUnit, prevUnit);
  const a = Number(row.sizeA) || 0;
  const b = Number(row.sizeB) || 0;

  if (isSqFtUnit(nextUnit) && !isSqFtUnit(prevUnit)) {
    const shouldScale = isSqMtrUnit(prevUnit) || prevSizeUnit === 'm';
    const next: any = { ...row, unit: nextUnit, sizeUnit: 'ft' };
    if (shouldScale) {
      if (a > 0) next.sizeA = round2(a * METERS_TO_FEET);
      if (b > 0) next.sizeB = round2(b * METERS_TO_FEET);
      const r = Number(row.rate) || 0;
      if (r > 0) next.rate = round2(r / SQFT_TO_SQMTR);
      const sr = Number(row.salesRate) || 0;
      if (sr > 0) next.salesRate = round2(sr / SQFT_TO_SQMTR);
      const pr = Number(row.purchaseRate) || 0;
      if (pr > 0) next.purchaseRate = round2(pr / SQFT_TO_SQMTR);
    }
    return next;
  }

  if (isSqMtrUnit(nextUnit) && !isSqMtrUnit(prevUnit)) {
    const shouldScale = isSqFtUnit(prevUnit) || prevSizeUnit === 'ft';
    const next: any = { ...row, unit: nextUnit, sizeUnit: 'm' };
    if (shouldScale && isSqFtUnit(prevUnit)) {
      if (a > 0) next.sizeA = round2(a / METERS_TO_FEET);
      if (b > 0) next.sizeB = round2(b / METERS_TO_FEET);
      const r = Number(row.rate) || 0;
      if (r > 0) next.rate = round2(r * SQFT_TO_SQMTR);
      const sr = Number(row.salesRate) || 0;
      if (sr > 0) next.salesRate = round2(sr * SQFT_TO_SQMTR);
      const pr = Number(row.purchaseRate) || 0;
      if (pr > 0) next.purchaseRate = round2(pr * SQFT_TO_SQMTR);
    }
    return next;
  }

  return { ...row, unit: nextUnit };
}

export function convertLineItemOnSizeUnitChange<
  T extends {
    unit?: string;
    sizeA?: number | string;
    sizeB?: number | string;
    sizeUnit?: SizeUnit | string;
  },
>(row: T, nextSizeUnit: SizeUnit): T {
  const prevSizeUnit = resolveSizeUnit(row.sizeUnit, row.unit);
  if (prevSizeUnit === nextSizeUnit) return { ...row, sizeUnit: nextSizeUnit };
  const a = Number(row.sizeA) || 0;
  const b = Number(row.sizeB) || 0;
  const factor = nextSizeUnit === 'ft' ? METERS_TO_FEET : 1 / METERS_TO_FEET;
  return {
    ...row,
    sizeUnit: nextSizeUnit,
    ...(a > 0 ? { sizeA: round2(a * factor) } : {}),
    ...(b > 0 ? { sizeB: round2(b * factor) } : {}),
  };
}

export function calculateAreaMetrics(
  sizeA: number | string = 0,
  sizeB: number | string = 0,
  quantity: number | string = 0,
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

export function formatINR(amount: number | undefined | null): string {
  const val = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

export function formatDateIN(dateStr: string | Date | undefined | null): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function toInputDate(dateStr?: string | Date): string {
  const d = dateStr ? new Date(dateStr) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

export function buildUpiPaymentUri(params: {
  upiId: string;
  payeeName?: string;
  amount?: number;
  note?: string;
}): string {
  // Keep '@' literal in pa= because Indian UPI apps (GPay/PhonePe/Paytm) reject '%40'
  const pa = params.upiId.replace(/\s+/g, '').trim();
  const pn =
    (params.payeeName || 'Merchant')
      .replace(/&/g, ' and ')
      .replace(/[^a-zA-Z0-9 ._-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 50) || 'Merchant';
  const tn = (params.note || '')
    .replace(/[^a-zA-Z0-9 ._-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  const amt = Number(params.amount) || 0;
  let uri = `upi://pay?pa=${pa}&pn=${encodeURIComponent(pn)}&cu=INR`;
  if (amt > 0) uri += `&am=${amt.toFixed(2)}`;
  if (tn) uri += `&tn=${encodeURIComponent(tn)}`;
  return uri;
}

export function resizeImageFileToDataUrl(file: File, maxSide = 240): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      if (typeof reader.result === 'string') img.src = reader.result;
      else reject(new Error('Unexpected file data'));
    };
    reader.readAsDataURL(file);
  });
}
