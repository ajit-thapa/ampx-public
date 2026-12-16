import { createContext, useContext, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, getProfile } from '../lib/supabase';
import type { Profile } from '../types';

interface AuthContextValue {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  recovery: boolean;            // signed in from a password reset link; ask for a new password
  clearRecovery: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  profile: null,
  loading: true,
  refreshProfile: async () => undefined,
  recovery: false,
  clearRecovery: () => undefined,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser]       = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [recovery, setRecovery] = useState(false);

  const loadProfile = async (userId: string) => {
    try {
      const { data, error } = await getProfile(userId);
      if (data) {
        setProfile(data as Profile);
        return data as Profile;
      }
      if (error) {
        try {
          await supabase.from('profiles').upsert(
            { id: userId, setup_completed: false },
            { onConflict: 'id' }
          );
          const { data: fresh } = await getProfile(userId);
          const p = fresh as Profile | null;
          setProfile(p);
          return p;
        } catch {
          // profiles table may not exist yet — App.tsx will redirect to Setup
        }
      }
    } catch (e) {
      console.error('getProfile failed:', e);
    }
    setProfile(null);
    return null;
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (session?.user) loadProfile(session.user.id).finally(() => setLoading(false));
      else setLoading(false);
    }).catch(err => {
      console.error('Auth session error:', err);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === 'PASSWORD_RECOVERY') setRecovery(true);
        const u = session?.user ?? null;
        setUser(u);
        try {
          if (u) {
            await loadProfile(u.id);
          } else {
            setProfile(null);
          }
        } catch (e) {
          console.error('onAuthStateChange error:', e);
        } finally {
          setLoading(false);
        }
      }
    );
    return () => subscription.unsubscribe();
  }, []);

  const refreshProfile = async () => { if (user) await loadProfile(user.id); };

  return (
    <AuthContext.Provider value={{ user, profile, loading, refreshProfile, recovery, clearRecovery: () => setRecovery(false) }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
