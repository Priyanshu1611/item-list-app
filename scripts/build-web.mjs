// Builds the website: the public home page at /, privacy and terms pages, and the
// app at /app. Run after `expo export --platform web --output-dir dist`.
import { cpSync, renameSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildEngine } from './gst-engine.mjs';
import { buildAgentEngine } from './agent-engine.mjs';

const DIST = process.argv[2] ?? 'dist';
if (!existsSync(join(DIST, 'index.html'))) throw new Error(`${DIST}/index.html missing: run expo export first`);
if (existsSync(join(DIST, 'app.html'))) throw new Error(`${DIST} was already built: run expo export again first`);

// The Expo app shell moves to app.html; /app and anything under it are rewritten to it.
renameSync(join(DIST, 'index.html'), join(DIST, 'app.html'));
cpSync('web/landing', DIST, { recursive: true, filter: (src) => !src.endsWith('pwa-head.html') });

// Install-as-app support (manifest, icons, service worker) on the home page and in the app.
const pwaHead = readFileSync('web/landing/pwa-head.html', 'utf8');
const SITE = 'https://mydukanbook.pages.dev';
// The public pages serve both English and Hindi at one URL, so canonical and both
// hreflang tags point to that same URL. Keeps search engines from treating the
// language toggle as duplicate pages.
const PAGE_URL = {
  'index.html': '/', 'privacy/index.html': '/privacy/', 'terms/index.html': '/terms/',
  'hardware-shop-billing-app/index.html': '/hardware-shop-billing-app/', 'gst-bill-maker/index.html': '/gst-bill-maker/',
  'gst-calculator/index.html': '/gst-calculator/', 'hsn-code-finder/index.html': '/hsn-code-finder/',
  'embed/gst-calculator/index.html': '/embed/gst-calculator/',
};
for (const page of ['index.html', 'app.html', 'privacy/index.html', 'terms/index.html', 'hardware-shop-billing-app/index.html', 'gst-bill-maker/index.html', 'gst-calculator/index.html', 'hsn-code-finder/index.html']) {
  const f = join(DIST, page), html = readFileSync(f, 'utf8');
  if (!html.includes('</head>')) throw new Error(`${page} has no </head>`);
  let head = pwaHead;
  // Per-page SEO: canonical + hreflang (en, hi, x-default), all self-referential. Added only
  // when the page doesn't already carry its own, so hand-written tags win.
  const url = PAGE_URL[page];
  if (url) {
    const abs = SITE + url;
    if (!html.includes('rel="canonical"')) head += `<link rel="canonical" href="${abs}">`;
    if (!html.includes('hreflang')) head += `<link rel="alternate" hreflang="en-IN" href="${abs}"><link rel="alternate" hreflang="hi-IN" href="${abs}"><link rel="alternate" hreflang="x-default" href="${abs}">`;
    if (!html.includes('og:image')) head += `<meta property="og:image" content="${SITE}/img/og.jpg">`;
    if (!html.includes('name="description"')) head += `<meta name="description" content="MyDukanBook: free GST billing and udhaar khata for Indian shops, in Hindi and English.">`;
  }
  let out = html.replace(/<link rel="icon" href="\/favicon.ico" ?\/?>/, '').replace('</head>', head + '</head>');
  // The app reads the iPhone notch and home bar through env(safe-area-inset-*), which only works with
  // viewport-fit=cover. Without it, an installed iPhone app draws the shop name under the status bar.
  if (page === 'app.html') out = out.replace('shrink-to-fit=no', 'shrink-to-fit=no, viewport-fit=cover');
  writeFileSync(f, out);
}

// Cloudflare Pages never uploads folders called node_modules, and Expo puts the app's fonts in
// assets/node_modules. Without them the app stays on its loading screen, so rename the folder.
renameSync(join(DIST, 'assets/node_modules'), join(DIST, 'assets/vendor'));
const jsDir = join(DIST, '_expo/static/js/web');
let renamed = 0;
for (const f of readdirSync(jsDir).filter((f) => f.endsWith('.js'))) {
  const js = readFileSync(join(jsDir, f), 'utf8');
  renamed += js.split('/assets/node_modules/').length - 1;
  writeFileSync(join(jsDir, f), js.replaceAll('/assets/node_modules/', '/assets/vendor/'));
}
if (!renamed) throw new Error('No font paths found in the app bundle: check how Expo names its assets');

// Mukta, for the home page (the app bundles its own copy).
mkdirSync(join(DIST, 'fonts'), { recursive: true });
for (const w of ['400Regular', '600SemiBold', '700Bold']) {
  cpSync(`node_modules/@expo-google-fonts/mukta/${w}/Mukta_${w}.ttf`, join(DIST, 'fonts', `Mukta_${w}.ttf`));
}

// QR codes on the UPI pay page (/pay), from the same library the app uses for printed bills.
cpSync('node_modules/qrcode-generator/qrcode.js', join(DIST, 'pay', 'qrcode.js'));
// The free GST bill maker (/gst-bill-maker) runs the app's own bill code in the browser.
buildEngine(join(DIST, 'gst-bill-maker', 'engine.js'));
// The "Test call" page classifies replies with the app's own calling rules.
buildAgentEngine(join(DIST, 'udhaar-call-demo', 'agent.js'));

// Cloudflare Pages already serves app.html at /app (it drops .html), so only deeper paths
// need a rule; pointing /app at /app.html would loop. Vercel reads vercel.json instead.
writeFileSync(join(DIST, '_redirects'), '/app/* /app 200\n');
console.log('home page, legal pages and /app ready in', DIST);
