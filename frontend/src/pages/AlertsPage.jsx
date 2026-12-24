import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Bell, Check, Clock, Navigation } from 'lucide-react';
import { api } from '../services/api';
import EmptyState from '../components/EmptyState';
import ErrorBanner from '../components/ErrorBanner';
import { formatDateTime } from '../utils/formatters';

export default function AlertsPage({ alerts = [], onRefresh }) {
  const navigate = useNavigate();
  const [typeFilter, setTypeFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const filtered = alerts.filter((a) => {
    const matchType = typeFilter === 'all' || a.alert_type === typeFilter;
    const matchSev = severityFilter === 'all' || a.severity === severityFilter;
    return matchType && matchSev;
  });

  const handleAck = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await api.acknowledgeAlert(id);
      if (onRefresh) await onRefresh();
    } catch (err) {
      setError(err.message || 'Could not acknowledge alert.');
    } finally {
      setBusyId(null);
    }
  };

  const iconForType = (type) => {
    if (type === 'DELAY') return AlertTriangle;
    if (type === 'ETA_SHIFT') return Clock;
    return Navigation;
  };

  const sevClasses = (sev) => {
    if (sev === 'critical') return 'bg-red-500/15 text-red-300 ring-red-500/25';
    if (sev === 'warning') return 'bg-amber-500/15 text-amber-300 ring-amber-500/25';
    return 'bg-cyan-500/15 text-cyan-300 ring-cyan-500/25';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-50">
            Operational Alerts
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Automated alerts triggered by delays, significant ETA shifts, and approaching stations.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-700/70 bg-navy-900 px-3 py-1.5 text-xs text-slate-200 focus:border-cyan-500/60 focus:outline-none"
          >
            <option value="all">All Types</option>
            <option value="DELAY">Delays</option>
            <option value="ETA_SHIFT">ETA Shifts</option>
            <option value="APPROACHING">Approaching Station</option>
          </select>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="rounded-lg border border-slate-700/70 bg-navy-900 px-3 py-1.5 text-xs text-slate-200 focus:border-cyan-500/60 focus:outline-none"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
            <option value="info">Info</option>
          </select>
        </div>
      </div>

      <ErrorBanner message={error} />

      {filtered.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No alerts matching filters"
          description="Step the simulation or relax your filters to inspect generated operational alerts."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((a) => {
            const Icon = iconForType(a.alert_type);
            return (
              <div
                key={a.id}
                className={`surface-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-opacity ${
                  a.is_acknowledged ? 'opacity-60' : ''
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className={`rounded-lg p-2.5 ring-1 shrink-0 ${sevClasses(a.severity)}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {a.alert_type.replace('_', ' ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate(`/tracking?train=${a.train_number}`)}
                        className="font-mono text-[11px] font-semibold text-cyan-400 hover:underline"
                      >
                        #{a.train_number}
                      </button>
                      <span className="font-mono text-[10px] text-slate-500">
                        {formatDateTime(a.created_at)}
                      </span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-100">{a.title}</h3>
                    <p className="mt-1 text-xs text-slate-400 leading-relaxed">{a.message}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  {a.is_acknowledged ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-400">
                      <Check className="h-3.5 w-3.5" /> Acknowledged
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === a.id}
                      onClick={() => handleAck(a.id)}
                      className="rounded-lg border border-slate-700/70 bg-navy-850 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-navy-750 disabled:opacity-60 transition-colors"
                    >
                      {busyId === a.id ? 'Saving…' : 'Acknowledge'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
