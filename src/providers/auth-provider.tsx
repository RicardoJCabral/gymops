import type { Session, User } from '@supabase/supabase-js';
import { createContext, PropsWithChildren, useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';

type AuthState = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  hasMembership: boolean | null;
  refreshMembership: () => Promise<void>;
  signOut: () => Promise<void>;
};
export const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasMembership, setHasMembership] = useState<boolean | null>(null);

  const refreshMembership = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setHasMembership(null); return; }
    const { data, error } = await supabase.from('memberships').select('id').eq('user_id', user.id).eq('status', 'active').limit(1);
    if (error) throw error;
    setHasMembership((data?.length ?? 0) > 0);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      if (data.session) await refreshMembership();
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) setHasMembership(null);
      else setTimeout(() => void refreshMembership(), 0);
    });
    return () => listener.subscription.unsubscribe();
  }, [refreshMembership]);

  const value = useMemo(() => ({
    session,
    user: session?.user ?? null,
    loading,
    hasMembership,
    refreshMembership,
    signOut: async () => { await supabase.auth.signOut(); },
  }), [session, loading, hasMembership, refreshMembership]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
