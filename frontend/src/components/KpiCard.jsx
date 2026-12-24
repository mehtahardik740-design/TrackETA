import React from 'react';

const ACCENT_MAP = {
  blue: 'text-blue-400 bg-blue-500/10',
  cyan: 'text-cyan-400 bg-cyan-500/10',
  emerald: 'text-emerald-400 bg-emerald-500/10',
  amber: 'text-amber-400 bg-amber-500/10',
  red: 'text-red-400 bg-red-500/10',
};

export default function KpiCard({ label, value, subtitle, icon: Icon, accent = 'cyan', onClick }) {
  const iconStyle = ACCENT_MAP[accent] || ACCENT_MAP.cyan;
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`surface-card p-4 sm:p-5 text-left w-full transition-colors ${
        onClick ? 'hover:bg-navy-750 cursor-pointer' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            {label}
          </p>
          <p className="mt-2 font-mono text-2xl sm:text-[26px] font-semibold text-slate-50 tabular-nums leading-none">
            {value}
          </p>
          {subtitle && (
            <p className="mt-2 text-xs leading-snug text-slate-400">{subtitle}</p>
          )}
        </div>
        {Icon && (
          <div className={`shrink-0 rounded-lg p-2.5 ${iconStyle}`}>
            <Icon className="h-4.5 w-4.5" size={18} strokeWidth={2} />
          </div>
        )}
      </div>
    </Comp>
  );
}
