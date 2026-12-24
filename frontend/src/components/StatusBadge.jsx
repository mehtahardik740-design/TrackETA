import React from 'react';
import { getStatusMeta } from '../utils/formatters';

export default function StatusBadge({ status, size = 'sm' }) {
  const meta = getStatusMeta(status);
  const padding = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md font-medium whitespace-nowrap ring-1 ${padding} ${meta.bgClass} ${meta.textClass} ${meta.ringClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {status || 'Unknown'}
    </span>
  );
}
