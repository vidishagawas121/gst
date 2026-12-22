import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, Plus, X } from 'lucide-react';

export const WhatsAppIcon: React.FC<{ className?: string; bare?: boolean }> = ({
  className = 'w-6 h-6',
  bare = false,
}) => {
  const gradId = useId();
  return (
    <svg viewBox="0 0 48 48" className={`${className} block shrink-0`} aria-hidden="true">
      {!bare && (
        <>
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#60FC7C" />
              <stop offset="100%" stopColor="#22B627" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="48" height="48" rx="11" fill={`url(#${gradId})`} />
        </>
      )}
      <path
        fill="#ffffff"
        d="M24 9.5C15.99 9.5 9.5 15.99 9.5 24c0 2.66.72 5.25 2.09 7.51L9.4 38.6l7.31-2.09A14.43 14.43 0 0 0 24 38.5c8.01 0 14.5-6.49 14.5-14.5S32.01 9.5 24 9.5zm0 26.25c-2.29 0-4.53-.65-6.46-1.88l-.46-.29-4.34 1.24 1.26-4.21-.31-.48A11.72 11.72 0 0 1 12.25 24c0-6.49 5.26-11.75 11.75-11.75S35.75 17.51 35.75 24 30.49 35.75 24 35.75z"
      />
      <path
        fill="#ffffff"
        d="M30.46 26.94c-.35-.18-2.08-1.03-2.4-1.14-.32-.12-.56-.18-.79.18-.23.35-.91 1.14-1.11 1.38-.21.23-.41.26-.76.09-.35-.18-1.49-.55-2.84-1.75-1.05-.94-1.76-2.09-1.96-2.44-.21-.35-.02-.54.15-.72.16-.16.35-.41.53-.62.18-.21.23-.35.35-.59.12-.23.06-.44-.03-.62-.09-.18-.79-1.91-1.09-2.61-.29-.69-.58-.59-.79-.6-.21-.01-.44-.01-.68-.01s-.62.09-.94.44c-.32.35-1.23 1.2-1.23 2.93s1.26 3.4 1.44 3.63c.18.23 2.48 3.79 6.01 5.31.84.36 1.49.58 2 .74.84.27 1.61.23 2.21.14.67-.1 2.08-.85 2.37-1.67.29-.82.29-1.52.21-1.67-.09-.15-.32-.24-.68-.41z"
      />
    </svg>
  );
};

export const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div className={`bg-white border border-slate-200/90 rounded-xl shadow-xs ${className}`}>
    {children}
  </div>
);

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5 no-print">
    <div>
      <h1 className="text-xl font-bold text-slate-900 tracking-tight">{title}</h1>
      {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const PageTabs: React.FC<{
  tabs: Array<{ label: string; to: string }>;
}> = ({ tabs }) => {
  const { pathname } = useLocation();
  return (
    <div className="flex items-center gap-1.5 mb-4 border-b border-slate-200 pb-2.5 overflow-x-auto sm:flex-wrap no-print">
      {tabs.map((t) => {
        const active = pathname === t.to;
        return (
          <Link
            key={t.to}
            to={t.to}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition ${
              active
                ? 'bg-gradient-to-r from-[#0f2942] to-[#0284c7] text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-sky-50 hover:text-[#0f2942] hover:border-sky-200'
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...rest
}) => {
  const variants = {
    primary: 'bg-gradient-to-r from-[#0f2942] via-[#153e63] to-[#0284c7] hover:from-[#0c2136] hover:to-[#0369a1] text-white border border-transparent shadow-xs',
    secondary: 'bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200',
    outline: 'bg-white hover:bg-sky-50/70 text-slate-700 border border-slate-300 hover:border-sky-300',
    danger: 'bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white border border-transparent shadow-xs',
    ghost: 'bg-transparent hover:bg-sky-50 text-slate-700 border border-transparent',
  };
  const sizes = {
    sm: 'px-2.5 py-1.5 text-xs',
    md: 'px-3.5 py-2 text-sm',
  };
  return (
    <button
      className={`inline-flex items-center justify-center gap-1.5 font-medium rounded-lg transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

export const Badge: React.FC<{
  children: React.ReactNode;
  tone?: 'green' | 'amber' | 'red' | 'blue' | 'slate';
}> = ({ children, tone = 'slate' }) => {
  const tones = {
    green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    blue: 'bg-sky-50 text-sky-700 border-sky-200',
    slate: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${tones[tone]}`}>
      {children}
    </span>
  );
};

export const InputField: React.FC<
  React.InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string }
> = ({ label, error, className = '', ...rest }) => (
  <div className="w-full">
    {label && <label className="block text-xs font-medium text-slate-700 mb-1">{label}</label>}
    <input
      className={`w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f2942]/20 focus:border-[#0f2942] ${className}`}
      {...rest}
    />
    {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
  </div>
);

export const SelectField: React.FC<
  React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; error?: string }
> = ({ label, error, className = '', children, ...rest }) => (
  <div className="w-full">
    {label && <label className="block text-xs font-medium text-slate-700 mb-1">{label}</label>}
    <select
      className={`w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f2942]/20 focus:border-[#0f2942] ${className}`}
      {...rest}
    >
      {children}
    </select>
    {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
  </div>
);

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  maxWidth?: string;
  bodyClassName?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}> = ({ open, onClose, title, maxWidth = 'max-w-2xl', bodyClassName = 'p-3.5 sm:p-5 overflow-y-auto', footer, children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2 sm:p-4 overflow-y-auto">
      <div className={`bg-white rounded-xl shadow-xl border border-slate-200 w-full ${maxWidth} max-h-[92dvh] flex flex-col`}>
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-5 py-3 border-b border-slate-200">
          <h3 className="text-sm sm:text-base font-semibold text-slate-900 truncate pr-2">{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className={`flex-1 min-h-0 ${bodyClassName}`}>{children}</div>
        {footer && (
          <div className="shrink-0 px-3.5 sm:px-5 py-2.5 sm:py-3 border-t border-slate-200 bg-white rounded-b-xl">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export interface SearchableOption {
  value: string;
  label: string;
  subLabel?: string;
  searchText?: string;
}

const normalizeSearch = (s: string) => s.toLowerCase().replace(/[\s.]+/g, '');

export const SearchableSelect: React.FC<{
  label?: string;
  headerAction?: React.ReactNode;
  options: SearchableOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onAddNew?: (query: string) => void;
  addNewLabel?: string;
  emptyText?: string;
  compact?: boolean;
  dropdownMinWidth?: number;
  maxVisibleOptions?: number;
}> = ({
  label,
  headerAction,
  options,
  value,
  onChange,
  placeholder = 'Type to search...',
  onAddNew,
  addNewLabel = 'Add New',
  emptyText = 'No matching records found',
  compact = false,
  dropdownMinWidth,
  maxVisibleOptions = 120,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) || null,
    [options, value],
  );

  const filtered = useMemo(() => {
    const raw = query.trim().toLowerCase();
    if (!raw) return options;
    const norm = normalizeSearch(raw);
    return options.filter((o) => {
      const haystack = `${o.label} ${o.subLabel || ''} ${o.searchText || ''}`.toLowerCase();
      return haystack.includes(raw) || (norm.length > 0 && normalizeSearch(haystack).includes(norm));
    });
  }, [options, query]);

  const visibleOptions = useMemo(
    () => filtered.slice(0, maxVisibleOptions),
    [filtered, maxVisibleOptions],
  );

  const updateMenuPosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vv = window.visualViewport;
    const vpTop = vv ? vv.offsetTop : 0;
    const vpHeight = vv ? vv.height : window.innerHeight;
    const vpBottom = vpTop + vpHeight;
    const vpLeft = vv ? vv.offsetLeft : 0;
    const vpWidth = vv ? vv.width : window.innerWidth;

    const minW = dropdownMinWidth ? Math.max(rect.width, dropdownMinWidth) : rect.width;
    const maxAllowedW = vpWidth - 16;
    const width = Math.min(minW, maxAllowedW);
    const left = Math.max(vpLeft + 8, Math.min(rect.left, vpLeft + vpWidth - width - 8));

    const spaceBelow = vpBottom - rect.bottom - 8;
    const spaceAbove = rect.top - vpTop - 8;
    const openUpward = spaceBelow < 150 && spaceAbove > spaceBelow;
    const availSpace = openUpward ? spaceAbove : spaceBelow;
    const maxHeight = Math.min(260, Math.max(96, availSpace));
    const topPos = openUpward
      ? Math.max(vpTop + 8, rect.top - maxHeight - 4)
      : rect.bottom + 4;

    setMenuStyle({
      position: 'fixed',
      left,
      top: topPos,
      width,
      maxHeight,
      zIndex: 70,
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPosition();
    const onScrollOrResize = () => updateMenuPosition();
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    window.visualViewport?.addEventListener('resize', onScrollOrResize);
    window.visualViewport?.addEventListener('scroll', onScrollOrResize);
    // Catch Android/iOS virtual keyboard slide-up animation
    const t1 = setTimeout(updateMenuPosition, 120);
    const t2 = setTimeout(updateMenuPosition, 320);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
      window.visualViewport?.removeEventListener('resize', onScrollOrResize);
      window.visualViewport?.removeEventListener('scroll', onScrollOrResize);
    };
  }, [open, dropdownMinWidth]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inContainer = containerRef.current && containerRef.current.contains(target);
      const inMenu = menuRef.current && menuRef.current.contains(target);
      if (!inContainer && !inMenu) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query, open]);

  const handleSelect = (val: string) => {
    onChange(val);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(visibleOptions.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (visibleOptions[highlightIdx]) {
        handleSelect(visibleOptions[highlightIdx].value);
      } else if (onAddNew) {
        const typed = query.trim();
        setOpen(false);
        setQuery('');
        onAddNew(typed);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery('');
    }
  };

  const displayValue = open ? query : selectedOption?.label || '';

  return (
    <div className="w-full relative" ref={containerRef}>
      {(label || headerAction) && (
        <div className="flex items-center justify-between gap-2 mb-1">
          {label ? <label className="block text-xs font-medium text-slate-700 truncate">{label}</label> : <span />}
          {headerAction}
        </div>
      )}
      <div className="relative" ref={triggerRef}>
        <input
          type="text"
          value={displayValue}
          placeholder={selectedOption ? selectedOption.label : placeholder}
          onFocus={() => {
            setQuery('');
            setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className={`w-full bg-white border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0f2942]/20 focus:border-[#0f2942] ${
            compact ? 'pl-2.5 pr-11 py-1.5 text-xs rounded' : 'pl-3 pr-14 py-2 text-sm rounded-lg'
          }`}
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {value && (
            <button
              type="button"
              title="Clear selection"
              onClick={() => {
                onChange('');
                setQuery('');
                setOpen(false);
              }}
              className="p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </div>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={menuStyle}
            className="bg-white border border-slate-200 rounded-lg shadow-xl overflow-y-auto"
          >
            {onAddNew && (
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  const typed = query.trim();
                  setOpen(false);
                  setQuery('');
                  onAddNew(typed);
                }}
                className="sticky top-0 z-10 w-full flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0f2942] bg-sky-50 hover:bg-sky-100 border-b border-slate-200 text-left cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {query.trim() ? `${addNewLabel}: "${query.trim()}"` : addNewLabel}
                </span>
              </button>
            )}

            {visibleOptions.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-slate-500">{emptyText}</div>
            ) : (
              <>
                {visibleOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isActive = idx === highlightIdx;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onMouseEnter={() => setHighlightIdx(idx)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelect(opt.value);
                      }}
                      className={`w-full px-3 py-2 text-left text-xs transition cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-[#0f2942] text-white'
                          : isActive
                            ? 'bg-slate-100 text-slate-900'
                            : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="font-medium truncate">{opt.label}</span>
                      {opt.subLabel && (
                        <span className={`text-[11px] shrink-0 ${isSelected ? 'text-sky-200' : 'text-slate-400'}`}>
                          {opt.subLabel}
                        </span>
                      )}
                    </button>
                  );
                })}
                {filtered.length > visibleOptions.length && (
                  <div className="px-3 py-1.5 text-[11px] text-slate-400 bg-slate-50 border-t border-slate-100">
                    Showing first {visibleOptions.length} of {filtered.length} matches — keep typing to narrow results
                  </div>
                )}
              </>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
};
