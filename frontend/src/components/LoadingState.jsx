import React from 'react';
import { Loader2 } from 'lucide-react';

export default function LoadingState({ message = 'Loading railway telemetry…', height = 'min-h-[240px]' }) {
  return (
    <div className={`surface-card flex flex-col items-center justify-center gap-3 p-8 ${height}`}>
      <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
      <p className="text-sm text-slate-400">{message}</p>
    </div>
  );
}
