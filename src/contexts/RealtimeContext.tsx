import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

type RealtimeChannel = ReturnType<SupabaseClient['channel']>;

export type RealtimeStatus = 'connecting' | 'connected' | 'error' | 'unconfigured';

interface RealtimeValue {
  revision: number;
  status: RealtimeStatus;
  error: string;
}

const RealtimeContext = createContext<RealtimeValue>({
  revision: 0,
  status: 'unconfigured',
  error: '',
});

// A fresh topic per connection prevents a StrictMode remount or a reconnect
// from accidentally reusing a channel which is still being torn down.
let channelSequence = 0;

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState<RealtimeStatus>('connecting');
  const [error, setError] = useState('');

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setStatus('unconfigured');
      setError('');
      return;
    }

    let active = true;
    let generation = 0;
    let channel: RealtimeChannel | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let debounce: ReturnType<typeof setTimeout> | null = null;
    let retries = 0;
    let hasConnected = false;

    function scheduleReconnect(currentGeneration: number) {
      if (!active || currentGeneration !== generation || reconnectTimer) return;
      const delay = Math.min(1000 * 2 ** Math.min(retries, 4), 15000);
      retries += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        void connect();
      }, delay);
    }

    async function connect() {
      if (!active) return;
      const currentGeneration = ++generation;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (debounce) {
        clearTimeout(debounce);
        debounce = null;
      }

      const previous = channel;
      channel = null;
      setStatus('connecting');
      setError('');

      try {
        if (previous) {
          try {
            await client!.removeChannel(previous);
          } catch {
            // A failed old subscription must not prevent a fresh connection.
          }
        }
        if (!active || currentGeneration !== generation) return;

        const next = client!.channel(`community-issue-realtime-${++channelSequence}`);
        channel = next;
        next
          .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'realtime_issue_events' },
            () => {
              if (!active || currentGeneration !== generation || channel !== next) return;
              // Several triggers can fire for one workflow (evidence + status
              // + rewards). Coalesce them into one authoritative refresh.
              if (debounce) clearTimeout(debounce);
              debounce = setTimeout(() => {
                if (active && currentGeneration === generation) {
                  setRevision((value) => value + 1);
                }
              }, 120);
            },
          )
          .subscribe((nextStatus) => {
            if (!active || currentGeneration !== generation || channel !== next) return;
            if (nextStatus === 'SUBSCRIBED') {
              const reconnected = hasConnected;
              hasConnected = true;
              if (reconnectTimer) {
                clearTimeout(reconnectTimer);
                reconnectTimer = null;
              }
              retries = 0;
              setStatus('connected');
              setError('');
              // Realtime can miss messages while disconnected. Re-fetch once
              // after every reconnect, not just after receiving a new event.
              if (reconnected) setRevision((value) => value + 1);
              return;
            }

            setStatus('error');
            setError('Realtime connection interrupted. Reconnecting automatically.');
            scheduleReconnect(currentGeneration);
          });
      } catch {
        if (active && currentGeneration === generation) {
          setStatus('error');
          setError('Realtime connection interrupted. Reconnecting automatically.');
          scheduleReconnect(currentGeneration);
        }
      }
    }

    // Supabase JS supplies the current session token to Realtime and updates
    // it after sign-in, token refresh, and sign-out. Do not manually pin a JWT
    // here, because that would disable automatic token renewal in newer SDKs.
    void connect();

    return () => {
      active = false;
      generation += 1;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (debounce) clearTimeout(debounce);
      reconnectTimer = null;
      debounce = null;
      const previous = channel;
      channel = null;
      if (previous) void client.removeChannel(previous).catch(() => {});
    };
  }, []);

  return (
    <RealtimeContext.Provider value={{ revision, status, error }}>
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtime() {
  return useContext(RealtimeContext);
}
