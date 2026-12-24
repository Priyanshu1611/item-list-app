// Local stand-in for Supabase for browser tests: serves the web build and forwards
// /rest/v1 to a local PostgREST. Auth is faked with JWTs signed by a local test secret.
import http from 'node:http';
import { createHmac } from 'node:crypto';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

export const SECRET = 'local-e2e-secret-local-e2e-secret-0123456789';
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
export function jwt(claims) {
  const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ iss: 'local', exp: 4102444800, ...claims });
  return `${h}.${p}.${createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`;
}
const claimsOf = (auth) => { try { return JSON.parse(Buffer.from(auth.split(' ')[1].split('.')[1], 'base64url')); } catch { return null; } };

const DIST = process.argv[2] ?? 'dist';
const PORT = Number(process.argv[3] ?? 8787);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json', '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mobileconfig': 'application/x-apple-aspen-config' };

import { fileURLToPath } from 'node:url';
if (process.argv[1] === fileURLToPath(import.meta.url)) http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/rest/v1/')) {
    const headers = { ...req.headers, host: 'localhost:3001' };
    const up = http.request({ host: 'localhost', port: 3001, path: req.url.replace('/rest/v1', ''), method: req.method, headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    req.pipe(up); up.on('error', (e) => { res.writeHead(502); res.end(String(e)); });
    return;
  }
  if (url.pathname.startsWith('/auth/v1/')) {
    const c = claimsOf(req.headers.authorization ?? '');
    res.setHeader('content-type', 'application/json');
    if (url.pathname === '/auth/v1/user' && c?.sub) return res.end(JSON.stringify({ id: c.sub, email: c.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }));
    if (url.pathname === '/auth/v1/logout') { res.writeHead(204); return res.end(); }
    res.writeHead(400); return res.end('{"error":"not supported in local tests"}');
  }
  if (url.pathname.startsWith('/storage/v1/')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{}'); }
  // Same routing as the live site: home page at /, legal pages as folders, the app at /app.
  const path = decodeURIComponent(url.pathname);
  let file = join(DIST, path);
  if (path === '/app' || path.startsWith('/app/')) file = join(DIST, 'app.html');
  else if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) file = join(DIST, existsSync(join(DIST, 'app.html')) ? 'app.html' : 'index.html');
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
}).listen(PORT, () => console.log(`e2e server on http://localhost:${PORT}`));
