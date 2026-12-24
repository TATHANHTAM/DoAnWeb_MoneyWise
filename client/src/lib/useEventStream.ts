'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import { useAppStore, type FinanceEntity } from '@/store/useAppStore';

const EVENTS_ORIGIN = (
  process.env.NEXT_PUBLIC_EVENTS_ORIGIN || 'http://localhost:5000'
).replace(/\/$/, '');

const VALID_ENTITIES = new Set<FinanceEntity>([
  'wallet',
  'category',
  'transaction',
  'budget',
  'all',
]);

function parseEntity(rawData: string): FinanceEntity {
  try {
    const parsed = JSON.parse(rawData) as { entity?: string };
    if (parsed.entity && VALID_ENTITIES.has(parsed.entity as FinanceEntity)) {
      return parsed.entity as FinanceEntity;
    }
  } catch {
    // Fallback to broad financial refresh when payload is unknown
  }
  return 'all';
}

export function useEventStream(enabled: boolean) {
  const router = useRouter();
  const markEntityChanged = useAppStore((s) => s.markEntityChanged);
  const setSseStatus = useAppStore((s) => s.setSseStatus);
  const reset = useAppStore((s) => s.reset);

  useEffect(() => {
    if (!enabled) {
      setSseStatus('disconnected');
      return;
    }

    let cancelled = false;
    let attempt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let controller: AbortController | null = null;
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    let waitingOnline = false;

    const cleanupCurrentStream = () => {
      if (reader) {
        void reader.cancel().catch(() => {});
        reader = null;
      }
      if (controller) {
        controller.abort();
        controller = null;
      }
    };

    const handleSessionEnded = (reason: 'revoked' | 'locked' | 'expired') => {
      cancelled = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      cleanupCurrentStream();
      reset();
      router.replace(`/login?reason=${reason}`);
    };

    const scheduleReconnect = (immediate = false) => {
      if (cancelled) return;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        waitingOnline = true;
        setSseStatus('disconnected');
        return;
      }

      setSseStatus('reconnecting');
      const delay = immediate
        ? 250
        : Math.min(15_000, 1000 * 2 ** Math.min(attempt, 4));
      if (!immediate) attempt += 1;

      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        void connect(true);
      }, delay);
    };

    const connect = async (isReconnect: boolean) => {
      if (cancelled) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        waitingOnline = true;
        setSseStatus('disconnected');
        return;
      }

      cleanupCurrentStream();
      const localController = new AbortController();
      controller = localController;
      setSseStatus(isReconnect ? 'reconnecting' : 'connecting');

      try {
        const { token } = await apiFetch<{ token: string; expiresIn: number }>('/events/token', {
          method: 'POST',
          signal: localController.signal,
        });

        if (cancelled || localController.signal.aborted) return;

        // Direct fetch to Express allows Authorization header without putting token in URL
        const res = await fetch(`${EVENTS_ORIGIN}/api/events`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
          },
          signal: localController.signal,
          cache: 'no-store',
        });

        if (cancelled) return;

        if (res.status === 403) {
          handleSessionEnded('locked');
          return;
        }
        if (res.status === 401) {
          handleSessionEnded('revoked');
          return;
        }
        if (!res.ok || !res.body) {
          scheduleReconnect(false);
          return;
        }

        const localReader = res.body.getReader();
        reader = localReader;
        const decoder = new TextDecoder();
        let buffer = '';
        let shouldReconnectImmediate = false;

        while (!cancelled && !localController.signal.aborted) {
          const { value, done } = await localReader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';

          for (const block of blocks) {
            if (!block.trim() || block.startsWith(':')) continue;
            const lines = block.split('\n');
            let eventName = 'message';
            const dataLines: string[] = [];

            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventName = line.slice('event:'.length).trim();
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice('data:'.length).trim());
              }
            }
            const dataRaw = dataLines.join('\n');

            if (eventName === 'ready') {
              attempt = 0;
              waitingOnline = false;
              setSseStatus('connected');
              // Catch up on missed changes after any reconnect/expiry
              if (isReconnect) {
                markEntityChanged('all');
              }
            } else if (eventName === 'changed') {
              markEntityChanged(parseEntity(dataRaw));
            } else if (eventName === 'expired') {
              shouldReconnectImmediate = true;
              cleanupCurrentStream();
              scheduleReconnect(true);
              return;
            } else if (eventName === 'revoked') {
              handleSessionEnded('revoked');
              return;
            }
          }
        }

        if (!cancelled && !shouldReconnectImmediate) {
          scheduleReconnect(false);
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiClientError) {
          if (err.status === 403) {
            handleSessionEnded('locked');
            return;
          }
          if (err.status === 401) {
            handleSessionEnded('expired');
            return;
          }
        }
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        scheduleReconnect(false);
      }
    };

    const onOffline = () => {
      if (cancelled) return;
      waitingOnline = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      cleanupCurrentStream();
      setSseStatus('disconnected');
    };

    const onOnline = () => {
      if (cancelled) return;
      if (waitingOnline || !controller) {
        waitingOnline = false;
        attempt = 0;
        void connect(true);
      }
    };

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    void connect(false);

    return () => {
      cancelled = true;
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      cleanupCurrentStream();
      setSseStatus('disconnected');
    };
  }, [enabled, router, markEntityChanged, setSseStatus, reset]);
}
