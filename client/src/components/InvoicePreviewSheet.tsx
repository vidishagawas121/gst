import React from 'react';
import { ImagePlus, Palette, QrCode, Sparkles, X } from 'lucide-react';
import { formatDateIN, formatINR } from '../lib/format';

export type BillTemplateStyle = 'CLASSIC' | 'MODERN' | 'MINIMAL' | 'BOLD' | 'COMPACT' | 'ELEGANT';
export type BillThemeColor = 'NAVY' | 'TEAL' | 'INDIGO' | 'BURGUNDY' | 'AMBER' | 'CHARCOAL';

export const BILL_STYLES: Array<{
  id: BillTemplateStyle;
  label: string;
  desc: string;
}> = [
  { id: 'CLASSIC', label: 'Classic Boxed', desc: 'Traditional Tally / GST layout' },
  { id: 'MODERN', label: 'Modern Stripe', desc: 'Top accent bar & colored table header' },
  { id: 'BOLD', label: 'Bold Banner', desc: 'Full solid colored letterhead banner' },
  { id: 'MINIMAL', label: 'Clean Minimal', desc: 'Light studio lines & open spacing' },
  { id: 'COMPACT', label: 'Compact Ledger', desc: 'Striped rows for dense item lists' },
  { id: 'ELEGANT', label: 'Executive Frame', desc: 'Framed border & tinted summary card' },
];

export const BILL_COLORS: Array<{
  id: BillThemeColor;
  label: string;
  primary: string;
  tint: string;
  soft: string;
  border: string;
  textOnPrimary: string;
}> = [
  {
    id: 'NAVY',
    label: 'Classic Navy',
    primary: '#0f2942',
    tint: '#dbeafe',
    soft: '#f8fafc',
    border: '#bfdbfe',
    textOnPrimary: '#ffffff',
  },
  {
    id: 'TEAL',
    label: 'Emerald Teal',
    primary: '#0d6e66',
    tint: '#ccfbf1',
    soft: '#f0fdfa',
    border: '#99f6e4',
    textOnPrimary: '#ffffff',
  },
  {
    id: 'INDIGO',
    label: 'Royal Indigo',
    primary: '#4338ca',
    tint: '#e0e7ff',
    soft: '#eef2ff',
    border: '#c7d2fe',
    textOnPrimary: '#ffffff',
  },
  {
    id: 'BURGUNDY',
    label: 'Crimson Ruby',
    primary: '#9f1239',
    tint: '#ffe4e6',
    soft: '#fff1f2',
    border: '#fecdd3',
    textOnPrimary: '#ffffff',
  },
  {
    id: 'AMBER',
    label: 'Saffron Gold',
    primary: '#b45309',
    tint: '#fef3c7',
    soft: '#fffbeb',
    border: '#fde68a',
    textOnPrimary: '#ffffff',
  },
  {
    id: 'CHARCOAL',
    label: 'Charcoal Ink',
    primary: '#1e293b',
    tint: '#e2e8f0',
    soft: '#f8fafc',
    border: '#cbd5e1',
    textOnPrimary: '#ffffff',
  },
];

export function getBillColorPalette(colorId?: BillThemeColor) {
  return BILL_COLORS.find((c) => c.id === colorId) || BILL_COLORS[0];
}

export interface BillPrintConfigState {
  showGst: boolean;
  showHsn: boolean;
  showSize: boolean;
  showConsignee: boolean;
  showBank: boolean;
  showCompany: boolean;
  showQr: boolean;
  templateStyle: BillTemplateStyle;
  themeColor: BillThemeColor;
  customCompanyName: string | null;
  customCompanyAddress: string | null;
  customLogo: string | null;
}

export const BillStyleSelector: React.FC<{
  templateStyle: BillTemplateStyle;
  themeColor: BillThemeColor;
  onChangeStyle: (style: BillTemplateStyle) => void;
  onChangeColor: (color: BillThemeColor) => void;
  compact?: boolean;
}> = ({ templateStyle, themeColor, onChangeStyle, onChangeColor, compact = false }) => {
  const palette = getBillColorPalette(themeColor);
  return (
    <div className={`space-y-3 ${compact ? 'text-xs' : 'text-xs'}`}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="flex items-center gap-1.5 font-bold text-slate-700 uppercase tracking-wider text-[11px]">
          <Sparkles className="w-3.5 h-3.5" style={{ color: palette.primary }} />
          Bill Style (6 Designs)
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1 font-bold text-slate-700 uppercase tracking-wider text-[11px]">
            <Palette className="w-3.5 h-3.5" style={{ color: palette.primary }} />
            Color:
          </span>
          {BILL_COLORS.map((c) => {
            const active = c.id === themeColor;
            return (
              <button
                key={c.id}
                type="button"
                title={c.label}
                onClick={() => onChangeColor(c.id)}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full border text-[11px] font-medium cursor-pointer transition ${
                  active ? 'bg-white shadow-xs ring-2 font-bold text-slate-900' : 'bg-white/80 border-slate-200 text-slate-600 hover:bg-white'
                }`}
                style={active ? { borderColor: c.primary, boxShadow: `0 0 0 2px ${c.tint}` } : undefined}
              >
                <span className="w-3 h-3 rounded-full shrink-0 border border-black/10" style={{ backgroundColor: c.primary }} />
                <span className="hidden sm:inline">{c.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {BILL_STYLES.map((st) => {
          const active = st.id === templateStyle;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => onChangeStyle(st.id)}
              className={`text-left p-2 rounded-xl border transition cursor-pointer ${
                active ? 'bg-white shadow-xs' : 'bg-white/70 border-slate-200 hover:bg-white hover:border-slate-300'
              }`}
              style={
                active
                  ? { borderColor: palette.primary, boxShadow: `0 0 0 2px ${palette.tint}` }
                  : undefined
              }
            >
              {/* Tiny visual schematic preview of the layout */}
              <div className="h-5 w-full rounded bg-slate-100 mb-1.5 overflow-hidden p-0.5 flex flex-col gap-0.5">
                {st.id === 'BOLD' && (
                  <>
                    <div className="h-2 w-full rounded-xs" style={{ backgroundColor: palette.primary }} />
                    <div className="h-1 w-3/4 bg-slate-300 rounded-xs" />
                  </>
                )}
                {st.id === 'MODERN' && (
                  <>
                    <div className="h-1 w-full rounded-xs" style={{ backgroundColor: palette.primary }} />
                    <div className="h-1.5 w-full rounded-xs" style={{ backgroundColor: palette.tint }} />
                  </>
                )}
                {st.id === 'MINIMAL' && (
                  <>
                    <div className="h-1 w-1/2 rounded-xs" style={{ backgroundColor: palette.primary }} />
                    <div className="h-px w-full" style={{ backgroundColor: palette.primary }} />
                    <div className="h-1 w-full bg-slate-200 rounded-xs mt-0.5" />
                  </>
                )}
                {st.id === 'CLASSIC' && (
                  <>
                    <div className="flex justify-between items-center">
                      <div className="h-1.5 w-1/2 bg-slate-400 rounded-xs" />
                      <div className="h-2 w-1/3 rounded-xs" style={{ backgroundColor: palette.primary }} />
                    </div>
                    <div className="h-1.5 w-full rounded-xs" style={{ backgroundColor: palette.tint }} />
                  </>
                )}
                {st.id === 'COMPACT' && (
                  <>
                    <div className="h-1 w-full rounded-xs" style={{ backgroundColor: palette.primary }} />
                    <div className="h-1 w-full" style={{ backgroundColor: palette.soft }} />
                    <div className="h-1 w-full bg-slate-200" />
                  </>
                )}
                {st.id === 'ELEGANT' && (
                  <div className="h-full w-full border rounded-xs p-0.5 flex flex-col justify-between" style={{ borderColor: palette.primary }}>
                    <div className="h-1 w-2/3 rounded-xs" style={{ backgroundColor: palette.primary }} />
                    <div className="h-1 w-full rounded-xs" style={{ backgroundColor: palette.tint }} />
                  </div>
                )}
              </div>
              <div className="font-bold text-[11px] text-slate-900 truncate">{st.label}</div>
              <div className="text-[10px] text-slate-500 truncate">{st.desc}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface InvoicePreviewSheetProps {
  inv: any;
  company: any;
  printCfg: BillPrintConfigState;
  paperSize?: 'A4' | 'A5' | '80MM' | '58MM';
  displayCompanyName: string;
  displayCompanyAddress: string;
  effectiveLogo: string;
  qrDataUrl?: string;
  effectiveUpiId?: string;
  qrPayableAmount?: number;
  upiUri?: string;
  editableHeader?: {
    onChangeName: (val: string) => void;
    onChangeAddress: (val: string) => void;
    onClickLogo: () => void;
    onRemoveLogo: () => void;
  };
}

export const InvoicePreviewSheet: React.FC<InvoicePreviewSheetProps> = ({
  inv,
  company,
  printCfg,
  paperSize = 'A4',
  displayCompanyName,
  displayCompanyAddress,
  effectiveLogo,
  qrDataUrl,
  effectiveUpiId,
  qrPayableAmount = 0,
  upiUri,
  editableHeader,
}) => {
  const palette = getBillColorPalette(printCfg.themeColor);
  const styleKey = printCfg.templateStyle || 'CLASSIC';
  const isCustomCompany = Boolean(
    displayCompanyName.trim() && displayCompanyName.trim() !== (company?.name || '').trim(),
  );

  const isBold = styleKey === 'BOLD';
  const isModern = styleKey === 'MODERN';
  const isMinimal = styleKey === 'MINIMAL';
  const isCompact = styleKey === 'COMPACT';
  const isElegant = styleKey === 'ELEGANT';
  const isThermal = paperSize === '80MM' || paperSize === '58MM';

  const containerWidth = isThermal
    ? paperSize === '58MM'
      ? 'max-w-xs text-xs'
      : 'max-w-sm text-xs'
    : paperSize === 'A5'
      ? 'max-w-xl text-xs'
      : 'max-w-4xl text-sm';

  const containerFrameStyle: React.CSSProperties = isElegant
    ? { borderTop: `5px solid ${palette.primary}`, borderColor: palette.border }
    : isModern
      ? { borderTop: `6px solid ${palette.primary}` }
      : isBold
        ? { borderColor: palette.primary }
        : {};

  const tableHeaderStyle: React.CSSProperties =
    isModern || isBold
      ? { backgroundColor: palette.primary, color: '#ffffff' }
      : isMinimal
        ? { backgroundColor: '#ffffff', color: palette.primary, borderBottom: `2px solid ${palette.primary}` }
        : { backgroundColor: palette.tint, color: palette.primary };

  return (
    <div
      className={`print-container bg-white rounded-xl border shadow-xs mx-auto overflow-hidden ${containerWidth} ${
        isElegant ? 'border-2' : 'border-slate-200/90'
      }`}
      style={containerFrameStyle}
    >
      {/* BOLD full-bleed header banner */}
      {isBold && (
        <div
          className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row print:flex-row justify-between items-start gap-3"
          style={{ backgroundColor: palette.primary, color: '#ffffff' }}
        >
          <div className="flex items-start gap-3 min-w-0 flex-1">
            {printCfg.showCompany && effectiveLogo && (
              <div className="bg-white rounded-lg p-1 shrink-0">
                <img src={effectiveLogo} alt="Business logo" className="w-12 h-12 object-contain rounded" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              {editableHeader ? (
                <>
                  <input
                    type="text"
                    value={printCfg.showCompany ? displayCompanyName : ''}
                    onChange={(e) => editableHeader.onChangeName(e.target.value)}
                    placeholder="Enter your business name"
                    className="text-lg font-bold text-white placeholder:text-white/60 bg-transparent border-b border-dashed border-white/40 focus:border-white focus:outline-none print:border-none w-full"
                  />
                  <input
                    type="text"
                    value={printCfg.showCompany ? displayCompanyAddress : ''}
                    onChange={(e) => editableHeader.onChangeAddress(e.target.value)}
                    placeholder="Enter your address"
                    className="text-xs text-white/90 placeholder:text-white/50 bg-transparent border-b border-dashed border-white/30 focus:border-white focus:outline-none print:border-none w-full mt-1"
                  />
                </>
              ) : (
                <>
                  {printCfg.showCompany && displayCompanyName && (
                    <div className="text-lg font-extrabold leading-tight">{displayCompanyName}</div>
                  )}
                  {printCfg.showCompany && displayCompanyAddress && (
                    <div className="text-xs text-white/90 mt-0.5">{displayCompanyAddress}</div>
                  )}
                </>
              )}
              {printCfg.showCompany && printCfg.showGst && (
                <p className="text-xs text-white/90 mt-0.5">
                  GSTIN: <strong>{company?.gstin || 'N/A'}</strong> · State: {company?.state || 'Maharashtra'} (
                  {company?.stateCode || '27'})
                </p>
              )}
            </div>
          </div>
          <div className="text-left sm:text-right print:text-right shrink-0">
            <div className="inline-block px-3 py-1 bg-white text-xs font-extrabold uppercase rounded" style={{ color: palette.primary }}>
              {printCfg.showGst ? 'Tax Invoice' : 'Bill / Cash Memo'}
            </div>
            <div className="font-bold text-white mt-1.5">{inv.invoiceNumber || 'PREVIEW'}</div>
            <div className="text-xs text-white/85">Date: {formatDateIN(inv.invoiceDate)}</div>
            <div className="text-xs text-white/85">
              Mode: {inv.paymentMode}
              {inv.paymentReference ? ` (${inv.paymentReference})` : ''}
            </div>
          </div>
        </div>
      )}

      <div className={isCompact ? 'p-3 sm:p-4' : 'p-3.5 sm:p-6'}>
        {/* Non-BOLD Header */}
        {!isBold && (
          <div
            className={`flex flex-col sm:flex-row print:flex-row justify-between items-start pb-4 mb-4 gap-3 sm:gap-4 ${
              isMinimal ? 'border-b' : 'border-b-2'
            }`}
            style={{ borderColor: palette.primary }}
          >
            <div className="flex-1 min-w-0 flex items-start gap-3">
              {printCfg.showCompany && effectiveLogo ? (
                editableHeader ? (
                  <div className="relative group shrink-0">
                    <button
                      type="button"
                      onClick={editableHeader.onClickLogo}
                      title="Click to change logo"
                      className="block rounded-lg border border-slate-200 bg-white p-1 hover:border-slate-400 cursor-pointer print:border-none print:p-0"
                    >
                      <img src={effectiveLogo} alt="Business logo" className="w-14 h-14 object-contain rounded" />
                    </button>
                    <button
                      type="button"
                      onClick={editableHeader.onRemoveLogo}
                      title="Remove logo from this invoice"
                      className="no-print absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center shadow hover:bg-red-700 cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                ) : (
                  <img
                    src={effectiveLogo}
                    alt="Business logo"
                    className="w-14 h-14 object-contain rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                  />
                )
              ) : (
                editableHeader && (
                  <button
                    type="button"
                    onClick={editableHeader.onClickLogo}
                    title="Click to upload business logo"
                    className="no-print w-16 h-14 shrink-0 border border-dashed border-slate-300 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10px] text-slate-400 hover:border-slate-500 hover:text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>Add Logo</span>
                  </button>
                )
              )}
              <div className="flex-1 min-w-0">
                {editableHeader ? (
                  <>
                    <input
                      type="text"
                      value={printCfg.showCompany ? displayCompanyName : ''}
                      onChange={(e) => editableHeader.onChangeName(e.target.value)}
                      placeholder="Enter your business name"
                      title="Click to edit business name"
                      style={{ color: palette.primary }}
                      className={`text-lg font-bold placeholder:text-slate-400 placeholder:font-medium bg-transparent border-b border-dashed border-slate-200 hover:border-slate-400 focus:outline-none print:border-none print:placeholder-transparent w-full ${
                        !printCfg.showCompany || !displayCompanyName.trim() ? 'print:hidden' : ''
                      }`}
                    />
                    <input
                      type="text"
                      value={printCfg.showCompany ? displayCompanyAddress : ''}
                      onChange={(e) => editableHeader.onChangeAddress(e.target.value)}
                      placeholder="Enter your address"
                      title="Click to edit business address & phone"
                      className={`text-xs text-slate-600 placeholder:text-slate-400 bg-transparent border-b border-dashed border-slate-200 hover:border-slate-400 focus:outline-none print:border-none print:placeholder-transparent w-full mt-1 ${
                        !printCfg.showCompany || !displayCompanyAddress.trim() ? 'print:hidden' : ''
                      }`}
                    />
                  </>
                ) : (
                  <>
                    {printCfg.showCompany && displayCompanyName.trim() && (
                      <div className="text-lg font-extrabold leading-tight" style={{ color: palette.primary }}>
                        {displayCompanyName}
                      </div>
                    )}
                    {printCfg.showCompany && displayCompanyAddress.trim() && (
                      <div className="text-xs text-slate-600 mt-0.5">{displayCompanyAddress}</div>
                    )}
                  </>
                )}
                {printCfg.showCompany && printCfg.showGst && (
                  <p className="text-xs text-slate-700 mt-0.5">
                    GSTIN: <strong>{company?.gstin || 'N/A'}</strong> · State: {company?.state || 'Maharashtra'} (
                    {company?.stateCode || '27'})
                  </p>
                )}
              </div>
            </div>
            <div className="text-left sm:text-right print:text-right shrink-0">
              {isMinimal ? (
                <div className="text-sm font-extrabold uppercase tracking-wider" style={{ color: palette.primary }}>
                  {printCfg.showGst ? 'Tax Invoice' : 'Bill / Cash Memo'}
                </div>
              ) : isElegant ? (
                <div
                  className="inline-block px-3 py-1 text-xs font-bold uppercase rounded-full border"
                  style={{ backgroundColor: palette.soft, color: palette.primary, borderColor: palette.primary }}
                >
                  {printCfg.showGst ? 'Tax Invoice' : 'Bill / Cash Memo'}
                </div>
              ) : (
                <div
                  className="inline-block px-3 py-1 text-white text-xs font-bold uppercase rounded"
                  style={{ backgroundColor: palette.primary }}
                >
                  {printCfg.showGst ? 'Tax Invoice' : 'Bill / Cash Memo'}
                </div>
              )}
              <div className="font-bold text-slate-900 mt-1.5">{inv.invoiceNumber || 'PREVIEW'}</div>
              <div className="text-xs text-slate-600">Date: {formatDateIN(inv.invoiceDate)}</div>
              <div className="text-xs text-slate-600">
                Mode: {inv.paymentMode}
                {inv.paymentReference ? ` (${inv.paymentReference})` : ''}
              </div>
            </div>
          </div>
        )}

        {/* Party & Dispatch Meta Boxes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3 sm:gap-4 mb-4 text-xs">
          <div
            className={`p-3 rounded border ${isMinimal ? 'bg-white' : ''}`}
            style={{
              backgroundColor: isMinimal ? '#ffffff' : palette.soft,
              borderColor: palette.border,
            }}
          >
            <div className="font-bold uppercase text-[10px]" style={{ color: palette.primary }}>
              Bill To
            </div>
            <div className="font-bold text-slate-900 text-sm">{inv.customerName || 'Walk-in / Customer'}</div>
            {inv.billingAddress && <div className="text-slate-600">{inv.billingAddress}</div>}
            {printCfg.showGst && inv.customerGstin && <div>GSTIN: {inv.customerGstin}</div>}
            {printCfg.showGst && (
              <div>
                State: {inv.state} ({inv.stateCode})
              </div>
            )}
          </div>
          <div
            className={`p-3 rounded border ${isMinimal ? 'bg-white' : ''}`}
            style={{
              backgroundColor: isMinimal ? '#ffffff' : palette.soft,
              borderColor: palette.border,
            }}
          >
            <div className="font-bold uppercase text-[10px]" style={{ color: palette.primary }}>
              {printCfg.showConsignee ? 'Dispatch / Consignee' : 'Dispatch Details'}
            </div>
            {printCfg.showConsignee && inv.consigneeName && <div className="font-semibold">{inv.consigneeName}</div>}
            {printCfg.showConsignee && printCfg.showGst && inv.consigneeGstin && (
              <div>Consignee GSTIN: {inv.consigneeGstin}</div>
            )}
            {inv.site && <div>Site: {inv.site}</div>}
            {inv.vehicleNo && <div>Vehicle: {inv.vehicleNo}</div>}
            {inv.transport && <div>Transport: {inv.transport}</div>}
            {inv.dcNo && <div>DC No: {inv.dcNo}</div>}
            {!inv.consigneeName && !inv.site && !inv.vehicleNo && !inv.transport && !inv.dcNo && (
              <div className="text-slate-400">Standard Counter / Delivery</div>
            )}
          </div>
        </div>

        {/* Mobile Item Cards */}
        <div className="sm:hidden print:hidden space-y-2 mb-4">
          {(inv.items || []).map((it: any, idx: number) => (
            <div
              key={idx}
              className="p-2.5 rounded-lg border text-xs space-y-1"
              style={{ borderColor: palette.border, backgroundColor: palette.soft }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-slate-900 min-w-0">
                  <span className="text-slate-400 font-mono mr-1">#{idx + 1}</span>
                  {it.productName || 'Item'}
                </div>
                <div className="font-bold shrink-0" style={{ color: palette.primary }}>
                  {formatINR(it.totalAmount)}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                <span>
                  Qty: <strong>{it.quantity}</strong> × ₹{Number(it.rate || 0).toFixed(2)}
                </span>
                {printCfg.showSize && (
                  <span>{it.sqMtr > 0 ? `${it.sizeA}×${it.sizeB} (${it.sqMtr})` : it.unit}</span>
                )}
              </div>
              {(printCfg.showHsn || printCfg.showGst) && (
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                  {printCfg.showHsn && <span>HSN: {it.hsnCode || '-'}</span>}
                  {printCfg.showGst && (
                    <span>
                      {inv.supplyType === 'INTER_STATE'
                        ? `IGST ${it.igstPercent ?? it.gstPercent}%: ${formatINR(it.igstAmount || 0)}`
                        : `CGST ${it.cgstPercent ?? Number(it.gstPercent || 0) / 2}%: ${formatINR(
                            it.cgstAmount || 0,
                          )} · SGST ${it.sgstPercent ?? Number(it.gstPercent || 0) / 2}%: ${formatINR(
                            it.sgstAmount || 0,
                          )}`}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Desktop & Print Items Table */}
        <div className="hidden sm:block print:block overflow-x-auto mb-4">
          <table className={`w-full text-xs border-collapse min-w-[540px] ${isMinimal ? 'border-b border-slate-200' : 'border border-slate-200'}`}>
            <thead style={tableHeaderStyle}>
              <tr>
                <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-left`}>#</th>
                <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-left`}>Description</th>
                {printCfg.showHsn && (
                  <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-left`}>HSN</th>
                )}
                {printCfg.showSize && (
                  <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>Size / Sq.Mtr</th>
                )}
                <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>Qty</th>
                <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>Rate</th>
                {printCfg.showGst &&
                  (inv.supplyType === 'INTER_STATE' ? (
                    <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>IGST</th>
                  ) : (
                    <>
                      <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>CGST</th>
                      <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>SGST</th>
                    </>
                  ))}
                <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>Total</th>
              </tr>
            </thead>
            <tbody>
              {(inv.items || []).map((it: any, idx: number) => (
                <tr
                  key={idx}
                  style={isCompact && idx % 2 === 1 ? { backgroundColor: palette.soft } : undefined}
                >
                  <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'}`}>
                    {idx + 1}
                  </td>
                  <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} font-medium`}>
                    {it.productName || '-'}
                  </td>
                  {printCfg.showHsn && (
                    <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'}`}>
                      {it.hsnCode || '-'}
                    </td>
                  )}
                  {printCfg.showSize && (
                    <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>
                      {it.sqMtr > 0 ? `${it.sizeA}×${it.sizeB} (${it.sqMtr})` : it.unit}
                    </td>
                  )}
                  <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>
                    {it.quantity}
                  </td>
                  <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>
                    {Number(it.rate || 0).toFixed(2)}
                  </td>
                  {printCfg.showGst &&
                    (inv.supplyType === 'INTER_STATE' ? (
                      <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} text-right whitespace-nowrap`}>
                        {Number(it.igstAmount || 0).toFixed(2)}{' '}
                        <span className="text-[10px] text-slate-500">({it.igstPercent ?? it.gstPercent}%)</span>
                      </td>
                    ) : (
                      <>
                        <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} text-right whitespace-nowrap`}>
                          {Number(it.cgstAmount || 0).toFixed(2)}{' '}
                          <span className="text-[10px] text-slate-500">
                            ({it.cgstPercent ?? Number(it.gstPercent || 0) / 2}%)
                          </span>
                        </td>
                        <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} text-right whitespace-nowrap`}>
                          {Number(it.sgstAmount || 0).toFixed(2)}{' '}
                          <span className="text-[10px] text-slate-500">
                            ({it.sgstPercent ?? Number(it.gstPercent || 0) / 2}%)
                          </span>
                        </td>
                      </>
                    ))}
                  <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} text-right font-semibold`}>
                    {Number(it.totalAmount || 0).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* GST Slab Summary */}
        {printCfg.showGst && inv.slabBreakdown?.length > 0 && (
          <>
            <div className="sm:hidden print:hidden space-y-2 mb-4">
              {inv.slabBreakdown.map((s: any, i: number) => (
                <div key={i} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">{s.gstPercent}% GST Slab</span>
                    <span className="font-bold text-slate-900">Tax: {formatINR(s.taxAmount)}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                    <span>Taxable: {formatINR(s.taxableValue)}</span>
                    <span>
                      {s.igstAmount > 0
                        ? `IGST: ${formatINR(s.igstAmount)}`
                        : `CGST: ${formatINR(s.cgstAmount)} · SGST: ${formatINR(s.sgstAmount)}`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden sm:block print:block overflow-x-auto mb-4">
              <table className="w-full text-[11px] border-collapse border border-slate-200 min-w-[440px]">
                <thead style={{ backgroundColor: palette.soft, color: palette.primary }}>
                  <tr>
                    <th className="border border-slate-200 p-1.5 text-left">GST Slab</th>
                    <th className="border border-slate-200 p-1.5 text-right">Taxable Value</th>
                    <th className="border border-slate-200 p-1.5 text-right">CGST</th>
                    <th className="border border-slate-200 p-1.5 text-right">SGST</th>
                    <th className="border border-slate-200 p-1.5 text-right">IGST</th>
                    <th className="border border-slate-200 p-1.5 text-right">Total Tax</th>
                  </tr>
                </thead>
                <tbody>
                  {inv.slabBreakdown.map((s: any, i: number) => (
                    <tr key={i}>
                      <td className="border border-slate-200 p-1.5 font-medium">{s.gstPercent}%</td>
                      <td className="border border-slate-200 p-1.5 text-right">{formatINR(s.taxableValue)}</td>
                      <td className="border border-slate-200 p-1.5 text-right">{formatINR(s.cgstAmount)}</td>
                      <td className="border border-slate-200 p-1.5 text-right">{formatINR(s.sgstAmount)}</td>
                      <td className="border border-slate-200 p-1.5 text-right">{formatINR(s.igstAmount)}</td>
                      <td className="border border-slate-200 p-1.5 text-right font-semibold">{formatINR(s.taxAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Totals & Words */}
        <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1.5">
            {inv.amountInWords && (
              <div>
                <strong>Amount in Words:</strong> {inv.amountInWords}
              </div>
            )}
            {printCfg.showBank && company?.bankDetails && (
              <div className="text-slate-600">
                <strong>Bank Details:</strong> {company.bankDetails}
              </div>
            )}
            {inv.note && <div className="text-slate-600">Note: {inv.note}</div>}
            {Array.isArray(inv.paymentSplits) && inv.paymentSplits.length > 0 && (
              <div className="text-slate-700 pt-1">
                <strong>Payment Split:</strong>{' '}
                {inv.paymentSplits
                  .filter((s: any) => Number(s.amount) > 0)
                  .map((s: any) => `${s.mode}: ${formatINR(s.amount)}${s.referenceNo ? ` (${s.referenceNo})` : ''}`)
                  .join(' · ')}
              </div>
            )}
          </div>
          <div
            className="space-y-1 border p-3 rounded"
            style={{ backgroundColor: palette.soft, borderColor: palette.border }}
          >
            {printCfg.showGst ? (
              <>
                <div className="flex justify-between">
                  <span>Taxable Value:</span>
                  <span>{formatINR(inv.taxableTotal)}</span>
                </div>
                {inv.cgstTotal > 0 && (
                  <div className="flex justify-between">
                    <span>CGST:</span>
                    <span>{formatINR(inv.cgstTotal)}</span>
                  </div>
                )}
                {inv.sgstTotal > 0 && (
                  <div className="flex justify-between">
                    <span>SGST:</span>
                    <span>{formatINR(inv.sgstTotal)}</span>
                  </div>
                )}
                {inv.igstTotal > 0 && (
                  <div className="flex justify-between">
                    <span>IGST:</span>
                    <span>{formatINR(inv.igstTotal)}</span>
                  </div>
                )}
              </>
            ) : (
              <div className="flex justify-between">
                <span>Sub Total:</span>
                <span>{formatINR(inv.taxableTotal)}</span>
              </div>
            )}
            {inv.cartage > 0 && (
              <div className="flex justify-between">
                <span>Cartage:</span>
                <span>{formatINR(inv.cartage)}</span>
              </div>
            )}
            {inv.roundOff !== 0 && (
              <div className="flex justify-between">
                <span>Round Off:</span>
                <span>{formatINR(inv.roundOff)}</span>
              </div>
            )}
            <div
              className={`flex justify-between font-bold text-sm border-t pt-1.5 mt-1 ${
                isBold || isModern ? 'px-2 py-1.5 rounded text-white border-t-0' : ''
              }`}
              style={
                isBold || isModern
                  ? { backgroundColor: palette.primary, color: '#ffffff' }
                  : { borderColor: palette.border, color: palette.primary }
              }
            >
              <span>Grand Total:</span>
              <span>{formatINR(inv.grandTotal)}</span>
            </div>
            {inv.paidAmount > 0 && inv.paidAmount < inv.grandTotal && (
              <>
                <div className="flex justify-between text-emerald-700 font-medium pt-0.5">
                  <span>Paid Amount:</span>
                  <span>{formatINR(inv.paidAmount)}</span>
                </div>
                <div className="flex justify-between text-rose-700 font-bold">
                  <span>Balance Due:</span>
                  <span>{formatINR(inv.balanceAmount)}</span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer UPI QR + Signatory */}
        <div
          className="mt-6 pt-4 border-t flex flex-col sm:flex-row print:flex-row items-start sm:items-end print:items-end justify-between gap-6 text-xs"
          style={{ borderColor: palette.border }}
        >
          {printCfg.showQr && qrDataUrl ? (
            <div
              className="flex items-center gap-3 p-2.5 rounded-lg border"
              style={{ borderColor: palette.border, backgroundColor: palette.soft }}
            >
              <img
                src={qrDataUrl}
                alt="UPI Payment QR"
                className="w-24 h-24 object-contain rounded bg-white p-1 border border-slate-200 shrink-0"
              />
              <div className="space-y-0.5">
                <div className="font-bold flex items-center gap-1" style={{ color: palette.primary }}>
                  <QrCode className="w-3.5 h-3.5 text-emerald-600 print:hidden" /> Scan &amp; Pay via UPI
                </div>
                <div className="text-[11px] font-mono text-slate-700">{effectiveUpiId}</div>
                <div className="text-[11px] font-semibold text-slate-900">
                  {inv.balanceAmount > 0 ? 'Balance Due: ' : 'Amount: '}
                  {formatINR(qrPayableAmount)}
                </div>
                <div className="text-[10px] text-slate-500">GPay · PhonePe · Paytm · Any UPI</div>
                {upiUri && (
                  <a
                    href={upiUri}
                    className="no-print inline-block mt-1 text-[11px] font-semibold hover:underline"
                    style={{ color: palette.primary }}
                  >
                    Tap to Pay via UPI App →
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div />
          )}

          <div
            className={`text-right ml-auto ${isElegant ? 'px-4 py-2 rounded-lg border' : ''}`}
            style={isElegant ? { borderColor: palette.border, backgroundColor: palette.soft } : undefined}
          >
            {printCfg.showCompany && displayCompanyName.trim() && (
              <div className="font-bold" style={{ color: palette.primary }}>
                {isCustomCompany
                  ? `For ${displayCompanyName.trim()}`
                  : company?.signatoryLabel || `For ${company?.name}`}
              </div>
            )}
            <div className="mt-8 text-slate-500">Authorised Signatory</div>
          </div>
        </div>
      </div>
    </div>
  );
};
