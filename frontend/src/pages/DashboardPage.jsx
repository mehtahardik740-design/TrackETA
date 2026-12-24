import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Cpu,
  TrainFront,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import KpiCard from '../components/KpiCard';
import StatusBadge from '../components/StatusBadge';
import LoadingState from '../components/LoadingState';
import ErrorBanner from '../components/ErrorBanner';
import TrainMap from '../components/TrainMap';
import { formatDelay } from '../utils/formatters';

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-700/60 bg-navy-900 px-3 py-2 text-xs shadow-xl">
      <p className="font-mono text-slate-300 mb-1">{label}</p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-slate-400">
            <span className="h-2 w-2 rounded-full" style={{ background: entry.color }} />
            {entry.name}
          </span>
          <span className="font-mono font-medium text-slate-100 tabular-nums">
            {entry.value} min
          </span>
        </div>
      ))}
    </div>
  );
}

export default function DashboardPage({ summary, trains, stations, alerts, loading, error, onRefresh }) {
  const navigate = useNavigate();

  const statusData = useMemo(() => {
    return (summary?.status_distribution || []).filter((s) => s.value >= 0);
  }, [summary]);

  if (loading && !summary) {
    return <LoadingState message="Loading operations data…" height="min-h-[420px]" />;
  }

  const kpis = summary?.kpis || {};
  const trends = summary?.eta_trends || [];
  const recentAlerts = (alerts || []).slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-50">
            Operations Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Railway corridor overview, train running status and estimated arrival trends.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/predict')}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 transition-colors self-start sm:self-auto"
        >
          <Cpu className="h-3.5 w-3.5" />
          Open ETA Forecast
        </button>
      </div>

      <ErrorBanner message={error} onRetry={onRefresh} />

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Total Monitored"
          value={kpis.total_trains ?? '—'}
          subtitle={`${stations.length} stations across active corridors`}
          icon={TrainFront}
          accent="blue"
          onClick={() => navigate('/tracking')}
        />
        <KpiCard
          label="On-Time Trains"
          value={kpis.on_time_trains ?? '—'}
          subtitle="Running within ≤ 5 min tolerance"
          icon={CheckCircle2}
          accent="emerald"
          onClick={() => navigate('/tracking?status=On Time')}
        />
        <KpiCard
          label="Delayed Trains"
          value={kpis.total_delayed ?? '—'}
          subtitle={`${kpis.minor_delay_trains ?? 0} minor • ${kpis.delayed_trains ?? 0} major delay`}
          icon={AlertTriangle}
          accent="red"
          onClick={() => navigate('/tracking?status=Delayed')}
        />
        <KpiCard
          label="Average Delay"
          value={kpis.average_delay_min !== undefined ? `${kpis.average_delay_min}m` : '—'}
          subtitle={
            kpis.model_mae_min !== undefined
              ? `RF Model MAE: ${kpis.model_mae_min}m (RMSE ${kpis.model_rmse_min}m)`
              : 'Computed from active simulated trains'
          }
          icon={Clock}
          accent="cyan"
          onClick={() => navigate('/analytics')}
        />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="surface-card p-5 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">ETA Delay Trend (14-Day History)</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Daily average actual vs. ML-predicted delay from simulated historical records
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400 bg-navy-800 px-2 py-1 rounded">
              Minutes
            </span>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="actualFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="predFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <Area
                  type="monotone"
                  dataKey="avg_actual_delay"
                  name="Actual Delay"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fill="url(#actualFill)"
                />
                <Area
                  type="monotone"
                  dataKey="avg_predicted_delay"
                  name="Predicted Delay"
                  stroke="#06b6d4"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  fill="url(#predFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status overview */}
        <div className="surface-card p-5 flex flex-col">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Train Status Overview</h2>
            <p className="text-xs text-slate-400 mt-0.5">Current demo fleet breakdown</p>
          </div>
          <div className="h-[195px] w-full my-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={54}
                  outerRadius={78}
                  paddingAngle={3}
                  stroke="none"
                >
                  {statusData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v, name) => [`${v} trains`, name]}
                  contentStyle={{
                    background: '#0f172a',
                    border: '1px solid rgba(148,163,184,0.22)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-auto space-y-2 pt-2 border-t border-slate-800/80">
            {statusData.map((item) => (
              <div key={item.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  {item.name}
                </span>
                <span className="font-mono font-semibold text-slate-100 tabular-nums">
                  {item.value}{' '}
                  <span className="text-slate-500 font-normal">
                    ({kpis.total_trains ? Math.round((item.value / kpis.total_trains) * 100) : 0}%)
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Table + Alerts/Map */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Recently tracked trains */}
        <div className="surface-card xl:col-span-2 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Recently Tracked Trains</h2>
              <p className="text-xs text-slate-400 mt-0.5">Select any train to view route & upcoming ETAs</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/tracking')}
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-emerald-800"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800/70 text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-5 font-medium">Train</th>
                  <th className="py-3 px-3 font-medium">Corridor</th>
                  <th className="py-3 px-3 font-medium">Next Stop</th>
                  <th className="py-3 px-3 font-medium">Sched / Pred</th>
                  <th className="py-3 px-3 font-medium">Delay</th>
                  <th className="py-3 px-5 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {trains.map((t) => (
                  <tr
                    key={t.train_number}
                    onClick={() => navigate(`/tracking?train=${t.train_number}`)}
                    className="hover:bg-navy-800/70 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-5">
                      <div className="font-medium text-slate-100">{t.train_name}</div>
                      <div className="font-mono text-[11px] text-cyan-400">#{t.train_number}</div>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-300 whitespace-nowrap">
                      {t.source_code} → {t.destination_code}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="text-slate-200">{t.next_station_code}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">{t.distance_to_next_km} km away</div>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                      <span className="text-slate-400">{t.next_scheduled_eta || '—'}</span>
                      <span className="mx-1 text-slate-600">/</span>
                      <span className="text-emerald-800 font-medium">{t.next_predicted_eta || '—'}</span>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-200 tabular-nums whitespace-nowrap">
                      {formatDelay(t.current_delay_min)}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <StatusBadge status={t.status} size="xs" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right column: Corridor mini-map + alerts */}
        <div className="space-y-5">
          <div className="surface-card p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-100">Corridor Snapshot</h2>
              <button
                type="button"
                onClick={() => navigate('/map')}
                className="text-xs font-medium text-cyan-400 hover:text-emerald-800"
              >
                Expand map
              </button>
            </div>
            <TrainMap
              trains={trains}
              stations={stations}
              heightClass="h-[220px]"
              onSelectTrain={(num) => navigate(`/tracking?train=${num}`)}
            />
          </div>

          <div className="surface-card p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
                <Activity className="h-4 w-4 text-amber-400" />
                Active Alerts
              </h2>
              <button
                type="button"
                onClick={() => navigate('/alerts')}
                className="text-xs font-medium text-cyan-400 hover:text-emerald-800"
              >
                View all
              </button>
            </div>
            <div className="space-y-2.5">
              {recentAlerts.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">No active alerts.</p>
              ) : (
                recentAlerts.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-lg bg-navy-850 px-3 py-2.5 border border-slate-800/70"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-[10px] font-semibold uppercase ${
                          a.severity === 'critical'
                            ? 'text-red-400'
                            : a.severity === 'warning'
                            ? 'text-amber-400'
                            : 'text-cyan-400'
                        }`}
                      >
                        {a.alert_type.replace('_', ' ')}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">#{a.train_number}</span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-200 line-clamp-1">{a.title}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
