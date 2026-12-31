import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { clearCache } from '../lib/query';
import { logJourney } from '../lib/siteVisit';
import { getMyProfile, getShop, Profile, Shop } from '../modules/shop/api';

interface SessionState {
  session: Session | null;
  profile: Profile | null;
  shop: Shop | null;
  loading: boolean;
  error: string | null;
  isAdmin: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (s: Session | null) => {
    if (!s) { setProfile(null); setShop(null); return; }
    try {
      const p = await getMyProfile();
      setProfile(p);
      setShop(p?.business_id ? await getShop(p.business_id) : null);
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? 'Could not load your shop');
    }
  }, []);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session);
      await load(data.session);
      if (alive) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        clearCache();
        load(s);
      }
      // Count a completed sign-in in the anonymous journey, once per tab session.
      if (event === 'SIGNED_IN' && s) logJourney('signin_done', 'session');
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [load]);

  const refresh = useCallback(async () => { clearCache(); await load(session); }, [load, session]);
  const signOut = useCallback(async () => { await supabase.auth.signOut(); clearCache(); }, []);

  return (
    <Ctx.Provider value={{ session, profile, shop, loading, error, isAdmin: profile?.role === 'admin', refresh, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}

/** For screens that only render inside a shop. */
export function useShop() {
  const s = useSession();
  if (!s.profile?.business_id || !s.shop) throw new Error('No shop selected');
  return { ...s, shop: s.shop, profile: s.profile, shopId: s.shop.id, role: s.profile.role };
}
