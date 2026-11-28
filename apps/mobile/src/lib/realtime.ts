// Live updates from the database (Supabase Realtime, "Postgres changes").
//
// Realtime applies the same Row Level Security as the API before it sends a change, so a user only
// hears about rows they may read. Screens use a change purely as a signal and re-read their data
// through the normal API, so nothing is shown that a normal query would not return.
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { onReconnect } from './online';
import { getSupabase } from './supabase';

export type LiveSource = { table: string; filter?: string };

let channelCount = 0;

/**
 * Calls onChange (debounced) when one of these tables changes, when the live connection re-joins
 * after a drop, when the phone's network returns after being offline, and when the app returns to
 * the foreground. Pass null to pause (e.g. before the
 * user id is known).
 */
export function useLiveRefresh(sources: LiveSource[] | null, onChange: () => void) {
  const callback = useRef(onChange);
  useEffect(() => {
    callback.current = onChange;
  });

  const key = sources ? JSON.stringify(sources) : null;
  useEffect(() => {
    if (!key) return;
    const list = JSON.parse(key) as LiveSource[];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fire = () => {
      clearTimeout(timer);
      timer = setTimeout(() => callback.current(), 250);
    };

    const supabase = getSupabase();
    let channel: RealtimeChannel = supabase.channel(`live-${++channelCount}`);
    for (const source of list) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: source.table, ...(source.filter ? { filter: source.filter } : {}) },
        fire,
      );
    }
    let joined = false;
    let cancelled = false;
    // Subscribe only once the session is known: Realtime checks Row Level Security with this
    // token, so subscribing before the session loads would hear nothing (as an anonymous visitor).
    const ready = supabase.auth.getSession().then(({ data }) => {
      if (data.session) void supabase.realtime.setAuth(data.session.access_token);
    });
    void ready.then(() => {
      if (cancelled) return;
      channel.subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        // Re-joined after a dropped connection: catch up on anything missed meanwhile.
        if (joined) fire();
        joined = true;
      });
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') fire();
    });
    // Back online after being offline (M7.6): catch up on anything missed meanwhile.
    const stopReconnect = onReconnect(fire);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      appState.remove();
      stopReconnect();
      void supabase.removeChannel(channel);
    };
  }, [key]);
}
