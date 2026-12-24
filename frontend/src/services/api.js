const API_BASE = import.meta.env.VITE_API_BASE_URL || 'https://tracketa.onrender.com';

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const isFormData = options.body instanceof FormData;
  const headers = isFormData
    ? options.headers || {}
    : { 'Content-Type': 'application/json', ...(options.headers || {}) };

  const res = await fetch(url, { ...options, headers });
  let payload = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await res.json();
  } else {
    payload = await res.text();
  }

  if (!res.ok) {
    const msg =
      (payload && typeof payload === 'object' && (payload.detail || payload.message)) ||
      `Request failed with status ${res.status}`;
    throw new Error(msg);
  }
  return payload;
}

export const api = {
  health: () => request('/api/health'),
  getStations: () => request('/api/stations'),
  getTrains: ({ search = '', status = 'all' } = {}) => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (status && status !== 'all') params.set('status', status);
    const qs = params.toString();
    return request(`/api/trains${qs ? `?${qs}` : ''}`);
  },
  getTrainDetail: (trainNumber) => request(`/api/trains/${encodeURIComponent(trainNumber)}`),
  getTrainRoute: (trainNumber) => request(`/api/trains/${encodeURIComponent(trainNumber)}/route`),
  getTrainPosition: (trainNumber) => request(`/api/trains/${encodeURIComponent(trainNumber)}/position`),
  getTrainEta: (trainNumber) => request(`/api/trains/${encodeURIComponent(trainNumber)}/eta`),
  getUpcomingStations: (trainNumber) => request(`/api/trains/${encodeURIComponent(trainNumber)}/upcoming-stations`),
  getDashboardSummary: () => request('/api/analytics/summary'),
  getDelayAnalytics: () => request('/api/analytics/delays'),
  getModelPerformance: () => request('/api/analytics/model-performance'),
  getAlerts: ({ severity = 'all', alertType = 'all', includeAcknowledged = true } = {}) => {
    const params = new URLSearchParams();
    if (severity && severity !== 'all') params.set('severity', severity);
    if (alertType && alertType !== 'all') params.set('alert_type', alertType);
    params.set('include_acknowledged', String(includeAcknowledged));
    return request(`/api/alerts?${params.toString()}`);
  },
  acknowledgeAlert: (id) => request(`/api/alerts/${id}/acknowledge`, { method: 'PATCH' }),
  predictEta: (body) => request('/api/predict', { method: 'POST', body: JSON.stringify(body) }),
  uploadDataset: (file, retrain = true) => {
    const fd = new FormData();
    fd.append('file', file);
    return request(`/api/upload-dataset?retrain=${retrain}`, { method: 'POST', body: fd });
  },
  simulateTick: () => request('/api/simulate/tick', { method: 'POST' }),
  getAdminRecords: (table = 'trains', limit = 40) =>
    request(`/api/admin/records?table=${encodeURIComponent(table)}&limit=${limit}`),
  retrainModel: () => request('/api/admin/retrain', { method: 'POST' }),
  resetDemoData: () => request('/api/admin/reset-demo', { method: 'POST' }),
};
