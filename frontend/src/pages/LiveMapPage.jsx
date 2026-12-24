import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, CloudRain, Gauge, MapPin, Navigation } from 'lucide-react';
import { api } from '../services/api';
import TrainMap from '../components/TrainMap';
import StatusBadge from '../components/StatusBadge';
import { congestionLabel, formatDelay } from '../utils/formatters';

export default function LiveMapPage({ trains = [], stations = [], refreshKey = 0 }) {
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedNum, setSelectedNum] = useState(trains[0]?.train_number || '12951');
  const [routeStops, setRouteStops] = useState([]);

  const visibleTrains = trains.filter(
    (t) => statusFilter === 'all' || t.status.toLowerCase() === statusFilter.toLowerCase()
  );

  const selectedTrain = trains.find((t) => t.train_number === selectedNum) || visibleTrains[0];

  useEffect(() => {
    let active = true;
    async function loadRoute() {
      if (!selectedTrain) return;
      try {
        const res = await api.getTrainRoute(selectedTrain.train_number);
        if (active) setRouteStops(res.stops || []);
      } catch {
        if (active) setRouteStops([]);
      }
    }
    loadRoute();
    return () => {
      active = false;
    };
  }, [selectedTrain?.train_number, refreshKey]);

  const cong = congestionLabel(selectedTrain?.congestion_index);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-50">
            Live Train Map
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Leaflet & OpenStreetMap corridor visualization with simulated train positions and route progress.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['all', 'On Time', 'Minor Delay', 'Delayed'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === st
                  ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/30'
                  : 'bg-navy-900 border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {st === 'all' ? `All (${trains.length})` : st}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8">
          <TrainMap
            trains={visibleTrains}
            stations={stations}
            routeStops={routeStops}
            selectedTrainNumber={selectedTrain?.train_number}
            onSelectTrain={(num) => setSelectedNum(num)}
            heightClass="h-[540px]"
          />
        </div>

        {/* Right inspector */}
        <div className="xl:col-span-4 space-y-4">
          {selectedTrain && (
            <div className="surface-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-semibold text-cyan-400">
                    #{selectedTrain.train_number}
                  </span>
                  <h2 className="text-base font-semibold text-slate-50 mt-0.5">
                    {selectedTrain.train_name}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {selectedTrain.source_name} → {selectedTrain.destination_name}
                  </p>
                </div>
                <StatusBadge status={selectedTrain.status} />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                  <span>Progress</span>
                  <span className="font-mono text-cyan-300 tabular-nums">
                    {selectedTrain.overall_progress_pct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-navy-950 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all"
                    style={{ width: `${selectedTrain.overall_progress_pct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-800/80">
                <div className="rounded-lg bg-navy-850 p-2.5">
                  <div className="flex items-center gap-1.5 text-slate-400 mb-1">
                    <Navigation className="h-3.5 w-3.5 text-cyan-400" /> Next Station
                  </div>
                  <p className="font-medium text-slate-100">{selectedTrain.next_station_name}</p>
                  <p className="font-mono text-[11px] text-slate-400">
                    {selectedTrain.distance_to_next_km} km left
                  </p>
                </div>
                <div className="rounded-lg bg-navy-850 p-2.5">
                  <div className="flex items-center gap-1.5 text-slate-400 mb-1">
                    <Gauge className="h-3.5 w-3.5 text-blue-400" /> Speed / Delay
                  </div>
                  <p className="font-mono font-medium text-slate-100">
                    {selectedTrain.current_speed_kmh} km/h
                  </p>
                  <p className="font-mono text-[11px] text-slate-400">
                    {formatDelay(selectedTrain.current_delay_min)}
                  </p>
                </div>
                <div className="rounded-lg bg-navy-850 p-2.5">
                  <div className="flex items-center gap-1.5 text-slate-400 mb-1">
                    <CloudRain className="h-3.5 w-3.5 text-amber-400" /> Weather (Sim)
                  </div>
                  <p className="font-medium text-slate-100">{selectedTrain.weather_condition}</p>
                </div>
                <div className="rounded-lg bg-navy-850 p-2.5">
                  <div className="flex items-center gap-1.5 text-slate-400 mb-1">
                    <MapPin className="h-3.5 w-3.5 text-emerald-400" /> Congestion
                  </div>
                  <p className={`font-mono font-medium ${cong.cls}`}>
                    {cong.text} ({selectedTrain.congestion_index})
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigate(`/tracking?train=${selectedTrain.train_number}`)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors"
              >
                Open Full Tracking Details
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Quick selector list */}
          <div className="surface-card overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800/80 text-xs font-semibold text-slate-200">
              Active Fleet Selector
            </div>
            <div className="divide-y divide-slate-800/50 max-h-[220px] overflow-y-auto">
              {visibleTrains.map((t) => (
                <button
                  key={t.train_number}
                  type="button"
                  onClick={() => setSelectedNum(t.train_number)}
                  className={`w-full px-4 py-2.5 flex items-center justify-between text-left text-xs transition-colors ${
                    t.train_number === selectedTrain?.train_number
                      ? 'bg-cyan-500/10 text-cyan-200'
                      : 'hover:bg-navy-800 text-slate-300'
                  }`}
                >
                  <span className="truncate pr-2">
                    <span className="font-mono text-cyan-400 mr-1.5">#{t.train_number}</span>
                    {t.train_name}
                  </span>
                  <span className="font-mono text-[11px] shrink-0 text-slate-400 tabular-nums">
                    {formatDelay(t.current_delay_min)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
