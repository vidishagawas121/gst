import React from 'react';
import { ImagePlus, Palette, QrCode, Sparkles, X } from 'lucide-react';
import { formatAreaPair, formatDateIN, formatINR, getRateHeaderLabel, isAreaBillingUnit } from '../lib/format';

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
  { id: 'FREIGHT_GRID', label: 'Industrial Grid', desc: 'Full boxed GST grid & bank/QR box' },
  { id: 'DUAL_RIBBON', label: 'Dual Ribbon', desc: 'Top & bottom diagonal dual-color bars' },
  { id: 'TRADITIONAL_SLIP', label: 'Bill Book Slip', desc: 'Classic Indian supplier challan bill' },
  { id: 'ANGULAR_PRO', label: 'Angular Modern', desc: 'Geometric slanted header & dark party box' },
];

export const BILL_COLORS: Array<{
  id: BillThemeColor;
  label: string;
  primary: string;
  accent: string;
  tint: string;
  soft: string;
  border: string;
  textOnPrimary: string;
}> = [
  {
    id: 'NAVY',
    label: 'Classic Navy',
    primary: '#0f2942',
    accent: '#0284c7',
    tint: '#dbeafe',
    soft: '#f8fafc',
    border: '#bfdbfe',
    textOnPrimary: '#ffffff',
  },
  {
    id: 'TEAL',
    label: 'Emerald Teal',
    primary: '#0d6e66',
    accent: '#14b8a6',
    tint: '#ccfbf1',
    soft: '#f0fdfa',
    border: '#99f6e4',
    textOnPrimary: '#ffffff',
  },
  {
    id: 'INDIGO',
    label: 'Royal Indigo',
    primary: '#4338ca',
    accent: '#6366f1',
    tint: '#e0e7ff',
    soft: '#eef2ff',
    border: '#c7d2fe',
    textOnPrimary: '#ffffff',
  },
  {
    id: 'BURGUNDY',
    label: 'Crimson Red',
    primary: '#b91c1c',
    accent: '#1e293b',
    tint: '#ffe4e6',
    soft: '#fff1f2',
    border: '#fecdd3',
    textOnPrimary: '#ffffff',
  },
  {
    id: 'AMBER',
    label: 'Saffron Gold',
    primary: '#b45309',
    accent: '#0f2942',
    tint: '#fef3c7',
    soft: '#fffbeb',
    border: '#fde68a',
    textOnPrimary: '#ffffff',
  },
  {
    id: 'LEAF_GREEN',
    label: 'Leaf Green',
    primary: '#4d7c0f',
    accent: '#1e293b',
    tint: '#ecfccb',
    soft: '#f7fee7',
    border: '#bef264',
    textOnPrimary: '#ffffff',
  },
  {
    id: 'SAFFRON_DUAL',
    label: 'Navy + Orange',
    primary: '#0c3b52',
    accent: '#f59e0b',
    tint: '#ffedd5',
    soft: '#fff7ed',
    border: '#fed7aa',
    textOnPrimary: '#ffffff',
  },
  {
    id: 'CHARCOAL',
    label: 'Charcoal Ink',
    primary: '#1e293b',
    accent: '#475569',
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
  sidebar?: boolean;
}> = ({ templateStyle, themeColor, onChangeStyle, onChangeColor, compact = false, sidebar = false }) => {
  const palette = getBillColorPalette(themeColor);
  return (
    <div className={`space-y-3 ${compact ? 'text-xs' : 'text-xs'}`}>
      <div className={`flex flex-col gap-2.5 ${sidebar ? '' : 'sm:flex-row sm:items-center sm:justify-between'}`}>
        <div className="flex items-center gap-1.5 font-bold text-slate-700 uppercase tracking-wider text-[11px]">
          <Sparkles className="w-3.5 h-3.5" style={{ color: palette.primary }} />
          Bill Style ({BILL_STYLES.length} Designs)
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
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
                <span className={sidebar ? 'inline' : 'hidden sm:inline'}>{c.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className={`grid grid-cols-2 gap-2 ${sidebar ? '' : 'sm:grid-cols-5'}`}>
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
                {st.id === 'FREIGHT_GRID' && (
                  <>
                    <div className="h-1.5 w-full rounded-xs" style={{ backgroundColor: palette.primary }} />
                    <div className="h-2.5 w-full border border-slate-400 bg-white" />
                  </>
                )}
                {st.id === 'DUAL_RIBBON' && (
                  <div className="h-full flex flex-col justify-between">
                    <div
                      className="h-1.5 w-full"
                      style={{
                        background: `linear-gradient(125deg, ${palette.primary} 60%, #fff 60%, #fff 65%, ${palette.accent} 65%)`,
                      }}
                    />
                    <div
                      className="h-1 w-full"
                      style={{
                        background: `linear-gradient(125deg, ${palette.accent} 35%, #fff 35%, #fff 40%, ${palette.primary} 40%)`,
                      }}
                    />
                  </div>
                )}
                {st.id === 'TRADITIONAL_SLIP' && (
                  <>
                    <div className="h-1.5 w-full rounded-xs" style={{ backgroundColor: palette.primary }} />
                    <div className="h-px w-full border-b border-dotted border-slate-500" />
                    <div className="h-1.5 w-full border border-slate-300 bg-white" />
                  </>
                )}
                {st.id === 'ANGULAR_PRO' && (
                  <>
                    <div
                      className="h-2 w-full"
                      style={{
                        background: `linear-gradient(135deg, #1e293b 52%, #fff 52%, #fff 56%, ${palette.primary} 56%)`,
                      }}
                    />
                    <div className="h-1 w-1/2 rounded-xs bg-slate-800" />
                  </>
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
  docTitle?: string;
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
  docTitle,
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
  const resolvedDocTitle = docTitle || (printCfg.showGst ? 'Tax Invoice' : 'Bill / Cash Memo');
  const isCustomCompany = Boolean(
    displayCompanyName.trim() && displayCompanyName.trim() !== (company?.name || '').trim(),
  );

  const isBold = styleKey === 'BOLD';
  const isModern = styleKey === 'MODERN';
  const isMinimal = styleKey === 'MINIMAL';
  const isCompact = styleKey === 'COMPACT';
  const isElegant = styleKey === 'ELEGANT';
  const isFreight = styleKey === 'FREIGHT_GRID';
  const isDualRibbon = styleKey === 'DUAL_RIBBON';
  const isTraditional = styleKey === 'TRADITIONAL_SLIP';
  const isAngular = styleKey === 'ANGULAR_PRO';
  const isThermal = paperSize === '80MM' || paperSize === '58MM';

  const taxRates = Array.from(
    new Set(
      (inv.items || [])
        .map((it: any) => Number(it.gstPercent || 0))
        .filter((r: number) => r > 0),
    ),
  ) as number[];
  const uniformHalfPct = taxRates.length === 1 ? taxRates[0] / 2 : null;
  const cgstTitle = uniformHalfPct !== null ? `CGST (${uniformHalfPct}%)` : 'CGST';
  const sgstTitle = uniformHalfPct !== null ? `SGST (${uniformHalfPct}%)` : 'SGST';

  const formatItemDescription = (it: any) => {
    const name = String(it.productName || '-').trim();
    const a = Number(it.sizeA || 0);
    const b = Number(it.sizeB || 0);
    if (printCfg.showSize && a > 0 && b > 0) {
      const normalized = name.toLowerCase().replace(/\s+/g, '');
      if (!normalized.includes(`${a}x${b}`) && !normalized.includes(`${a}×${b}`)) {
        return `${name} ${a} x ${b}`;
      }
    }
    return name;
  };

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
      : isBold || isFreight || isTraditional
        ? { borderColor: isFreight || isTraditional ? '#334155' : palette.primary }
        : {};

  const tableHeaderStyle: React.CSSProperties =
    isModern || isBold || isDualRibbon || isAngular
      ? { backgroundColor: palette.primary, color: '#ffffff' }
      : isMinimal
        ? { backgroundColor: '#ffffff', color: palette.primary, borderBottom: `2px solid ${palette.primary}` }
        : isFreight || isTraditional
          ? { backgroundColor: palette.soft, color: '#0f172a', borderColor: '#334155' }
          : { backgroundColor: palette.tint, color: palette.primary };

  return (
    <div
      className={`print-container bg-white border shadow-xs mx-auto overflow-hidden ${
        isFreight || isTraditional ? 'rounded-sm border-2' : 'rounded-xl'
      } ${containerWidth} ${isElegant ? 'border-2' : 'border-slate-200/90'}`}
      style={containerFrameStyle}
    >
      {/* DUAL RIBBON Top Diagonal Bar (Image 2) */}
      {isDualRibbon && (
        <div
          className="h-3.5 w-full"
          style={{
            background: `linear-gradient(125deg, ${palette.primary} 62%, #ffffff 62%, #ffffff 64.5%, ${palette.accent} 64.5%)`,
          }}
        />
      )}

      {/* ANGULAR PRO Geometric Slanted Header (Image 4) */}
      {isAngular && (
        <div className="relative overflow-hidden text-white" style={{ backgroundColor: '#1e293b' }}>
          <div
            className="absolute inset-y-0 right-0 w-3/5 pointer-events-none"
            style={{
              backgroundColor: palette.primary,
              clipPath: 'polygon(22% 0, 100% 0, 100% 100%, 0% 100%)',
            }}
          />
          <div className="relative z-10 px-4 sm:px-6 py-4 flex flex-col sm:flex-row print:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              {printCfg.showCompany && effectiveLogo && (
                <div className="bg-white rounded-lg p-1 shrink-0">
                  <img src={effectiveLogo} alt="Business logo" className="w-12 h-12 object-contain rounded" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                {printCfg.showCompany && displayCompanyName.trim() && (
                  <div className="text-base sm:text-lg font-extrabold tracking-wide leading-tight">{displayCompanyName}</div>
                )}
                {printCfg.showCompany && displayCompanyAddress.trim() && (
                  <div className="text-[11px] text-white/85 mt-0.5">{displayCompanyAddress}</div>
                )}
                {printCfg.showCompany && printCfg.showGst && (
                  <div className="text-[11px] text-white/90 mt-0.5">
                    GSTIN: <strong>{company?.gstin || 'N/A'}</strong> · {company?.state || 'Maharashtra'} ({company?.stateCode || '27'})
                  </div>
                )}
              </div>
            </div>
            <div className="text-left sm:text-right print:text-right shrink-0">
              <div className="text-xl sm:text-2xl font-black tracking-wider uppercase">
                {docTitle ? docTitle.toUpperCase() : printCfg.showGst ? 'TAX INVOICE' : 'INVOICE'}
              </div>
              <div className="text-xs font-semibold text-white/95">
                {inv.invoiceNumber || 'PREVIEW'} · {formatDateIN(inv.invoiceDate)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TRADITIONAL SLIP Top Dark Info Strip (Image 3) */}
      {isTraditional && (
        <div
          className="px-4 py-1.5 text-[11px] font-semibold text-white flex flex-wrap items-center justify-between gap-2"
          style={{ backgroundColor: palette.primary }}
        >
          <span>{printCfg.showGst ? `GSTIN : ${company?.gstin || 'N/A'}` : 'CASH / CREDIT BILL'}</span>
          <span>
            {company?.phone ? `Mob: ${company.phone}` : `${company?.state || 'Maharashtra'} (${company?.stateCode || '27'})`}
          </span>
        </div>
      )}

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
              {resolvedDocTitle}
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
        {/* Non-BOLD & Non-ANGULAR Header */}
        {!isBold && !isAngular && (
          isFreight ? (
            /* FREIGHT GRID Header (Image 1) */
            <div className="mb-3 space-y-2.5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0 space-y-1">
                  {printCfg.showCompany && (
                    <>
                      <div className="text-xl sm:text-2xl font-black tracking-tight uppercase" style={{ color: '#1e293b' }}>
                        {displayCompanyName || company?.name || 'Business Name'}
                      </div>
                      <div
                        className="px-3 py-1 text-xs font-semibold text-white rounded-xs"
                        style={{ backgroundColor: palette.primary }}
                      >
                        {displayCompanyAddress || [company?.state, company?.phone].filter(Boolean).join(' · ') || 'GST Billing & Supply'}
                      </div>
                    </>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 pt-0.5">
                    {printCfg.showGst && (
                      <span>
                        GSTIN: <strong>{company?.gstin || 'N/A'}</strong> · State: {company?.state || 'Maharashtra'} ({company?.stateCode || '27'})
                      </span>
                    )}
                    {company?.phone && <span>Tel: {company.phone}</span>}
                  </div>
                </div>
                {printCfg.showCompany && effectiveLogo && (
                  <div className="shrink-0">
                    <img src={effectiveLogo} alt="Logo" className="w-16 h-16 object-contain border border-slate-200 rounded p-1" />
                  </div>
                )}
              </div>
              <div className="border-y-2 border-slate-800 py-1 px-2 flex items-center justify-between text-xs">
                <span className="font-mono font-semibold text-slate-700">
                  {printCfg.showGst && company?.gstin ? `PAN: ${company.gstin.slice(2, 12)}` : `Mode: ${inv.paymentMode}`}
                </span>
                <span className="font-black text-sm uppercase tracking-wider text-slate-900">
                  {resolvedDocTitle.toUpperCase()}
                </span>
                <span className="text-[10px] font-bold uppercase text-slate-600">ORIGINAL FOR RECIPIENT</span>
              </div>
            </div>
          ) : isTraditional ? (
            /* TRADITIONAL SLIP Centered Header (Image 3) */
            <div className="text-center pb-3 mb-3 border-b-2 border-dotted border-slate-700 space-y-1.5">
              {printCfg.showCompany && displayCompanyName.trim() && (
                <div className="text-xl sm:text-2xl font-black uppercase tracking-wide text-slate-900">
                  {displayCompanyName}
                </div>
              )}
              <div
                className="inline-block px-4 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider text-white"
                style={{ backgroundColor: palette.primary }}
              >
                {docTitle || (printCfg.showGst ? 'Tax Invoice' : 'Cash / Credit Bill')}
              </div>
              {printCfg.showCompany && displayCompanyAddress.trim() && (
                <div className="text-xs text-slate-700">{displayCompanyAddress}</div>
              )}
              <div className="flex flex-wrap justify-between items-center text-xs font-semibold text-slate-800 pt-1">
                <span>Bill No. : {inv.invoiceNumber || 'PREVIEW'}</span>
                <span>Date : {formatDateIN(inv.invoiceDate)}</span>
              </div>
            </div>
          ) : isDualRibbon ? (
            /* DUAL RIBBON Centered Header (Image 2) */
            <div className="pb-3 mb-4 border-b border-slate-200">
              <div className="flex items-center justify-center gap-3 text-center relative">
                {printCfg.showCompany && effectiveLogo && (
                  <img src={effectiveLogo} alt="Logo" className="w-12 h-12 object-contain shrink-0" />
                )}
                <div>
                  {printCfg.showCompany && displayCompanyName.trim() && (
                    <div className="text-lg sm:text-xl font-black uppercase tracking-wide" style={{ color: palette.primary }}>
                      {displayCompanyName}
                    </div>
                  )}
                  {printCfg.showCompany && displayCompanyAddress.trim() && (
                    <div className="text-xs text-slate-600">{displayCompanyAddress}</div>
                  )}
                  {printCfg.showCompany && printCfg.showGst && (
                    <div className="text-[11px] text-slate-600">
                      GSTIN: <strong>{company?.gstin || 'N/A'}</strong> · {company?.state || 'Maharashtra'} ({company?.stateCode || '27'})
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  SL No: <strong>{inv.invoiceNumber || 'PREVIEW'}</strong>
                </span>
                <span
                  className="px-4 py-0.5 rounded-full text-white text-[11px] font-bold uppercase tracking-wider"
                  style={{ backgroundColor: palette.primary }}
                >
                  {docTitle || (printCfg.showGst ? 'Tax Invoice' : 'Invoice / Bill')}
                </span>
                <span>
                  Date: <strong>{formatDateIN(inv.invoiceDate)}</strong>
                </span>
              </div>
            </div>
          ) : (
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
                  {resolvedDocTitle}
                </div>
              ) : isElegant ? (
                <div
                  className="inline-block px-3 py-1 text-xs font-bold uppercase rounded-full border"
                  style={{ backgroundColor: palette.soft, color: palette.primary, borderColor: palette.primary }}
                >
                  {resolvedDocTitle}
                </div>
              ) : (
                <div
                  className="inline-block px-3 py-1 text-white text-xs font-bold uppercase rounded"
                  style={{ backgroundColor: palette.primary }}
                >
                  {resolvedDocTitle}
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
          )
        )}

        {/* Party & Dispatch Meta Boxes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3 sm:gap-4 mb-4 text-xs">
          <div
            className={`p-3 ${isFreight || isTraditional ? 'rounded-xs border-slate-700' : 'rounded'} border ${isMinimal ? 'bg-white' : ''}`}
            style={
              isAngular
                ? { backgroundColor: '#1e293b', color: '#ffffff', borderColor: '#1e293b' }
                : {
                    backgroundColor: isMinimal ? '#ffffff' : palette.soft,
                    borderColor: isFreight || isTraditional ? '#334155' : palette.border,
                  }
            }
          >
            <div
              className="font-bold uppercase text-[10px]"
              style={{ color: isAngular ? '#cbd5e1' : palette.primary }}
            >
              {isAngular ? 'Invoice To :' : isFreight ? 'Customer Detail' : 'Bill To'}
            </div>
            <div className={`font-bold text-sm ${isAngular ? 'text-white' : 'text-slate-900'}`}>
              {inv.customerName || 'Walk-in / Customer'}
            </div>
            {inv.billingAddress && (
              <div className={isAngular ? 'text-slate-200' : 'text-slate-600'}>{inv.billingAddress}</div>
            )}
            {printCfg.showGst && inv.customerGstin && <div>GSTIN: {inv.customerGstin}</div>}
            {printCfg.showGst && (
              <div>
                State: {inv.state} ({inv.stateCode})
              </div>
            )}
          </div>
          <div
            className={`p-3 ${isFreight || isTraditional ? 'rounded-xs border-slate-700' : 'rounded'} border ${isMinimal ? 'bg-white' : ''}`}
            style={{
              backgroundColor: isMinimal ? '#ffffff' : palette.soft,
              borderColor: isFreight || isTraditional ? '#334155' : palette.border,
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
                  {formatItemDescription(it)}
                </div>
                <div className="font-bold shrink-0" style={{ color: palette.primary }}>
                  {formatINR(it.totalAmount)}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                <span>
                  Qty: <strong>{it.quantity}</strong> {it.unit ? `(${it.unit})` : ''} × ₹{Number(it.rate || 0).toFixed(2)}
                  {isAreaBillingUnit(it.unit) && (Number(it.sqFt || 0) > 0 || Number(it.sqMtr || 0) > 0) ? ' (Rate/Ft)' : ''}
                </span>
                {printCfg.showSize && (() => {
                  const { sqFt, sqMtr } = formatAreaPair(it);
                  return (
                    <span>
                      Sqft/Mtr:{' '}
                      {sqFt > 0 || sqMtr > 0
                        ? `${sqFt.toFixed(2)} ft² / ${sqMtr.toFixed(2)} m²`
                        : '-'}
                    </span>
                  );
                })()}
              </div>
              {(printCfg.showHsn || printCfg.showGst) && (
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                  {printCfg.showHsn && <span>HSN: {it.hsnCode || '-'}</span>}
                  {printCfg.showGst && (
                    <span>
                      {(() => {
                        const halfPct = Number(it.gstPercent || 0) / 2;
                        const cgstVal = Number(it.cgstAmount || 0) > 0 ? Number(it.cgstAmount) : Number(it.igstAmount || 0) / 2;
                        const sgstVal = Number(it.sgstAmount || 0) > 0 ? Number(it.sgstAmount) : Number(it.igstAmount || 0) / 2;
                        return `CGST ${halfPct}%: ${formatINR(cgstVal)} · SGST ${halfPct}%: ${formatINR(sgstVal)} (Total GST ${Number(it.gstPercent || 0)}%)`;
                      })()}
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
                <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-center whitespace-nowrap`}>Sr. No</th>
                <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-left`}>Description</th>
                {printCfg.showHsn && (
                  <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-left`}>HSN</th>
                )}
                {printCfg.showSize && (
                  <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>Sqft/Mtr</th>
                )}
                <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-center`}>Unit</th>
                <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>Qty</th>
                <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>{getRateHeaderLabel(inv.items || [])}</th>
                {printCfg.showGst && (
                  <>
                    <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>{cgstTitle}</th>
                    <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>{sgstTitle}</th>
                  </>
                )}
                <th className={`${isMinimal ? 'border-b' : 'border border-slate-200/70'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>Total</th>
              </tr>
            </thead>
            <tbody>
              {(inv.items || []).map((it: any, idx: number) => (
                <tr
                  key={idx}
                  style={isCompact && idx % 2 === 1 ? { backgroundColor: palette.soft } : undefined}
                >
                  <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} text-center`}>
                    {idx + 1}
                  </td>
                  <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} font-medium`}>
                    {formatItemDescription(it)}
                  </td>
                  {printCfg.showHsn && (
                    <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'}`}>
                      {it.hsnCode || '-'}
                    </td>
                  )}
                  {printCfg.showSize && (() => {
                    const { sqFt, sqMtr } = formatAreaPair(it);
                    return (
                      <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} text-right whitespace-nowrap`}>
                        {sqFt > 0 || sqMtr > 0 ? (
                          <div>
                            <div>{sqFt.toFixed(2)} ft²</div>
                            <div className="text-[10px] text-slate-500">{sqMtr.toFixed(2)} m²</div>
                          </div>
                        ) : (
                          '-'
                        )}
                      </td>
                    );
                  })()}
                  <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} text-center whitespace-nowrap`}>
                    {it.unit || '-'}
                  </td>
                  <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>
                    {it.quantity}
                  </td>
                  <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} text-right`}>
                    {Number(it.rate || 0).toFixed(2)}
                  </td>
                  {printCfg.showGst && (() => {
                    const halfPct = Number(it.gstPercent || 0) / 2;
                    const cgstVal = Number(it.cgstAmount || 0) > 0 ? Number(it.cgstAmount) : Number(it.igstAmount || 0) / 2;
                    const sgstVal = Number(it.sgstAmount || 0) > 0 ? Number(it.sgstAmount) : Number(it.igstAmount || 0) / 2;
                    return (
                      <>
                        <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} text-right whitespace-nowrap`}>
                          {cgstVal.toFixed(2)}{' '}
                          <span className="text-[10px] text-slate-500">({it.cgstPercent || halfPct}%)</span>
                        </td>
                        <td className={`${isMinimal ? 'border-b border-slate-100' : 'border border-slate-200'} ${isCompact ? 'p-1.5' : 'p-2'} text-right whitespace-nowrap`}>
                          {sgstVal.toFixed(2)}{' '}
                          <span className="text-[10px] text-slate-500">({it.sgstPercent || halfPct}%)</span>
                        </td>
                      </>
                    );
                  })()}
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
                      {(() => {
                        const c = Number(s.cgstAmount || 0) > 0 ? Number(s.cgstAmount) : Number(s.igstAmount || 0) / 2;
                        const sg = Number(s.sgstAmount || 0) > 0 ? Number(s.sgstAmount) : Number(s.igstAmount || 0) / 2;
                        return `CGST: ${formatINR(c)} · SGST: ${formatINR(sg)}`;
                      })()}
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
                    <th className="border border-slate-200 p-1.5 text-right">{cgstTitle}</th>
                    <th className="border border-slate-200 p-1.5 text-right">{sgstTitle}</th>
                    <th className="border border-slate-200 p-1.5 text-right">Total GST</th>
                  </tr>
                </thead>
                <tbody>
                  {inv.slabBreakdown.map((s: any, i: number) => {
                    const cgstAmt = Number(s.cgstAmount || 0) > 0 ? Number(s.cgstAmount) : Number(s.igstAmount || 0) / 2;
                    const sgstAmt = Number(s.sgstAmount || 0) > 0 ? Number(s.sgstAmount) : Number(s.igstAmount || 0) / 2;
                    return (
                      <tr key={i}>
                        <td className="border border-slate-200 p-1.5 font-medium">{s.gstPercent}%</td>
                        <td className="border border-slate-200 p-1.5 text-right">{formatINR(s.taxableValue)}</td>
                        <td className="border border-slate-200 p-1.5 text-right">{formatINR(cgstAmt)}</td>
                        <td className="border border-slate-200 p-1.5 text-right">{formatINR(sgstAmt)}</td>
                        <td className="border border-slate-200 p-1.5 text-right font-semibold">{formatINR(s.taxAmount)}</td>
                      </tr>
                    );
                  })}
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
            {printCfg.showGst ? (() => {
              const cgstOut = Number(inv.cgstTotal || 0) > 0 ? Number(inv.cgstTotal) : Number(inv.igstTotal || 0) / 2;
              const sgstOut = Number(inv.sgstTotal || 0) > 0 ? Number(inv.sgstTotal) : Number(inv.igstTotal || 0) / 2;
              const gstOut = cgstOut + sgstOut;
              return (
                <>
                  <div className="flex justify-between">
                    <span>Taxable Value:</span>
                    <span>{formatINR(inv.taxableTotal)}</span>
                  </div>
                  {cgstOut > 0 && (
                    <div className="flex justify-between">
                      <span>{cgstTitle}:</span>
                      <span>{formatINR(cgstOut)}</span>
                    </div>
                  )}
                  {sgstOut > 0 && (
                    <div className="flex justify-between">
                      <span>{sgstTitle}:</span>
                      <span>{formatINR(sgstOut)}</span>
                    </div>
                  )}
                  {gstOut > 0 && (
                    <div className="flex justify-between font-semibold">
                      <span>Total GST:</span>
                      <span>{formatINR(gstOut)}</span>
                    </div>
                  )}
                </>
              );
            })() : (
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
          className="mt-6 pt-4 border-t flex flex-col sm:flex-row print:flex-row items-stretch sm:items-end print:items-end justify-between gap-4 sm:gap-6 text-xs"
          style={{ borderColor: palette.border }}
        >
          {printCfg.showQr && qrDataUrl ? (
            <div
              className="flex items-center gap-2.5 sm:gap-3 p-2 sm:p-2.5 rounded-lg border w-full sm:w-auto max-w-full min-w-0"
              style={{ borderColor: palette.border, backgroundColor: palette.soft }}
            >
              <img
                src={qrDataUrl}
                alt="UPI Payment QR"
                className="w-20 h-20 sm:w-24 sm:h-24 object-contain rounded bg-white p-1 border border-slate-200 shrink-0"
              />
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="font-bold flex items-center gap-1" style={{ color: palette.primary }}>
                  <QrCode className="w-3.5 h-3.5 text-emerald-600 shrink-0 print:hidden" />
                  <span className="truncate">Scan &amp; Pay via UPI</span>
                </div>
                <div className="text-[11px] font-mono text-slate-700 break-all leading-tight">{effectiveUpiId}</div>
                <div className="text-[11px] font-semibold text-slate-900">
                  {inv.balanceAmount > 0 ? 'Balance Due: ' : 'Amount: '}
                  {formatINR(qrPayableAmount)}
                </div>
                <div className="text-[10px] text-slate-500 leading-tight">GPay · PhonePe · Paytm · Any UPI</div>
                {upiUri && (
                  <a
                    href={upiUri}
                    className="no-print inline-block mt-0.5 text-[11px] font-semibold hover:underline"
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
            className={`text-right ml-auto ${isElegant || isFreight ? 'px-4 py-2 rounded-lg border' : ''}`}
            style={isElegant || isFreight ? { borderColor: isFreight ? '#334155' : palette.border, backgroundColor: palette.soft } : undefined}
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

      {/* Bottom accent footers for DUAL_RIBBON & ANGULAR_PRO */}
      {isDualRibbon && (
        <div
          className="h-3.5 w-full"
          style={{
            background: `linear-gradient(125deg, ${palette.accent} 34%, #ffffff 34%, #ffffff 36.5%, ${palette.primary} 36.5%)`,
          }}
        />
      )}
      {isAngular && (
        <div className="relative overflow-hidden text-white px-4 py-2 text-[11px] flex items-center justify-between" style={{ backgroundColor: palette.primary }}>
          <div
            className="absolute inset-y-0 right-0 w-1/3 pointer-events-none"
            style={{
              backgroundColor: '#1e293b',
              clipPath: 'polygon(18% 0, 100% 0, 100% 100%, 0% 100%)',
            }}
          />
          <span className="relative z-10 font-medium truncate">
            {displayCompanyAddress || company?.state || 'Thank you for your business!'}
          </span>
          <span className="relative z-10 font-bold">Thank You!</span>
        </div>
      )}
    </div>
  );
};

export const BillTemplateToggleButton: React.FC<{
  open: boolean;
  onToggle: () => void;
}> = ({ open, onToggle }) => (
  <button
    type="button"
    onClick={onToggle}
    aria-label={open ? 'Hide Template' : 'Template'}
    title={open ? 'Hide Template' : 'Change Bill Template'}
    className={`no-print inline-flex items-center gap-1.5 h-9 px-2.5 rounded-[9px] border text-xs font-semibold transition active:scale-95 cursor-pointer ${
      open
        ? 'bg-[#0f2942] text-white border-[#0f2942] shadow-xs'
        : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200 shadow-xs'
    }`}
  >
    <Palette className="w-4 h-4 shrink-0" />
    <span>Template</span>
  </button>
);

export const BillTemplateSplitView: React.FC<{
  open: boolean;
  onClose: () => void;
  templateStyle: BillTemplateStyle;
  themeColor: BillThemeColor;
  onChangeStyle: (style: BillTemplateStyle) => void;
  onChangeColor: (color: BillThemeColor) => void;
  children: React.ReactNode;
}> = ({ open, onClose, templateStyle, themeColor, onChangeStyle, onChangeColor, children }) => (
  <div className={open ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_350px] lg:gap-4 lg:items-start' : ''}>
    <div className="min-w-0">{children}</div>
    {open && (
      <>
        <div
          onClick={onClose}
          className="no-print lg:hidden fixed inset-0 z-40 bg-slate-900/35"
          aria-hidden="true"
        />
        <aside className="no-print fixed inset-y-0 right-0 z-50 w-[86%] max-w-[330px] overflow-y-auto p-3.5 bg-slate-50 border-l lg:border border-slate-200 lg:rounded-xl shadow-2xl lg:shadow-xs space-y-3 lg:static lg:z-auto lg:w-auto lg:max-w-none lg:max-h-[calc(100vh-110px)] lg:sticky lg:top-4">
          <div className="flex items-center justify-between lg:hidden pb-2 border-b border-slate-200">
            <span className="text-xs font-bold text-[#0f2942] uppercase tracking-wider">Choose Template</span>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-slate-500 hover:bg-slate-200 cursor-pointer"
              aria-label="Close templates"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <BillStyleSelector
            templateStyle={templateStyle}
            themeColor={themeColor}
            onChangeStyle={(style) => {
              onChangeStyle(style);
              if (typeof window !== 'undefined' && window.innerWidth < 1024) onClose();
            }}
            onChangeColor={onChangeColor}
            compact
            sidebar
          />
        </aside>
      </>
    )}
  </div>
);
