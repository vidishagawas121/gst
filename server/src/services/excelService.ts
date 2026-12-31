import ExcelJS from 'exceljs';
import { round2 } from '../utils/gstCalculator.js';

export interface ExcelColumn {
  header: string;
  key: string;
  width?: number;
}

export async function generateExcelBuffer(
  sheetName: string,
  columns: ExcelColumn[],
  rows: Record<string, unknown>[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Prj_shop GST ERP';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetName.slice(0, 31));
  sheet.columns = columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width || 18,
  }));

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F2942' },
  };

  for (const r of rows) {
    sheet.addRow(r);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function generateCsvString(columns: ExcelColumn[], rows: Record<string, unknown>[]): string {
  const escape = (val: unknown) => {
    const s = val === null || val === undefined ? '' : String(val);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const headerLine = columns.map((c) => escape(c.header)).join(',');
  const dataLines = rows.map((r) => columns.map((c) => escape(r[c.key])).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}

export interface SaleRegisterExcelItem {
  invoiceNumber: string;
  invoiceDate: Date | string;
  billType?: string;
  customerName: string;
  customerGstin?: string;
  slabBreakdown?: Array<{
    gstPercent: number;
    taxableValue: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    taxAmount: number;
  }>;
  items?: Array<{
    gstPercent?: number;
    taxableValue?: number;
    cgstAmount?: number;
    sgstAmount?: number;
    igstAmount?: number;
  }>;
  taxableTotal: number;
  cgstTotal?: number;
  sgstTotal?: number;
  igstTotal?: number;
  grandTotal: number;
}

const fmtDDMMYYYY = (d: Date | string): string => {
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d || '');
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
};

const colLetter = (idx1: number): string => {
  let n = idx1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
};

export async function generateSaleRegisterExcelBuffer(
  invoices: SaleRegisterExcelItem[],
  meta?: { companyName?: string; periodLabel?: string; partyLabel?: string },
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = meta?.companyName || 'EasyInvoice ERP';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Sale Register', {
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  // Extract per-invoice slab amounts { taxable, tax } grouped by rate
  const getSlabMap = (inv: SaleRegisterExcelItem) => {
    const map = new Map<number, { amt: number; tax: number }>();
    if (inv.billType === 'NON_GST') return map;
    if (inv.slabBreakdown && inv.slabBreakdown.length > 0) {
      for (const s of inv.slabBreakdown) {
        const rate = Math.round((Number(s.gstPercent) || 0) * 100) / 100;
        if (rate <= 0) continue;
        const tax =
          Number(s.taxAmount) ||
          (Number(s.cgstAmount) || 0) + (Number(s.sgstAmount) || 0) + (Number(s.igstAmount) || 0);
        const cur = map.get(rate) || { amt: 0, tax: 0 };
        map.set(rate, {
          amt: round2(cur.amt + (Number(s.taxableValue) || 0)),
          tax: round2(cur.tax + tax),
        });
      }
    } else if (Array.isArray(inv.items)) {
      for (const it of inv.items) {
        const rate = Math.round((Number(it.gstPercent) || 0) * 100) / 100;
        if (rate <= 0) continue;
        const tax =
          (Number(it.cgstAmount) || 0) + (Number(it.sgstAmount) || 0) + (Number(it.igstAmount) || 0);
        const cur = map.get(rate) || { amt: 0, tax: 0 };
        map.set(rate, {
          amt: round2(cur.amt + (Number(it.taxableValue) || 0)),
          tax: round2(cur.tax + tax),
        });
      }
    }
    return map;
  };

  const invSlabMaps = invoices.map((inv) => getSlabMap(inv));
  const has28Slab = invSlabMaps.some((m) => (m.get(28)?.amt || 0) > 0 || (m.get(28)?.tax || 0) > 0);
  const slabRates = has28Slab ? [18, 12, 5, 28] : [18, 12, 5];

  const headers = [
    'Date',
    'Bill No.',
    'PARTY NAME',
    'GST No.',
    ...slabRates.flatMap((r) => [`Amt@${r}`, `GST@${r}`]),
    'Tot Amt',
    'Total GST',
  ];

  const colWidths = [
    13, // Date
    14, // Bill No.
    28, // PARTY NAME
    19, // GST No.
    ...slabRates.flatMap(() => [13, 12]),
    14, // Tot Amt
    14, // Total GST
  ];
  colWidths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });

  const totalCols = headers.length;
  const lastColLetter = colLetter(totalCols);

  // Row 1: Title "Sale Register"
  sheet.mergeCells(`A1:${lastColLetter}1`);
  const titleCell = sheet.getCell('A1');
  titleCell.value = 'Sale Register';
  titleCell.font = { size: 15, bold: true, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(1).height = 24;

  // Row 2: Subtitle (Company / Party / Period)
  const subParts = [
    meta?.companyName,
    meta?.partyLabel && meta.partyLabel !== 'All Selected Customers' ? meta.partyLabel : undefined,
    meta?.periodLabel,
  ].filter(Boolean);
  sheet.mergeCells(`A2:${lastColLetter}2`);
  const subCell = sheet.getCell('A2');
  subCell.value = subParts.join('  |  ') || `${invoices.length} Invoices`;
  subCell.font = { size: 9.5, color: { argb: 'FF475569' } };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(2).height = 17;

  // Row 3: Column Headers matching reference Sale Register format
  const hdrRow = sheet.getRow(3);
  hdrRow.height = 21;
  headers.forEach((h, i) => {
    const cell = hdrRow.getCell(i + 1);
    cell.value = h;
    cell.font = { size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF8FAFC' },
    };
    cell.alignment = {
      horizontal: i >= 4 ? 'right' : i === 1 ? 'center' : 'left',
      vertical: 'middle',
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'thin', color: { argb: 'FF334155' } },
    };
  });

  // Sort grouped by Party Name, then Date ascending, then Bill No.
  const sorted = invoices
    .map((inv, idx) => ({ inv, slabMap: invSlabMaps[idx] }))
    .sort((a, b) => {
      const nCmp = (a.inv.customerName || '')
        .trim()
        .toLowerCase()
        .localeCompare((b.inv.customerName || '').trim().toLowerCase());
      if (nCmp !== 0) return nCmp;
      const dDiff = new Date(a.inv.invoiceDate).getTime() - new Date(b.inv.invoiceDate).getTime();
      if (dDiff !== 0) return dDiff;
      return (a.inv.invoiceNumber || '').localeCompare(b.inv.invoiceNumber || '');
    });

  const firstDataRow = 4;
  const colSums = new Array<number>(totalCols).fill(0);

  sorted.forEach(({ inv, slabMap }, rowIdx) => {
    const rowNum = firstDataRow + rowIdx;
    const row = sheet.getRow(rowNum);
    row.height = 18;

    const totalGst = round2(
      (Number(inv.cgstTotal) || 0) + (Number(inv.sgstTotal) || 0) + (Number(inv.igstTotal) || 0),
    );
    const slabValues = slabRates.flatMap((r) => {
      const entry = slabMap.get(r);
      const amt = entry ? round2(entry.amt) : 0;
      const tax = entry ? round2(entry.tax) : 0;
      return [amt > 0 ? amt : null, tax > 0 ? tax : null];
    });

    const rowValues: Array<string | number | null> = [
      fmtDDMMYYYY(inv.invoiceDate),
      inv.invoiceNumber || '',
      inv.customerName || '',
      inv.customerGstin || '',
      ...slabValues,
      round2(inv.grandTotal || 0),
      totalGst,
    ];

    rowValues.forEach((val, colIdx) => {
      const cell = row.getCell(colIdx + 1);
      cell.value = val;
      cell.font = { size: 9.5, color: { argb: 'FF0F172A' } };
      if (colIdx >= 4) {
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
        if (typeof val === 'number') {
          cell.numFmt = '0.00';
          colSums[colIdx] = round2(colSums[colIdx] + val);
        }
      } else {
        cell.alignment = {
          horizontal: colIdx === 1 ? 'center' : 'left',
          vertical: 'middle',
        };
      }
    });
  });

  // Bottom Totals Row
  const lastDataRow = firstDataRow + Math.max(0, sorted.length - 1);
  const totalRowNum = sorted.length > 0 ? lastDataRow + 1 : firstDataRow + 1;
  const totRow = sheet.getRow(totalRowNum);
  totRow.height = 22;

  for (let colIdx = 0; colIdx < totalCols; colIdx++) {
    const cell = totRow.getCell(colIdx + 1);
    cell.font = { size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'double', color: { argb: 'FF334155' } },
    };
    if (colIdx === 2) {
      cell.value = `TOTAL (${sorted.length})`;
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    } else if (colIdx >= 4 && sorted.length > 0) {
      const letter = colLetter(colIdx + 1);
      cell.value = {
        formula: `SUM(${letter}${firstDataRow}:${letter}${lastDataRow})`,
        result: round2(colSums[colIdx]),
      };
      cell.numFmt = '0.00';
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
