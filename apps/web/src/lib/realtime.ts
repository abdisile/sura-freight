'use client';

// Live updates from the database for the staff pages (Supabase Realtime, "Postgres changes").
// Realtime applies Row Level Security before sending a change; pages use a change only as a
// signal and re-read their data through the normal API.
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useEffect, useRef } from 'react';

import { createClient } from './supabase/client';

export type LiveSource = { table: string; filter?: string };

let channelCount = 0;

/**
 * Calls onChange (debounced) when one of these tables changes, when the connection comes back
 * after a drop, and when the browser tab becomes visible again. Pass null to pause.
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

    const supabase = createClient();
    let channel: RealtimeChannel = supabase.channel(`staff-live-${++channelCount}`);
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
        if (joined) fire();
        joined = true;
      });
    });
    const onVisible = () => {
      if (document.visibilityState === 'visible') fire();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      void supabase.removeChannel(channel);
    };
  }, [key]);
}
