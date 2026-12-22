import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, Plus, X } from 'lucide-react';

export const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => {
  const gradId = useId();
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#61fd7d" />
          <stop offset="100%" stopColor="#2bb826" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="11" fill={`url(#${gradId})`} />
      <path
        fill="#ffffff"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M24.2 10.6c-7.3 0-13.2 5.9-13.2 13.1 0 2.5.7 4.9 2 7l-1.4 5.8 6-1.4c2 1.1 4.2 1.7 6.6 1.7 7.3 0 13.2-5.9 13.2-13.1S31.5 10.6 24.2 10.6zm0 2.9c5.6 0 10.2 4.5 10.2 10.2 0 5.6-4.6 10.2-10.2 10.2-2 0-3.9-.6-5.5-1.6l-.4-.3-3.5.8.8-3.4-.3-.5c-1.1-1.6-1.7-3.5-1.7-5.5 0-5.4 4.6-9.9 10.6-9.9zm-4.9 4.7c-.3 0-.8.1-1.2.6s-1.5 1.5-1.5 3.6 1.5 4.2 1.7 4.5c.2.3 3 4.8 7.4 6.5 3.6 1.4 4.4 1.2 5.2 1.1.8-.1 2.5-1 2.9-2 .3-1 .3-1.9.2-2.1-.1-.2-.4-.3-.8-.5s-2.5-1.2-2.9-1.4c-.4-.1-.7-.2-1 .2-.3.4-1.1 1.4-1.4 1.7-.3.3-.5.3-.9.1s-1.8-.7-3.4-2.1c-1.3-1.1-2.1-2.5-2.4-2.9-.2-.4 0-.6.2-.8.2-.2.4-.5.6-.7.2-.2.3-.4.4-.7.1-.3 0-.6 0-.8-.1-.2-.9-2.2-1.2-3-.3-.8-.7-.7-.9-.7h-.9z"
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
  children: React.ReactNode;
}> = ({ open, onClose, title, maxWidth = 'max-w-2xl', children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2.5 sm:p-4 overflow-y-auto">
      <div className={`bg-white rounded-xl shadow-xl border border-slate-200 w-full ${maxWidth} max-h-[92vh] flex flex-col`}>
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-slate-200">
          <h3 className="text-sm sm:text-base font-semibold text-slate-900 truncate pr-2">{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3.5 sm:p-5 overflow-y-auto">{children}</div>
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
    const minW = dropdownMinWidth ? Math.max(rect.width, dropdownMinWidth) : rect.width;
    const maxAllowedW = window.innerWidth - 16;
    const width = Math.min(minW, maxAllowedW);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.min(260, Math.max(120, openUpward ? spaceAbove : spaceBelow));

    setMenuStyle({
      position: 'fixed',
      left,
      width,
      maxHeight,
      zIndex: 70,
      ...(openUpward
        ? { bottom: window.innerHeight - rect.top + 4 }
        : { top: rect.bottom + 4 }),
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPosition();
    const onScrollOrResize = () => updateMenuPosition();
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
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
