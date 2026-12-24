import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CloudRain, Gauge, MapPin, Navigation, Search, TrainFront } from 'lucide-react';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import TrainMap from '../components/TrainMap';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import ErrorBanner from '../components/ErrorBanner';
import { congestionLabel, formatDelay } from '../utils/formatters';

const STATUS_FILTERS = ['all', 'On Time', 'Minor Delay', 'Delayed'];

export default function SearchTrackingPage({ trains = [], refreshKey = 0 }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTrain = searchParams.get('train') || trains[0]?.train_number || '12951';
  const initialStatus = searchParams.get('status') || 'all';

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [selectedNum, setSelectedNum] = useState(initialTrain);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const filtered = trains.filter((t) => {
    const q = query.trim().toLowerCase();
    const matchText =
      !q ||
      t.train_number.toLowerCase().includes(q) ||
      t.train_name.toLowerCase().includes(q) ||
      t.source_name.toLowerCase().includes(q) ||
      t.destination_name.toLowerCase().includes(q);
    const matchStatus =
      statusFilter === 'all' || t.status.toLowerCase() === statusFilter.toLowerCase();
    return matchText && matchStatus;
  });

  useEffect(() => {
    let active = true;
    async function load() {
      if (!selectedNum) return;
      setLoading(true);
      setError('');
      try {
        const res = await api.getTrainDetail(selectedNum);
        if (active) setDetail(res);
      } catch (err) {
        if (active) setError(err.message || 'Failed to load train details.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [selectedNum, refreshKey]);

  const handleSelect = (num) => {
    setSelectedNum(num);
    setSearchParams({ train: num });
  };

  const trainInfo = detail?.train;
  const route = detail?.route || [];
  const upcoming = detail?.upcoming_stations || [];
  const cong = congestionLabel(trainInfo?.congestion_index);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-50">
          Train Search & Tracking
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Search by train number or name to inspect live simulated location, route timeline, and predicted ETAs.
        </p>
      </div>

      {/* Search & filter bar */}
      <div className="surface-card p-4 flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            id="train-search-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by train number (e.g. 12951) or name (Rajdhani)…"
            className="w-full rounded-lg border border-slate-700/60 bg-navy-950 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === st
                  ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/30'
                  : 'bg-navy-850 text-slate-400 hover:text-slate-200'
              }`}
            >
              {st === 'all' ? 'All Trains' : st}
            </button>
          ))}
        </div>
      </div>

      <ErrorBanner message={error} />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Train list */}
        <div className="xl:col-span-4 space-y-2.5 max-h-[760px] overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <EmptyState
              icon={TrainFront}
              title="No matching trains"
              description="Try another train number, train name, or reset the status filter."
            />
          ) : (
            filtered.map((t) => {
              const isSelected = t.train_number === selectedNum;
              return (
                <button
                  key={t.train_number}
                  type="button"
                  onClick={() => handleSelect(t.train_number)}
                  className={`w-full text-left rounded-xl border p-4 transition-colors ${
                    isSelected
                      ? 'bg-blue-500/10 border-cyan-500/40'
                      : 'bg-navy-900/90 border-slate-800/80 hover:bg-navy-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] font-semibold text-cyan-400">
                        #{t.train_number}
                      </span>
                      <h3 className="text-sm font-semibold text-slate-100 leading-snug mt-0.5">
                        {t.train_name}
                      </h3>
                    </div>
                    <StatusBadge status={t.status} size="xs" />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400">
                    <span className="font-mono">
                      {t.source_code} → {t.destination_code}
                    </span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {formatDelay(t.current_delay_min)}
                    </span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full rounded-full bg-navy-950 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all"
                      style={{ width: `${Math.min(100, Math.max(4, t.overall_progress_pct))}%` }}
                    />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Detail view */}
        <div className="xl:col-span-8 space-y-5">
          {loading && !detail ? (
            <LoadingState message={`Loading telemetry for #${selectedNum}…`} height="min-h-[380px]" />
          ) : trainInfo ? (
            <>
              {/* Hero header */}
              <div className="surface-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-mono text-xs font-semibold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded">
                        #{trainInfo.train_number}
                      </span>
                      <span className="text-xs text-slate-400">{trainInfo.train_type}</span>
                      <StatusBadge status={trainInfo.status} />
                    </div>
                    <h2 className="mt-2 text-lg sm:text-xl font-semibold text-slate-50">
                      {trainInfo.train_name}
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      {trainInfo.source_name} ({trainInfo.source_code}) → {trainInfo.destination_name} ({trainInfo.destination_code}) • {trainInfo.total_distance_km} km
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">Current Delay</p>
                    <p className="font-mono text-2xl font-semibold text-slate-50 tabular-nums mt-0.5">
                      {formatDelay(trainInfo.current_delay_min)}
                    </p>
                  </div>
                </div>

                {/* Progress bar */}
                <div>
                  <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                    <span>Passed: <strong className="text-slate-200">{trainInfo.last_station_name}</strong></span>
                    <span className="font-mono tabular-nums text-cyan-300">{trainInfo.overall_progress_pct}% completed</span>
                    <span>Next: <strong className="text-slate-200">{trainInfo.next_station_name}</strong></span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-navy-950 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(3, trainInfo.overall_progress_pct))}%` }}
                    />
                  </div>
                </div>

                {/* Telemetry strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-800/80">
                  <div className="flex items-center gap-2.5">
                    <Gauge className="h-4 w-4 text-cyan-400 shrink-0" />
                    <div>
                      <p className="text-[10px] uppercase text-slate-500">Speed</p>
                      <p className="font-mono text-xs font-medium text-slate-100 tabular-nums">
                        {trainInfo.current_speed_kmh} km/h
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Navigation className="h-4 w-4 text-blue-400 shrink-0" />
                    <div>
                      <p className="text-[10px] uppercase text-slate-500">To Next Stop</p>
                      <p className="font-mono text-xs font-medium text-slate-100 tabular-nums">
                        {trainInfo.distance_to_next_km} km
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <CloudRain className="h-4 w-4 text-amber-400 shrink-0" />
                    <div>
                      <p className="text-[10px] uppercase text-slate-500">Weather (Sim)</p>
                      <p className="text-xs font-medium text-slate-100">{trainInfo.weather_condition}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <MapPin className="h-4 w-4 text-emerald-400 shrink-0" />
                    <div>
                      <p className="text-[10px] uppercase text-slate-500">Congestion (Sim)</p>
                      <p className={`font-mono text-xs font-medium ${cong.cls}`}>
                        {cong.text} ({trainInfo.congestion_index})
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Focused route map */}
              <TrainMap
                trains={[trainInfo]}
                routeStops={route}
                selectedTrainNumber={trainInfo.train_number}
                heightClass="h-[280px]"
                fitToRoute
              />

              {/* Upcoming Stations Table */}
              <div className="surface-card overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-100">Upcoming Stations & AI ETAs</h3>
                  <span className="font-mono text-[10px] text-slate-400 uppercase">
                    {upcoming.length} stops remaining
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800/70 text-[10px] uppercase tracking-wider text-slate-400">
                        <th className="py-2.5 px-5 font-medium">Station</th>
                        <th className="py-2.5 px-3 font-medium">Dist Left</th>
                        <th className="py-2.5 px-3 font-medium">Scheduled</th>
                        <th className="py-2.5 px-3 font-medium">Predicted ETA</th>
                        <th className="py-2.5 px-3 font-medium">Delay</th>
                        <th className="py-2.5 px-5 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/50">
                      {upcoming.map((s) => (
                        <tr key={s.station_code} className={s.is_next ? 'bg-cyan-500/5' : ''}>
                          <td className="py-3 px-5">
                            <div className="flex items-center gap-2">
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
                              {s.station_code} • PF {s.platform || '—'}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-300 tabular-nums">
                            {s.distance_from_current_km} km
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-400 tabular-nums">
                            {s.scheduled_arrival}
                          </td>
                          <td className="py-3 px-3 font-mono font-semibold text-cyan-300 tabular-nums">
                            {s.predicted_eta}
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-200 tabular-nums">
                            {formatDelay(s.delay_min)}
                          </td>
                          <td className="py-3 px-5 text-right">
                            <StatusBadge status={s.status} size="xs" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
