import { createContext, useContext, useEffect, useState } from 'react';
import { currentUser, getProfile } from '../lib/db';
import { apiFetch } from '../lib/api';
import type { Profile } from '../types';

export interface AppUser {
  id: string;
  email: string;
  name: string;
}

export interface Recovery {
  userId: string;
  secret: string;
}

interface AuthContextValue {
  user: AppUser | null;
  profile: Profile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  refreshUser: () => Promise<void>;
  recovery: Recovery | null;    // opened from a password reset link; ask for a new password
  clearRecovery: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  profile: null,
  loading: true,
  refreshProfile: async () => undefined,
  refreshUser: async () => undefined,
  recovery: null,
  clearRecovery: () => undefined,
});

// Appwrite's reset link comes back as /?userId=…&secret=…
function readRecovery(): Recovery | null {
  const q = new URLSearchParams(window.location.search);
  const userId = q.get('userId'); const secret = q.get('secret');
  if (!userId || !secret) return null;
  window.history.replaceState(null, '', window.location.pathname);
  return { userId, secret };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser]       = useState<AppUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [recovery, setRecovery] = useState<Recovery | null>(() => readRecovery());

  const loadProfile = async (userId: string) => {
    let { data } = await getProfile(userId);
    if (!data) {
      // The backend creates the profile and settings rows the first time it sees a user.
      try { await apiFetch('/api/me'); } catch { /* backend offline */ }
      ({ data } = await getProfile(userId));
    }
    setProfile((data as Profile | null) ?? null);
  };

  const refreshUser = async () => {
    try {
      const a = await currentUser();
      const u = a ? { id: a.$id, email: a.email, name: a.name } : null;
      setUser(u);
      if (u) await loadProfile(u.id); else setProfile(null);
    } catch (e) {
      console.error('Auth error:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
    const onAuth = () => { refreshUser(); };
    window.addEventListener('ampx-auth', onAuth);
    return () => window.removeEventListener('ampx-auth', onAuth);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshProfile = async () => { if (user) await loadProfile(user.id); };

  return (
    <AuthContext.Provider value={{ user, profile, loading, refreshProfile, refreshUser, recovery, clearRecovery: () => setRecovery(null) }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
