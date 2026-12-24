import React, { useEffect, useState } from 'react';
import { Cpu, Info, Sparkles } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import ErrorBanner from '../components/ErrorBanner';

const WEATHER_OPTIONS = ['Clear', 'Cloudy', 'Haze', 'Fog', 'Rain', 'Heavy Rain'];

export default function EtaPredictionPage({ trains = [] }) {
  const [form, setForm] = useState({
    train_number: '12951',
    scheduled_arrival: '21:36',
    current_delay_min: 12,
    historical_section_time_min: 140,
    distance_to_next_km: 185,
    train_speed_kmh: 82,
    weather_condition: 'Rain',
    congestion_index: 0.62,
    speed_restriction_min: 3,
    operational_delay_min: 2,
  });

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Pre-fill defaults when user picks a train
  const applyTrainDefaults = (num) => {
    const t = trains.find((x) => x.train_number === num);
    if (!t) return;
    setForm((prev) => ({
      ...prev,
      train_number: t.train_number,
      scheduled_arrival: t.next_scheduled_eta || prev.scheduled_arrival,
      current_delay_min: t.current_delay_min,
      distance_to_next_km: Math.max(10, t.distance_to_next_km),
      train_speed_kmh: t.current_speed_kmh || t.avg_speed_kmh,
      weather_condition: t.weather_condition || 'Clear',
      congestion_index: t.congestion_index ?? 0.35,
      historical_section_time_min: Math.round(
        Math.max(15, (Math.max(10, t.distance_to_next_km) / Math.max(30, t.avg_speed_kmh)) * 60)
      ),
    }));
  };

  const runPrediction = async (payload) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.predictEta({
        train_number: payload.train_number || null,
        scheduled_arrival: payload.scheduled_arrival,
        current_delay_min: Number(payload.current_delay_min),
        historical_section_time_min: Number(payload.historical_section_time_min) || null,
        distance_to_next_km: Number(payload.distance_to_next_km),
        train_speed_kmh: Number(payload.train_speed_kmh),
        weather_condition: payload.weather_condition,
        congestion_index: Number(payload.congestion_index),
        speed_restriction_min: Number(payload.speed_restriction_min),
        operational_delay_min: Number(payload.operational_delay_min),
      });
      setResult(res);
    } catch (err) {
      setError(err.message || 'Prediction failed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runPrediction(form);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    runPrediction(form);
  };

  const rf = result?.metrics?.random_forest;
  const base = result?.metrics?.baseline;
  const factors = result?.factors || [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-50">
          ETA Forecast
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Live inference comparing a Historical Average Baseline against a trained Scikit-learn Random Forest Regressor.
        </p>
      </div>

      <ErrorBanner message={error} />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Input Form */}
        <form onSubmit={handleSubmit} className="surface-card p-5 xl:col-span-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Cpu className="h-4 w-4 text-cyan-400" /> Prediction Inputs
            </h2>
            <span className="font-mono text-[10px] text-slate-500 uppercase">POST /api/predict</span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Load Train Context (Optional)
            </label>
            <select
              value={form.train_number}
              onChange={(e) => applyTrainDefaults(e.target.value)}
              className="w-full rounded-lg border border-slate-700/70 bg-navy-950 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none"
            >
              {trains.map((t) => (
                <option key={t.train_number} value={t.train_number}>
                  #{t.train_number} — {t.train_name} ({t.status})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Scheduled Arrival <span className="text-emerald-400 text-[10px]">OBS</span>
              </label>
              <input
                type="text"
                value={form.scheduled_arrival}
                onChange={(e) => setForm({ ...form, scheduled_arrival: e.target.value })}
                placeholder="HH:MM"
                className="w-full rounded-lg border border-slate-700/70 bg-navy-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Current Delay (min) <span className="text-emerald-400 text-[10px]">OBS</span>
              </label>
              <input
                type="number"
                min="0"
                max="300"
                step="0.5"
                value={form.current_delay_min}
                onChange={(e) => setForm({ ...form, current_delay_min: e.target.value })}
                className="w-full rounded-lg border border-slate-700/70 bg-navy-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Distance to Next (km) <span className="text-emerald-400 text-[10px]">OBS</span>
              </label>
              <input
                type="number"
                min="1"
                max="1000"
                value={form.distance_to_next_km}
                onChange={(e) => setForm({ ...form, distance_to_next_km: e.target.value })}
                className="w-full rounded-lg border border-slate-700/70 bg-navy-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Section Time (min) <span className="text-slate-500 text-[10px]">HIST</span>
              </label>
              <input
                type="number"
                min="5"
                max="600"
                value={form.historical_section_time_min}
                onChange={(e) => setForm({ ...form, historical_section_time_min: e.target.value })}
                className="w-full rounded-lg border border-slate-700/70 bg-navy-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Train Speed (km/h)
              </label>
              <input
                type="number"
                min="10"
                max="160"
                value={form.train_speed_kmh}
                onChange={(e) => setForm({ ...form, train_speed_kmh: e.target.value })}
                className="w-full rounded-lg border border-slate-700/70 bg-navy-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Weather <span className="text-amber-400 text-[10px]">SIM</span>
              </label>
              <select
                value={form.weather_condition}
                onChange={(e) => setForm({ ...form, weather_condition: e.target.value })}
                className="w-full rounded-lg border border-slate-700/70 bg-navy-950 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none"
              >
                {WEATHER_OPTIONS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <label className="font-medium text-slate-300">
                Track Congestion Index <span className="text-amber-400 text-[10px]">SIM</span>
              </label>
              <span className="font-mono text-cyan-300">{Number(form.congestion_index).toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0.05"
              max="1"
              step="0.01"
              value={form.congestion_index}
              onChange={(e) => setForm({ ...form, congestion_index: e.target.value })}
              className="w-full accent-cyan-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Speed Restriction (m) <span className="text-amber-400 text-[10px]">SIM</span>
              </label>
              <input
                type="number"
                min="0"
                max="60"
                step="0.5"
                value={form.speed_restriction_min}
                onChange={(e) => setForm({ ...form, speed_restriction_min: e.target.value })}
                className="w-full rounded-lg border border-slate-700/70 bg-navy-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Operational Delay (m) <span className="text-amber-400 text-[10px]">SIM</span>
              </label>
              <input
                type="number"
                min="0"
                max="60"
                step="0.5"
                value={form.operational_delay_min}
                onChange={(e) => setForm({ ...form, operational_delay_min: e.target.value })}
                className="w-full rounded-lg border border-slate-700/70 bg-navy-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none"
              />
            </div>
          </div>

          <button
            id="run-prediction-btn"
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-navy-950 transition-colors"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Running Random Forest Model…' : 'Predict Arrival Time'}
          </button>
        </form>

        {/* Results */}
        <div className="xl:col-span-7 space-y-5">
          {result && (
            <>
              {/* KPI outputs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="surface-card p-4">
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">Scheduled Arrival</p>
                  <p className="mt-2 font-mono text-2xl font-semibold text-slate-200 tabular-nums">
                    {result.scheduled_arrival}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Timetable input</p>
                </div>
                <div className="surface-card p-4 border-cyan-500/35 bg-cyan-500/5">
                  <p className="text-[11px] uppercase tracking-wider text-cyan-300">AI Predicted ETA</p>
                  <p className="mt-2 font-mono text-2xl font-semibold text-cyan-300 tabular-nums">
                    {result.predicted_eta}
                  </p>
                  <p className="mt-1 text-xs text-slate-300 font-mono">
                    Expected delay: +{result.predicted_delay_min.toFixed(1)} min
                  </p>
                </div>
                <div className="surface-card p-4">
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">Baseline Avg ETA</p>
                  <p className="mt-2 font-mono text-2xl font-semibold text-slate-200 tabular-nums">
                    {result.baseline_eta}
                  </p>
                  <p className="mt-1 text-xs text-slate-400 font-mono">
                    Baseline delay: +{result.baseline_delay_min.toFixed(1)} min
                  </p>
                </div>
              </div>

              {/* Error Metrics (measured, never invented) */}
              <div className="surface-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="text-sm font-semibold text-slate-100">
                    Measured Test-Set Error Metrics
                  </h3>
                  <span className="font-mono text-[10px] text-slate-400">
                    Held-out 20% split ({rf?.test_samples ?? 0} samples)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-lg bg-navy-850 p-3.5 border border-slate-800">
                    <p className="text-xs font-medium text-cyan-300">Random Forest Regressor</p>
                    <div className="mt-2.5 flex items-baseline gap-5 font-mono">
                      <div>
                        <span className="text-[10px] text-slate-500 block">MAE</span>
                        <span className="text-lg font-semibold text-slate-50">{rf?.mae_min}m</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block">RMSE</span>
                        <span className="text-lg font-semibold text-slate-50">{rf?.rmse_min}m</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block">R²</span>
                        <span className="text-lg font-semibold text-emerald-400">{rf?.r2_score}</span>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-lg bg-navy-850 p-3.5 border border-slate-800">
                    <p className="text-xs font-medium text-slate-300">Historical Average Baseline</p>
                    <div className="mt-2.5 flex items-baseline gap-5 font-mono">
                      <div>
                        <span className="text-[10px] text-slate-500 block">MAE</span>
                        <span className="text-lg font-semibold text-slate-200">{base?.mae_min}m</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block">RMSE</span>
                        <span className="text-lg font-semibold text-slate-200">{base?.rmse_min}m</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block">R²</span>
                        <span className="text-lg font-semibold text-slate-300">{base?.r2_score}</span>
                      </div>
                    </div>
                  </div>
                </div>
                <p className="mt-3 flex items-start gap-1.5 text-[11px] text-slate-400">
                  <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-500" />
                  {result.data_notice}
                </p>
              </div>

              {/* Factor breakdown */}
              <div className="surface-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">Factors Affecting This Prediction</h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Observed inputs vs. simulated/estimated operational factors
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-[10px] font-mono">
                    <span className="flex items-center gap-1 text-emerald-400">
                      <span className="h-2 w-2 rounded-sm bg-emerald-500" /> Observed
                    </span>
                    <span className="flex items-center gap-1 text-amber-400">
                      <span className="h-2 w-2 rounded-sm bg-amber-500" /> Simulated
                    </span>
                  </div>
                </div>
                <div className="h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={factors}
                      layout="vertical"
                      margin={{ top: 4, right: 24, left: 10, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" horizontal={false} />
                      <XAxis type="number" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} unit="m" />
                      <YAxis
                        dataKey="factor"
                        type="category"
                        width={135}
                        tick={{ fill: '#cbd5e1', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(v, _n, props) => [`+${v} min (${props.payload.source_type})`, 'Est. Impact']}
                        contentStyle={{
                          background: '#0f172a',
                          border: '1px solid rgba(148,163,184,0.22)',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="impact_min" radius={[0, 5, 5, 0]}>
                        {factors.map((f) => (
                          <Cell
                            key={f.factor}
                            fill={f.source_type === 'OBSERVED_INPUT' ? '#10b981' : '#f59e0b'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
