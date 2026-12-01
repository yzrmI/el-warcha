import { useEffect, useRef } from 'react';
import { API_BASE_URL } from '../api/client';

/**
 * Subscribes to Server-Sent Events (/api/notifications/stream) using fetch streaming
 * so the JWT stays in the Authorization header instead of a query parameter.
 */
export function useRealtime({
  token,
  projectId = null,
  onNotification,
  onWorkspaceUpdate,
}) {
  const handlersRef = useRef({ onNotification, onWorkspaceUpdate });
  handlersRef.current = { onNotification, onWorkspaceUpdate };

  useEffect(() => {
    if (!token) return undefined;

    let active = true;
    let controller = new AbortController();
    let retryTimer = null;
    let retryMs = 1500;

    async function connect() {
      const base = API_BASE_URL.replace(/\/+$/, '');
      const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';

      try {
        const res = await fetch(`${base}/notifications/stream${qs}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
          },
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          throw new Error(`SSE connection failed (${res.status})`);
        }

        retryMs = 1500;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (active) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() || '';

          for (const block of blocks) {
            if (!block.trim() || block.startsWith(':')) continue;

            let event = 'message';
            let dataStr = '';
            for (const line of block.split('\n')) {
              if (line.startsWith('event:')) {
                event = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataStr += line.slice(5).trim();
              }
            }

            if (!dataStr) continue;
            try {
              const payload = JSON.parse(dataStr);
              if (event === 'notification') {
                handlersRef.current.onNotification?.(payload);
              } else if (event === 'workspace:update') {
                handlersRef.current.onWorkspaceUpdate?.(payload);
              }
            } catch {
              // Ignore malformed SSE JSON payload
            }
          }
        }
      } catch (err) {
        if (!active || err?.name === 'AbortError') return;
      }

      if (active) {
        retryTimer = window.setTimeout(() => {
          retryMs = Math.min(retryMs * 2, 15000);
          controller = new AbortController();
          connect();
        }, retryMs);
      }
    }

    connect();

    return () => {
      active = false;
      if (retryTimer) window.clearTimeout(retryTimer);
      controller.abort();
    };
  }, [token, projectId]);
}
