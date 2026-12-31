// Renders a saved bill from the local test database as the printed A4 and 80 mm images.
// Run after tests/e2e/landing-shots.sh, while the local database is still there.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const { invoiceHtml } = await import(new URL('../../src/modules/billing/invoiceHtml.ts', import.meta.url).href);
const OUT = process.argv[2] ?? 'web/landing/img';
const q = (sql) => JSON.parse(execFileSync('psql', ['-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 't', '-tAc', sql]).toString());
const inv = q("select row_to_json(i) from invoices i where number='INV/26-27/0001'");
const lines = q(`select json_agg(l order by line_no) from invoice_lines l where invoice_id='${inv.id}'`);
const num = (o) => { for (const k in o) if (typeof o[k] === 'string' && !k.includes('state') && k !== 'place_of_supply' && /^-?\d+(\.\d+)?$/.test(o[k]) && !['number','hsn','fy'].includes(k)) o[k] = Number(o[k]); return o; };
num(inv); lines.forEach(num);
const b = await chromium.launch();
for (const size of ['a4', '80mm']) {
  const p = await b.newPage({ viewport: size === 'a4' ? { width: 794, height: 1123 } : { width: 302, height: 400 }, deviceScaleFactor: 2 });
  await p.setContent(invoiceHtml(inv, lines, size));
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/${size === 'a4' ? 'bill-a4' : 'receipt'}.jpg`, type: 'jpeg', quality: 85, fullPage: true });
}
await b.close();
