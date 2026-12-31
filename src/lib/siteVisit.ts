import { Platform } from 'react-native';
import { supabaseUrl, supabaseAnonKey } from './supabase';

// Web-only, insert-only analytics. Two streams:
//  - site_events: simple counts (logAppVisit → a 'visit' on first app load).
//  - journey_events: anonymous visitor journeys, grouped by a random session_id
//    (sessionStorage) and visitor_id (localStorage). Same mdb.sid / mdb.vid keys
//    the public pages' /journey.js uses, so a person who lands on a public page
//    and then opens /app keeps one session. No IP, cookie or fingerprint.
// Everything here is a no-op on native and on localhost, and never throws.

function isWeb(): boolean {
  return Platform.OS === 'web' && typeof window !== 'undefined';
}

function liveHost(): boolean {
  try { return !/^(localhost|127\.)/.test(location.hostname); } catch (e) { return false; }
}

function uuid(): string {
  try { return crypto.randomUUID(); } catch (e) {}
  return 'x' + Date.now().toString(16) + Math.random().toString(16).slice(2);
}

function storedId(store: Storage, key: string): string | null {
  try {
    let v = store.getItem(key);
    if (!v) { v = uuid(); store.setItem(key, v); }
    return v;
  } catch (e) { return null; }
}

function context() {
  const q = new URLSearchParams(location.search);
  let ref = '';
  try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
  if (ref === location.hostname) ref = '';
  const pick = (k: string) => (q.get(k) || '').slice(0, 80) || null;
  return {
    path: location.pathname.slice(0, 200),
    referrer_host: ref.slice(0, 200) || null,
    utm_source: pick('utm_source'),
    utm_medium: pick('utm_medium'),
    utm_campaign: pick('utm_campaign'),
    lang: document.documentElement.lang === 'hi' ? 'hi' : 'en',
    mobile: matchMedia('(max-width: 759px)').matches,
  };
}

function post(table: string, body: Record<string, unknown>): void {
  fetch(supabaseUrl + '/rest/v1/' + table, {
    method: 'POST',
    keepalive: true,
    headers: {
      apikey: supabaseAnonKey,
      Authorization: 'Bearer ' + supabaseAnonKey,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify(body),
  }).catch(() => {});
}

// A plain 'visit' count on the web app's first load per browser session.
export function logAppVisit(): void {
  if (!isWeb() || !liveHost()) return;
  try {
    if (sessionStorage.getItem('mdb.appvisit')) return;
    sessionStorage.setItem('mdb.appvisit', '1');
    post('site_events', { kind: 'visit', ...context() });
  } catch (e) {
    // Measurement must never break the app.
  }
}

// A journey step. once: 'session' = at most once per tab session, 'visitor' =
// at most once per browser (localStorage). Until migration 021 is applied these
// inserts are silently rejected; they never affect anything else.
export function logJourney(kind: string, once?: 'session' | 'visitor'): void {
  if (!isWeb() || !liveHost()) return;
  try {
    if (once) {
      const s = once === 'visitor' ? localStorage : sessionStorage;
      const k = 'mdb.j.' + kind;
      if (s.getItem(k)) return;
      s.setItem(k, '1');
    }
    post('journey_events', {
      kind,
      session_id: storedId(sessionStorage, 'mdb.sid'),
      visitor_id: storedId(localStorage, 'mdb.vid'),
      ...context(),
    });
  } catch (e) {
    // Measurement must never break the app.
  }
}
