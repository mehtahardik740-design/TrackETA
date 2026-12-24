import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Clock3,
  Cpu,
  Database,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Pause,
  Play,
  RefreshCw,
  Search,
  TrainFront,
  X,
} from 'lucide-react';
import { formatDateTime } from '../utils/formatters';

const NAV_GROUPS = [
  {
    title: 'Operations',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/tracking', label: 'Search & Track', icon: Search },
      { to: '/map', label: 'Live Train Map', icon: MapIcon },
      { to: '/upcoming', label: 'Upcoming Stations', icon: Clock3 },
    ],
  },
  {
    title: 'Intelligence',
    items: [
      { to: '/predict', label: 'ETA Forecast', icon: Cpu },
      { to: '/delays', label: 'Delay Analysis', icon: Activity },
      { to: '/analytics', label: 'Historical Analytics', icon: BarChart3 },
    ],
  },
  {
    title: 'System',
    items: [
      { to: '/alerts', label: 'Alerts', icon: Bell, showBadge: true },
      { to: '/admin', label: 'Admin & Data', icon: Database },
    ],
  },
];

export default function Layout({
  children,
  alertCount = 0,
  connectionState = 'live',
  lastUpdate = null,
  liveEnabled = true,
  onToggleLive,
  onManualTick,
  isTicking = false,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const renderNavContent = () => (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex items-center gap-2.5 px-5 py-5 border-b border-slate-200">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 text-emerald-700">
          <TrainFront className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[15px] font-semibold tracking-tight text-slate-50">
              TrackETA
            </span>
          </div>
          <p className="text-[11px] text-slate-400 truncate">Rail Operations Desk</p>
        </div>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-800'
                          : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                      }`
                    }
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.showBadge && alertCount > 0 && (
                      <span className="rounded-full bg-red-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-300 tabular-nums">
                        {alertCount}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer note */}
      <div className="border-t border-slate-200 p-4">
        <div className="rounded-lg bg-slate-950 px-3 py-2.5 border border-slate-200">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
            Simulated Demo Data
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Sample operating data for demonstration. Live railway feeds are not connected.
          </p>
        </div>
      </div>
    </div>
  );

  const stateColor =
    connectionState === 'live'
      ? 'bg-emerald-400'
      : connectionState === 'polling'
      ? 'bg-cyan-400'
      : 'bg-slate-500';
  const stateLabel =
    connectionState === 'live'
      ? 'Auto refresh'
      : connectionState === 'polling'
      ? 'Polling'
      : connectionState === 'paused'
      ? 'Paused'
      : 'Connecting';

  return (
    <div className="min-h-screen bg-navy-950 text-slate-50 flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block lg:w-60 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white border-r border-slate-200">
        {renderNavContent()}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[1000] lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] bg-white border-r border-slate-800 h-full">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1.5 text-slate-400 hover:bg-slate-900 hover:text-slate-100"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
            {renderNavContent()}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-[500] flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 sm:px-6 py-3 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-400 hover:bg-slate-900 hover:text-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1 text-[11px] font-mono font-semibold text-amber-800 ring-1 ring-amber-200">
                DEMO FEED
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-400">
                <span className={`h-2 w-2 rounded-full ${stateColor}`} />
                <span>{stateLabel}</span>
                {lastUpdate && (
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    • {formatDateTime(lastUpdate)}
                  </span>
                )}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLive}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/60 bg-white px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-900 transition-colors"
              id="toggle-live-feed-btn"
            >
              {liveEnabled ? <Pause className="h-3.5 w-3.5 text-emerald-700" /> : <Play className="h-3.5 w-3.5 text-emerald-400" />}
              {liveEnabled ? 'Pause Sim' : 'Resume Sim'}
            </button>
            <button
              type="button"
              onClick={onManualTick}
              disabled={isTicking}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60 transition-colors"
              id="manual-tick-btn"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isTicking ? 'animate-spin' : ''}`} />
              Step Simulation
            </button>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 px-4 sm:px-6 py-5 sm:py-6 max-w-[1480px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
