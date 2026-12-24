import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import DashboardPage from './pages/DashboardPage';
import SearchTrackingPage from './pages/SearchTrackingPage';
import LiveMapPage from './pages/LiveMapPage';
import UpcomingStationsPage from './pages/UpcomingStationsPage';
import EtaPredictionPage from './pages/EtaPredictionPage';
import DelayAnalysisPage from './pages/DelayAnalysisPage';
import AnalyticsPage from './pages/AnalyticsPage';
import AlertsPage from './pages/AlertsPage';
import AdminPage from './pages/AdminPage';
import { api } from './services/api';
import { useLiveFeed } from './hooks/useLiveFeed';

export default function App() {
  const [summary, setSummary] = useState(null);
  const [trains, setTrains] = useState([]);
  const [stations, setStations] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [liveEnabled, setLiveEnabled] = useState(true);
  const [isTicking, setIsTicking] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadAll = useCallback(async () => {
    try {
      const [sumRes, trainRes, stRes, alertRes] = await Promise.all([
        api.getDashboardSummary(),
        api.getTrains(),
        api.getStations(),
        api.getAlerts(),
      ]);
      setSummary(sumRes);
      setTrains(trainRes.trains || []);
      setStations(stRes.stations || []);
      setAlerts(alertRes.alerts || []);
      setError('');
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setError(err.message || 'Unable to connect to TrackETA backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const { connectionState, lastUpdate } = useLiveFeed({
    enabled: liveEnabled,
    onTick: () => {
      loadAll();
    },
  });

  const handleManualTick = async () => {
    setIsTicking(true);
    try {
      await api.simulateTick();
      await loadAll();
    } catch (err) {
      setError(err.message || 'Simulation step failed.');
    } finally {
      setIsTicking(false);
    }
  };

  const unackCount = alerts.filter((a) => !a.is_acknowledged).length;

  return (
    <BrowserRouter>
      <Layout
        alertCount={unackCount}
        connectionState={connectionState}
        lastUpdate={lastUpdate}
        liveEnabled={liveEnabled}
        onToggleLive={() => setLiveEnabled((prev) => !prev)}
        onManualTick={handleManualTick}
        isTicking={isTicking}
      >
        <Routes>
          <Route
            path="/"
            element={
              <DashboardPage
                summary={summary}
                trains={trains}
                stations={stations}
                alerts={alerts}
                loading={loading}
                error={error}
                onRefresh={loadAll}
              />
            }
          />
          <Route
            path="/tracking"
            element={<SearchTrackingPage trains={trains} refreshKey={refreshKey} />}
          />
          <Route
            path="/map"
            element={<LiveMapPage trains={trains} stations={stations} refreshKey={refreshKey} />}
          />
          <Route
            path="/upcoming"
            element={<UpcomingStationsPage trains={trains} refreshKey={refreshKey} />}
          />
          <Route path="/predict" element={<EtaPredictionPage trains={trains} />} />
          <Route path="/delays" element={<DelayAnalysisPage refreshKey={refreshKey} />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/alerts" element={<AlertsPage alerts={alerts} onRefresh={loadAll} />} />
          <Route path="/admin" element={<AdminPage onDataChanged={loadAll} />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
