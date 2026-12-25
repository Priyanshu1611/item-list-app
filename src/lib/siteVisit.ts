import { Platform } from 'react-native';
import { supabaseUrl, supabaseAnonKey } from './supabase';

// Logs one insert-only 'visit' event to public.site_events when the web app
// first loads in a browser session, so the owner funnel counts people who land
// on /app the same way the public pages count their visits. No bill or customer
// data is sent — only the path, referrer host and utm tags, same columns the
// landing pages insert. No-op on native, on localhost, and after the first
// call in a browser session. Never throws.
export function logAppVisit(): void {
  if (Platform.OS !== 'web') return;
  try {
    const host = location.hostname;
    if (/^(localhost|127\.)/.test(host)) return;
    if (sessionStorage.getItem('mdb.appvisit')) return;
    sessionStorage.setItem('mdb.appvisit', '1');
    const q = new URLSearchParams(location.search);
    let ref = '';
    try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
    if (ref === host) ref = '';
    const pick = (k: string) => (q.get(k) || '').slice(0, 80) || null;
    fetch(supabaseUrl + '/rest/v1/site_events', {
      method: 'POST',
      keepalive: true,
      headers: {
        apikey: supabaseAnonKey,
        Authorization: 'Bearer ' + supabaseAnonKey,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        kind: 'visit',
        path: location.pathname.slice(0, 200),
        referrer_host: ref.slice(0, 200) || null,
        utm_source: pick('utm_source'),
        utm_medium: pick('utm_medium'),
        utm_campaign: pick('utm_campaign'),
        lang: document.documentElement.lang === 'hi' ? 'hi' : 'en',
        mobile: matchMedia('(max-width: 759px)').matches,
      }),
    }).catch(() => {});
  } catch (e) {
    // Measurement must never break the app.
  }
}
