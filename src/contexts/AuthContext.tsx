import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Profile } from '../types';

interface AuthValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  authError: string;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const mounted = useRef(false);
  const profileRequest = useRef(0);

  const loadProfile = useCallback(async (userId?: string) => {
    if (!supabase) {
      if (mounted.current) setProfile(null);
      return;
    }

    const request = ++profileRequest.current;

    try {
      let id = userId;
      if (!id) {
        const { data, error } = await supabase.auth.getUser();
        if (error) throw error;
        id = data.user?.id;
      }

      if (!id) {
        if (mounted.current && request === profileRequest.current) setProfile(null);
        return;
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;
      if (mounted.current && request === profileRequest.current) {
        setProfile((data as Profile | null) ?? null);
        setAuthError('');
      }
    } catch (error) {
      if (mounted.current && request === profileRequest.current) {
        setProfile(null);
        setAuthError(error instanceof Error ? error.message : 'Unable to load your profile.');
      }
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!supabase) {
      if (mounted.current) setProfile(null);
      return;
    }
    await loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    mounted.current = true;
    let active = true;

    if (!supabase) {
      setSession(null);
      setProfile(null);
      setLoading(false);
      return () => {
        active = false;
        mounted.current = false;
      };
    }

    const initialize = async () => {
      try {
        const { data, error } = await supabase!.auth.getSession();
        if (!active) return;
        if (error) throw error;

        setSession(data.session);
        if (data.session) await loadProfile(data.session.user.id);
      } catch (error) {
        if (active) {
          setAuthError(error instanceof Error ? error.message : 'Unable to restore your session.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void initialize();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setAuthError('');

      if (!nextSession) {
        profileRequest.current += 1;
        setProfile(null);
        setLoading(false);
        return;
      }

      // Supabase recommends deferring async work inside this callback.
      setTimeout(() => {
        if (active) void loadProfile(nextSession.user.id);
      }, 0);
    });

    return () => {
      active = false;
      mounted.current = false;
      profileRequest.current += 1;
      subscription.unsubscribe();
    };
  }, [loadProfile]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        loading,
        authError,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
