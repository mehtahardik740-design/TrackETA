import React, { useEffect, useState } from 'react';
import { Activity, CloudRain, Gauge, ShieldAlert, TrafficCone } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import LoadingState from '../components/LoadingState';
import ErrorBanner from '../components/ErrorBanner';
import StatusBadge from '../components/StatusBadge';
import { congestionLabel, formatDelay } from '../utils/formatters';

const FACTOR_ICONS = {
  'Track Congestion': TrafficCone,
  'Weather Conditions': CloudRain,
  'Speed Restrictions': Gauge,
  'Operational Delays': ShieldAlert,
};

export default function DelayAnalysisPage({ refreshKey = 0 }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await api.getDelayAnalytics();
        if (active) setData(res);
      } catch (err) {
        if (active) setError(err.message || 'Failed to load delay analysis.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  if (loading && !data) return <LoadingState message="Analyzing delay factors across corridors…" />;

  const factors = data?.factor_breakdown || [];
  const weather = data?.weather_impact || [];
  const sections = data?.top_delayed_sections || [];
  const activeTrains = data?.active_train_factors || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-50">
            Delay Analysis
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Breakdown of estimated delay drivers across {data?.total_historical_records ?? 0} simulated historical section records.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] font-medium text-amber-300 ring-1 ring-amber-500/20 self-start sm:self-auto">
          <Activity className="h-3.5 w-3.5" /> Simulated / Estimated Factors
        </span>
      </div>

      <ErrorBanner message={error} />

      {/* Explicit transparency callout */}
      <div className="rounded-xl border border-slate-700/60 bg-navy-900 px-4 py-3 text-xs text-slate-300 flex flex-wrap items-center gap-x-6 gap-y-2">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <strong>Schedule / Distance / Time:</strong> Derived from internally consistent demo timetables
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          <strong>Weather / Congestion / Restrictions / Ops:</strong> Simulated sample estimates (no live API)
        </span>
      </div>

      {/* Factor cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {factors.map((f) => {
          const Icon = FACTOR_ICONS[f.factor] || Activity;
          return (
            <div key={f.factor} className="surface-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="rounded-lg bg-amber-500/10 p-2 text-amber-400">
                  <Icon className="h-4 w-4" />
                </div>
                <span className="rounded bg-amber-500/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-300">
                  SIMULATED
                </span>
              </div>
              <h2 className="mt-3 text-sm font-semibold text-slate-100">{f.factor}</h2>
              <p className="mt-1 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
                {f.avg_impact_min} <span className="text-xs font-normal text-slate-400">min avg</span>
              </p>
              <p className="mt-2 text-xs text-slate-400 leading-relaxed">{f.description}</p>
            </div>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="surface-card p-5">
          <h3 className="text-sm font-semibold text-slate-100">Average Delay by Weather Regime</h3>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">Sample weather dataset impact (simulated estimates)</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weather} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
                <XAxis dataKey="weather" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} unit="m" />
                <Tooltip
                  formatter={(v) => [`${v} min`, 'Avg Delay']}
                  contentStyle={{
                    background: '#0f172a',
                    border: '1px solid rgba(148,163,184,0.22)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="avg_delay_min" fill="#f59e0b" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card p-5">
          <h3 className="text-sm font-semibold text-slate-100">Highest Delay Rail Sections</h3>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">Top 10 route segments by average simulated arrival delay</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sections} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" horizontal={false} />
                <XAxis type="number" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} unit="m" />
                <YAxis
                  dataKey="section"
                  type="category"
                  width={98}
                  tick={{ fill: '#cbd5e1', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => [`${v} min`, 'Avg Delay']}
                  contentStyle={{
                    background: '#0f172a',
                    border: '1px solid rgba(148,163,184,0.22)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="avg_delay_min" fill="#06b6d4" radius={[0, 5, 5, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Active train factor matrix */}
      <div className="surface-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-100">Current Train Factor Snapshot</h3>
          <span className="font-mono text-[10px] uppercase text-slate-400">Simulated Live Factors</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800/70 text-[10px] uppercase tracking-wider text-slate-400">
                <th className="py-3 px-5 font-medium">Train</th>
                <th className="py-3 px-3 font-medium">Current Delay</th>
                <th className="py-3 px-3 font-medium">Weather (Sim)</th>
                <th className="py-3 px-3 font-medium">Congestion (Sim)</th>
                <th className="py-3 px-3 font-medium">Speed Restr.</th>
                <th className="py-3 px-3 font-medium">Ops Hold</th>
                <th className="py-3 px-5 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {activeTrains.map((t) => {
                const c = congestionLabel(t.congestion_index);
                return (
                  <tr key={t.train_number} className="hover:bg-navy-800/50">
                    <td className="py-3 px-5">
                      <div className="font-medium text-slate-100">{t.train_name}</div>
                      <div className="font-mono text-[11px] text-cyan-400">#{t.train_number}</div>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-200 tabular-nums">
                      {formatDelay(t.current_delay_min)}
                    </td>
                    <td className="py-3 px-3 text-slate-300">{t.weather_condition}</td>
                    <td className={`py-3 px-3 font-mono ${c.cls}`}>
                      {c.text} ({t.congestion_index})
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-300 tabular-nums">
                      +{t.speed_restriction_min}m
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-300 tabular-nums">
                      +{t.operational_delay_min}m
                    </td>
                    <td className="py-3 px-5 text-right">
                      <StatusBadge status={t.status} size="xs" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
