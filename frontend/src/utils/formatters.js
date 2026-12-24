export const STATUS_META = {
  'On Time': {
    color: '#10b981',
    bgClass: 'bg-emerald-500/10',
    textClass: 'text-emerald-400',
    dotClass: 'bg-emerald-400',
    ringClass: 'ring-emerald-500/20',
  },
  'Minor Delay': {
    color: '#f59e0b',
    bgClass: 'bg-amber-500/10',
    textClass: 'text-amber-400',
    dotClass: 'bg-amber-400',
    ringClass: 'ring-amber-500/20',
  },
  Delayed: {
    color: '#ef4444',
    bgClass: 'bg-red-500/10',
    textClass: 'text-red-400',
    dotClass: 'bg-red-400',
    ringClass: 'ring-red-500/20',
  },
};

export function getStatusMeta(status) {
  return (
    STATUS_META[status] || {
      color: '#64748b',
      bgClass: 'bg-slate-500/10',
      textClass: 'text-slate-300',
      dotClass: 'bg-slate-400',
      ringClass: 'ring-slate-500/20',
    }
  );
}

export function formatDelay(minutes) {
  if (minutes === null || minutes === undefined || Number.isNaN(Number(minutes))) {
    return '—';
  }
  const n = Number(minutes);
  if (n <= 0.5) return 'On Time';
  return `+${n.toFixed(1).replace(/\.0$/, '')} min`;
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  try {
    const dt = new Date(iso);
    return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return String(iso);
  }
}

export function congestionLabel(val) {
  const n = Number(val ?? 0);
  if (n >= 0.72) return { text: 'High', cls: 'text-red-400' };
  if (n >= 0.45) return { text: 'Moderate', cls: 'text-amber-400' };
  return { text: 'Low', cls: 'text-emerald-400' };
}
