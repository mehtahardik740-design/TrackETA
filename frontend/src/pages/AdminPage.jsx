import React, { useEffect, useState } from 'react';
import { CheckCircle2, Database, RefreshCw, RotateCcw, UploadCloud } from 'lucide-react';
import { api } from '../services/api';
import LoadingState from '../components/LoadingState';
import ErrorBanner from '../components/ErrorBanner';

const TABLES = [
  { key: 'trains', label: 'Trains' },
  { key: 'stations', label: 'Stations' },
  { key: 'historical_delays', label: 'Historical Delays' },
  { key: 'eta_predictions', label: 'ETA Predictions' },
  { key: 'alerts', label: 'Alerts' },
];

export default function AdminPage({ onDataChanged }) {
  const [activeTable, setActiveTable] = useState('trains');
  const [records, setRecords] = useState(null);
  const [perf, setPerf] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [file, setFile] = useState(null);
  const [retrainOnUpload, setRetrainOnUpload] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyAction, setBusyAction] = useState('');

  const loadData = async (table = activeTable) => {
    setLoading(true);
    setError('');
    try {
      const [recRes, perfRes] = await Promise.all([
        api.getAdminRecords(table, 30),
        api.getModelPerformance(),
      ]);
      setRecords(recRes);
      setPerf(perfRes);
    } catch (err) {
      setError(err.message || 'Failed to load admin records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(activeTable);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTable]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError('');
    setNotice('');
    try {
      const res = await api.uploadDataset(file, retrainOnUpload);
      setNotice(
        `Uploaded ${res.filename} (${res.dataset_type}): inserted ${res.rows_inserted} rows, skipped ${res.rows_skipped}.${
          res.model_retrained
            ? ` Model retrained — new RF MAE: ${res.latest_metrics?.mae_min}m.`
            : ''
        }`
      );
      setFile(null);
      await loadData(activeTable);
      if (onDataChanged) await onDataChanged();
    } catch (err) {
      setError(err.message || 'Dataset upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleRetrain = async () => {
    setBusyAction('retrain');
    setError('');
    setNotice('');
    try {
      const res = await api.retrainModel();
      setNotice(
        `Retrained RandomForestRegressor (${res.version}): MAE ${res.random_forest.mae_min}m, RMSE ${res.random_forest.rmse_min}m.`
      );
      await loadData(activeTable);
      if (onDataChanged) await onDataChanged();
    } catch (err) {
      setError(err.message || 'Retraining failed.');
    } finally {
      setBusyAction('');
    }
  };

  const handleResetDemo = async () => {
    setBusyAction('reset');
    setError('');
    setNotice('');
    try {
      await api.resetDemoData();
      setNotice('Demo database reset and ML model retrained from baseline CSV files.');
      await loadData(activeTable);
      if (onDataChanged) await onDataChanged();
    } catch (err) {
      setError(err.message || 'Reset failed.');
    } finally {
      setBusyAction('');
    }
  };

  const rows = records?.rows || [];
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  const counts = records?.table_counts || {};

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-50">
            Admin & Data Management
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Inspect SQLite tables, upload CSV datasets, retrain the ETA model, and manage demo state.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!!busyAction}
            onClick={handleRetrain}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busyAction === 'retrain' ? 'animate-spin' : ''}`} />
            Retrain ML Model
          </button>
          <button
            type="button"
            disabled={!!busyAction}
            onClick={handleResetDemo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/70 bg-navy-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-navy-800 disabled:opacity-60 transition-colors"
          >
            <RotateCcw className={`h-3.5 w-3.5 ${busyAction === 'reset' ? 'animate-spin' : ''}`} />
            Reset Demo Data
          </button>
        </div>
      </div>

      <ErrorBanner message={error} />
      {notice && (
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      {/* Upload CSV + Model training history */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <form onSubmit={handleUpload} className="surface-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <UploadCloud className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-slate-100">Upload CSV Dataset</h2>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Supports <code className="font-mono text-cyan-300">historical_delays</code> CSVs (auto-detected) or{' '}
            <code className="font-mono text-cyan-300">stations</code> CSVs. Max size 10 MB.
          </p>
          <div className="rounded-lg border border-dashed border-slate-700 bg-navy-950 p-4">
            <input
              id="csv-upload-input"
              type="file"
              accept=".csv"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-slate-300 file:mr-3 file:rounded-md file:border-0 file:bg-blue-600 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-blue-500"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={retrainOnUpload}
              onChange={(e) => setRetrainOnUpload(e.target.checked)}
              className="rounded border-slate-600 accent-cyan-400"
            />
            Automatically retrain Random Forest model after upload
          </label>
          <div>
            <button
              id="csv-upload-btn"
              type="submit"
              disabled={!file || uploading}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 transition-colors"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              {uploading ? 'Uploading & Processing…' : 'Upload Dataset'}
            </button>
          </div>
        </form>

        {/* Model history */}
        <div className="surface-card p-5 overflow-hidden">
          <h2 className="text-sm font-semibold text-slate-100 mb-1">Recent Model Evaluation Runs</h2>
          <p className="text-xs text-slate-400 mb-3">Measured MAE, RMSE, and R² stored in <code className="font-mono">model_metrics</code></p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800/70 text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3 font-medium">Model</th>
                  <th className="py-2 px-2 font-medium">MAE</th>
                  <th className="py-2 px-2 font-medium">RMSE</th>
                  <th className="py-2 px-2 font-medium">R²</th>
                  <th className="py-2 pl-2 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {(perf?.training_history || []).slice(0, 6).map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3">
                      <div className="text-slate-200 font-medium">{m.model_name.replace('Regressor', '').replace('Baseline', ' (Base)')}</div>
                      <div className="font-mono text-[10px] text-slate-500">{m.model_version}</div>
                    </td>
                    <td className="py-2.5 px-2 font-mono text-slate-200 tabular-nums">{m.mae_min}m</td>
                    <td className="py-2.5 px-2 font-mono text-slate-200 tabular-nums">{m.rmse_min}m</td>
                    <td className="py-2.5 px-2 font-mono text-slate-300 tabular-nums">{m.r2_score}</td>
                    <td className="py-2.5 pl-2 text-right">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                          m.is_active
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-slate-700/40 text-slate-400'
                        }`}
                      >
                        {m.is_active ? 'ACTIVE' : 'OLD'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Database browser */}
      <div className="surface-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Database className="h-4 w-4 text-cyan-400" />
            Database Explorer (SQLite)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TABLES.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTable(t.key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  activeTable === t.key
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'bg-navy-850 text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}{' '}
                <span className="font-mono text-[10px] opacity-75">
                  ({counts[t.key] ?? 0})
                </span>
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <LoadingState message={`Loading ${activeTable} records…`} height="min-h-[180px]" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800/70 text-[10px] uppercase tracking-wider text-slate-400">
                  {columns.map((c) => (
                    <th key={c} className="py-2.5 px-4 font-medium whitespace-nowrap">
                      {c.replace(/_/g, ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {rows.map((r, idx) => (
                  <tr key={idx} className="hover:bg-navy-800/40">
                    {columns.map((c) => (
                      <td key={c} className="py-2.5 px-4 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                        {String(r[c] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
