import type { Session } from '@supabase/supabase-js';
import { isLanguage, type Role } from '@freight/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import i18n from './i18n';
import { getSupabase, supabaseConfigured } from './supabase';
import { stopTracking } from './tracking';

export type Profile = {
  id: string;
  role: Role;
  full_name: string | null;
  phone: string | null;
  preferred_language: string | null;
};

type AuthState = {
  /** `loading` until the stored session has been read; then `signedOut` or `signedIn`. */
  status: 'loading' | 'signedOut' | 'signedIn';
  session: Session | null;
  /** The signed-in user's own profile row (RLS only returns their own). */
  profile: Profile | null;
  profileError: boolean;
  configured: boolean;
  reloadProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthState['status']>(supabaseConfigured ? 'loading' : 'signedOut');
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState(false);
  const userId = useRef<string | null>(null);

  const loadProfile = useCallback(async (id: string) => {
    setProfileError(false);
    const { data, error } = await getSupabase()
      .from('profiles')
      .select('id, role, full_name, phone, preferred_language')
      .eq('id', id)
      .maybeSingle();
    if (userId.current !== id) return; // signed out or switched user meanwhile
    if (error || !data) {
      setProfileError(true);
      return;
    }
    setProfile(data as Profile);
    // The language saved on the account wins over the device default.
    if (isLanguage(data.preferred_language) && data.preferred_language !== i18n.language) {
      i18n.changeLanguage(data.preferred_language);
    }
  }, []);

  useEffect(() => {
    if (!supabaseConfigured) return;
    const supabase = getSupabase();

    const apply = (next: Session | null) => {
      setSession(next);
      const nextId = next?.user.id ?? null;
      if (nextId !== userId.current) {
        userId.current = nextId;
        setProfile(null);
        // Supabase advises against awaiting other Supabase calls inside the auth callback.
        if (nextId) setTimeout(() => loadProfile(nextId), 0);
      }
      setStatus(next ? 'signedIn' : 'signedOut');
    };

    supabase.auth.getSession().then(({ data }) => apply(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => apply(next));
    return () => listener.subscription.unsubscribe();
  }, [loadProfile]);

  // Remember a language change on the account, so the website and other devices use it too.
  useEffect(() => {
    const onChange = (language: string) => {
      const id = userId.current;
      if (!id || !isLanguage(language)) return;
      getSupabase().from('profiles').update({ preferred_language: language }).eq('id', id).then(() => {});
    };
    i18n.on('languageChanged', onChange);
    return () => i18n.off('languageChanged', onChange);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      status,
      session,
      profile,
      profileError,
      configured: supabaseConfigured,
      reloadProfile: async () => {
        if (userId.current) await loadProfile(userId.current);
      },
      signOut: async () => {
        // `local` clears this device even when the phone is offline.
        // Location sharing never continues after sign-out.
        await stopTracking().catch(() => {});
        await getSupabase().auth.signOut({ scope: 'local' });
      },
    }),
    [status, session, profile, profileError, loadProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
