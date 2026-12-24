import { useEffect, useRef, useState } from 'react';

/**
 * Connects to /ws/live for simulated train telemetry updates.
 * Automatically falls back to periodic polling if WebSocket cannot connect.
 */
export function useLiveFeed({ enabled = true, onTick } = {}) {
  const [connectionState, setConnectionState] = useState('connecting');
  const [lastUpdate, setLastUpdate] = useState(null);
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  useEffect(() => {
    if (!enabled) {
      setConnectionState('paused');
      return;
    }

    let ws = null;
    let pollTimer = null;
    let closed = false;

    const startPolling = () => {
      if (pollTimer || closed) return;
      setConnectionState('polling');
      pollTimer = setInterval(() => {
        if (onTickRef.current) onTickRef.current({ type: 'POLL' });
        setLastUpdate(new Date());
      }, 10000);
    };

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = import.meta.env.VITE_WS_HOST || window.location.host;
      ws = new WebSocket(`${protocol}//${host}/ws/live`);

      ws.onopen = () => {
        if (closed) return;
        setConnectionState('live');
      };

      ws.onmessage = (evt) => {
        if (closed) return;
        try {
          const msg = JSON.parse(evt.data);
          setLastUpdate(new Date());
          if (onTickRef.current) onTickRef.current(msg);
        } catch {
          // ignore malformed frame
        }
      };

      ws.onerror = () => {
        if (closed) return;
        startPolling();
      };

      ws.onclose = () => {
        if (closed) return;
        startPolling();
      };
    } catch {
      startPolling();
    }

    return () => {
      closed = true;
      if (ws && ws.readyState < 2) ws.close();
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [enabled]);

  return { connectionState, lastUpdate };
}
