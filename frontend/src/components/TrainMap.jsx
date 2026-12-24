import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getStatusMeta, formatDelay } from '../utils/formatters';

/**
 * Reusable interactive Leaflet + OpenStreetMap railway map.
 * Displays railway corridors, station markers, simulated train markers colored by status,
 * progress segments (passed vs upcoming), and rich popups.
 */
export default function TrainMap({
  trains = [],
  stations = [],
  routeStops = [],
  selectedTrainNumber = null,
  onSelectTrain = null,
  heightClass = 'h-[480px]',
  fitToRoute = false,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const hasFittedRef = useRef(false);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [23.6, 75.2],
      zoom: 6,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    const darkOsmTiles = L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 18,
        className: 'dark-osm-tiles',
      }
    );

    const osmTiles = L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 18,
      }
    );

    darkOsmTiles.addTo(map);
    L.control.layers({ 'Dark Ops': darkOsmTiles, 'Standard OSM': osmTiles }, {}, { position: 'topright' }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      hasFittedRef.current = false;
    };
  }, []);

  // Re-render layers when data changes
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // 1. Render background stations if provided
    if (stations.length > 0 && routeStops.length === 0) {
      stations.forEach((st) => {
        L.circleMarker([st.latitude, st.longitude], {
          radius: 4.5,
          fillColor: '#0e1628',
          color: '#64748b',
          weight: 1.5,
          opacity: 0.9,
          fillOpacity: 0.95,
        })
          .bindTooltip(`${st.station_name} (${st.station_code})`, {
            direction: 'top',
            offset: [0, -6],
            className: 'station-tooltip',
          })
          .addTo(group);
      });
    }

    // 2. Render focused route polyline & stations if provided
    if (routeStops.length >= 2) {
      const passedCoords = [];
      const upcomingCoords = [];

      routeStops.forEach((stop, idx) => {
        const pt = [stop.latitude, stop.longitude];
        if (stop.is_passed) {
          passedCoords.push(pt);
        } else {
          if (upcomingCoords.length === 0 && passedCoords.length > 0) {
            upcomingCoords.push(passedCoords[passedCoords.length - 1]);
          }
          upcomingCoords.push(pt);
        }

        const isOrigin = idx === 0;
        const isDest = idx === routeStops.length - 1;
        const isNext = stop.is_next;

        const strokeColor = isNext
          ? '#06b6d4'
          : isDest
          ? '#f59e0b'
          : stop.is_passed
          ? '#3b82f6'
          : '#64748b';

        L.circleMarker(pt, {
          radius: isOrigin || isDest || isNext ? 6.5 : 5,
          fillColor: isNext ? '#06b6d4' : stop.is_passed ? '#1d4ed8' : '#0f172a',
          color: strokeColor,
          weight: isNext ? 2.5 : 2,
          fillOpacity: 1,
        })
          .bindTooltip(
            `${stop.station_name} (${stop.station_code})${isNext ? ' • NEXT' : isDest ? ' • DEST' : ''}`,
            { direction: 'top', offset: [0, -8], className: 'station-tooltip' }
          )
          .bindPopup(
            `<div style="min-width:170px;font-size:12px;">
              <div style="font-weight:600;color:#f8fafc;">${stop.station_name}</div>
              <div style="color:#94a3b8;font-family:monospace;font-size:11px;margin-bottom:6px;">${stop.station_code} • ${stop.distance_from_source_km} km</div>
              <div style="display:flex;justify-content:space-between;color:#cbd5e1;"><span>Scheduled:</span><strong style="font-family:monospace;">${stop.scheduled_arrival}</strong></div>
              <div style="display:flex;justify-content:space-between;color:#cbd5e1;"><span>Platform:</span><strong style="font-family:monospace;">PF ${stop.platform || '—'}</strong></div>
              <div style="margin-top:5px;color:${isNext ? '#22d3ee' : stop.is_passed ? '#60a5fa' : '#94a3b8'};font-weight:500;">
                ${isOrigin ? 'Origin Station' : isDest ? 'Final Destination' : isNext ? 'Next Upcoming Stop' : stop.is_passed ? 'Passed' : 'Upcoming Stop'}
              </div>
            </div>`
          )
          .addTo(group);
      });

      if (passedCoords.length >= 2) {
        L.polyline(passedCoords, {
          color: '#3b82f6',
          weight: 4,
          opacity: 0.9,
        }).addTo(group);
      }

      if (upcomingCoords.length >= 2) {
        L.polyline(upcomingCoords, {
          color: '#06b6d4',
          weight: 3,
          opacity: 0.72,
          dashArray: '8, 7',
        }).addTo(group);
      }
    }

    // 3. Render simulated train markers
    trains.forEach((train) => {
      if (typeof train.latitude !== 'number' || typeof train.longitude !== 'number') return;
      const meta = getStatusMeta(train.status);
      const isSelected = train.train_number === selectedTrainNumber;

      const icon = L.divIcon({
        className: 'railpulse-train-icon',
        html: `<div class="train-marker-wrap ${isSelected ? 'train-marker-selected' : ''}">
          <div class="train-marker-pulse" style="background:${meta.color};"></div>
          <div class="train-marker-core" style="background:${meta.color};"></div>
        </div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -12],
      });

      const marker = L.marker([train.latitude, train.longitude], {
        icon,
        zIndexOffset: isSelected ? 1000 : 100,
      }).addTo(group);

      marker.bindTooltip(`${train.train_number} • ${train.status}`, {
        direction: 'top',
        offset: [0, -12],
        className: 'station-tooltip',
      });

      marker.bindPopup(
        `<div style="min-width:210px;font-size:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
            <strong style="color:#f8fafc;font-size:13px;">${train.train_name}</strong>
          </div>
          <div style="font-family:monospace;font-size:11px;color:#38bdf8;margin-bottom:8px;">
            #${train.train_number} • ${train.source_code} → ${train.destination_code}
          </div>
          <div style="display:grid;grid-template-columns:1fr auto;gap:3px 12px;color:#cbd5e1;font-size:11.5px;">
            <span style="color:#94a3b8;">Status</span>
            <strong style="color:${meta.color};">${train.status} (${formatDelay(train.current_delay_min)})</strong>
            <span style="color:#94a3b8;">Next Stop</span>
            <strong>${train.next_station_code} (${train.distance_to_next_km} km)</strong>
            <span style="color:#94a3b8;">Speed</span>
            <strong style="font-family:monospace;">${train.current_speed_kmh} km/h</strong>
            <span style="color:#94a3b8;">Progress</span>
            <strong style="font-family:monospace;">${train.overall_progress_pct}%</strong>
            <span style="color:#94a3b8;">Weather</span>
            <strong>${train.weather_condition} (sim)</strong>
          </div>
          <div style="margin-top:8px;padding-top:6px;border-top:1px solid rgba(148,163,184,0.16);font-size:10px;color:#64748b;font-family:monospace;">
            SIMULATED DEMO POSITION
          </div>
        </div>`
      );

      if (onSelectTrain) {
        marker.on('click', () => onSelectTrain(train.train_number));
      }
    });

    // 4. Fit bounds once on initial load or when route changes
    if (fitToRoute && routeStops.length >= 2) {
      const bounds = L.latLngBounds(routeStops.map((s) => [s.latitude, s.longitude]));
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 8 });
      hasFittedRef.current = true;
    } else if (!hasFittedRef.current && trains.length > 0) {
      const bounds = L.latLngBounds(trains.map((t) => [t.latitude, t.longitude]));
      if (stations.length > 0) {
        stations.forEach((s) => bounds.extend([s.latitude, s.longitude]));
      }
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 7 });
      hasFittedRef.current = true;
    }
  }, [trains, stations, routeStops, selectedTrainNumber, fitToRoute, onSelectTrain]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-700/40 bg-navy-900">
      <div ref={containerRef} className={`w-full ${heightClass}`} />
      <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-3 rounded-lg border border-slate-700/50 bg-navy-950/90 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur-sm">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> On Time
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Minor Delay
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Delayed
        </span>
        <span className="text-slate-500">|</span>
        <span className="font-mono text-[10px] text-cyan-400">SIMULATED POSITIONS</span>
      </div>
    </div>
  );
}
