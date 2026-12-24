// Builds the website: the public home page at /, privacy and terms pages, and the
// app at /app. Run after `expo export --platform web --output-dir dist`.
import { cpSync, renameSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DIST = process.argv[2] ?? 'dist';
if (!existsSync(join(DIST, 'index.html'))) throw new Error(`${DIST}/index.html missing: run expo export first`);
if (existsSync(join(DIST, 'app.html'))) throw new Error(`${DIST} was already built: run expo export again first`);

// The Expo app shell moves to app.html; /app and anything under it are rewritten to it.
renameSync(join(DIST, 'index.html'), join(DIST, 'app.html'));
cpSync('web/landing', DIST, { recursive: true });

// Mukta, for the home page (the app bundles its own copy).
mkdirSync(join(DIST, 'fonts'), { recursive: true });
for (const w of ['400Regular', '600SemiBold', '700Bold']) {
  cpSync(`node_modules/@expo-google-fonts/mukta/${w}/Mukta_${w}.ttf`, join(DIST, 'fonts', `Mukta_${w}.ttf`));
}

// Cloudflare Pages already serves app.html at /app (it drops .html), so only deeper paths
// need a rule; pointing /app at /app.html would loop. Vercel reads vercel.json instead.
writeFileSync(join(DIST, '_redirects'), '/app/* /app 200\n');
console.log('home page, legal pages and /app ready in', DIST);
