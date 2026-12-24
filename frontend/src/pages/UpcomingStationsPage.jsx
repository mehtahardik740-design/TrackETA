import React, { useEffect, useState } from 'react';
import { Clock3, Navigation } from 'lucide-react';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import LoadingState from '../components/LoadingState';
import ErrorBanner from '../components/ErrorBanner';
import { formatDelay } from '../utils/formatters';

export default function UpcomingStationsPage({ trains = [], refreshKey = 0 }) {
  const [selectedNum, setSelectedNum] = useState(trains[0]?.train_number || '12951');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!selectedNum) return;
      setLoading(true);
      setError('');
      try {
        const res = await api.getUpcomingStations(selectedNum);
        if (active) setData(res);
      } catch (err) {
        if (active) setError(err.message || 'Could not load upcoming stations.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [selectedNum, refreshKey]);

  const stations = data?.upcoming_stations || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-50">
            Upcoming Stations Board
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Scheduled vs. baseline vs. ML-predicted arrival estimates across remaining stops.
          </p>
        </div>
        <select
          aria-label="Select train"
          value={selectedNum}
          onChange={(e) => setSelectedNum(e.target.value)}
          className="rounded-lg border border-slate-700/70 bg-navy-900 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none"
        >
          {trains.map((t) => (
            <option key={t.train_number} value={t.train_number}>
              #{t.train_number} — {t.train_name}
            </option>
          ))}
        </select>
      </div>

      <ErrorBanner message={error} />

      {loading && !data ? (
        <LoadingState message="Calculating upcoming station ETAs…" />
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Clock3 className="h-4 w-4 text-cyan-400" />
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  {data?.train_name} <span className="font-mono text-cyan-400">#{data?.train_number}</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Propagating from current delay of {formatDelay(data?.current_delay_min)}
                </p>
              </div>
            </div>
            <span className="font-mono text-[10px] uppercase text-amber-300 bg-amber-500/10 px-2 py-1 rounded">
              SIMULATED DEMO ETA
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800/70 text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-5 font-medium">Seq</th>
                  <th className="py-3 px-3 font-medium">Station Name</th>
                  <th className="py-3 px-3 font-medium">Platform</th>
                  <th className="py-3 px-3 font-medium">Remaining Dist</th>
                  <th className="py-3 px-3 font-medium">Scheduled ETA</th>
                  <th className="py-3 px-3 font-medium">Baseline ETA</th>
                  <th className="py-3 px-3 font-medium">AI Predicted ETA</th>
                  <th className="py-3 px-3 font-medium">Delay (min)</th>
                  <th className="py-3 px-5 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {stations.map((s) => (
                  <tr key={s.station_code} className={s.is_next ? 'bg-cyan-500/5' : 'hover:bg-navy-800/50'}>
                    <td className="py-3.5 px-5 font-mono text-slate-500">{s.station_sequence}</td>
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-2">
                        {s.is_next && <Navigation className="h-3 w-3 text-cyan-400 shrink-0" />}
                        <span className="font-medium text-slate-100">{s.station_name}</span>
                        {s.is_next && (
                          <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-cyan-300">
                            NEXT
                          </span>
                        )}
                        {s.is_destination && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-300">
                            DEST
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[11px] text-slate-500">
                        {s.station_code} • {s.city}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 font-mono text-slate-300">PF {s.platform || '—'}</td>
                    <td className="py-3.5 px-3 font-mono text-slate-300 tabular-nums">
                      {s.distance_from_current_km} km
                    </td>
                    <td className="py-3.5 px-3 font-mono text-slate-400 tabular-nums">
                      {s.scheduled_arrival}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-slate-300 tabular-nums">
                      {s.baseline_eta}
                    </td>
                    <td className="py-3.5 px-3 font-mono font-semibold text-cyan-300 tabular-nums">
                      {s.predicted_eta}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-slate-100 tabular-nums">
                      {s.delay_min.toFixed(1)} min
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <StatusBadge status={s.status} size="xs" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
