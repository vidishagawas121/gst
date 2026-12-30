import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ICompany } from '../models/Company.js';
import { IDocumentLineItem } from '../models/DocumentLineItem.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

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
  INDIGO: { primary: '#3730a3', dark: '#312e81', accent: '#6366f1', tint: '#e0e7ff', soft: '#eef2ff', border: '#c7d2fe' },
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

export async function generateDocumentPdfBuffer(
  docData: PrintableDocument,
  company: CompanyPrintInfo | ICompany | null,
  paperSize: PaperSizeOption = 'A4',
  printOptions?: PdfPrintOptions,
): Promise<Buffer> {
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
    // Keep '@' literal in pa= because Indian UPI scanners reject '%40'
    let upiUri = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(cleanPayee)}&cu=INR&am=${qrAmount.toFixed(2)}`;
    if (cleanNote) upiUri += `&tn=${encodeURIComponent(cleanNote)}`;
    try {
      qrBuf = await QRCode.toBuffer(upiUri, { type: 'png', width: 240, margin: 2, errorCorrectionLevel: 'M' });
    } catch {
      qrBuf = null;
    }
  }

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
      doc.font('Helvetica').fontSize(7).text(`No: ${docData.docNumber} | ${new Date(docData.docDate).toLocaleDateString('en-IN')}`, { width: w });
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
        doc.fontSize(7).text(`Taxable: INR ${docData.taxableTotal.toFixed(2)}`, { width: w, align: 'right' });
        const halfCgst = docData.cgstTotal > 0 ? docData.cgstTotal : docData.igstTotal / 2;
        const halfSgst = docData.sgstTotal > 0 ? docData.sgstTotal : docData.igstTotal / 2;
        if (halfCgst > 0) doc.text(`CGST: INR ${halfCgst.toFixed(2)}`, { width: w, align: 'right' });
        if (halfSgst > 0) doc.text(`SGST: INR ${halfSgst.toFixed(2)}`, { width: w, align: 'right' });
        const totalTax = halfCgst + halfSgst;
        if (totalTax > 0) doc.text(`Total GST: INR ${totalTax.toFixed(2)}`, { width: w, align: 'right' });
      }
      doc.font('Helvetica-Bold').fontSize(9).text(`TOTAL: INR ${docData.grandTotal.toFixed(2)}`, { width: w, align: 'right' });
      if (docData.paymentSplits && docData.paymentSplits.length > 0) {
        const splitText = docData.paymentSplits
          .filter((s) => Number(s.amount) > 0)
          .map((s) => `${s.mode}: INR ${Number(s.amount).toFixed(2)}`)
          .join(' | ');
        if (splitText) doc.font('Helvetica').fontSize(6.5).text(splitText, { width: w, align: 'right' });
      } else if (docData.paymentMode) {
        doc.font('Helvetica').fontSize(6.5).text(`Mode: ${docData.paymentMode}${docData.paymentReference ? ` (${docData.paymentReference})` : ''}`, { width: w, align: 'right' });
      }
      if (typeof docData.balanceAmount === 'number' && docData.balanceAmount > 0) {
        doc.font('Helvetica-Bold').fontSize(7).text(`Balance Due: INR ${docData.balanceAmount.toFixed(2)}`, { width: w, align: 'right' });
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
        doc.font('Helvetica-Bold').fontSize(7).text(`Payable: INR ${qrAmount.toFixed(2)}`, { align: 'center', width: w });
      }
      doc.moveDown(0.4);
      doc.font('Helvetica').fontSize(7).text('Thank you! Visit Again.', { align: 'center', width: w });
      doc.end();
    });
  }

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: paperSize,
      margin: paperSize === 'A5' ? 24 : 36,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageW = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const left = doc.page.margins.left;
    const isSmall = paperSize === 'A5';
    const styleKey: BillTemplateStyle = printOptions?.templateStyle || 'CLASSIC';
    const colorKey: BillThemeColor = printOptions?.themeColor || 'NAVY';
    const palette = PDF_COLOR_THEMES[colorKey] || PDF_COLOR_THEMES.NAVY;

    if (styleKey === 'MODERN' || styleKey === 'ELEGANT') {
      doc.rect(0, 0, doc.page.width, styleKey === 'ELEGANT' ? 6 : 8).fill(palette.primary);
    } else if (styleKey === 'DUAL_RIBBON') {
      const splitX = doc.page.width * 0.64;
      doc.polygon([0, 0], [splitX, 0], [splitX - 24, 14], [0, 14]).fill(palette.primary);
      doc.polygon([splitX + 8, 0], [doc.page.width, 0], [doc.page.width, 14], [splitX - 16, 14]).fill(palette.accent);
    } else if (styleKey === 'ANGULAR_PRO') {
      doc.polygon([0, 0], [doc.page.width * 0.62, 0], [doc.page.width * 0.45, 58], [0, 58]).fill(palette.dark);
      doc.polygon([doc.page.width * 0.56, 0], [doc.page.width, 0], [doc.page.width, 52], [doc.page.width * 0.46, 52]).fill(palette.primary);
      doc.y = Math.max(doc.y, 18);
    } else if (styleKey === 'TRADITIONAL_SLIP') {
      doc.rect(left, 14, pageW, 18).fill(palette.primary);
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .text(
          `${showGst && company?.gstin ? `GSTIN: ${company.gstin}` : 'CASH / CREDIT BILL'}   |   ${company?.state || 'Maharashtra'} (${company?.stateCode || '27'})`,
          left + 8,
          19,
          { width: pageW - 16, align: 'center' },
        );
      doc.y = 38;
    }

    // Header
    if (showCompany) {
      const logoCandidates = [
        path.resolve(__dirname, '../../assets/LOGO.jpg'),
        path.resolve(process.cwd(), 'assets/LOGO.jpg'),
        path.resolve(process.cwd(), '../..', 'LOGO.jpg'),
      ];
      const logoPath = logoCandidates.find((p) => fs.existsSync(p));
      const explicitlyRemovedLogo = hasCustomLogoOverride && !rawLogoSource;
      const useCustomLogo = Boolean(customLogoBuf);
      const useDefaultLogo =
        !explicitlyRemovedLogo && !useCustomLogo && !isCustomName && Boolean(effectiveCompanyName) && Boolean(logoPath);
      const hasLogo = useCustomLogo || useDefaultLogo;
      const logoSize = isSmall ? 38 : 50;
      const headerTopY = doc.y;
      const useWhiteHeaderText = styleKey === 'BOLD' || styleKey === 'ANGULAR_PRO';

      if (styleKey === 'BOLD') {
        const bannerH = isSmall ? 58 : 72;
        doc.rect(left, headerTopY - 6, pageW, bannerH).fill(palette.primary);
      }

      if (useCustomLogo && customLogoBuf) {
        try {
          doc.image(customLogoBuf, left + (useWhiteHeaderText ? 8 : 0), headerTopY, { fit: [logoSize, logoSize] });
        } catch {
          // ignore invalid image
        }
      } else if (useDefaultLogo && logoPath) {
        try {
          doc.image(logoPath, left + (useWhiteHeaderText ? 8 : 0), headerTopY, { width: isSmall ? 36 : 48 });
        } catch {
          // ignore invalid image
        }
      }

      const textX = hasLogo ? left + (isSmall ? 52 : 66) : left + (useWhiteHeaderText ? 10 : 0);
      const textW = hasLogo ? pageW - (isSmall ? 58 : 74) : pageW - (useWhiteHeaderText ? 20 : 0);

      if (effectiveCompanyName) {
        doc
          .font('Helvetica-Bold')
          .fontSize(isSmall ? 12 : 16)
          .fillColor(useWhiteHeaderText ? '#ffffff' : palette.primary)
          .text(effectiveCompanyName, textX, doc.y, {
            width: textW,
            align: styleKey === 'DUAL_RIBBON' || styleKey === 'TRADITIONAL_SLIP' ? 'center' : 'left',
          });
      }
      if (styleKey === 'FREIGHT_GRID' && effectiveCompanyAddress) {
        doc.rect(textX, doc.y + 2, textW, 15).fill(palette.primary);
        doc
          .font('Helvetica-Bold')
          .fontSize(isSmall ? 7 : 8)
          .fillColor('#ffffff')
          .text(effectiveCompanyAddress, textX + 6, doc.y + 5, { width: textW - 12 });
        doc.y += 6;
      } else if (effectiveCompanyAddress) {
        doc
          .font('Helvetica')
          .fontSize(isSmall ? 7 : 8.5)
          .fillColor(useWhiteHeaderText ? '#e2e8f0' : '#334155')
          .text(effectiveCompanyAddress, textX, doc.y + 2, {
            width: textW,
            align: styleKey === 'DUAL_RIBBON' || styleKey === 'TRADITIONAL_SLIP' ? 'center' : 'left',
          });
      }
      if (showGst && styleKey !== 'TRADITIONAL_SLIP') {
        doc
          .font('Helvetica')
          .fontSize(isSmall ? 7 : 8.5)
          .fillColor(useWhiteHeaderText ? '#f1f5f9' : '#334155')
          .text(
            `GSTIN: ${company?.gstin || 'N/A'} | State: ${company?.state || 'Maharashtra'} (${company?.stateCode || '27'})`,
            textX,
            doc.y + 1,
            {
              width: textW,
              align: styleKey === 'DUAL_RIBBON' ? 'center' : 'left',
            },
          );
      }
      if (hasLogo || useWhiteHeaderText) {
        doc.y = Math.max(doc.y, headerTopY + (useWhiteHeaderText ? (isSmall ? 54 : 66) : logoSize + 4));
      }
      doc.moveDown(0.5);
    }
    const effectiveTitle = showGst ? docData.title : docData.title.replace(/Tax Invoice/i, 'Bill / Cash Memo');
    if (styleKey === 'MINIMAL') {
      doc
        .fillColor(palette.primary)
        .font('Helvetica-Bold')
        .fontSize(isSmall ? 10 : 12)
        .text(effectiveTitle.toUpperCase(), left, doc.y, { align: 'left', width: pageW });
      doc.moveTo(left, doc.y + 2).lineTo(left + pageW, doc.y + 2).strokeColor(palette.primary).lineWidth(1.2).stroke();
      doc.y += 6;
    } else if (styleKey === 'ELEGANT') {
      doc
        .rect(left, doc.y, pageW, 20)
        .fill(palette.soft)
        .strokeColor(palette.primary)
        .lineWidth(1)
        .stroke();
      doc
        .fillColor(palette.primary)
        .font('Helvetica-Bold')
        .fontSize(isSmall ? 9 : 10)
        .text(effectiveTitle.toUpperCase(), left, doc.y + 5, { align: 'center', width: pageW });
      doc.y += 4;
    } else {
      doc
        .rect(left, doc.y, pageW, 18)
        .fill(palette.primary)
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(isSmall ? 9 : 10)
        .text(effectiveTitle.toUpperCase(), left, doc.y + 4, { align: 'center', width: pageW });
    }

    doc.moveDown(0.8);
    doc.fillColor('#0f172a').font('Helvetica').fontSize(isSmall ? 7.5 : 8.5);

    const metaY = doc.y;
    doc.font('Helvetica-Bold').text(`${docData.partyLabel}:`, left, metaY);
    doc.font('Helvetica').text(docData.partyName, left, doc.y + 1, { width: pageW * 0.52 });
    if (docData.partyAddress) doc.text(docData.partyAddress, { width: pageW * 0.52 });
    if (showGst && docData.partyGstin) doc.text(`GSTIN: ${docData.partyGstin}`);
    if (showGst && docData.partyState) doc.text(`State: ${docData.partyState} (${docData.partyStateCode || ''})`);
    const leftEndY = doc.y;

    const rightX = left + pageW * 0.56;
    doc.font('Helvetica-Bold').text(`No: ${docData.docNumber}`, rightX, metaY);
    doc.font('Helvetica').text(`Date: ${new Date(docData.docDate).toLocaleDateString('en-IN')}`, rightX, doc.y + 2);
    if (docData.paymentMode) {
      doc.text(
        `Mode: ${docData.paymentMode}${docData.paymentReference ? ` (${docData.paymentReference})` : ''}`,
        rightX,
        doc.y + 2,
      );
    }
    if (docData.vehicleNo) doc.text(`Vehicle: ${docData.vehicleNo}`, rightX, doc.y + 2);
    if (docData.transport) doc.text(`Transport: ${docData.transport}`, rightX, doc.y + 2);
    if (docData.site) doc.text(`Site: ${docData.site}`, rightX, doc.y + 2);

    doc.y = Math.max(leftEndY, doc.y) + 8;

    // Consignee if present
    if (showConsignee && docData.consigneeName) {
      doc
        .font('Helvetica-Bold')
        .fontSize(isSmall ? 7 : 8)
        .text(
          `Consignee: ${docData.consigneeName} ${showGst && docData.consigneeGstin ? `(GSTIN: ${docData.consigneeGstin})` : ''}`,
          left,
        );
      if (docData.consigneeAddress) doc.font('Helvetica').text(docData.consigneeAddress, left);
      doc.moveDown(0.4);
    }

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

    // Dynamic Items Table Columns (Tally-style hiding HSN/GST%/Size when toggled off)
    type ColDef = { header: string; width: number; align: 'left' | 'right'; val: (it: IDocumentLineItem, idx: number) => string };
    const baseCols: ColDef[] = [
      { header: '#', width: isSmall ? 18 : 24, align: 'left', val: (_it, idx) => String(idx + 1) },
      { header: 'Description', width: isSmall ? 120 : 170, align: 'left', val: (it) => formatItemDescription(it) },
    ];
    if (showHsn) {
      baseCols.push({ header: 'HSN', width: isSmall ? 40 : 54, align: 'left', val: (it) => it.hsnCode || '-' });
    }
    if (showSize) {
      baseCols.push({
        header: 'Sqft/Mtr',
        width: isSmall ? 42 : 52,
        align: 'right',
        val: (it) => (Number(it.sqMtr || 0) > 0 ? Number(it.sqMtr).toFixed(2) : '-'),
      });
    }
    baseCols.push(
      { header: 'Unit', width: isSmall ? 32 : 42, align: 'left', val: (it) => it.unit || '-' },
      { header: 'Qty', width: isSmall ? 26 : 38, align: 'right', val: (it) => String(it.quantity) },
      { header: 'Rate', width: isSmall ? 40 : 54, align: 'right', val: (it) => it.rate.toFixed(2) },
    );
    if (showGst) {
      baseCols.push({ header: 'GST%', width: isSmall ? 26 : 36, align: 'right', val: (it) => `${it.gstPercent}%` });
    }
    baseCols.push({ header: 'Total', width: isSmall ? 48 : 68, align: 'right', val: (it) => it.totalAmount.toFixed(2) });

    const usedWithoutDesc = baseCols.reduce((s, c, i) => (i === 1 ? s : s + c.width), 0);
    baseCols[1].width = Math.max(80, pageW - usedWithoutDesc);

    const drawTableHeader = () => {
      const y = doc.y;
      const darkHdr =
        styleKey === 'MODERN' ||
        styleKey === 'BOLD' ||
        styleKey === 'DUAL_RIBBON' ||
        styleKey === 'ANGULAR_PRO';
      const headerBg = darkHdr
        ? palette.primary
        : styleKey === 'MINIMAL' || styleKey === 'FREIGHT_GRID'
          ? palette.soft
          : palette.tint;
      const headerTxt = darkHdr ? '#ffffff' : palette.dark;
      doc.rect(left, y, pageW, 16).fill(headerBg);
      if (styleKey === 'FREIGHT_GRID' || styleKey === 'TRADITIONAL_SLIP') {
        doc.rect(left, y, pageW, 16).strokeColor(palette.dark).lineWidth(0.75).stroke();
      }
      doc.fillColor(headerTxt).font('Helvetica-Bold').fontSize(isSmall ? 6.5 : 8);
      let x = left + 2;
      baseCols.forEach((c) => {
        doc.text(c.header, x, y + 4, {
          width: c.width - 4,
          align: c.align,
        });
        x += c.width;
      });
      doc.y = y + 18;
    };

    drawTableHeader();

    doc.font('Helvetica').fontSize(isSmall ? 6.5 : 8);
    docData.items.forEach((item, idx) => {
      const cellTexts = baseCols.map((c) => c.val(item, idx));
      const minRowTextH = isSmall ? 10 : 11;
      const maxTextH = Math.max(
        minRowTextH,
        ...baseCols.map((c, colIdx) => doc.heightOfString(cellTexts[colIdx], { width: c.width - 4 })),
      );
      const rowH = Math.ceil(maxTextH) + (isSmall ? 5 : 6);

      if (doc.y + rowH > doc.page.height - 130) {
        doc.addPage();
        drawTableHeader();
        doc.font('Helvetica').fontSize(isSmall ? 6.5 : 8);
      }
      const rowY = doc.y;
      if (styleKey === 'COMPACT' && idx % 2 === 1) {
        doc.rect(left, rowY - 2, pageW, rowH).fill(palette.soft);
      }
      doc.fillColor('#0f172a');
      let x = left + 2;
      baseCols.forEach((c, colIdx) => {
        doc.text(cellTexts[colIdx], x, rowY, {
          width: c.width - 4,
          align: c.align,
        });
        x += c.width;
      });
      doc.y = rowY + rowH;
      doc.moveTo(left, doc.y - 2).lineTo(left + pageW, doc.y - 2).strokeColor(palette.border).lineWidth(0.5).stroke();
    });

    doc.moveDown(0.5);

    const pdfTaxRates = Array.from(
      new Set((docData.items || []).map((it) => Number(it.gstPercent || 0)).filter((r) => r > 0)),
    );
    const pdfHalfPct = pdfTaxRates.length === 1 ? pdfTaxRates[0] / 2 : null;
    const pdfCgstLabel = pdfHalfPct !== null ? `CGST (${pdfHalfPct}%)` : 'CGST';
    const pdfSgstLabel = pdfHalfPct !== null ? `SGST (${pdfHalfPct}%)` : 'SGST';

    if (showGst && docData.slabBreakdown && docData.slabBreakdown.length > 0) {
      if (doc.y > doc.page.height - 150) doc.addPage();
      const sCols = [
        { header: 'GST Slab', width: isSmall ? 54 : 74, align: 'left' as const },
        { header: 'Taxable', width: isSmall ? 84 : 120, align: 'right' as const },
        { header: pdfCgstLabel, width: isSmall ? 80 : 112, align: 'right' as const },
        { header: pdfSgstLabel, width: isSmall ? 80 : 112, align: 'right' as const },
        { header: 'Total GST', width: 0, align: 'right' as const },
      ];
      const fixedSum = sCols.slice(0, 4).reduce((sum, c) => sum + c.width, 0);
      sCols[4].width = Math.max(66, pageW - fixedSum);

      const slabHdrY = doc.y;
      doc.rect(left, slabHdrY, pageW, 14).fill('#f1f5f9');
      doc.fillColor('#334155').font('Helvetica-Bold').fontSize(isSmall ? 6.5 : 7.5);
      let sx = left + 2;
      sCols.forEach((c) => {
        doc.text(c.header, sx, slabHdrY + 3, { width: c.width - 4, align: c.align });
        sx += c.width;
      });
      doc.y = slabHdrY + 16;

      doc.font('Helvetica').fontSize(isSmall ? 6.5 : 7.5).fillColor('#0f172a');
      docData.slabBreakdown.forEach((s) => {
        const sy = doc.y;
        const cgstAmt = s.cgstAmount > 0 ? s.cgstAmount : s.igstAmount / 2;
        const sgstAmt = s.sgstAmount > 0 ? s.sgstAmount : s.igstAmount / 2;
        const vals = [
          `${s.gstPercent}%`,
          s.taxableValue.toFixed(2),
          cgstAmt.toFixed(2),
          sgstAmt.toFixed(2),
          s.taxAmount.toFixed(2),
        ];
        let xPos = left + 2;
        sCols.forEach((c, idx) => {
          doc.text(vals[idx], xPos, sy, { width: c.width - 4, align: c.align });
          xPos += c.width;
        });
        doc.y = sy + (isSmall ? 12 : 14);
        doc.moveTo(left, doc.y - 2).lineTo(left + pageW, doc.y - 2).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
      });
      doc.moveDown(0.5);
    }

    const sumX = left + pageW * 0.56;
    const labelW = 100;
    const valW = pageW * 0.44 - labelW;

    const addSummaryRow = (label: string, val: number, bold = false) => {
      const y = doc.y;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(isSmall ? 7.5 : 8.5);
      doc.text(label, sumX, y, { width: labelW });
      doc.text(`INR ${val.toFixed(2)}`, sumX + labelW, y, { width: valW, align: 'right' });
      doc.y = y + 13;
    };

    if (showGst) {
      const cgstOut = docData.cgstTotal > 0 ? docData.cgstTotal : docData.igstTotal / 2;
      const sgstOut = docData.sgstTotal > 0 ? docData.sgstTotal : docData.igstTotal / 2;
      const gstOut = cgstOut + sgstOut;
      addSummaryRow('Taxable Value:', docData.taxableTotal);
      if (cgstOut > 0) addSummaryRow(`${pdfCgstLabel}:`, cgstOut);
      if (sgstOut > 0) addSummaryRow(`${pdfSgstLabel}:`, sgstOut);
      if (gstOut > 0) addSummaryRow('Total GST:', gstOut, true);
    } else {
      addSummaryRow('Sub Total:', docData.taxableTotal);
    }
    if (docData.cartage) addSummaryRow('Cartage / Freight:', docData.cartage);
    if (docData.roundOff) addSummaryRow('Round Off:', docData.roundOff);
    addSummaryRow('Grand Total:', docData.grandTotal, true);
    if (typeof docData.paidAmount === 'number' && docData.paidAmount > 0 && docData.paidAmount < docData.grandTotal) {
      addSummaryRow('Paid Amount:', docData.paidAmount);
      addSummaryRow('Balance Due:', docData.balanceAmount ?? Math.max(0, docData.grandTotal - docData.paidAmount), true);
    }

    if (docData.paymentSplits && docData.paymentSplits.length > 0) {
      doc.moveDown(0.3);
      const splitParts = docData.paymentSplits
        .filter((s) => Number(s.amount) > 0)
        .map((s) => `${s.mode}: INR ${Number(s.amount).toFixed(2)}${s.referenceNo ? ` (${s.referenceNo})` : ''}`)
        .join('  |  ');
      if (splitParts) {
        doc.font('Helvetica').fontSize(isSmall ? 6.5 : 7.5).text(`Payment Split: ${splitParts}`, left, doc.y, { width: pageW });
      }
    }

    doc.moveDown(0.4);
    doc
      .font('Helvetica-Bold')
      .fontSize(isSmall ? 7 : 8)
      .text(`Amount in Words: ${docData.amountInWords}`, left, doc.y, { width: pageW });

    if (showBank && company?.bankDetails) {
      doc.moveDown(0.4);
      doc.font('Helvetica').fontSize(isSmall ? 6.5 : 7.5).text(`Bank Details: ${company.bankDetails}`, left);
    }

    if (docData.note) {
      doc.moveDown(0.2);
      doc.font('Helvetica').fontSize(isSmall ? 6.5 : 7.5).text(`Note: ${docData.note}`, left);
    }

    doc.moveDown(0.9);
    const qrSize = isSmall ? 64 : 76;
    if (qrBuf && doc.y > doc.page.height - 130) {
      doc.addPage();
    }
    const footerStartY = doc.y;

    if (qrBuf) {
      doc.font('Helvetica-Bold').fontSize(isSmall ? 7 : 8).fillColor('#0f2942').text('Scan & Pay via UPI', left, footerStartY);
      const qrImgY = footerStartY + 12;
      doc.image(qrBuf, left, qrImgY, { fit: [qrSize, qrSize] });
      const infoX = left + qrSize + 10;
      const infoW = pageW * 0.54 - qrSize - 10;
      doc.font('Helvetica-Bold').fontSize(isSmall ? 6.5 : 7.5).fillColor('#0f172a').text(`UPI ID: ${upiId}`, infoX, qrImgY + 8, { width: infoW });
      doc.font('Helvetica').fontSize(isSmall ? 6.5 : 7.5).fillColor('#334155').text(`Payable: INR ${qrAmount.toFixed(2)}`, infoX, qrImgY + 20, { width: infoW });
      doc.font('Helvetica').fontSize(isSmall ? 6 : 6.5).fillColor('#64748b').text('GPay · PhonePe · Paytm · Any UPI', infoX, qrImgY + 32, { width: infoW });
    }

    const signY = qrBuf ? footerStartY + 18 : footerStartY;
    if (showCompany && effectiveCompanyName) {
      const signText = isCustomName
        ? `For ${customCompanyName}`
        : company?.signatoryLabel || `For ${company?.name || 'Company'}`;
      doc
        .font('Helvetica-Bold')
        .fontSize(isSmall ? 7 : 8)
        .fillColor('#0f172a')
        .text(signText, left, signY, {
          width: pageW,
          align: 'right',
        });
    }
    doc.font('Helvetica').fontSize(isSmall ? 7 : 8).fillColor('#475569').text('Authorised Signatory', left, (qrBuf ? signY + 24 : doc.y + 18), { width: pageW, align: 'right' });

    doc.end();
  });
}
