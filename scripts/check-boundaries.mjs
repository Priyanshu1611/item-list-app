// Fails if billing and khata (ledger) import each other. They meet only in src/app and src/modules/home.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const rules = [
  { dir: 'src/modules/billing', banned: ['modules/ledger', '../ledger'] },
  { dir: 'src/modules/ledger', banned: ['modules/billing', '../billing'] },
  { dir: 'src/modules/parties', banned: ['../billing', '../ledger'] },
  { dir: 'src/modules/catalog', banned: ['../billing', '../ledger'] },
  { dir: 'src/modules/plan', banned: ['../billing', '../ledger'] },
  { dir: 'src/modules/billing', banned: ['../plan', 'modules/plan'] },
  { dir: 'src/lib', banned: ['modules/'] },
  { dir: 'src/ui', banned: ['modules/', '../app'] },
];
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(p) ? [p] : []; });
let bad = 0;
for (const r of rules) for (const file of walk(r.dir)) {
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/from\s+['"]([^'"]+)['"]/g)) if (r.banned.some((b) => m[1].includes(b))) { console.error(`${file}: imports ${m[1]}`); bad++; }
}
// The database side: billing tables must not reference ledger tables, except the separate link migration.
for (const f of ['supabase/migrations/008_billing.sql']) if (/ledger_entries/.test(readFileSync(f, 'utf8'))) { console.error(`${f} mentions ledger_entries`); bad++; }
for (const f of ['supabase/migrations/009_ledger.sql']) if (/references\s+public\.invoices/i.test(readFileSync(f, 'utf8'))) { console.error(`${f} references invoices`); bad++; }
if (bad) { console.error(`${bad} boundary problem(s)`); process.exit(1); }
console.log('Module boundaries OK: billing and khata do not import each other.');
