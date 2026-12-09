import { useEffect, useState, useRef } from 'react';

/**
 * useCandidateStream hook
 * 
 * Listens to Server-Sent Events (SSE) from /api/candidates/stream
 * and invokes callback when candidates are inserted, updated, or deleted in real-time.
 * 
 * @param {Function} onSyncEvent - Callback function receiving { action, candidateId, data, _id }
 */
export function useCandidateStream(onSyncEvent) {
  const [isConnected, setIsConnected] = useState(false);
  const callbackRef = useRef(onSyncEvent);

  useEffect(() => {
    callbackRef.current = onSyncEvent;
  }, [onSyncEvent]);

  useEffect(() => {
    let eventSource = null;
    let reconnectTimer = null;
    let isUnmounted = false;

    function connect() {
      if (isUnmounted) return;

      try {
        eventSource = new EventSource('/api/candidates/stream');

        eventSource.onopen = () => {
          if (!isUnmounted) {
            setIsConnected(true);
            console.log('[SSE] Live stream connection established with backend.');
          }
        };

        eventSource.addEventListener('CANDIDATE_SYNC', (e) => {
          try {
            const parsed = JSON.parse(e.data);
            if (callbackRef.current && parsed.payload) {
              callbackRef.current(parsed.payload);
            }
          } catch (err) {
            console.error('[SSE] Failed to parse stream event payload:', err);
          }
        });

        eventSource.onerror = () => {
          if (!isUnmounted) {
            setIsConnected(false);
            console.warn('[SSE] Stream disconnected. Reconnecting in 3s...');
            if (eventSource) {
              eventSource.close();
              eventSource = null;
            }
            reconnectTimer = setTimeout(connect, 3000);
          }
        };
      } catch (err) {
        console.error('[SSE] EventSource init error:', err);
        reconnectTimer = setTimeout(connect, 5000);
      }
    }

    connect();

    return () => {
      isUnmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
    };
  }, []);

  return { isConnected };
}

export default useCandidateStream;
