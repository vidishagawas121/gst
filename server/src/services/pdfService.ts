import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { ICompany } from '../models/Company.js';
import { IDocumentLineItem } from '../models/DocumentLineItem.js';
import { numberToWordsINR } from '../utils/numberToWords.js';
import { SQFT_TO_SQMTR, isAreaBillingUnit, isSqFtUnit } from '../utils/gstCalculator.js';

export type BillTemplateStyle =
  | 'CLASSIC'
  | 'MODERN'
  | 'MINIMAL'
  | 'BOLD'
  | 'COMPACT'
  | 'ELEGANT'
  | 'FREIGHT_GRID'
  | 'DUAL_RIBBON'
  | 'TRADITIONAL_SLIP'
  | 'ANGULAR_PRO';
export type BillThemeColor =
  | 'NAVY'
  | 'TEAL'
  | 'INDIGO'
  | 'BURGUNDY'
  | 'AMBER'
  | 'CHARCOAL'
  | 'LEAF_GREEN'
  | 'SAFFRON_DUAL';

const PDF_COLOR_THEMES: Record<
  BillThemeColor,
  { primary: string; dark: string; accent: string; tint: string; soft: string; border: string }
> = {
  NAVY: { primary: '#0f2942', dark: '#091c2f', accent: '#0284c7', tint: '#dbeafe', soft: '#f8fafc', border: '#bfdbfe' },
  TEAL: { primary: '#0d6e66', dark: '#09544e', accent: '#14b8a6', tint: '#ccfbf1', soft: '#f0fdfa', border: '#99f6e4' },
  INDIGO: { primary: '#4338ca', dark: '#312e81', accent: '#6366f1', tint: '#e0e7ff', soft: '#eef2ff', border: '#c7d2fe' },
  BURGUNDY: { primary: '#b91c1c', dark: '#881337', accent: '#1e293b', tint: '#ffe4e6', soft: '#fff1f2', border: '#fecdd3' },
  AMBER: { primary: '#b45309', dark: '#92400e', accent: '#0f2942', tint: '#fef3c7', soft: '#fffbeb', border: '#fde68a' },
  CHARCOAL: { primary: '#1e293b', dark: '#0f172a', accent: '#475569', tint: '#e2e8f0', soft: '#f8fafc', border: '#cbd5e1' },
  LEAF_GREEN: { primary: '#4d7c0f', dark: '#365314', accent: '#1e293b', tint: '#ecfccb', soft: '#f7fee7', border: '#bef264' },
  SAFFRON_DUAL: { primary: '#0c3b52', dark: '#082736', accent: '#f59e0b', tint: '#ffedd5', soft: '#fff7ed', border: '#fed7aa' },
};

export interface PdfPrintOptions {
  showGst?: boolean;
  showHsn?: boolean;
  showBank?: boolean;
  showConsignee?: boolean;
  showSize?: boolean;
  showCompany?: boolean;
  showQr?: boolean;
  templateStyle?: BillTemplateStyle;
  themeColor?: BillThemeColor;
  customCompanyName?: string;
  customCompanyAddress?: string;
  customLogo?: string;
}

export interface PrintableDocument {
  title: string;
  docNumber: string;
  docDate: Date;
  billType?: 'GST' | 'NON_GST';
  partyLabel: string;
  partyName: string;
  partyGstin?: string;
  partyAddress?: string;
  partyState?: string;
  partyStateCode?: string;
  paymentMode?: string;
  paymentReference?: string;
  paymentSplits?: Array<{
    mode: string;
    amount: number;
    referenceNo?: string;
  }>;
  vehicleNo?: string;
  transport?: string;
  site?: string;
  dcNo?: string;
  consigneeName?: string;
  consigneeAddress?: string;
  consigneeGstin?: string;
  items: IDocumentLineItem[];
  slabBreakdown?: Array<{
    gstPercent: number;
    taxableValue: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    taxAmount: number;
  }>;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  cartage?: number;
  roundOff: number;
  grandTotal: number;
  paidAmount?: number;
  balanceAmount?: number;
  amountInWords: string;
  note?: string;
}

export interface CompanyPrintInfo {
  name?: string;
  addressLine1?: string;
  addressLine2?: string;
  phone?: string;
  state?: string;
  stateCode?: string;
  gstin?: string;
  bankDetails?: string;
  signatoryLabel?: string;
  logoUrl?: string;
  upiId?: string;
  upiName?: string;
}

export type PaperSizeOption = 'A4' | 'A5' | '80MM' | '58MM';

const fmtCurr = (n: number): string =>
  `Rs. ${(Number(n) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const fmtDateDisplay = (d: Date | string): string => {
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d || '');
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

interface PreparedPdfAssets {
  showGst: boolean;
  showHsn: boolean;
  showBank: boolean;
  showConsignee: boolean;
  showSize: boolean;
  showCompany: boolean;
  isCustomName: boolean;
  customCompanyName: string;
  effectiveCompanyName: string;
  effectiveCompanyAddress: string;
  customLogoBuf: Buffer | null;
  upiId: string;
  qrAmount: number;
  qrBuf: Buffer | null;
}

async function preparePdfAssets(
  docData: PrintableDocument,
  company: CompanyPrintInfo | ICompany | null,
  printOptions?: PdfPrintOptions,
): Promise<PreparedPdfAssets> {
  const showGst = printOptions?.showGst ?? (docData.billType !== 'NON_GST');
  const showHsn = printOptions?.showHsn ?? showGst;
  const showBank = printOptions?.showBank ?? showGst;
  const showConsignee = printOptions?.showConsignee ?? true;
  const showSize = printOptions?.showSize ?? true;
  const hasCustomName = printOptions?.customCompanyName !== undefined;
  const customCompanyName = (printOptions?.customCompanyName || '').trim();
  const hasCustomAddress = printOptions?.customCompanyAddress !== undefined;
  const customCompanyAddress = (printOptions?.customCompanyAddress || '').trim();
  const showCompany = printOptions?.showCompany ?? (showGst || Boolean(customCompanyName));
  const isCustomName = Boolean(customCompanyName && customCompanyName !== (company?.name || '').trim());
  const effectiveCompanyName = hasCustomName
    ? customCompanyName
    : company?.name || 'GST PLYWOOD & HARDWARE ERP';
  const defaultAddr = [company?.addressLine1, company?.addressLine2].filter(Boolean).join(', ');
  const effectiveCompanyAddress = hasCustomAddress ? customCompanyAddress : isCustomName ? '' : defaultAddr;

  const hasCustomLogoOverride = typeof printOptions?.customLogo === 'string';
  const rawLogoSource = hasCustomLogoOverride
    ? printOptions?.customLogo || ''
    : docData.billType === 'NON_GST' || isCustomName
      ? ''
      : company && 'logoUrl' in company && typeof company.logoUrl === 'string'
        ? company.logoUrl
        : '';
  let customLogoBuf: Buffer | null = null;
  if (rawLogoSource.startsWith('data:image/')) {
    const b64 = rawLogoSource.split(',')[1];
    if (b64) {
      try {
        customLogoBuf = Buffer.from(b64, 'base64');
      } catch {
        customLogoBuf = null;
      }
    }
  }

  const upiId = (company && 'upiId' in company ? company.upiId : '')?.replace(/\s+/g, '').trim() || '';
  const showQr = printOptions?.showQr ?? Boolean(upiId);
  const qrAmount =
    typeof docData.balanceAmount === 'number' && docData.balanceAmount > 0
      ? docData.balanceAmount
      : docData.grandTotal;
  const rawPayee =
    (company && 'upiName' in company ? company.upiName : '')?.trim() ||
    effectiveCompanyName ||
    company?.name ||
    'Merchant';
  const cleanPayee =
    rawPayee
      .replace(/&/g, ' and ')
      .replace(/[^a-zA-Z0-9 ._-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 50) || 'Merchant';
  const cleanNote = `Bill ${docData.docNumber}`
    .replace(/[^a-zA-Z0-9 ._-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  let qrBuf: Buffer | null = null;
  if (showQr && upiId && qrAmount > 0) {
    let upiUri = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(cleanPayee)}&cu=INR&am=${qrAmount.toFixed(2)}`;
    if (cleanNote) upiUri += `&tn=${encodeURIComponent(cleanNote)}`;
    try {
      qrBuf = await QRCode.toBuffer(upiUri, { type: 'png', width: 240, margin: 2, errorCorrectionLevel: 'M' });
    } catch {
      qrBuf = null;
    }
  }

  return {
    showGst,
    showHsn,
    showBank,
    showConsignee,
    showSize,
    showCompany,
    isCustomName,
    customCompanyName,
    effectiveCompanyName,
    effectiveCompanyAddress,
    customLogoBuf,
    upiId,
    qrAmount,
    qrBuf,
  };
}

export async function generateDocumentPdfBuffer(
  docData: PrintableDocument,
  company: CompanyPrintInfo | ICompany | null,
  paperSize: PaperSizeOption = 'A4',
  printOptions?: PdfPrintOptions,
): Promise<Buffer> {
  const assets = await preparePdfAssets(docData, company, printOptions);
  const {
    showGst,
    showCompany,
    effectiveCompanyName,
    effectiveCompanyAddress,
    customLogoBuf,
    upiId,
    qrAmount,
    qrBuf,
  } = assets;

  if (paperSize === '80MM' || paperSize === '58MM') {
    const receiptWidth = paperSize === '58MM' ? 164 : 226;
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: [receiptWidth, Math.max(qrBuf ? 470 : 360, (qrBuf ? 370 : 260) + docData.items.length * 26)],
        margin: 10,
      });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const w = receiptWidth - 20;
      if (showCompany) {
        if (customLogoBuf) {
          try {
            doc.image(customLogoBuf, (receiptWidth - 36) / 2, doc.y, { fit: [36, 36], align: 'center' });
            doc.moveDown(2.6);
          } catch {
            // ignore invalid image
          }
        }
        if (effectiveCompanyName) {
          doc.font('Helvetica-Bold').fontSize(paperSize === '58MM' ? 9 : 11).text(effectiveCompanyName, { align: 'center', width: w });
        }
        if (effectiveCompanyAddress) {
          doc.font('Helvetica').fontSize(7).text(effectiveCompanyAddress, { align: 'center', width: w });
        }
        if (showGst && company?.gstin) doc.fontSize(7).text(`GSTIN: ${company.gstin}`, { align: 'center', width: w });
      }

      doc.moveDown(0.3);
      doc.font('Helvetica-Bold').fontSize(8).text(showGst ? 'TAX INVOICE' : 'CASH MEMO / BILL', { align: 'center', width: w });
      doc.font('Helvetica').fontSize(7).text(`No: ${docData.docNumber} | ${fmtDateDisplay(docData.docDate)}`, { width: w });
      doc.text(`Party: ${docData.partyName}`, { width: w });
      if (showGst && docData.partyGstin) doc.text(`GSTIN: ${docData.partyGstin}`, { width: w });
      doc.text('-'.repeat(paperSize === '58MM' ? 30 : 42));

      docData.items.forEach((it) => {
        doc.font('Helvetica-Bold').fontSize(7).text(`${it.productName}`, { width: w });
        const metaParts = [`${it.quantity} x ${it.rate.toFixed(2)}`];
        if (showGst) {
          const half = it.cgstPercent ?? Number(it.gstPercent || 0) / 2;
          metaParts.push(`CGST ${half}% + SGST ${half}% (GST ${it.gstPercent}%)`);
        }
        doc.font('Helvetica').fontSize(7).text(`${metaParts.join(' | ')}   = ${it.totalAmount.toFixed(2)}`, { width: w, align: 'right' });
      });

      doc.text('-'.repeat(paperSize === '58MM' ? 30 : 42));
      if (showGst) {
        doc.fontSize(7).text(`Taxable: ${fmtCurr(docData.taxableTotal)}`, { width: w, align: 'right' });
        const halfCgst = docData.cgstTotal > 0 ? docData.cgstTotal : docData.igstTotal / 2;
        const halfSgst = docData.sgstTotal > 0 ? docData.sgstTotal : docData.igstTotal / 2;
        if (halfCgst > 0) doc.text(`CGST: ${fmtCurr(halfCgst)}`, { width: w, align: 'right' });
        if (halfSgst > 0) doc.text(`SGST: ${fmtCurr(halfSgst)}`, { width: w, align: 'right' });
        const totalTax = halfCgst + halfSgst;
        if (totalTax > 0) doc.text(`Total GST: ${fmtCurr(totalTax)}`, { width: w, align: 'right' });
      }
      doc.font('Helvetica-Bold').fontSize(9).text(`TOTAL: ${fmtCurr(docData.grandTotal)}`, { width: w, align: 'right' });
      if (docData.paymentSplits && docData.paymentSplits.length > 0) {
        const splitText = docData.paymentSplits
          .filter((s) => Number(s.amount) > 0)
          .map((s) => `${s.mode}: ${fmtCurr(Number(s.amount))}`)
          .join(' | ');
        if (splitText) doc.font('Helvetica').fontSize(6.5).text(splitText, { width: w, align: 'right' });
      } else if (docData.paymentMode) {
        doc.font('Helvetica').fontSize(6.5).text(`Mode: ${docData.paymentMode}${docData.paymentReference ? ` (${docData.paymentReference})` : ''}`, { width: w, align: 'right' });
      }
      if (typeof docData.balanceAmount === 'number' && docData.balanceAmount > 0) {
        doc.font('Helvetica-Bold').fontSize(7).text(`Balance Due: ${fmtCurr(docData.balanceAmount)}`, { width: w, align: 'right' });
      }
      if (qrBuf) {
        const qrSize = paperSize === '58MM' ? 68 : 82;
        doc.moveDown(0.5);
        doc.font('Helvetica-Bold').fontSize(7).text('SCAN & PAY VIA UPI', { align: 'center', width: w });
        doc.moveDown(0.2);
        const qrX = (receiptWidth - qrSize) / 2;
        doc.image(qrBuf, qrX, doc.y, { fit: [qrSize, qrSize] });
        doc.y += qrSize + 4;
        doc.font('Helvetica').fontSize(6.5).text(`UPI: ${upiId}`, { align: 'center', width: w });
        doc.font('Helvetica-Bold').fontSize(7).text(`Payable: ${fmtCurr(qrAmount)}`, { align: 'center', width: w });
      }
      doc.moveDown(0.4);
      doc.font('Helvetica').fontSize(7).text('Thank you! Visit Again.', { align: 'center', width: w });
      doc.end();
    });
  }

  return new Promise((resolve, reject) => {
    const isSmall = paperSize === 'A5';
    const margin = isSmall ? 18 : 26;
    const doc = new PDFDocument({
      size: paperSize,
      margin,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    renderA4A5DocumentPage(doc, docData, company, paperSize, printOptions, assets);
    doc.end();
  });
}

function renderA4A5DocumentPage(
  doc: PDFKit.PDFDocument,
  docData: PrintableDocument,
  company: CompanyPrintInfo | ICompany | null,
  paperSize: 'A4' | 'A5',
  printOptions: PdfPrintOptions | undefined,
  assets: PreparedPdfAssets,
): void {
  const {
    showGst,
    showHsn,
    showBank,
    showConsignee,
    showSize,
    showCompany,
    isCustomName,
    customCompanyName,
    effectiveCompanyName,
    effectiveCompanyAddress,
    customLogoBuf,
    upiId,
    qrAmount,
    qrBuf,
  } = assets;

  const isSmall = paperSize === 'A5';
  const margin = isSmall ? 18 : 26;
  doc.page.margins.bottom = margin;
  doc.y = margin;

  const pageW = doc.page.width - margin * 2;
  const left = margin;
  const styleKey: BillTemplateStyle = printOptions?.templateStyle || 'CLASSIC';
  const colorKey: BillThemeColor = printOptions?.themeColor || 'NAVY';
  const palette = PDF_COLOR_THEMES[colorKey] || PDF_COLOR_THEMES.NAVY;

  const isCompact = styleKey === 'COMPACT';
  const isMinimal = styleKey === 'MINIMAL';
  const isModern = styleKey === 'MODERN';
  const isBold = styleKey === 'BOLD';
  const isElegant = styleKey === 'ELEGANT';
  const isFreight = styleKey === 'FREIGHT_GRID';
  const isDualRibbon = styleKey === 'DUAL_RIBBON';
  const isTraditional = styleKey === 'TRADITIONAL_SLIP';
  const isAngular = styleKey === 'ANGULAR_PRO';

  const resolvedTitle = showGst
    ? docData.title || 'Tax Invoice'
    : (docData.title || 'Tax Invoice').replace(/Tax Invoice/i, 'Invoice / Bill');

  const safeText = (
    text: string,
    x: number,
    y: number,
    opts?: PDFKit.Mixins.TextOptions,
  ) => {
    doc.text(text, x, y, { lineGap: 1.5, ...opts });
  };

  const pageBottomLimit = () => doc.page.height - margin - (isAngular || isDualRibbon ? 34 : 16);

  // ================= HEADER RENDERING (1-TO-1 WITH PREVIEW) =================
  if (isAngular) {
    const padX = isSmall ? 14 : 20;
    const padY = isSmall ? 12 : 15;
    const logoSize = isSmall ? 34 : 44;
    const logoGap = customLogoBuf && showCompany ? logoSize + 12 : 0;
    const rightColW = isSmall ? 125 : 175;
    const leftTextX = left + logoGap;
    const leftTextW = pageW - logoGap - rightColW - 12;

    let leftContentH = 0;
    if (showCompany) {
      if (effectiveCompanyName) {
        doc.font('Helvetica-Bold').fontSize(isSmall ? 12 : 16);
        leftContentH += doc.heightOfString(effectiveCompanyName, { width: leftTextW }) + 3;
      }
      if (effectiveCompanyAddress) {
        doc.font('Helvetica').fontSize(isSmall ? 7 : 8.5);
        leftContentH += doc.heightOfString(effectiveCompanyAddress, { width: leftTextW }) + 2;
      }
      if (showGst) {
        doc.font('Helvetica').fontSize(isSmall ? 7 : 8.5);
        const gstStr = `GSTIN: ${company?.gstin || 'N/A'} · ${company?.state || 'Maharashtra'} (${company?.stateCode || '27'})`;
        leftContentH += doc.heightOfString(gstStr, { width: leftTextW });
      }
    }
    leftContentH = Math.max(leftContentH, customLogoBuf && showCompany ? logoSize + 6 : 0, isSmall ? 38 : 46);
    const bannerH = leftContentH + padY * 2;

    // Full-bleed dark slate base + diagonal primary polygon matching preview clipPath
    doc.rect(0, 0, doc.page.width, bannerH).fill('#1e293b');
    const polyLeftTop = doc.page.width * 0.52;
    const polyLeftBot = doc.page.width * 0.40;
    doc
      .polygon([polyLeftTop, 0], [doc.page.width, 0], [doc.page.width, bannerH], [polyLeftBot, bannerH])
      .fill(palette.primary);

    let curY = padY;
    if (showCompany && customLogoBuf) {
      doc.roundedRect(left - 2, padY, logoSize + 6, logoSize + 6, 4).fill('#ffffff');
      try {
        doc.image(customLogoBuf, left + 1, padY + 3, { fit: [logoSize, logoSize] });
      } catch {
        // ignore invalid image
      }
    }

    if (showCompany) {
      if (effectiveCompanyName) {
        doc.font('Helvetica-Bold').fontSize(isSmall ? 12 : 16).fillColor('#ffffff');
        safeText(effectiveCompanyName, leftTextX, curY, { width: leftTextW });
        curY = doc.y + 2;
      }
      if (effectiveCompanyAddress) {
        doc.font('Helvetica').fontSize(isSmall ? 7 : 8.5).fillColor('#e2e8f0');
        safeText(effectiveCompanyAddress, leftTextX, curY, { width: leftTextW });
        curY = doc.y + 2;
      }
      if (showGst) {
        doc.font('Helvetica').fontSize(isSmall ? 7 : 8.5).fillColor('#f8fafc');
        safeText(
          `GSTIN: ${company?.gstin || 'N/A'} · ${company?.state || 'Maharashtra'} (${company?.stateCode || '27'})`,
          leftTextX,
          curY,
          { width: leftTextW },
        );
      }
    }

    const rightBoxX = left + pageW - rightColW;
    doc.font('Helvetica-Bold').fontSize(isSmall ? 14 : 18).fillColor('#ffffff');
    safeText(resolvedTitle.toUpperCase(), rightBoxX, padY + 2, { width: rightColW, align: 'right' });
    doc.font('Helvetica-Bold').fontSize(isSmall ? 7.5 : 9).fillColor('#f8fafc');
    safeText(
      `${docData.docNumber || 'PREVIEW'} · ${fmtDateDisplay(docData.docDate)}`,
      rightBoxX,
      doc.y + 2,
      { width: rightColW, align: 'right' },
    );

    doc.y = bannerH + (isSmall ? 10 : 14);
  } else if (isBold) {
    const padY = isSmall ? 12 : 15;
    const logoSize = isSmall ? 34 : 44;
    const logoGap = customLogoBuf && showCompany ? logoSize + 12 : 0;
    const rightColW = isSmall ? 125 : 170;
    const leftTextX = left + logoGap;
    const leftTextW = pageW - logoGap - rightColW - 12;

    let leftContentH = 0;
    if (showCompany) {
      if (effectiveCompanyName) {
        doc.font('Helvetica-Bold').fontSize(isSmall ? 12 : 15);
        leftContentH += doc.heightOfString(effectiveCompanyName, { width: leftTextW }) + 3;
      }
      if (effectiveCompanyAddress) {
        doc.font('Helvetica').fontSize(isSmall ? 7 : 8.5);
        leftContentH += doc.heightOfString(effectiveCompanyAddress, { width: leftTextW }) + 2;
      }
      if (showGst) {
        doc.font('Helvetica').fontSize(isSmall ? 7 : 8.5);
        leftContentH += doc.heightOfString(
          `GSTIN: ${company?.gstin || 'N/A'} · State: ${company?.state || 'Maharashtra'} (${company?.stateCode || '27'})`,
          { width: leftTextW },
        );
      }
    }
    const rightContentH = isSmall ? 46 : 54;
    const bannerH = Math.max(leftContentH, customLogoBuf && showCompany ? logoSize + 6 : 0, rightContentH) + padY * 2;

    doc.rect(0, 0, doc.page.width, bannerH).fill(palette.primary);

    let curY = padY;
    if (showCompany && customLogoBuf) {
      doc.roundedRect(left - 2, padY, logoSize + 6, logoSize + 6, 4).fill('#ffffff');
      try {
        doc.image(customLogoBuf, left + 1, padY + 3, { fit: [logoSize, logoSize] });
      } catch {
        // ignore
      }
    }
    if (showCompany) {
      if (effectiveCompanyName) {
        doc.font('Helvetica-Bold').fontSize(isSmall ? 12 : 15).fillColor('#ffffff');
        safeText(effectiveCompanyName, leftTextX, curY, { width: leftTextW });
        curY = doc.y + 2;
      }
      if (effectiveCompanyAddress) {
        doc.font('Helvetica').fontSize(isSmall ? 7 : 8.5).fillColor('#f1f5f9');
        safeText(effectiveCompanyAddress, leftTextX, curY, { width: leftTextW });
        curY = doc.y + 2;
      }
      if (showGst) {
        doc.font('Helvetica').fontSize(isSmall ? 7 : 8.5).fillColor('#f1f5f9');
        safeText(
          `GSTIN: ${company?.gstin || 'N/A'} · State: ${company?.state || 'Maharashtra'} (${company?.stateCode || '27'})`,
          leftTextX,
          curY,
          { width: leftTextW },
        );
      }
    }

    // White pill badge on right
    const pillW = isSmall ? 95 : 120;
    const pillX = left + pageW - pillW;
    doc.roundedRect(pillX, padY, pillW, 18, 3).fill('#ffffff');
    doc.font('Helvetica-Bold').fontSize(isSmall ? 7.5 : 8.5).fillColor(palette.primary);
    safeText(resolvedTitle.toUpperCase(), pillX, padY + 4, { width: pillW, align: 'center' });

    const rightBoxX = left + pageW - rightColW;
    doc.font('Helvetica-Bold').fontSize(isSmall ? 8.5 : 10).fillColor('#ffffff');
    safeText(docData.docNumber || 'PREVIEW', rightBoxX, padY + 23, { width: rightColW, align: 'right' });
    doc.font('Helvetica').fontSize(isSmall ? 7 : 8.5).fillColor('#e2e8f0');
    safeText(`Date: ${fmtDateDisplay(docData.docDate)}`, rightBoxX, doc.y + 2, { width: rightColW, align: 'right' });
    if (docData.paymentMode) {
      safeText(
        `Mode: ${docData.paymentMode}${docData.paymentReference ? ` (${docData.paymentReference})` : ''}`,
        rightBoxX,
        doc.y + 1,
        { width: rightColW, align: 'right' },
      );
    }
    doc.y = bannerH + (isSmall ? 10 : 14);
  } else {
    // Top decorative strips for MODERN / ELEGANT / DUAL_RIBBON / TRADITIONAL_SLIP
    if (isModern || isElegant) {
      doc.rect(0, 0, doc.page.width, isElegant ? 5 : 6).fill(palette.primary);
      doc.y = margin;
    } else if (isDualRibbon) {
      const splitX = doc.page.width * 0.62;
      doc.polygon([0, 0], [splitX, 0], [splitX - 18, 12], [0, 12]).fill(palette.primary);
      doc.polygon([splitX + 10, 0], [doc.page.width, 0], [doc.page.width, 12], [splitX - 8, 12]).fill(palette.accent);
      doc.y = margin + 4;
    } else if (isTraditional) {
      doc.rect(0, 0, doc.page.width, 20).fill(palette.primary);
      doc.font('Helvetica-Bold').fontSize(isSmall ? 7 : 8).fillColor('#ffffff');
      safeText(
        showGst ? `GSTIN : ${company?.gstin || 'N/A'}` : 'CASH / CREDIT BILL',
        left,
        5,
        { width: pageW / 2, align: 'left' },
      );
      safeText(
        company && 'phone' in company && company.phone
          ? `Mob: ${company.phone}`
          : `${company?.state || 'Maharashtra'} (${company?.stateCode || '27'})`,
        left + pageW / 2,
        5,
        { width: pageW / 2, align: 'right' },
      );
      doc.y = 30;
    }

    const headerStartY = doc.y;
    if (isFreight) {
      const logoSize = isSmall ? 38 : 48;
      const leftW = customLogoBuf && showCompany ? pageW - logoSize - 16 : pageW;
      let curY = headerStartY;
      if (showCompany) {
        if (effectiveCompanyName) {
          doc.font('Helvetica-Bold').fontSize(isSmall ? 14 : 18).fillColor('#1e293b');
          safeText(effectiveCompanyName.toUpperCase(), left, curY, { width: leftW });
          curY = doc.y + 3;
        }
        const addrText = effectiveCompanyAddress || [company?.state, 'GST Billing & Supply'].filter(Boolean).join(' · ');
        doc.rect(left, curY, leftW, 16).fill(palette.primary);
        doc.font('Helvetica-Bold').fontSize(isSmall ? 7 : 8.5).fillColor('#ffffff');
        safeText(addrText, left + 6, curY + 4, { width: leftW - 12 });
        curY += 20;
      }
      if (showGst) {
        doc.font('Helvetica').fontSize(isSmall ? 7 : 8.5).fillColor('#334155');
        safeText(
          `GSTIN: ${company?.gstin || 'N/A'} · State: ${company?.state || 'Maharashtra'} (${company?.stateCode || '27'})`,
          left,
          curY,
          { width: leftW },
        );
        curY = doc.y + 4;
      }
      if (showCompany && customLogoBuf) {
        const lx = left + pageW - logoSize;
        doc.roundedRect(lx - 2, headerStartY, logoSize + 4, logoSize + 4, 3).strokeColor('#cbd5e1').lineWidth(0.75).stroke();
        try {
          doc.image(customLogoBuf, lx, headerStartY + 2, { fit: [logoSize, logoSize] });
        } catch {
          // ignore
        }
      }
      const stripY = Math.max(curY, customLogoBuf && showCompany ? headerStartY + logoSize + 8 : curY);
      doc.moveTo(left, stripY).lineTo(left + pageW, stripY).strokeColor('#1e293b').lineWidth(1.5).stroke();
      const panStr = showGst && company?.gstin ? `PAN: ${company.gstin.slice(2, 12)}` : `Mode: ${docData.paymentMode || '-'}`;
      doc.font('Helvetica-Bold').fontSize(isSmall ? 7 : 8).fillColor('#334155');
      safeText(panStr, left + 4, stripY + 5, { width: pageW * 0.33 });
      doc.font('Helvetica-Bold').fontSize(isSmall ? 9 : 11).fillColor('#0f172a');
      safeText(resolvedTitle.toUpperCase(), left + pageW * 0.33, stripY + 4, { width: pageW * 0.34, align: 'center' });
      doc.font('Helvetica-Bold').fontSize(isSmall ? 6.5 : 7.5).fillColor('#475569');
      safeText('ORIGINAL FOR RECIPIENT', left + pageW * 0.67, stripY + 5, { width: pageW * 0.33 - 4, align: 'right' });
      doc.moveTo(left, stripY + 20).lineTo(left + pageW, stripY + 20).strokeColor('#1e293b').lineWidth(1.5).stroke();
      doc.y = stripY + 28;
    } else if (isTraditional) {
      let curY = headerStartY;
      if (showCompany && effectiveCompanyName) {
        doc.font('Helvetica-Bold').fontSize(isSmall ? 14 : 18).fillColor('#0f172a');
        safeText(effectiveCompanyName.toUpperCase(), left, curY, { width: pageW, align: 'center' });
        curY = doc.y + 4;
      }
      const badgeW = 140;
      const badgeX = left + (pageW - badgeW) / 2;
      doc.roundedRect(badgeX, curY, badgeW, 18, 9).fill(palette.primary);
      doc.font('Helvetica-Bold').fontSize(isSmall ? 7.5 : 8.5).fillColor('#ffffff');
      safeText(resolvedTitle.toUpperCase(), badgeX, curY + 4, { width: badgeW, align: 'center' });
      curY += 23;
      if (showCompany && effectiveCompanyAddress) {
        doc.font('Helvetica').fontSize(isSmall ? 7 : 8.5).fillColor('#334155');
        safeText(effectiveCompanyAddress, left, curY, { width: pageW, align: 'center' });
        curY = doc.y + 4;
      }
      doc.font('Helvetica-Bold').fontSize(isSmall ? 7.5 : 8.5).fillColor('#1e293b');
      safeText(`Bill No. : ${docData.docNumber || 'PREVIEW'}`, left, curY, { width: pageW / 2 });
      safeText(`Date : ${fmtDateDisplay(docData.docDate)}`, left + pageW / 2, curY, { width: pageW / 2, align: 'right' });
      curY += 16;
      doc.moveTo(left, curY).lineTo(left + pageW, curY).dash(2, { space: 2 }).strokeColor('#334155').lineWidth(1.2).stroke().undash();
      doc.y = curY + 10;
    } else if (isDualRibbon) {
      let curY = headerStartY;
      const logoSize = isSmall ? 34 : 42;
      if (showCompany && customLogoBuf) {
        try {
          doc.image(customLogoBuf, left, curY, { fit: [logoSize, logoSize] });
        } catch {
          // ignore
        }
      }
      if (showCompany && effectiveCompanyName) {
        doc.font('Helvetica-Bold').fontSize(isSmall ? 13 : 16).fillColor(palette.primary);
        safeText(effectiveCompanyName.toUpperCase(), left, curY, { width: pageW, align: 'center' });
        curY = doc.y + 2;
      }
      if (showCompany && effectiveCompanyAddress) {
        doc.font('Helvetica').fontSize(isSmall ? 7 : 8.5).fillColor('#475569');
        safeText(effectiveCompanyAddress, left, curY, { width: pageW, align: 'center' });
        curY = doc.y + 2;
      }
      if (showCompany && showGst) {
        doc.font('Helvetica').fontSize(isSmall ? 7 : 8).fillColor('#475569');
        safeText(
          `GSTIN: ${company?.gstin || 'N/A'} · ${company?.state || 'Maharashtra'} (${company?.stateCode || '27'})`,
          left,
          curY,
          { width: pageW, align: 'center' },
        );
        curY = doc.y + 4;
      }
      const metaStripY = Math.max(curY + 4, showCompany && customLogoBuf ? headerStartY + logoSize + 6 : curY + 4);
      doc.font('Helvetica').fontSize(isSmall ? 7.5 : 8.5).fillColor('#0f172a');
      safeText(`SL No: ${docData.docNumber || 'PREVIEW'}`, left, metaStripY + 3, { width: pageW * 0.33 });
      const pillW = 130;
      const pillX = left + (pageW - pillW) / 2;
      doc.roundedRect(pillX, metaStripY, pillW, 17, 8).fill(palette.primary);
      doc.font('Helvetica-Bold').fontSize(isSmall ? 7.5 : 8.5).fillColor('#ffffff');
      safeText(resolvedTitle.toUpperCase(), pillX, metaStripY + 4, { width: pillW, align: 'center' });
      doc.font('Helvetica').fontSize(isSmall ? 7.5 : 8.5).fillColor('#0f172a');
      safeText(`Date: ${fmtDateDisplay(docData.docDate)}`, left + pageW * 0.67, metaStripY + 3, { width: pageW * 0.33, align: 'right' });
      const lineY = metaStripY + 23;
      doc.moveTo(left, lineY).lineTo(left + pageW, lineY).strokeColor('#cbd5e1').lineWidth(0.75).stroke();
      doc.y = lineY + 10;
    } else {
      // CLASSIC / MODERN / MINIMAL / COMPACT / ELEGANT
      const logoSize = isSmall ? 36 : 46;
      const logoGap = showCompany && customLogoBuf ? logoSize + 10 : 0;
      const rightW = isSmall ? 120 : 165;
      const leftTextX = left + logoGap;
      const leftTextW = pageW - logoGap - rightW - 12;

      if (showCompany && customLogoBuf) {
        doc.roundedRect(left, headerStartY, logoSize + 4, logoSize + 4, 4).strokeColor('#e2e8f0').lineWidth(0.75).stroke();
        try {
          doc.image(customLogoBuf, left + 2, headerStartY + 2, { fit: [logoSize, logoSize] });
        } catch {
          // ignore
        }
      }

      let leftCurY = headerStartY;
      if (showCompany) {
        if (effectiveCompanyName) {
          doc.font('Helvetica-Bold').fontSize(isSmall ? 13 : 16).fillColor(palette.primary);
          safeText(effectiveCompanyName, leftTextX, leftCurY, { width: leftTextW });
          leftCurY = doc.y + 2;
        }
        if (effectiveCompanyAddress) {
          doc.font('Helvetica').fontSize(isSmall ? 7 : 8.5).fillColor('#475569');
          safeText(effectiveCompanyAddress, leftTextX, leftCurY, { width: leftTextW });
          leftCurY = doc.y + 2;
        }
        if (showGst) {
          doc.font('Helvetica').fontSize(isSmall ? 7 : 8.5).fillColor('#334155');
          safeText(
            `GSTIN: ${company?.gstin || 'N/A'} · State: ${company?.state || 'Maharashtra'} (${company?.stateCode || '27'})`,
            leftTextX,
            leftCurY,
            { width: leftTextW },
          );
          leftCurY = doc.y + 2;
        }
      }

      const badgeW = isSmall ? 95 : 120;
      const badgeX = left + pageW - badgeW;
      if (isMinimal) {
        doc.font('Helvetica-Bold').fontSize(isSmall ? 9.5 : 11).fillColor(palette.primary);
        safeText(resolvedTitle.toUpperCase(), left + pageW - rightW, headerStartY, { width: rightW, align: 'right' });
      } else if (isElegant) {
        doc.roundedRect(badgeX, headerStartY, badgeW, 18, 9).fillAndStroke(palette.soft, palette.primary);
        doc.font('Helvetica-Bold').fontSize(isSmall ? 7.5 : 8.5).fillColor(palette.primary);
        safeText(resolvedTitle.toUpperCase(), badgeX, headerStartY + 4, { width: badgeW, align: 'center' });
      } else {
        doc.roundedRect(badgeX, headerStartY, badgeW, 18, 3).fill(palette.primary);
        doc.font('Helvetica-Bold').fontSize(isSmall ? 7.5 : 8.5).fillColor('#ffffff');
        safeText(resolvedTitle.toUpperCase(), badgeX, headerStartY + 4, { width: badgeW, align: 'center' });
      }

      const rightMetaX = left + pageW - rightW;
      doc.font('Helvetica-Bold').fontSize(isSmall ? 8.5 : 10).fillColor('#0f172a');
      safeText(docData.docNumber || 'PREVIEW', rightMetaX, headerStartY + 23, { width: rightW, align: 'right' });
      doc.font('Helvetica').fontSize(isSmall ? 7 : 8.5).fillColor('#475569');
      safeText(`Date: ${fmtDateDisplay(docData.docDate)}`, rightMetaX, doc.y + 1, { width: rightW, align: 'right' });
      if (docData.paymentMode) {
        safeText(
          `Mode: ${docData.paymentMode}${docData.paymentReference ? ` (${docData.paymentReference})` : ''}`,
          rightMetaX,
          doc.y + 1,
          { width: rightW, align: 'right' },
        );
      }
      const rightEndY = doc.y;
      const headerDivY = Math.max(leftCurY, rightEndY, showCompany && customLogoBuf ? headerStartY + logoSize + 6 : 0) + 8;
      doc
        .moveTo(left, headerDivY)
        .lineTo(left + pageW, headerDivY)
        .strokeColor(palette.primary)
        .lineWidth(isMinimal ? 0.75 : 1.5)
        .stroke();
      doc.y = headerDivY + 10;
    }
  }

  // ================= TWO-COLUMN PARTY & DISPATCH BOXES =================
  const metaGap = 12;
  const boxW = (pageW - metaGap) / 2;
  const boxPad = isSmall ? 7 : 9;
  const boxTextW = boxW - boxPad * 2;
  const rightBoxX = left + boxW + metaGap;

  const leftTitle = isAngular ? 'INVOICE TO :' : isFreight ? 'CUSTOMER DETAIL' : 'BILL TO';
  const leftLines: Array<{ text: string; font: string; size: number; color: string }> = [
    { text: leftTitle, font: 'Helvetica-Bold', size: isSmall ? 6.5 : 7.5, color: isAngular ? '#cbd5e1' : palette.primary },
    { text: docData.partyName || 'Walk-in / Customer', font: 'Helvetica-Bold', size: isSmall ? 8.5 : 10, color: isAngular ? '#ffffff' : '#0f172a' },
  ];
  if (docData.partyAddress) {
    leftLines.push({ text: docData.partyAddress, font: 'Helvetica', size: isSmall ? 7 : 8, color: isAngular ? '#e2e8f0' : '#475569' });
  }
  if (showGst && docData.partyGstin) {
    leftLines.push({ text: `GSTIN: ${docData.partyGstin}`, font: 'Helvetica', size: isSmall ? 7 : 8, color: isAngular ? '#f1f5f9' : '#0f172a' });
  }
  if (showGst && docData.partyState) {
    leftLines.push({
      text: `State: ${docData.partyState}${docData.partyStateCode ? ` (${docData.partyStateCode})` : ''}`,
      font: 'Helvetica',
      size: isSmall ? 7 : 8,
      color: isAngular ? '#f1f5f9' : '#0f172a',
    });
  }

  const rightTitle = showConsignee ? 'DISPATCH / CONSIGNEE' : 'DISPATCH DETAILS';
  const rightLines: Array<{ text: string; font: string; size: number; color: string }> = [
    { text: rightTitle, font: 'Helvetica-Bold', size: isSmall ? 6.5 : 7.5, color: palette.primary },
  ];
  if (showConsignee && docData.consigneeName) {
    rightLines.push({ text: docData.consigneeName, font: 'Helvetica-Bold', size: isSmall ? 7.5 : 8.5, color: '#0f172a' });
  }
  if (showConsignee && showGst && docData.consigneeGstin) {
    rightLines.push({ text: `Consignee GSTIN: ${docData.consigneeGstin}`, font: 'Helvetica', size: isSmall ? 7 : 8, color: '#334155' });
  }
  if (docData.site) rightLines.push({ text: `Site: ${docData.site}`, font: 'Helvetica', size: isSmall ? 7 : 8, color: '#334155' });
  if (docData.vehicleNo) rightLines.push({ text: `Vehicle: ${docData.vehicleNo}`, font: 'Helvetica', size: isSmall ? 7 : 8, color: '#334155' });
  if (docData.transport) rightLines.push({ text: `Transport: ${docData.transport}`, font: 'Helvetica', size: isSmall ? 7 : 8, color: '#334155' });
  if (docData.dcNo) rightLines.push({ text: `DC No: ${docData.dcNo}`, font: 'Helvetica', size: isSmall ? 7 : 8, color: '#334155' });
  if (rightLines.length === 1) {
    rightLines.push({ text: 'Standard Counter / Delivery', font: 'Helvetica', size: isSmall ? 7 : 8, color: '#94a3b8' });
  }

  const measureLines = (lines: typeof leftLines) =>
    lines.reduce((sum, ln) => {
      doc.font(ln.font).fontSize(ln.size);
      return sum + doc.heightOfString(ln.text, { width: boxTextW }) + 2.5;
    }, 0);

  const metaBoxH = Math.max(measureLines(leftLines), measureLines(rightLines)) + boxPad * 2;
  const metaStartY = doc.y;
  const boxRadius = isFreight || isTraditional ? 2 : 4;
  const boxBorderColor = isFreight || isTraditional ? '#334155' : palette.border;

  // Draw left box
  if (isAngular) {
    doc.roundedRect(left, metaStartY, boxW, metaBoxH, boxRadius).fill('#1e293b');
  } else {
    doc
      .roundedRect(left, metaStartY, boxW, metaBoxH, boxRadius)
      .fillAndStroke(isMinimal ? '#ffffff' : palette.soft, boxBorderColor);
  }

  // Draw right box
  doc
    .roundedRect(rightBoxX, metaStartY, boxW, metaBoxH, boxRadius)
    .fillAndStroke(isMinimal ? '#ffffff' : palette.soft, boxBorderColor);

  const drawBoxLines = (lines: typeof leftLines, bx: number) => {
    let ly = metaStartY + boxPad;
    lines.forEach((ln) => {
      doc.font(ln.font).fontSize(ln.size).fillColor(ln.color);
      safeText(ln.text, bx + boxPad, ly, { width: boxTextW });
      ly = doc.y + 2;
    });
  };
  drawBoxLines(leftLines, left);
  drawBoxLines(rightLines, rightBoxX);
  doc.y = metaStartY + metaBoxH + (isSmall ? 10 : 12);

  // ================= ITEMS TABLE (1-TO-1 FULL BOXED GRID & CGST/SGST COLUMNS) =================
  const formatItemDescription = (it: IDocumentLineItem): string => {
    const name = String(it.productName || '-').trim();
    const a = Number(it.sizeA || 0);
    const b = Number(it.sizeB || 0);
    if (showSize && a > 0 && b > 0) {
      const normalized = name.toLowerCase().replace(/\s+/g, '');
      if (!normalized.includes(`${a}x${b}`) && !normalized.includes(`${a}×${b}`)) {
        return `${name} ${a} x ${b}`;
      }
    }
    return name;
  };

  const pdfTaxRates = Array.from(
    new Set((docData.items || []).map((it) => Number(it.gstPercent || 0)).filter((r) => r > 0)),
  );
  const pdfHalfPct = pdfTaxRates.length === 1 ? pdfTaxRates[0] / 2 : null;
  const pdfCgstLabel = pdfHalfPct !== null ? `CGST (${pdfHalfPct}%)` : 'CGST';
  const pdfSgstLabel = pdfHalfPct !== null ? `SGST (${pdfHalfPct}%)` : 'SGST';

  const hasFeetBilling = (docData.items || []).some(
    (it) =>
      isSqFtUnit(it.unit) ||
      (isAreaBillingUnit(it.unit) && (Number(it.sqFt || 0) > 0 || Number(it.sqMtr || 0) > 0)),
  );
  const pdfRateHeader = hasFeetBilling ? 'Rate (Feet)' : 'Rate';

  type ColDef = {
    header: string;
    width: number;
    align: 'left' | 'right' | 'center';
    bold?: boolean;
    val: (it: IDocumentLineItem, idx: number) => string;
  };

  const baseCols: ColDef[] = [
    { header: 'Sr. No', width: isSmall ? 26 : 34, align: 'center', val: (_it, idx) => String(idx + 1) },
    { header: 'Description', width: 140, align: 'left', bold: true, val: (it) => formatItemDescription(it) },
  ];
  if (showHsn) {
    baseCols.push({ header: 'HSN', width: isSmall ? 38 : 50, align: 'left', val: (it) => it.hsnCode || '-' });
  }
  if (showSize) {
    baseCols.push({
      header: 'Sqft/Mtr',
      width: isSmall ? 46 : 58,
      align: 'right',
      val: (it) => {
        const sqMtrVal = Number(it.sqMtr || 0);
        const sqFtVal =
          Number(it.sqFt || 0) > 0
            ? Number(it.sqFt)
            : sqMtrVal > 0
              ? sqMtrVal * SQFT_TO_SQMTR
              : 0;
        if (sqFtVal <= 0 && sqMtrVal <= 0) return '-';
        if (sqFtVal > 0 && sqMtrVal > 0) {
          return `${sqFtVal.toFixed(2)} ft2\n${sqMtrVal.toFixed(2)} m2`;
        }
        return sqFtVal > 0 ? `${sqFtVal.toFixed(2)} ft2` : `${sqMtrVal.toFixed(2)} m2`;
      },
    });
  }
  baseCols.push(
    { header: 'Unit', width: isSmall ? 30 : 40, align: 'center', val: (it) => it.unit || '-' },
    { header: 'Qty', width: isSmall ? 22 : 28, align: 'right', val: (it) => String(it.quantity) },
    {
      header: pdfRateHeader,
      width: isSmall ? (hasFeetBilling ? 40 : 34) : hasFeetBilling ? 54 : 44,
      align: 'right',
      val: (it) => it.rate.toFixed(2),
    },
  );
  if (showGst) {
    baseCols.push(
      {
        header: pdfCgstLabel,
        width: isSmall ? 46 : 62,
        align: 'right',
        val: (it) => {
          const halfPct = it.cgstPercent ?? Number(it.gstPercent || 0) / 2;
          const cgstVal = Number(it.cgstAmount || 0) > 0 ? Number(it.cgstAmount) : Number(it.igstAmount || 0) / 2;
          return `${cgstVal.toFixed(2)} (${halfPct}%)`;
        },
      },
      {
        header: pdfSgstLabel,
        width: isSmall ? 46 : 62,
        align: 'right',
        val: (it) => {
          const halfPct = it.sgstPercent ?? Number(it.gstPercent || 0) / 2;
          const sgstVal = Number(it.sgstAmount || 0) > 0 ? Number(it.sgstAmount) : Number(it.igstAmount || 0) / 2;
          return `${sgstVal.toFixed(2)} (${halfPct}%)`;
        },
      },
    );
  }
  baseCols.push({
    header: 'Total',
    width: isSmall ? 42 : 54,
    align: 'right',
    bold: true,
    val: (it) => it.totalAmount.toFixed(2),
  });

  const usedWithoutDesc = baseCols.reduce((s, c, i) => (i === 1 ? s : s + c.width), 0);
  baseCols[1].width = Math.max(60, pageW - usedWithoutDesc);

  const gridBorderColor = isFreight || isTraditional ? '#334155' : '#cbd5e1';
  const cellPadX = isCompact ? 3 : 4.5;
  const cellPadY = isCompact ? 4 : 5.5;
  const tblFontSize = isSmall ? 6.5 : 8;
  const hdrFontSize = isSmall ? 6.5 : 8;

  const darkHdr = isModern || isBold || isDualRibbon || isAngular;
  const headerBg = darkHdr
    ? palette.primary
    : isMinimal
      ? '#ffffff'
      : isFreight || isTraditional
        ? palette.soft
        : palette.tint;
  const headerTxt = darkHdr ? '#ffffff' : palette.primary;
  const hdrH = isCompact ? 18 : 22;

  const drawGridCells = (y: number, h: number, strokeCol: string, isHeaderRow = false) => {
    if (isMinimal) {
      doc
        .moveTo(left, y + h)
        .lineTo(left + pageW, y + h)
        .strokeColor(isHeaderRow ? palette.primary : '#e2e8f0')
        .lineWidth(isHeaderRow ? 1.4 : 0.6)
        .stroke();
      return;
    }
    doc.rect(left, y, pageW, h).strokeColor(strokeCol).lineWidth(0.6).stroke();
    let vx = left;
    for (let i = 0; i < baseCols.length - 1; i++) {
      vx += baseCols[i].width;
      doc.moveTo(vx, y).lineTo(vx, y + h).strokeColor(strokeCol).lineWidth(0.5).stroke();
    }
  };

  const drawTableHeader = () => {
    const y = doc.y;
    if (!isMinimal) {
      doc.rect(left, y, pageW, hdrH).fill(headerBg);
    }
    if (darkHdr && !isMinimal) {
      doc.strokeOpacity(0.3);
      drawGridCells(y, hdrH, '#ffffff', true);
      doc.strokeOpacity(1);
    } else {
      drawGridCells(y, hdrH, gridBorderColor, true);
    }
    if (!isMinimal) {
      doc.rect(left, y, pageW, hdrH).strokeColor(darkHdr ? palette.primary : gridBorderColor).lineWidth(0.7).stroke();
    }
    doc.fillColor(headerTxt).font('Helvetica-Bold').fontSize(hdrFontSize);
    let x = left;
    baseCols.forEach((c) => {
      safeText(c.header, x + cellPadX, y + (hdrH - hdrFontSize) / 2 - 0.5, {
        width: c.width - cellPadX * 2,
        align: c.align,
      });
      x += c.width;
    });
    doc.y = y + hdrH;
  };

  drawTableHeader();

  docData.items.forEach((item, idx) => {
    const cellTexts = baseCols.map((c) => c.val(item, idx));
    let maxTextH = tblFontSize + 2;
    baseCols.forEach((c, colIdx) => {
      doc.font(c.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(tblFontSize);
      const h = doc.heightOfString(cellTexts[colIdx], { width: c.width - cellPadX * 2 });
      if (h > maxTextH) maxTextH = h;
    });
    const rowH = Math.ceil(maxTextH) + cellPadY * 2;

    if (doc.y + rowH > pageBottomLimit()) {
      doc.addPage();
      doc.y = margin;
      drawTableHeader();
    }

    const rowY = doc.y;
    if (isCompact && idx % 2 === 1) {
      doc.rect(left, rowY, pageW, rowH).fill(palette.soft);
    }
    let x = left;
    baseCols.forEach((c, colIdx) => {
      doc
        .font(c.bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(tblFontSize)
        .fillColor('#0f172a');
      safeText(cellTexts[colIdx], x + cellPadX, rowY + cellPadY, {
        width: c.width - cellPadX * 2,
        align: c.align,
      });
      x += c.width;
    });
    drawGridCells(rowY, rowH, gridBorderColor, false);
    doc.y = rowY + rowH;
  });

  doc.y += isSmall ? 8 : 12;

  // ================= GST SLAB SUMMARY TABLE =================
  if (showGst && docData.slabBreakdown && docData.slabBreakdown.length > 0) {
    const slabRowH = isSmall ? 16 : 19;
    const slabTotalH = slabRowH * (docData.slabBreakdown.length + 1) + 10;
    if (doc.y + slabTotalH > pageBottomLimit()) {
      doc.addPage();
      doc.y = margin;
    }

    const sCols = [
      { header: 'GST Slab', width: isSmall ? 56 : 76, align: 'left' as const },
      { header: 'Taxable Value', width: isSmall ? 84 : 122, align: 'right' as const },
      { header: pdfCgstLabel, width: isSmall ? 78 : 114, align: 'right' as const },
      { header: pdfSgstLabel, width: isSmall ? 78 : 114, align: 'right' as const },
      { header: 'Total GST', width: 0, align: 'right' as const },
    ];
    const fixedSum = sCols.slice(0, 4).reduce((sum, c) => sum + c.width, 0);
    sCols[4].width = Math.max(66, pageW - fixedSum);

    const drawSlabBorders = (y: number, h: number) => {
      doc.rect(left, y, pageW, h).strokeColor('#cbd5e1').lineWidth(0.6).stroke();
      let vx = left;
      for (let i = 0; i < sCols.length - 1; i++) {
        vx += sCols[i].width;
        doc.moveTo(vx, y).lineTo(vx, y + h).strokeColor('#cbd5e1').lineWidth(0.5).stroke();
      }
    };

    const slabHdrY = doc.y;
    doc.rect(left, slabHdrY, pageW, slabRowH).fill(palette.soft);
    drawSlabBorders(slabHdrY, slabRowH);
    doc.fillColor(palette.primary).font('Helvetica-Bold').fontSize(isSmall ? 6.5 : 7.5);
    let sx = left;
    sCols.forEach((c) => {
      safeText(c.header, sx + 5, slabHdrY + (slabRowH - 8) / 2, { width: c.width - 10, align: c.align });
      sx += c.width;
    });
    doc.y = slabHdrY + slabRowH;

    docData.slabBreakdown.forEach((s) => {
      const sy = doc.y;
      const cgstAmt = s.cgstAmount > 0 ? s.cgstAmount : s.igstAmount / 2;
      const sgstAmt = s.sgstAmount > 0 ? s.sgstAmount : s.igstAmount / 2;
      const vals = [
        `${s.gstPercent}%`,
        fmtCurr(s.taxableValue),
        fmtCurr(cgstAmt),
        fmtCurr(sgstAmt),
        fmtCurr(s.taxAmount),
      ];
      drawSlabBorders(sy, slabRowH);
      let xPos = left;
      sCols.forEach((c, idx) => {
        doc
          .font(idx === 0 || idx === 4 ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(isSmall ? 6.5 : 7.5)
          .fillColor('#0f172a');
        safeText(vals[idx], xPos + 5, sy + (slabRowH - 8) / 2, { width: c.width - 10, align: c.align });
        xPos += c.width;
      });
      doc.y = sy + slabRowH;
    });
    doc.y += isSmall ? 10 : 12;
  }

  // ================= TWO-COLUMN WORDS/BANK (LEFT) + TOTALS CARD (RIGHT) =================
  const wordsColW = pageW * 0.49;
  const totalsColX = left + pageW * 0.52;
  const totalsColW = pageW * 0.48;
  const totPad = isSmall ? 7 : 9;

  const totalRows: Array<{ label: string; val: string; bold?: boolean; highlight?: boolean; color?: string }> = [];
  if (showGst) {
    const cgstOut = docData.cgstTotal > 0 ? docData.cgstTotal : docData.igstTotal / 2;
    const sgstOut = docData.sgstTotal > 0 ? docData.sgstTotal : docData.igstTotal / 2;
    const gstOut = cgstOut + sgstOut;
    totalRows.push({ label: 'Taxable Value:', val: fmtCurr(docData.taxableTotal) });
    if (cgstOut > 0) totalRows.push({ label: `${pdfCgstLabel}:`, val: fmtCurr(cgstOut) });
    if (sgstOut > 0) totalRows.push({ label: `${pdfSgstLabel}:`, val: fmtCurr(sgstOut) });
    if (gstOut > 0) totalRows.push({ label: 'Total GST:', val: fmtCurr(gstOut), bold: true });
  } else {
    totalRows.push({ label: 'Sub Total:', val: fmtCurr(docData.taxableTotal) });
  }
  if (docData.cartage) totalRows.push({ label: 'Cartage:', val: fmtCurr(docData.cartage) });
  if (docData.roundOff) totalRows.push({ label: 'Round Off:', val: fmtCurr(docData.roundOff) });
  totalRows.push({ label: 'Grand Total:', val: fmtCurr(docData.grandTotal), bold: true, highlight: true });
  if (typeof docData.paidAmount === 'number' && docData.paidAmount > 0 && docData.paidAmount < docData.grandTotal) {
    totalRows.push({ label: 'Paid Amount:', val: fmtCurr(docData.paidAmount), color: '#047857' });
    totalRows.push({
      label: 'Balance Due:',
      val: fmtCurr(docData.balanceAmount ?? Math.max(0, docData.grandTotal - docData.paidAmount)),
      bold: true,
      color: '#be123c',
    });
  }

  const rowStep = isSmall ? 13 : 15;
  const totalsBoxH = totalRows.length * rowStep + totPad * 2 + 8;

  let leftMetaH = 0;
  doc.font('Helvetica').fontSize(isSmall ? 7 : 8);
  if (docData.amountInWords) {
    leftMetaH += doc.heightOfString(`Amount in Words: ${docData.amountInWords}`, { width: wordsColW }) + 6;
  }
  if (showBank && company?.bankDetails) {
    leftMetaH += doc.heightOfString(`Bank Details: ${company.bankDetails}`, { width: wordsColW }) + 6;
  }
  if (docData.note) {
    leftMetaH += doc.heightOfString(`Note: ${docData.note}`, { width: wordsColW }) + 6;
  }
  const splitParts =
    docData.paymentSplits && docData.paymentSplits.length > 0
      ? docData.paymentSplits
        .filter((s) => Number(s.amount) > 0)
        .map((s) => `${s.mode}: ${fmtCurr(Number(s.amount))}${s.referenceNo ? ` (${s.referenceNo})` : ''}`)
        .join(' · ')
      : '';
  if (splitParts) {
    leftMetaH += doc.heightOfString(`Payment Split: ${splitParts}`, { width: wordsColW }) + 6;
  }

  const midBlockH = Math.max(totalsBoxH, leftMetaH);
  if (doc.y + midBlockH > pageBottomLimit()) {
    doc.addPage();
    doc.y = margin;
  }

  const midStartY = doc.y;

  // Draw Left Column (Words, Bank, Note, Splits)
  let lwY = midStartY + 2;
  if (docData.amountInWords) {
    doc
      .font('Helvetica-Bold')
      .fontSize(isSmall ? 7 : 8)
      .fillColor('#0f172a')
      .text('Amount in Words: ', left, lwY, { width: wordsColW, lineGap: 1.5, continued: true })
      .font('Helvetica')
      .fillColor('#1e293b')
      .text(docData.amountInWords);
    lwY = doc.y + 5;
  }
  if (showBank && company?.bankDetails) {
    doc
      .font('Helvetica-Bold')
      .fontSize(isSmall ? 7 : 8)
      .fillColor('#334155')
      .text('Bank Details: ', left, lwY, { width: wordsColW, lineGap: 1.5, continued: true })
      .font('Helvetica')
      .fillColor('#475569')
      .text(company.bankDetails);
    lwY = doc.y + 5;
  }
  if (docData.note) {
    doc.font('Helvetica').fontSize(isSmall ? 7 : 8).fillColor('#475569');
    safeText(`Note: ${docData.note}`, left, lwY, { width: wordsColW });
    lwY = doc.y + 5;
  }
  if (splitParts) {
    doc
      .font('Helvetica-Bold')
      .fontSize(isSmall ? 6.5 : 7.5)
      .fillColor('#334155')
      .text('Payment Split: ', left, lwY, { width: wordsColW, lineGap: 1.5, continued: true })
      .font('Helvetica')
      .text(splitParts);
  }

  // Draw Right Totals Card
  doc
    .roundedRect(totalsColX, midStartY, totalsColW, totalsBoxH, 4)
    .fillAndStroke(palette.soft, palette.border);

  let trY = midStartY + totPad;
  const trLabelW = totalsColW * 0.54;
  const trValW = totalsColW - totPad * 2 - trLabelW;
  totalRows.forEach((row) => {
    if (row.highlight) {
      if (isBold || isModern) {
        doc.roundedRect(totalsColX + totPad - 2, trY + 1, totalsColW - totPad * 2 + 4, rowStep + 4, 3).fill(palette.primary);
        doc.font('Helvetica-Bold').fontSize(isSmall ? 8.5 : 10).fillColor('#ffffff');
        safeText(row.label, totalsColX + totPad + 2, trY + 4, { width: trLabelW });
        safeText(row.val, totalsColX + totPad + trLabelW - 2, trY + 4, { width: trValW, align: 'right' });
        trY += rowStep + 7;
        return;
      }
      doc
        .moveTo(totalsColX + totPad, trY)
        .lineTo(totalsColX + totalsColW - totPad, trY)
        .strokeColor(palette.border)
        .lineWidth(0.75)
        .stroke();
      trY += 4;
      doc.font('Helvetica-Bold').fontSize(isSmall ? 8.5 : 10).fillColor(palette.primary);
      safeText(row.label, totalsColX + totPad, trY, { width: trLabelW });
      safeText(row.val, totalsColX + totPad + trLabelW, trY, { width: trValW, align: 'right' });
      trY += rowStep + 3;
      return;
    }

    doc
      .font(row.bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(isSmall ? 7 : 8.5)
      .fillColor(row.color || '#0f172a');
    safeText(row.label, totalsColX + totPad, trY, { width: trLabelW });
    safeText(row.val, totalsColX + totPad + trLabelW, trY, { width: trValW, align: 'right' });
    trY += rowStep;
  });

  doc.y = midStartY + midBlockH + (isSmall ? 12 : 16);

  // ================= FOOTER UPI QR CARD + SIGNATORY + BOTTOM ACCENT BAR =================
  const qrImgSize = isSmall ? 54 : 68;
  const footerBlockH = qrBuf ? qrImgSize + 24 : 58;
  if (doc.y + footerBlockH > pageBottomLimit()) {
    doc.addPage();
    doc.y = margin;
  }

  doc.moveTo(left, doc.y).lineTo(left + pageW, doc.y).strokeColor(palette.border).lineWidth(0.75).stroke();
  const footerStartY = doc.y + (isSmall ? 10 : 12);

  if (qrBuf) {
    const qrCardW = Math.min(pageW * 0.52, isSmall ? 185 : 245);
    const qrCardH = qrImgSize + 16;
    doc.roundedRect(left, footerStartY, qrCardW, qrCardH, 5).fillAndStroke(palette.soft, palette.border);

    const qrBoxX = left + 8;
    const qrBoxY = footerStartY + 8;
    doc.roundedRect(qrBoxX, qrBoxY, qrImgSize, qrImgSize, 3).fillAndStroke('#ffffff', '#e2e8f0');
    doc.image(qrBuf, qrBoxX + 3, qrBoxY + 3, { fit: [qrImgSize - 6, qrImgSize - 6] });

    const infoX = qrBoxX + qrImgSize + 9;
    const infoW = qrCardW - (qrImgSize + 24);
    doc.font('Helvetica-Bold').fontSize(isSmall ? 7 : 8).fillColor(palette.primary);
    safeText('Scan & Pay via UPI', infoX, qrBoxY + 4, { width: infoW });
    doc.font('Helvetica').fontSize(isSmall ? 6.5 : 7.5).fillColor('#334155');
    safeText(upiId, infoX, doc.y + 2, { width: infoW });
    doc.font('Helvetica-Bold').fontSize(isSmall ? 6.5 : 7.5).fillColor('#0f172a');
    safeText(
      `${docData.balanceAmount && docData.balanceAmount > 0 ? 'Balance Due: ' : 'Amount: '}${fmtCurr(qrAmount)}`,
      infoX,
      doc.y + 2,
      { width: infoW },
    );
    doc.font('Helvetica').fontSize(isSmall ? 5.8 : 6.5).fillColor('#64748b');
    safeText('GPay · PhonePe · Paytm · Any UPI', infoX, doc.y + 2, { width: infoW });
  }

  if (showCompany && effectiveCompanyName) {
    const signText = isCustomName
      ? `For ${customCompanyName}`
      : company?.signatoryLabel || `For ${company?.name || 'Company'}`;
    const signW = isSmall ? 135 : 210;
    const signX = left + pageW - signW;
    const signTopY = qrBuf ? footerStartY + (qrImgSize + 16 - 42) : footerStartY + 4;
    if (isElegant || isFreight) {
      doc
        .roundedRect(signX - 8, signTopY - 6, signW + 8, 48, 4)
        .fillAndStroke(palette.soft, isFreight ? '#334155' : palette.border);
    }
    doc.font('Helvetica-Bold').fontSize(isSmall ? 7 : 8.5).fillColor(palette.primary);
    safeText(signText.toUpperCase(), signX, signTopY, { width: signW, align: 'right' });
    doc.font('Helvetica').fontSize(isSmall ? 7 : 8).fillColor('#64748b');
    safeText('Authorised Signatory', signX, signTopY + 26, { width: signW, align: 'right' });
  }

  if (isDualRibbon) {
    const barY = doc.page.height - 14;
    const splitX = doc.page.width * 0.36;
    doc.polygon([0, barY], [splitX, barY], [splitX - 18, doc.page.height], [0, doc.page.height]).fill(palette.accent);
    doc.polygon([splitX + 8, barY], [doc.page.width, barY], [doc.page.width, doc.page.height], [splitX - 10, doc.page.height]).fill(palette.primary);
  } else if (isAngular) {
    const barH = 24;
    const barY = doc.page.height - barH;
    doc.page.margins.bottom = 0;
    doc.rect(0, barY, doc.page.width, barH).fill(palette.primary);
    doc
      .polygon([doc.page.width * 0.72, barY], [doc.page.width, barY], [doc.page.width, doc.page.height], [doc.page.width * 0.65, doc.page.height])
      .fill('#1e293b');
    doc.font('Helvetica').fontSize(isSmall ? 6.5 : 7.5).fillColor('#ffffff');
    doc.text(
      effectiveCompanyAddress || company?.state || 'Thank you for your business!',
      left,
      barY + 8,
      { width: pageW * 0.62, lineBreak: false, ellipsis: true },
    );
    doc.font('Helvetica-Bold').fontSize(isSmall ? 7 : 8).fillColor('#ffffff');
    doc.text('Thank You!', left + pageW * 0.7, barY + 7, { width: pageW * 0.3, align: 'right', lineBreak: false });
  }
  doc.page.margins.bottom = margin;
}

export interface CombinedInvoicesMeta {
  customerName?: string;
  customerGstin?: string;
  customerAddress?: string;
  periodLabel?: string;
  themeColor?: BillThemeColor;
}

export async function generateCombinedInvoicesPdfBuffer(
  entries: Array<{ docData: PrintableDocument; printOptions?: PdfPrintOptions }>,
  company: CompanyPrintInfo | ICompany | null,
  meta?: CombinedInvoicesMeta,
): Promise<Buffer> {
  if (entries.length === 0) {
    throw new Error('No invoices provided for combined PDF');
  }

  const sortedEntries = [...entries].sort((a, b) => {
    const nameCmp = (a.docData.partyName || '')
      .trim()
      .toLowerCase()
      .localeCompare((b.docData.partyName || '').trim().toLowerCase());
    if (nameCmp !== 0) return nameCmp;
    const dateDiff = new Date(a.docData.docDate).getTime() - new Date(b.docData.docDate).getTime();
    if (dateDiff !== 0) return dateDiff;
    return (a.docData.docNumber || '').localeCompare(b.docData.docNumber || '');
  });

  return new Promise((resolve, reject) => {
    const margin = 26;
    const doc = new PDFDocument({
      size: 'A4',
      margin,
      autoFirstPage: false,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Consolidated Summary Page (Invoice Number, Date, Customer/GSTIN, Slabs & Total Amount)
    doc.addPage({ size: 'A4', margin });
    doc.page.margins.bottom = margin;
    const pageW = doc.page.width - margin * 2;
    const left = margin;
    const colorKey: BillThemeColor =
      meta?.themeColor || entries[0]?.printOptions?.themeColor || 'NAVY';
    const palette = PDF_COLOR_THEMES[colorKey] || PDF_COLOR_THEMES.NAVY;

    const drawSummaryBanner = () => {
      const bannerH = 66;
      doc.rect(0, 0, doc.page.width, bannerH).fill(palette.primary);
      const compName = company?.name || 'Company';
      const compAddr = [company?.addressLine1, company?.addressLine2].filter(Boolean).join(', ');
      doc.font('Helvetica-Bold').fontSize(15).fillColor('#ffffff').text(compName, left, 14, { width: pageW * 0.58 });
      if (compAddr) {
        doc.font('Helvetica').fontSize(8).fillColor('#e2e8f0').text(compAddr, left, doc.y + 2, { width: pageW * 0.58 });
      }
      if (company?.gstin) {
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor('#f8fafc')
          .text(
            `GSTIN: ${company.gstin} · ${company?.state || 'Maharashtra'} (${company?.stateCode || '27'})`,
            left,
            doc.y + 2,
            { width: pageW * 0.58 },
          );
      }

      doc
        .font('Helvetica-Bold')
        .fontSize(14)
        .fillColor('#ffffff')
        .text('CONSOLIDATED INVOICE SUMMARY', left + pageW * 0.56, 16, { width: pageW * 0.44, align: 'right' });
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#e2e8f0')
        .text(
          `${entries.length} Invoice${entries.length === 1 ? '' : 's'} · Generated ${fmtDateDisplay(new Date())}`,
          left + pageW * 0.56,
          doc.y + 3,
          { width: pageW * 0.44, align: 'right' },
        );
      doc.y = bannerH + 14;
    };

    drawSummaryBanner();

    // Party & Period Info Cards
    const partyLabel =
      meta?.customerName ||
      (Array.from(new Set(entries.map((e) => e.docData.partyName))).length === 1
        ? entries[0].docData.partyName
        : 'All Selected Customers');
    const cardGap = 12;
    const cardW = (pageW - cardGap) / 2;
    const cardH = meta?.customerAddress || meta?.customerGstin ? 56 : 44;
    const cardY = doc.y;

    doc.roundedRect(left, cardY, cardW, cardH, 4).fillAndStroke(palette.soft, palette.border);
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(palette.primary).text('CLIENT / PARTY STATEMENT', left + 10, cardY + 8, { width: cardW - 20 });
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text(partyLabel, left + 10, doc.y + 2, { width: cardW - 20 });
    if (meta?.customerGstin) {
      doc.font('Helvetica').fontSize(8).fillColor('#334155').text(`GSTIN: ${meta.customerGstin}`, left + 10, doc.y + 2, { width: cardW - 20 });
    } else if (meta?.customerAddress) {
      doc.font('Helvetica').fontSize(8).fillColor('#475569').text(meta.customerAddress, left + 10, doc.y + 2, { width: cardW - 20 });
    }

    const rCardX = left + cardW + cardGap;
    doc.roundedRect(rCardX, cardY, cardW, cardH, 4).fillAndStroke(palette.soft, palette.border);
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(palette.primary).text('PERIOD & COUNT', rCardX + 10, cardY + 8, { width: cardW - 20 });
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor('#0f172a')
      .text(meta?.periodLabel || 'Selected Invoices', rCardX + 10, doc.y + 2, { width: cardW - 20 });
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#334155')
      .text(`Total Bills Included: ${entries.length}`, rCardX + 10, doc.y + 2, { width: cardW - 20 });

    doc.y = cardY + cardH + 14;

    // Compute per-invoice GST slab amounts and collect all active slab rates (always include 18%)
    const getEntrySlabTaxMap = (d: PrintableDocument): Map<number, number> => {
      const map = new Map<number, number>();
      if (d.billType === 'NON_GST') return map;
      if (d.slabBreakdown && d.slabBreakdown.length > 0) {
        d.slabBreakdown.forEach((s) => {
          const pct = Math.round((Number(s.gstPercent) || 0) * 100) / 100;
          if (pct > 0) {
            const tax =
              Number(s.taxAmount) ||
              (Number(s.cgstAmount) || 0) + (Number(s.sgstAmount) || 0) + (Number(s.igstAmount) || 0);
            if (tax > 0) map.set(pct, (map.get(pct) || 0) + tax);
          }
        });
      }
      if (map.size === 0 && Array.isArray(d.items)) {
        d.items.forEach((it) => {
          const pct = Math.round((Number(it.gstPercent) || 0) * 100) / 100;
          if (pct > 0) {
            const tax =
              (Number(it.cgstAmount) || 0) + (Number(it.sgstAmount) || 0) + (Number(it.igstAmount) || 0);
            if (tax > 0) map.set(pct, (map.get(pct) || 0) + tax);
          }
        });
      }
      return map;
    };

    const slabSet = new Set<number>([18]);
    const entrySlabMaps = sortedEntries.map((e) => {
      const m = getEntrySlabTaxMap(e.docData);
      m.forEach((tax, rate) => {
        if (tax > 0) slabSet.add(rate);
      });
      return m;
    });
    const activeSlabs = Array.from(slabSet).sort((a, b) => a - b);
    const numSlabs = activeSlabs.length;
    const compactCols = numSlabs >= 3;
    const sumFontSize = numSlabs >= 4 ? 5.8 : numSlabs === 3 ? 6.2 : numSlabs === 2 ? 6.6 : 7.1;
    const sumPadX = compactCols ? 2.2 : 3;
    const sumPadY = 5;
    const slabColW = numSlabs >= 4 ? 35 : numSlabs === 3 ? 38 : 44;

    // Summary Table Columns: Sr. No | Invoice Number | Date | Party / Customer | GSTIN | Mode | Amount | GST X%... | Total GST | Total Amount
    const sumCols: Array<{
      header: string;
      width: number;
      align: 'left' | 'right' | 'center';
      bold?: boolean;
      isParty?: boolean;
    }> = [
        { header: 'Sr. No', width: compactCols ? 20 : 25, align: 'center' },
        { header: 'Invoice Number', width: compactCols ? 48 : 58, align: 'left', bold: true },
        { header: 'Date', width: compactCols ? 42 : 50, align: 'left' },
        { header: 'Party / Customer', width: 70, align: 'left', isParty: true },
        { header: 'GSTIN', width: compactCols ? 66 : 74, align: 'left' },
        { header: 'Mode', width: compactCols ? 30 : 36, align: 'center' },
        { header: 'Amount', width: compactCols ? 40 : 48, align: 'right' },
        ...activeSlabs.map((rate) => ({
          header: `GST ${rate}%`,
          width: slabColW,
          align: 'right' as const,
        })),
        { header: 'Total GST', width: compactCols ? 42 : 48, align: 'right' },
        { header: 'Total Amount', width: compactCols ? 50 : 56, align: 'right', bold: true },
      ];
    const partyIdx = sumCols.findIndex((c) => c.isParty);
    const usedWithoutParty = sumCols.reduce((s, c, i) => (i === partyIdx ? s : s + c.width), 0);
    sumCols[partyIdx].width = Math.max(58, pageW - usedWithoutParty);

    const drawSumGrid = (y: number, h: number, strokeCol: string) => {
      doc.rect(left, y, pageW, h).strokeColor(strokeCol).lineWidth(0.6).stroke();
      let vx = left;
      for (let i = 0; i < sumCols.length - 1; i++) {
        vx += sumCols[i].width;
        doc.moveTo(vx, y).lineTo(vx, y + h).strokeColor(strokeCol).lineWidth(0.5).stroke();
      }
    };

    doc.font('Helvetica-Bold').fontSize(sumFontSize);
    const hdrTextHeights = sumCols.map((c) =>
      doc.heightOfString(c.header, { width: Math.max(10, c.width - sumPadX * 2) }),
    );
    const sumHdrH = Math.max(22, Math.ceil(Math.max(...hdrTextHeights)) + 10);

    const drawSumHeader = () => {
      const y = doc.y;
      doc.rect(left, y, pageW, sumHdrH).fill(palette.primary);
      doc.strokeOpacity(0.3);
      drawSumGrid(y, sumHdrH, '#ffffff');
      doc.strokeOpacity(1);
      doc.rect(left, y, pageW, sumHdrH).strokeColor(palette.primary).lineWidth(0.7).stroke();
      doc.font('Helvetica-Bold').fontSize(sumFontSize).fillColor('#ffffff');
      let sx = left;
      sumCols.forEach((c, ci) => {
        const textTop = y + (sumHdrH - hdrTextHeights[ci]) / 2;
        doc.text(c.header, sx + sumPadX, textTop, {
          width: Math.max(10, c.width - sumPadX * 2),
          align: c.align,
        });
        sx += c.width;
      });
      doc.y = y + sumHdrH;
    };

    drawSumHeader();

    let totalAmountSum = 0;
    const slabTotals = new Map<number, number>(activeSlabs.map((r) => [r, 0]));
    let totalGstSum = 0;
    let grandTotalSum = 0;
    let totalPaidSum = 0;
    let totalBalanceSum = 0;

    const uniquePartyKeys = new Set(
      sortedEntries.map((e) => (e.docData.partyName || '').trim().toLowerCase()),
    );
    const showGroupSubtotals = uniquePartyKeys.size > 1;

    let grpCount = 0;
    let grpAmount = 0;
    let grpGst = 0;
    let grpTotal = 0;
    const grpSlabTotals = new Map<number, number>(activeSlabs.map((r) => [r, 0]));

    const resetGroup = () => {
      grpCount = 0;
      grpAmount = 0;
      grpGst = 0;
      grpTotal = 0;
      activeSlabs.forEach((r) => grpSlabTotals.set(r, 0));
    };

    const drawGroupSubtotalRow = (partyDisplayName: string, partyGstinStr: string) => {
      const subVals = [
        '',
        `Subtotal (${grpCount})`,
        '',
        partyDisplayName,
        partyGstinStr || '-',
        '',
        grpAmount.toFixed(2),
        ...activeSlabs.map((r) => (grpSlabTotals.get(r) || 0).toFixed(2)),
        grpGst.toFixed(2),
        grpTotal.toFixed(2),
      ];
      let maxSubH = sumFontSize + 2;
      doc.font('Helvetica-Bold').fontSize(sumFontSize);
      sumCols.forEach((c, ci) => {
        if (subVals[ci]) {
          const h = doc.heightOfString(subVals[ci], { width: Math.max(10, c.width - sumPadX * 2) });
          if (h > maxSubH) maxSubH = h;
        }
      });
      const subH = Math.ceil(maxSubH) + 8;
      if (doc.y + subH > doc.page.height - margin - 20) {
        doc.addPage({ size: 'A4', margin });
        doc.y = margin;
        drawSumHeader();
      }
      const sy = doc.y;
      doc.rect(left, sy, pageW, subH).fill('#e2e8f0');
      let sx = left;
      sumCols.forEach((c, ci) => {
        if (subVals[ci]) {
          doc
            .font('Helvetica-Bold')
            .fontSize(sumFontSize)
            .fillColor('#0f2942')
            .text(subVals[ci], sx + sumPadX, sy + 4, {
              width: Math.max(10, c.width - sumPadX * 2),
              align: c.align,
            });
        }
        sx += c.width;
      });
      drawSumGrid(sy, subH, '#94a3b8');
      doc.y = sy + subH;
    };

    sortedEntries.forEach((entry, idx) => {
      const d = entry.docData;
      const slabMap = entrySlabMaps[idx];
      const gstAmt = (Number(d.cgstTotal) || 0) + (Number(d.sgstTotal) || 0) + (Number(d.igstTotal) || 0);
      totalAmountSum += Number(d.taxableTotal) || 0;
      totalGstSum += gstAmt;
      grandTotalSum += Number(d.grandTotal) || 0;
      totalPaidSum += Number(d.paidAmount) || 0;
      totalBalanceSum += Number(d.balanceAmount) || 0;

      grpCount += 1;
      grpAmount += Number(d.taxableTotal) || 0;
      grpGst += gstAmt;
      grpTotal += Number(d.grandTotal) || 0;

      const slabColsVals = activeSlabs.map((rate) => {
        const val = slabMap.get(rate) || 0;
        slabTotals.set(rate, (slabTotals.get(rate) || 0) + val);
        grpSlabTotals.set(rate, (grpSlabTotals.get(rate) || 0) + val);
        return val > 0 ? val.toFixed(2) : '0.00';
      });

      const vals = [
        String(idx + 1),
        d.docNumber || '-',
        fmtDateDisplay(d.docDate),
        d.partyName || '-',
        d.partyGstin || '-',
        d.paymentMode || '-',
        (Number(d.taxableTotal) || 0).toFixed(2),
        ...slabColsVals,
        gstAmt.toFixed(2),
        (Number(d.grandTotal) || 0).toFixed(2),
      ];

      let maxH = sumFontSize + 2;
      sumCols.forEach((c, ci) => {
        doc.font(c.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(sumFontSize);
        const h = doc.heightOfString(vals[ci], { width: Math.max(10, c.width - sumPadX * 2) });
        if (h > maxH) maxH = h;
      });
      const rowH = Math.ceil(maxH) + sumPadY * 2;

      if (doc.y + rowH > doc.page.height - margin - 20) {
        doc.addPage({ size: 'A4', margin });
        doc.y = margin;
        drawSumHeader();
      }

      const ry = doc.y;
      if (idx % 2 === 1) {
        doc.rect(left, ry, pageW, rowH).fill(palette.soft);
      }
      let sx = left;
      sumCols.forEach((c, ci) => {
        doc
          .font(c.bold ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(sumFontSize)
          .fillColor('#0f172a')
          .text(vals[ci], sx + sumPadX, ry + sumPadY, {
            width: Math.max(10, c.width - sumPadX * 2),
            align: c.align,
          });
        sx += c.width;
      });
      drawSumGrid(ry, rowH, '#cbd5e1');
      doc.y = ry + rowH;

      const curKey = (d.partyName || '').trim().toLowerCase();
      const nextKey =
        idx + 1 < sortedEntries.length
          ? (sortedEntries[idx + 1].docData.partyName || '').trim().toLowerCase()
          : null;
      if (showGroupSubtotals && curKey !== nextKey) {
        drawGroupSubtotalRow(d.partyName || '-', d.partyGstin || '-');
        resetGroup();
      }
    });

    // Total Footer Row inside Summary Table
    const totVals = [
      '',
      `TOTAL (${sortedEntries.length} Bills)`,
      '',
      '',
      '',
      '',
      totalAmountSum.toFixed(2),
      ...activeSlabs.map((rate) => (slabTotals.get(rate) || 0).toFixed(2)),
      totalGstSum.toFixed(2),
      grandTotalSum.toFixed(2),
    ];
    doc.font('Helvetica-Bold').fontSize(sumFontSize);
    const maxTotH = Math.max(
      sumFontSize + 2,
      ...sumCols.map((c, ci) =>
        totVals[ci] ? doc.heightOfString(totVals[ci], { width: Math.max(10, c.width - sumPadX * 2) }) : 0,
      ),
    );
    const totRowH = Math.max(22, Math.ceil(maxTotH) + sumPadY * 2);

    if (doc.y + totRowH + 115 > doc.page.height - margin) {
      doc.addPage({ size: 'A4', margin });
      doc.y = margin;
    }
    const ty = doc.y;
    doc.rect(left, ty, pageW, totRowH).fill(palette.tint);
    drawSumGrid(ty, totRowH, palette.border);
    let tx = left;
    sumCols.forEach((c, ci) => {
      if (totVals[ci]) {
        doc
          .font('Helvetica-Bold')
          .fontSize(sumFontSize)
          .fillColor(palette.primary)
          .text(totVals[ci], tx + sumPadX, ty + sumPadY, {
            width: Math.max(10, c.width - sumPadX * 2),
            align: c.align,
          });
      }
      tx += c.width;
    });
    doc.y = ty + totRowH + 14;

    // Consolidated Totals Box + Amount in Words
    const boxY = doc.y;
    const wordsW = pageW * 0.50;
    const cardX = left + pageW * 0.53;
    const sumBoxW = pageW * 0.47;
    const hasBalance = totalBalanceSum > 0.01;
    const sumBoxH = hasBalance ? 106 : 78;

    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#0f172a')
      .text('Total Amount in Words: ', left, boxY + 4, { width: wordsW, continued: true })
      .font('Helvetica')
      .fillColor('#334155')
      .text(numberToWordsINR(grandTotalSum));

    doc.roundedRect(cardX, boxY, sumBoxW, sumBoxH, 5).fillAndStroke(palette.soft, palette.border);
    let cy = boxY + 10;
    const lw = sumBoxW * 0.52;
    const vw = sumBoxW - 20 - lw;
    const addSumLine = (lbl: string, val: string, bold = false, color = '#0f172a') => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).fillColor(color);
      doc.text(lbl, cardX + 10, cy, { width: lw });
      doc.text(val, cardX + 10 + lw, cy, { width: vw, align: 'right' });
      cy += 15;
    };
    addSumLine('Total Amount (Excl. GST):', fmtCurr(totalAmountSum));
    addSumLine('Total GST:', fmtCurr(totalGstSum));
    doc.moveTo(cardX + 10, cy - 2).lineTo(cardX + sumBoxW - 10, cy - 2).strokeColor(palette.border).lineWidth(0.75).stroke();
    cy += 3;
    addSumLine('Grand Total Amount:', fmtCurr(grandTotalSum), true, palette.primary);
    if (hasBalance) {
      addSumLine('Total Paid:', fmtCurr(totalPaidSum), false, '#047857');
      addSumLine('Total Balance Due:', fmtCurr(totalBalanceSum), true, '#be123c');
    }

    doc.end();
  });
}
