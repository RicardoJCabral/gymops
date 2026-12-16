import type { Session, User } from '@supabase/supabase-js';
import { createContext, PropsWithChildren, useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { getMyAccessStatus } from '@/services/membership-service';

type AuthState = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  hasMembership: boolean | null;
  organizationDeactivated: boolean;
  refreshMembership: () => Promise<void>;
  signOut: () => Promise<void>;
};
export const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasMembership, setHasMembership] = useState<boolean | null>(null);
  const [organizationDeactivated, setOrganizationDeactivated] = useState(false);

  const refreshMembership = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setHasMembership(null); return; }
    const status = await getMyAccessStatus();
    if (status.organizationDeactivated) {
      setOrganizationDeactivated(true);
      setHasMembership(false);
      await supabase.auth.signOut();
      return;
    }
    setOrganizationDeactivated(false);
    setHasMembership(status.hasActiveMembership);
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
      else { setOrganizationDeactivated(false); setTimeout(() => void refreshMembership(), 0); }
    });
    return () => listener.subscription.unsubscribe();
  }, [refreshMembership]);

  const value = useMemo(() => ({
    session,
    user: session?.user ?? null,
    loading,
    hasMembership,
    organizationDeactivated,
    refreshMembership,
    signOut: async () => { await supabase.auth.signOut(); },
  }), [session, loading, hasMembership, organizationDeactivated, refreshMembership]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
