/* Anonymous visitor-journey tracking for the public pages.
   Writes to public.journey_events with a random session_id (sessionStorage) and
   visitor_id (localStorage). No IP, cookie or fingerprint. Never throws, and is
   a no-op on localhost so tests and local runs send nothing. Exposes
   window.mdbJourney(kind) for pages to log their own steps (lead_open, lead_sent,
   tool_use). It logs 'page_view' on load and 'signup_click' on any link to /app. */
(function () {
  var API = 'https://ekrlmaowarsqsfxecpcz.supabase.co/rest/v1/journey_events';
  var KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVrcmxtYW93YXJzcXNmeGVjcGN6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU0OTM1NzIsImV4cCI6MjA5MTA2OTU3Mn0.n8780BrIJhRdjs8bhfoCqa-AWugIK3MPQmQgQ0QbDks';
  var off = /^(localhost|127\.)/.test(location.hostname);
  function uuid() {
    try { return crypto.randomUUID(); } catch (e) {}
    return 'x' + Date.now().toString(16) + Math.random().toString(16).slice(2);
  }
  function id(store, key) {
    try { var v = store.getItem(key); if (!v) { v = uuid(); store.setItem(key, v); } return v; } catch (e) { return null; }
  }
  function utm(q, k) { return (q.get(k) || '').slice(0, 80) || null; }
  window.mdbJourney = function (kind, once) {
    if (off) return;
    try {
      if (once) {
        var s = once === 'visitor' ? localStorage : sessionStorage, ok = 'mdb.j.' + kind;
        if (s.getItem(ok)) return; s.setItem(ok, '1');
      }
      var q = new URLSearchParams(location.search), ref = '';
      try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
      if (ref === location.hostname) ref = '';
      fetch(API, { method: 'POST', keepalive: true,
        headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({
          kind: kind,
          session_id: id(sessionStorage, 'mdb.sid'),
          visitor_id: id(localStorage, 'mdb.vid'),
          path: location.pathname.slice(0, 200),
          referrer_host: ref.slice(0, 200) || null,
          utm_source: utm(q, 'utm_source'), utm_medium: utm(q, 'utm_medium'), utm_campaign: utm(q, 'utm_campaign'),
          lang: document.documentElement.lang === 'hi' ? 'hi' : 'en',
          mobile: matchMedia('(max-width: 759px)').matches
        }) }).catch(function () {});
    } catch (e) {}
  };
  // Auto steps: one page view per page load, and sign-up clicks.
  window.mdbJourney('page_view');
  document.querySelectorAll('a[href^="/app"]').forEach(function (a) {
    a.addEventListener('click', function () { window.mdbJourney('signup_click'); });
  });
})();
