import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import KpiCard from '../components/KpiCard';
import LoadingState from '../components/LoadingState';
import ErrorBanner from '../components/ErrorBanner';
import { BarChart3, CheckCircle2, Cpu, TrendingDown } from 'lucide-react';

export default function AnalyticsPage() {
  const [delays, setDelays] = useState(null);
  const [perf, setPerf] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const [dRes, pRes] = await Promise.all([
          api.getDelayAnalytics(),
          api.getModelPerformance(),
        ]);
        if (active) {
          setDelays(dRes);
          setPerf(pRes);
        }
      } catch (err) {
        if (active) setError(err.message || 'Failed to load analytics.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading && !perf) return <LoadingState message="Loading historical analytics & model benchmarks…" />;

  const rf = perf?.active_models?.random_forest || {};
  const base = perf?.active_models?.baseline || {};
  const comparison = perf?.comparison || [];
  const samplePreds = perf?.sample_predictions || [];
  const importances = perf?.feature_importances || [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-50">
          Historical Analytics & Model Performance
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Actual delay trends and honest evaluation of Baseline vs. Random Forest Regressor on a held-out 20% test split.
        </p>
      </div>

      <ErrorBanner message={error} />

      {/* ML KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Random Forest MAE"
          value={rf.mae_min !== undefined ? `${rf.mae_min}m` : '—'}
          subtitle={`vs. Baseline ${base.mae_min ?? '—'}m`}
          icon={Cpu}
          accent="cyan"
        />
        <KpiCard
          label="Random Forest RMSE"
          value={rf.rmse_min !== undefined ? `${rf.rmse_min}m` : '—'}
          subtitle={`vs. Baseline ${base.rmse_min ?? '—'}m`}
          icon={BarChart3}
          accent="blue"
        />
        <KpiCard
          label="MAE Reduction"
          value={`${perf?.improvement?.mae_reduction_pct ?? 0}%`}
          subtitle="Improvement over historical average"
          icon={TrendingDown}
          accent="emerald"
        />
        <KpiCard
          label="RF Test R² Score"
          value={rf.r2_score ?? '—'}
          subtitle={`${rf.train_samples ?? 0} train / ${rf.test_samples ?? 0} test rows`}
          icon={CheckCircle2}
          accent="emerald"
        />
      </div>

      {/* Avg delay by train + Daily trend */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="surface-card p-5">
          <h2 className="text-sm font-semibold text-slate-100">Average Delay by Train</h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">60-day simulated historical mean arrival delay</p>
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={delays?.avg_delay_by_train || []} margin={{ top: 8, right: 12, left: -12, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
                <XAxis
                  dataKey="train_number"
                  tick={{ fill: '#94a3b8', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} unit="m" />
                <Tooltip
                  formatter={(v, name) => [`${v} min`, name]}
                  labelFormatter={(val) => {
                    const found = (delays?.avg_delay_by_train || []).find((x) => x.train_number === val);
                    return found ? `${found.train_name} (#${val})` : val;
                  }}
                  contentStyle={{
                    background: '#0f172a',
                    border: '1px solid rgba(148,163,184,0.22)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="avg_delay_min" name="Avg Delay" fill="#3b82f6" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card p-5">
          <h2 className="text-sm font-semibold text-slate-100">Daily Delay Trend (30 Days)</h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">Mean delay across all corridor sections per day</p>
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={delays?.daily_delay_trends || []} margin={{ top: 8, right: 12, left: -12, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} unit="m" />
                <Tooltip
                  contentStyle={{
                    background: '#0f172a',
                    border: '1px solid rgba(148,163,184,0.22)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="avg_delay_min"
                  name="Avg Delay (min)"
                  stroke="#06b6d4"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Actual vs Predicted & Model Error Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="surface-card p-5 xl:col-span-2">
          <h2 className="text-sm font-semibold text-slate-100">Actual vs. Predicted Delay (Held-Out Test Set)</h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            Comparing ground-truth test samples against Baseline & Random Forest predictions
          </p>
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={samplePreds} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
                <XAxis dataKey="train_number" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} unit="m" />
                <Tooltip
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.label || ''}
                  contentStyle={{
                    background: '#0f172a',
                    border: '1px solid rgba(148,163,184,0.22)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="actual_delay_min" name="Actual Delay" stroke="#e2e8f0" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="rf_delay_min" name="Random Forest" stroke="#06b6d4" strokeWidth={2} dot={false} />
                <Line
                  type="monotone"
                  dataKey="baseline_delay_min"
                  name="Baseline Avg"
                  stroke="#f59e0b"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card p-5">
          <h2 className="text-sm font-semibold text-slate-100">Model Prediction Error</h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">Lower MAE & RMSE indicates better accuracy</p>
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparison} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
                <XAxis dataKey="model" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} unit="m" />
                <Tooltip
                  formatter={(v) => [`${v} min`]}
                  contentStyle={{
                    background: '#0f172a',
                    border: '1px solid rgba(148,163,184,0.22)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="mae_min" name="MAE (min)" fill="#06b6d4" radius={[5, 5, 0, 0]} />
                <Bar dataKey="rmse_min" name="RMSE (min)" fill="#3b82f6" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Feature Importances */}
      <div className="surface-card p-5">
        <h2 className="text-sm font-semibold text-slate-100">Random Forest Feature Importances</h2>
        <p className="text-xs text-slate-400 mt-0.5 mb-4">
          Relative contribution of each input feature during model training
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
          {importances.slice(0, 8).map((feat) => (
            <div key={feat.feature}>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-200">{feat.label}</span>
                <span className="font-mono text-cyan-300 tabular-nums">{feat.importance_pct}%</span>
              </div>
              <div className="h-2 rounded-full bg-navy-950 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400"
                  style={{ width: `${Math.min(100, feat.importance_pct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
