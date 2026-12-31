// Browser smoke test against the local stand-in. Run: node tests/e2e/smoke.mjs <outDir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { createHmac } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const OUT = process.argv[2] ?? '/tmp/shots'; mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:8787';
const SECRET = 'local-e2e-secret-local-e2e-secret-0123456789';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (c) => { const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ iss: 'local', exp: 4102444800, ...c }); return `${h}.${p}.${createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`; };
const USERS = { owner: ['a0000000-0000-0000-0000-00000000000a', 'owner@a.in'], staff: ['a0000000-0000-0000-0000-00000000000b', 'staff@a.in'] };
const session = (who) => { const [id, email] = USERS[who]; const at = jwt({ sub: id, email, role: 'authenticated', aud: 'authenticated' });
  return JSON.stringify({ access_token: at, refresh_token: 'x', token_type: 'bearer', expires_in: 3600 * 24 * 365 * 50, expires_at: 4102444000, user: { id, email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } }); };

const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const problems = [];
async function open(who, viewport, path = '/app') {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, permissions: ['microphone'] });
  await ctx.addInitScript(([s]) => { if (!localStorage.getItem('sb-localhost-auth-token')) localStorage.setItem('sb-localhost-auth-token', s); }, [session(who)]);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`[${who} ${viewport.width}] console: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`[${who} ${viewport.width}] pageerror: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400 && r.url().includes('/rest/')) problems.push(`[${who}] HTTP ${r.status()} ${r.url()}`); });
  await page.goto(BASE + path);
  await page.getByTestId(viewport.width >= 900 ? 'rail-new-bill' : 'home-new-bill').waitFor({ timeout: 20000 });
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
const text = async (page, id) => (await page.getByTestId(id).first().innerText()).trim();
const expect = (cond, msg) => { if (!cond) { problems.push('FAIL ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
// A bottom-tab is highlighted when its icon pill is mint (#8FD6B0 = rgb(143,214,176)).
const tabActive = (page, tid) => page.getByTestId(tid).evaluate((el) => [...el.querySelectorAll('*')].some((n) => getComputedStyle(n).backgroundColor === 'rgb(143, 214, 176)'));

const PHONE = { width: 375, height: 812 }, LAPTOP = { width: 1366, height: 768 }, TABLET = { width: 768, height: 1024 }, DESK = { width: 1920, height: 1080 };

// 1. Owner on phone: GST bill with udhaar to Ramesh
{
  const { ctx, page } = await open('owner', PHONE);
  await shot(page, 'phone-01-home');
  await page.getByTestId('home-new-bill').click();
  await page.getByTestId('bill-search').fill('basm');
  await page.getByTestId('bill-search').press('Enter');
  await page.getByTestId('bill-search').fill('surf');
  await page.getByTestId('add-Surf Excel 1kg').click();
  await page.getByTestId('qty-Surf Excel 1kg').fill('2');
  await page.getByTestId('pick-customer').click();
  await page.getByText('Ramesh Patil').first().click();
  await shot(page, 'phone-02-new-bill');
  const barTotal = await text(page, 'bill-total-bar');
  await page.getByTestId('review-bill').click();
  await page.getByTestId('paid-part').click();
  await page.getByTestId('paid-amount').fill('500');
  await shot(page, 'phone-03-review');
  await page.getByTestId('save-bill').click();
  await page.getByTestId('bill-number').waitFor();
  // Bug 1: the "Bill saved" toast sits at the top, clear of the Print buttons at the bottom.
  const toast = page.getByRole('alert').first();
  await toast.waitFor({ timeout: 4000 }).catch(() => {});
  if (await toast.count()) {
    const tb = await toast.boundingBox();
    const pbtn = await page.getByTestId('bill-print').boundingBox();
    expect(!!tb && tb.y < 120, `bill-saved toast is near the top (y=${tb?.y})`);
    expect(!!tb && !!pbtn && tb.y + tb.height < pbtn.y, 'toast does not cover the Print buttons');
    await shot(page, 'phone-04b-toast-top');
  }
  // Bug 2: the Receipt button reads "Receipt" and matches the A4 button's size (no black-box icon).
  const a4box = await page.getByTestId('bill-print').boundingBox();
  const rcbox = await page.getByTestId('bill-print-receipt').boundingBox();
  expect((await page.getByTestId('bill-print-receipt').innerText()).includes('Receipt'), 'receipt button reads "Receipt"');
  expect(!!a4box && !!rcbox && Math.abs(a4box.width - rcbox.width) < 2, `print buttons are the same width (${a4box?.width} vs ${rcbox?.width})`);
  await shot(page, 'phone-04c-print-buttons');
  // Bug 4: a bill opened from Today highlights the Bills tab, not Today.
  expect(await tabActive(page, 'tab-bills'), 'bill detail highlights the Bills tab');
  expect(!(await tabActive(page, 'tab-home')), 'bill detail does not highlight Today');
  const no = await text(page, 'bill-number');
  expect(/^INV\/\d\d-\d\d\/0001$/.test(no), `GST bill numbered ${no}`);
  const total = await text(page, 'detail-total');
  // Rice 350 (5% incl) + 2 x Surf 135 less 5% (18% incl) = 350 + 256.50 = 606.50, rounds to 607.
  // Shelf prices include GST, so each line totals exactly its shelf price.
  expect(total === '₹607' && barTotal === '₹607', `bill total ${total}, bar ${barTotal}, expected ₹607`);
  await shot(page, 'phone-04-bill-detail');
  await page.getByText('Open khata').click();
  await page.getByTestId('party-balance').waitFor();
  const bal = await text(page, 'party-balance');
  expect(bal === '₹1,307', `Ramesh khata 1200 + 607 - 500 = ${bal}`);
  // Bug 4: the party screen highlights the Khata tab, not Today.
  expect(await tabActive(page, 'tab-khata'), 'party screen highlights the Khata tab');
  expect(!(await tabActive(page, 'tab-home')), 'party screen does not highlight Today');
  await shot(page, 'phone-05-party-khata');
  await page.getByTestId('entry-got').click();
  await page.getByTestId('entry-amount').fill('300');
  await page.getByTestId('entry-save').click();
  await page.waitForTimeout(800);
  expect((await text(page, 'party-balance')) === '₹1,007', 'payment of 300 lowers balance to ₹1,007');
  await page.getByTestId('tab-khata').click();
  await page.getByTestId('khata-total-get').waitFor();
  await shot(page, 'phone-06-khata');
  await page.getByTestId('tab-home').click();
  await page.waitForTimeout(600);
  await shot(page, 'phone-07-home-after');
  await ctx.close();
}

// 2. Owner on laptop: non-GST walk-in bill, inter-state GST bill, cancel, GST summary
{
  const sql = (q) => execFileSync('psql', ['-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 't', '-qtAc', q]).toString().trim();
  const { ctx, page } = await open('owner', LAPTOP);
  await shot(page, 'laptop-01-home');
  await page.getByTestId('rail-new-bill').click();
  await page.getByTestId('kind-nongst').click();
  await page.getByTestId('bill-search').fill('salt');
  await page.getByTestId('bill-search').press('Enter');
  await page.getByTestId('bill-search').fill('Loose sugar');
  await page.getByTestId('add-custom').click();
  await page.getByTestId('rate-Loose sugar').fill('45');
  await page.getByTestId('qty-Loose sugar').fill('2');
  await shot(page, 'laptop-02-new-nongst');
  await page.getByTestId('save-bill').click();
  await page.getByTestId('bill-number').waitFor();
  expect((await text(page, 'bill-number')).startsWith('B/'), 'non-GST bill uses B/ prefix');
  expect((await text(page, 'detail-total')) === '₹118', 'non-GST total 28 + 90 = ₹118');
  await shot(page, 'laptop-03-bill-detail');

  await page.getByTestId('rail-new-bill').click();
  await page.getByTestId('pick-customer').click();
  await page.getByText('Kaveri Caterers').first().click();
  await page.getByTestId('bill-search').fill('atta');
  await page.getByTestId('bill-search').press('Enter');
  await page.getByTestId('qty-Aashirvaad Atta 10kg').fill('3');
  await page.waitForTimeout(200);
  const body = await page.locator('body').innerText();
  expect(body.includes('IGST') && !body.includes('CGST'), 'Karnataka customer gets IGST, not CGST/SGST');
  await shot(page, 'laptop-04-igst-bill');
  await page.getByTestId('save-bill').click();
  await page.getByTestId('bill-number').waitFor();
  const kno = await text(page, 'bill-number');
  await page.getByTestId('bill-cancel').click();
  await page.getByRole('button', { name: 'Cancel bill' }).last().click();
  await page.waitForTimeout(300);
  await shot(page, 'laptop-05-cancel-needs-reason');
  const reason = page.locator('input, textarea').last();
  await reason.fill('Wrong quantity');
  await page.getByRole('button', { name: 'Cancel bill' }).last().click();
  await page.getByText('Cancelled').first().waitFor();
  await shot(page, 'laptop-06-cancelled');

  // Bug 3: the cancelled bill shows as ONE struck-through "Cancelled" row in the khata
  // (not four bill/payment/reversal lines), and leaves the balance unchanged (nets zero).
  await page.getByTestId('tab-khata').click();
  await page.getByText('Suppliers', { exact: true }).waitFor();
  await page.getByText('Kaveri Caterers').first().click();
  await page.getByTestId('party-balance').waitFor();
  await page.waitForTimeout(400);
  const khataText = await page.locator('body').innerText();
  const billMentions = khataText.split(kno).length - 1;
  const cancelTags = (khataText.match(/Cancelled/g) || []).length;
  expect(billMentions === 1, `cancelled bill ${kno} appears once in the khata (found ${billMentions})`);
  expect(cancelTags === 1, `khata shows exactly one "Cancelled" row (found ${cancelTags})`);
  expect(sql(`select coalesce(sum(case when direction = 'gave' then amount else -amount end), 0)::int::text from ledger_entries le join invoices i on le.source_id = i.id where i.number = '${kno}'`) === '0', 'cancelled bill nets zero in the khata');
  await shot(page, 'laptop-06b-khata-cancelled');

  await page.getByTestId('tab-bills').click();
  await page.waitForTimeout(600);
  await shot(page, 'laptop-07-bills');
  await page.getByTestId('tab-shop').click();
  await page.getByTestId('open-gst-report').waitFor();
  await shot(page, 'laptop-08-shop');
  await page.getByTestId('open-gst-report').click();
  await page.waitForTimeout(800);
  await shot(page, 'laptop-09-gst-summary');
  await page.getByTestId('tab-items').click();
  await page.waitForTimeout(600);
  await shot(page, 'laptop-10-items');

  // Phase 1: export items to CSV (Excel) — the owner's file includes the Buying price column.
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('items-export').click()]);
  const csvText = readFileSync(await dl.path(), 'utf8');
  expect(csvText.includes('Selling price') && csvText.includes('Buying price'), 'items export has headers incl. owner-only Buying price');
  expect(/Aashirvaad|Basmati|Rice|Surf/.test(csvText), 'items export lists the shop\'s items');
  await shot(page, 'laptop-10b-export');

  // Phase 1: import items from a CSV, with a preview before saving.
  const itemsBefore = Number(sql(`select count(*) from items where business_id = 'aaaaaaaa-0000-0000-0000-000000000000'`));
  page.once('filechooser', (chooser) => chooser.setFiles({ name: 'new-items.csv', mimeType: 'text/csv', buffer: Buffer.from('Name,Selling price,GST %,Unit\nTest Hammer Steel,250,18,pcs\nTest Nails 1kg,80,18,kg\n') }));
  await page.getByTestId('items-import').click();
  await page.getByTestId('import-confirm').waitFor({ timeout: 8000 });
  await shot(page, 'laptop-10c-import-preview');
  await page.getByTestId('import-confirm').click();
  await page.waitForTimeout(800);
  expect(Number(sql(`select count(*) from items where business_id = 'aaaaaaaa-0000-0000-0000-000000000000'`)) === itemsBefore + 2, `import added 2 items (was ${itemsBefore})`);
  expect(sql(`select selling_price::int::text from items where name = 'Test Hammer Steel'`) === '250', 'imported item keeps its price');

  // Inventory: turn on stock tracking for an item, then receive opening stock and see it in the Inventory screen.
  await page.getByTestId('item-Aashirvaad Atta 10kg').click();
  await page.getByTestId('save-item').waitFor();
  await page.getByTestId('track-stock-on').click();
  await page.getByTestId('item-reorder').waitFor();
  await page.getByTestId('item-reorder').fill('10');
  await page.getByTestId('save-item').click();
  await page.getByTestId('items-inventory').waitFor({ timeout: 8000 });
  expect(sql(`select track_stock::text from items where name = 'Aashirvaad Atta 10kg'`) === 'true', 'item is now tracked');
  await page.getByTestId('items-inventory').click();
  await page.getByTestId('stock-Aashirvaad Atta 10kg').waitFor({ timeout: 8000 });
  await shot(page, 'laptop-10d-inventory');
  await page.getByTestId('stock-Aashirvaad Atta 10kg').click();
  await page.getByTestId('stock-amount').waitFor();
  await page.getByTestId('stock-amount').fill('100');
  await page.getByTestId('stock-note').fill('Opening count');
  await page.getByTestId('stock-save').click();
  await page.waitForTimeout(800);
  expect(sql(`select stock_qty::int::text from items where name = 'Aashirvaad Atta 10kg'`) === '100', 'receiving 100 updates stock_qty');
  expect(Number(sql(`select count(*) from stock_movements sm join items i on sm.item_id = i.id where i.name = 'Aashirvaad Atta 10kg'`)) >= 1, 'a stock movement was recorded');
  await shot(page, 'laptop-10e-stock-sheet');
  await page.getByTestId('sheet-close').last().click();
  await page.waitForTimeout(400);

  // Discoverability: the Today/Home screen shows a stock shortcut card that opens Inventory.
  // Reload lands on the default Home route (session persists in localStorage).
  await page.reload();
  await page.getByTestId('rail-new-bill').waitFor({ timeout: 20000 });
  await page.getByTestId('home-stock').waitFor({ timeout: 8000 });
  await shot(page, 'laptop-10f-home-stock');
  await page.getByTestId('home-stock').click();
  await page.getByTestId('stock-Aashirvaad Atta 10kg').waitFor({ timeout: 8000 });
  expect(true, 'Home stock card opens the Inventory dashboard');
  await ctx.close();
}

// 3. Staff: no buying price anywhere, cannot cancel bills
{
  const { ctx, page } = await open('staff', PHONE);
  const seen = [];
  page.on('response', async (r) => { if (r.url().includes('/rest/v1/items')) seen.push(await r.text()); });
  await page.getByTestId('tab-items').click();
  await page.getByTestId('items-search').waitFor();
  await page.waitForTimeout(800);
  const t = await page.locator('body').innerText();
  expect(!t.includes('Cost'), 'staff items list shows no cost');
  expect(seen.every((s) => !s.includes('buying_price')), 'staff never receives buying_price from the server');
  await shot(page, 'phone-08-staff-items');
  await page.getByTestId('tab-bills').click();
  await page.locator('[data-testid^="bill-INV"]').first().click();
  await page.getByTestId('bill-number').waitFor();
  expect(await page.getByTestId('bill-cancel').count() === 0, 'staff has no cancel button');
  await ctx.close();
}

// 4. Layout screenshots at other sizes
for (const [name, vp] of [['tablet', TABLET], ['desktop', DESK]]) {
  const { ctx, page } = await open('owner', vp);
  await shot(page, `${name}-01-home`);
  await page.getByTestId(vp.width >= 900 ? 'rail-new-bill' : 'home-new-bill').click();
  await page.getByTestId('bill-search').fill('o');
  await shot(page, `${name}-02-new-bill`);
  await ctx.close();
}

// 5. Free plan: the meter counts bills, and bill 51 of the month sends the owner to the plans screen
{
  const sql = (q) => execFileSync('psql', ['-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 't', '-qtAc', q]).toString().trim();
  const lim = (v) => sql(`create or replace function private.free_bill_limit() returns integer language sql immutable as $$ select ${v}::integer $$`);
  // Launch period (migration 016): no limit, so no meter and an open free plan.
  const launch = await open('owner', PHONE);
  await launch.page.getByTestId('home-new-bill').waitFor();
  await launch.page.waitForTimeout(1500);
  expect(await launch.page.getByTestId('plan-meter').count() === 0, 'launch period: no bill meter on Today');
  await launch.page.getByTestId('tab-shop').click();
  await launch.page.getByTestId('open-plans').click();
  const freeCard = await launch.page.getByTestId('plan-free').innerText();
  expect(freeCard.includes('Unlimited bills for now') && !freeCard.includes('50'), 'launch period: Plans screen shows the free plan as unlimited');
  expect(await launch.page.getByTestId('plan-usage').count() === 0, 'launch period: Plans screen shows no bill count');
  await shot(launch.page, 'phone-08-plans-launch');
  await launch.ctx.close();
  lim(50);
  const { ctx, page } = await open('owner', PHONE);
  await page.getByTestId('plan-meter').waitFor();
  const before = Number(sql(`select private.bills_in_month('aaaaaaaa-0000-0000-0000-000000000000', (now() at time zone 'Asia/Kolkata')::date)`));
  expect((await page.getByTestId('plan-meter').innerText()).includes(`${before} of 50`), `home meter shows ${before} of 50 bills`);
  sql(`select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-00000000000a","role":"authenticated"}', false);
    select count(public.create_invoice(jsonb_build_object('client_ref', gen_random_uuid(), 'kind', 'non_gst',
      'lines', jsonb_build_array(jsonb_build_object('name', 'Filler', 'qty', 1, 'rate', 1))))) from generate_series(1, 50 - ${before})`);
  await page.reload();
  await page.getByTestId('plan-upgrade').waitFor();
  await shot(page, 'phone-09-plan-full');
  await page.getByTestId('home-new-bill').click();
  await page.getByTestId('bill-search').fill('salt');
  await page.getByTestId('bill-search').press('Enter');
  await page.getByTestId('review-bill').click();
  await page.getByTestId('save-bill').click();
  await page.getByTestId('plan-soon').waitFor();
  expect(true, 'bill 51 is refused and the plans screen opens');
  await shot(page, 'phone-10-plans');
  expect(sql(`select count(*) from invoices where business_id = 'aaaaaaaa-0000-0000-0000-000000000000' and invoice_date >= date_trunc('month', now() at time zone 'Asia/Kolkata')`) === '50', 'no 51st bill was saved');
  await ctx.close();
  lim('null');
}

// 6. Download app: fires the browser's install offer at once, or shows the steps when there is none
{
  const fake = () => { window.__mdbInstall = { prompt() { window.__prompted = true; }, userChoice: Promise.resolve({ outcome: 'accepted' }) }; };
  const { ctx, page } = await open('owner', PHONE);
  await page.evaluate(fake);
  await page.getByTestId('download-app').click();
  expect(await page.evaluate(() => window.__prompted === true), 'app: Download app opens the install offer straight away');
  await page.waitForTimeout(300);
  expect(await page.getByTestId('download-app').count() === 0, 'app: the button goes away once installed');
  await ctx.close();
  const two = await open('owner', PHONE);
  await two.page.getByTestId('download-app').click();
  await two.page.getByTestId('download-steps').waitFor({ timeout: 4000 });
  expect(true, 'app: with no install offer, Download app shows the steps');
  await shot(two.page, 'phone-11-download-steps');
  await two.ctx.close();
  const wide = await open('owner', LAPTOP);
  expect(await wide.page.getByTestId('download-app').isVisible(), 'app: laptop rail has Download app');
  await shot(wide.page, 'laptop-11-rail-download');
  await wide.ctx.close();
}

// 7. Estimate: save, send, turn into a bill once. UPI pay link in bill and reminder messages, QR on the printed bill.
{
  const sql = (q) => execFileSync('psql', ['-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 't', '-qtAc', q]).toString().trim();
  const wa = async (page) => decodeURIComponent((await page.evaluate(() => window.__wa)).split('text=')[1] ?? '');
  const { ctx, page } = await open('owner', PHONE);
  await page.evaluate(() => { window.open = (u) => { window.__wa = u; return null; }; });
  const bills0 = sql(`select count(*) from invoices`), led0 = sql(`select count(*) from ledger_entries`);
  await page.getByTestId('home-new-bill').click();
  await page.getByTestId('bill-search').fill('basm');
  await page.getByTestId('bill-search').press('Enter');
  await page.getByTestId('pick-customer').click();
  await page.getByText('Ramesh Patil').first().click();
  await page.getByTestId('review-bill').click();
  await page.getByTestId('save-estimate').click();
  await page.getByTestId('est-number').waitFor();
  const eno = await text(page, 'est-number');
  expect(/^EST\/\d\d-\d\d\/0001$/.test(eno), `estimate numbered ${eno}`);
  expect((await text(page, 'est-status')) === 'Open', 'new estimate is open');
  expect(sql(`select count(*) from invoices`) === bills0 && sql(`select count(*) from ledger_entries`) === led0, 'estimate made no bill and no khata entry');
  await shot(page, 'phone-12-estimate');
  // WhatsApp shares the estimate as a PDF; the "Send as text" button sends the quote text.
  await page.evaluate(() => { window.__shared = null; navigator.canShare = () => true; navigator.share = async (d) => { window.__shared = d.files.map((f) => [f.name, f.type]); }; });
  await page.getByTestId('est-whatsapp').click();
  await page.waitForFunction(() => window.__shared !== null, { timeout: 15000 });
  const eshared = await page.evaluate(() => window.__shared);
  expect(eshared?.[0]?.[1] === 'application/pdf' && eshared[0][0].endsWith('.pdf'), `estimate WhatsApp shares a PDF (${JSON.stringify(eshared)})`);
  await page.evaluate(() => { window.open = (u) => { window.__wa = u; return null; }; });
  await page.getByTestId('est-send-text').click();
  const et = await wa(page);
  expect(et.includes(`Estimate ${eno}`) && et.includes('not a tax invoice') && !et.includes('/pay/'), 'estimate text says estimate, not a tax invoice, no pay link');
  const estTotal = await text(page, 'est-total');
  await page.getByTestId('est-make-bill').click();
  await page.getByTestId('from-estimate').waitFor();
  expect((await text(page, 'bill-total-bar')) === estTotal, `bill from estimate starts with the same total ${estTotal}`);
  await shot(page, 'phone-13-bill-from-estimate');
  await page.getByTestId('review-bill').click();
  await page.getByTestId('paid-udhaar').click();
  await page.getByTestId('save-bill').click();
  await page.getByTestId('bill-number').waitFor();
  const bno = await text(page, 'bill-number');
  expect(sql(`select status || ' ' || invoice_number from estimates where number = '${eno}'`) === `billed ${bno}`, `estimate marked billed as ${bno}`);
  expect(sql(`select count(*) from invoices i join estimates e on i.client_ref = e.id where e.number = '${eno}'`) === '1', 'one bill from the estimate');
  // WhatsApp shares the bill as a PDF; "Send as text" carries the UPI pay link (balance due).
  await page.evaluate(() => { window.__shared = null; navigator.canShare = () => true; navigator.share = async (d) => { window.__shared = d.files.map((f) => [f.name, f.type]); }; });
  await page.getByTestId('bill-whatsapp').click();
  await page.waitForFunction(() => window.__shared !== null, { timeout: 15000 });
  const bshared = await page.evaluate(() => window.__shared);
  expect(bshared?.[0]?.[1] === 'application/pdf' && bshared[0][0].endsWith('.pdf'), `bill WhatsApp shares a PDF (${JSON.stringify(bshared)})`);
  await page.evaluate(() => { window.open = (u) => { window.__wa = u; return null; }; });
  await page.getByTestId('bill-send-text').click();
  const bt = await wa(page);
  const link = (bt.match(/https:\/\/mydukanbook\.pages\.dev\/pay\/\?\S+/) ?? [''])[0];
  expect(link.includes('pa=sharmatraders%40upi') && link.includes('am=' + estTotal.replace(/[₹,]/g, '') + '.00') && link.includes('tn=' + encodeURIComponent(bno)), `bill message has the UPI pay link ${link}`);
  // QR on the printed bill
  await page.evaluate(() => { window.print = () => {}; });
  await page.getByTestId('bill-print').click();
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => [...document.querySelectorAll('iframe')].some((f) => f.contentDocument?.querySelector('.upi svg rect, .upi svg path'))), 'printed bill has a UPI QR code');
  expect(await page.evaluate(() => [...document.querySelectorAll('iframe')].some((f) => f.contentDocument?.querySelector('.made a[href*="utm_source=bill"]'))), 'printed bill has the Made free with MyDukanBook line');
  // Khata reminder carries the link too
  await page.getByText('Open khata').click();
  await page.getByTestId('party-remind').waitFor();
  await page.evaluate(() => { window.open = (u) => { window.__wa = u; return null; }; });
  await page.getByTestId('party-remind').click();
  const rt = await wa(page);
  expect(/\/pay\/\?pa=sharmatraders%40upi.*am=\d+\.\d\d/.test(rt), 'udhaar reminder has the UPI pay link');
  expect(rt.includes('utm_source=reminder') && rt.includes('utm_campaign=madewith') && et.includes('utm_source=estimate') && bt.includes('utm_source=bill&'), 'bill, estimate and reminder carry the Made free with MyDukanBook line');
  // Voice reminder: record in the shop's own voice, then send the pay-link text
  await page.getByTestId('party-voice').click();
  expect((await page.getByTestId('voice-script').innerText()).includes('ji,') && (await page.getByTestId('voice-script').innerText()).includes('UPI link'), 'voice reminder shows a Hindi script with the UPI line');
  await page.getByTestId('voice-record').click();
  await page.getByTestId('voice-stop').waitFor();
  await page.waitForTimeout(2200);
  await page.getByTestId('voice-stop').click();
  await page.locator('[data-testid="voice-preview"]').waitFor();
  const wav = await page.evaluate(async () => { const a = document.querySelector('[data-testid="voice-preview"]'); const b = await (await fetch(a.src)).arrayBuffer(); const v = new DataView(b); return { size: b.byteLength, riff: String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3)), rate: v.getUint32(24, true) }; });
  expect(wav.riff === 'RIFF' && wav.rate === 16000 && wav.size > 16000 * 2 * 1.5, `voice note is a 16 kHz WAV of about 2 seconds (${JSON.stringify(wav)})`);
  await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async (d) => { window.__shared = d.files.map((f) => [f.name, f.type, f.size]); }; });
  await page.getByTestId('voice-send').click();
  await page.waitForTimeout(300);
  const shared = await page.evaluate(() => window.__shared);
  expect(shared?.[0]?.[1] === 'audio/wav' && shared[0][0].endsWith('.wav'), `voice note goes to the share sheet as a WAV file ${JSON.stringify(shared)}`);
  await shot(page, 'phone-15-voice-reminder');
  await page.evaluate(() => { window.__wa = null; });
  await page.getByTestId('voice-send-text').click();
  expect((await wa(page)).includes('/pay/?pa=sharmatraders%40upi'), 'after the voice note, the pay-link text opens in WhatsApp');
  await page.keyboard.press('Escape');
  await page.getByText('Cancel').last().click().catch(() => {});
  // The estimate list shows it as billed
  await page.getByTestId('tab-bills').click();
  await page.getByTestId('view-estimates').click();
  await page.getByTestId(`est-${eno}`).waitFor().catch(async (e) => { await shot(page, 'debug-est'); console.log(problems.join('\n')); throw e; });
  expect((await page.getByTestId(`est-${eno}`).innerText()).includes(`Billed ${bno}`), 'estimate list shows Billed');
  await shot(page, 'phone-14-estimates');
  await ctx.close();
  // The pay page opens the UPI app with the amount filled in
  const pctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 1 });
  const pp = await pctx.newPage();
  pp.on('pageerror', (e) => problems.push(`[pay] pageerror: ${e.message}`));
  await pp.goto(link.replace('https://mydukanbook.pages.dev', BASE));
  await pp.locator('#go').waitFor();
  const href = await pp.locator('#go').getAttribute('href');
  expect(href.startsWith('upi://pay?pa=sharmatraders%40upi') && href.includes('&cu=INR') && href.includes('am='), `pay page button opens ${href}`);
  expect(await pp.locator('#qr svg').count() === 1, 'pay page shows a QR code');

  // Voice billing is paused (VOICE_BILL_LIVE=false, commit 9195927): the "Speak the bill"
  // button is hidden, so there is no UI to drive here. The parser stays covered by
  // tests/unit/voiceBill.test.ts. Restore this block when the flag goes back to true.

  await shot(pp, 'phone-15-pay-page');
  await pp.goto(BASE + '/pay/?pa=<script>&am=5');
  expect(await pp.locator('#bad').isVisible(), 'pay page refuses a bad UPI ID');
  await pctx.close();
  // Service pay link (?svc=...): the payee UPI is read from app_config at runtime, never in the link.
  const sctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 1 });
  await sctx.route('**/rest/v1/app_config**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ value: 'teststore@upi' }]) }));
  const sp = await sctx.newPage();
  sp.on('pageerror', (e) => problems.push(`[pay-svc] pageerror: ${e.message}`));
  await sp.goto(BASE + '/pay/?svc=google_maps&tn=Order%207');
  await sp.locator('#go').waitFor();
  const shref = await sp.locator('#go').getAttribute('href');
  expect(shref.startsWith('upi://pay?pa=teststore%40upi') && shref.includes('pn=MyDukanBook') && shref.includes('am=499.00') && shref.includes('tn=Order%207'), `service pay link builds the UPI from config: ${shref}`);
  await sctx.close();
  // Laptop: estimate screens
  const w = await open('owner', LAPTOP);
  await w.page.getByTestId('tab-bills').click().catch(() => {});
  await w.page.goto(BASE + '/app');
  await w.page.getByTestId('rail-new-bill').waitFor();
  await w.page.getByTestId('rail-new-bill').click();
  await w.page.getByTestId('bill-search').fill('surf');
  await w.page.getByTestId('bill-search').press('Enter');
  await w.page.getByTestId('save-estimate').click();
  await w.page.getByTestId('est-number').waitFor();
  expect((await text(w.page, 'est-number')).endsWith('/0002'), 'laptop: second estimate numbered 0002');
  await shot(w.page, 'laptop-12-estimate');
  await w.ctx.close();
}

// 8. Purchases + supplier khata (migration 019): record a supplier bill; it posts to the
//    supplier's khata (shop owes more). Then the new Reports screen renders.
{
  const sql = (q) => execFileSync('psql', ['-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 't', '-qtAc', q]).toString().trim();
  const { ctx, page } = await open('owner', PHONE);
  await page.getByTestId('tab-khata').click();
  await page.getByText('Suppliers', { exact: true }).click();
  // Bug 6: tapping Suppliers leaves no focus box (keyboard-only ring) and the old blue ring is gone.
  const supOutline = await page.getByText('Suppliers', { exact: true }).evaluate((el) => {
    const r = el.closest('[role="radio"]') || el; const cs = getComputedStyle(r);
    return { style: cs.outlineStyle, width: cs.outlineWidth };
  });
  expect(supOutline.style === 'none' || supOutline.width === '0px', `no focus box after tapping Suppliers (${JSON.stringify(supOutline)})`);
  const blueRing = await page.evaluate(() => [...document.querySelectorAll('*')].some((el) => { const cs = getComputedStyle(el); return cs.outlineColor === 'rgb(31, 94, 255)' && cs.outlineStyle !== 'none'; }));
  expect(!blueRing, 'no element uses the old blue focus outline');
  await shot(page, 'phone-16-suppliers-focus');
  await page.getByTestId('party-Gupta Wholesale').click();
  await page.getByTestId('party-balance').waitFor();
  expect((await text(page, 'party-balance')) === '₹8,500', `supplier khata starts at ₹8,500 owed (${await text(page, 'party-balance')})`);
  await shot(page, 'phone-17-supplier-khata');
  await page.getByTestId('party-new-purchase').click();
  await page.getByTestId('pur-amount').waitFor();
  await page.getByTestId('pur-amount').fill('1000');
  await page.getByTestId('pur-part').click();
  await page.getByTestId('pur-paid-amount').fill('400');
  await shot(page, 'phone-18-new-purchase');
  await page.getByTestId('pur-save').click();
  await page.getByTestId('party-balance').waitFor();
  expect(sql(`select count(*) from purchases`) === '1', 'one purchase row created');
  expect(sql(`select round(balance)::int::text from party_balances where name = 'Gupta Wholesale'`) === '-9100', 'supplier balance is -9100 after a ₹1000 purchase with ₹400 paid (8500 + 600 more owed)');
  expect(sql(`select count(*) from ledger_entries where source_kind in ('purchase','purchase_payment')`) === '2', 'purchase posted a got + a gave entry to the khata');
  await page.waitForTimeout(300);
  expect((await text(page, 'party-balance')) === '₹9,100', `supplier khata now shows ₹9,100 owed (${await text(page, 'party-balance')})`);
  await shot(page, 'phone-19-supplier-khata-after');
  // Reports screen (new): monthly sales + purchases summary renders
  await page.getByTestId('tab-shop').click();
  await page.getByTestId('open-reports').click();
  await page.getByTestId('rep-csv').waitFor();
  await shot(page, 'phone-20-reports');
  // Bug 7: party counts are grammatical — never "1 parties".
  const repBody = await page.locator('body').innerText();
  expect(!/\b1 parties\b/.test(repBody), `reports never says "1 parties" (${(repBody.match(/(to|from) \d+ part\w+/g) || []).join(', ')})`);
  await ctx.close();
}

// 9. Bug 5: when bills share a date/time, the list is still strictly newest-number first.
{
  const sql = (q) => execFileSync('psql', ['-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 't', '-qtAc', q]).toString().trim();
  // Tie every bill of the test shop to one date and timestamp, so only the number tiebreak can order them.
  sql(`update invoices set invoice_date = date '2024-02-02', created_at = timestamptz '2024-02-02 10:00:00+00' where business_id = 'aaaaaaaa-0000-0000-0000-000000000000'`);
  const { ctx, page } = await open('owner', LAPTOP);
  await page.getByTestId('tab-bills').click();
  await page.getByTestId('range-all').click();
  await page.waitForTimeout(800);
  const ids = await page.locator('[data-testid^="bill-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  const numbers = ids.map((i) => i.replace(/^bill-/, ''));
  const wanted = [...numbers].sort().reverse();
  expect(numbers.length >= 2 && JSON.stringify(numbers) === JSON.stringify(wanted), `same-date bills list newest-number first: ${numbers.join(' ')}`);
  await shot(page, 'laptop-13-bills-order');
  await ctx.close();
}

// 10. Login screen (no session): Google + email fallback + trust line all render.
{
  const ctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`[login] pageerror: ${e.message}`));
  await page.goto(BASE + '/app');
  await page.getByTestId('google-sign-in').waitFor({ timeout: 20000 });
  await page.getByTestId('login-email').waitFor();
  await page.getByTestId('login-email-send').waitFor();
  await page.getByTestId('login-trust').waitFor();
  expect(true, 'login screen shows Google, email sign-in and the trust line');
  await shot(page, 'phone-21-login');
  await ctx.close();
}

// 11. Inside an in-app browser (Instagram UA): show the open-in-browser banner + copy link.
{
  const ctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 1, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Instagram 300.0.0.0' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`[login-inapp] pageerror: ${e.message}`));
  await page.goto(BASE + '/app');
  await page.getByTestId('login-inapp').waitFor({ timeout: 20000 });
  await page.getByTestId('login-copy-link').waitFor();
  // Email sign-in stays available as the in-app fallback.
  await page.getByTestId('login-email-send').waitFor();
  expect(true, 'in-app browser shows the open-in-Chrome banner, copy link and email fallback');
  await shot(page, 'phone-22-login-inapp');
  await ctx.close();
}

// 11b. Hindi-first: a visitor arriving with ?lang=hi (or a WhatsApp link) sees the app in Hindi.
{
  const ctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`[login-hi] pageerror: ${e.message}`));
  await page.goto(BASE + '/app?lang=hi');
  await page.getByTestId('login-email-send').waitFor({ timeout: 20000 });
  const sendLabel = await text(page, 'login-email-send');
  expect(sendLabel.includes('ईमेल'), `?lang=hi shows the sign-in screen in Hindi (${sendLabel})`);
  await ctx.close();
}

// 12. Demo shop (no session): try it, add items, see a live total, get back to sign-in.
{
  const ctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`[demo] pageerror: ${e.message}`));
  await page.goto(BASE + '/app');
  await page.getByTestId('try-demo').waitFor({ timeout: 20000 });
  await page.getByTestId('try-demo').click();
  await page.getByTestId('demo-screen').waitFor();
  await page.getByTestId('demo-add-0').click();
  await page.getByTestId('demo-add-1').click();
  const demoTotal = await text(page, 'demo-total');
  expect(/\d/.test(demoTotal) && demoTotal.includes('₹'), `demo shop shows a live bill total (${demoTotal})`);
  await page.getByTestId('demo-print').waitFor();
  await shot(page, 'phone-23-demo');
  // The "Save your shop" button returns to the sign-in screen.
  await page.getByTestId('demo-signup').click();
  await page.getByTestId('google-sign-in').waitFor();
  expect(true, 'demo shop → Save your shop returns to sign-in');
  await ctx.close();
}

// 13. Delivery challan (migrations 024/025): save a challan (no bill, no khata), turn it into a bill once.
{
  const sql = (q) => execFileSync('psql', ['-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 't', '-qtAc', q]).toString().trim();
  const { ctx, page } = await open('owner', PHONE);
  const bills0 = sql(`select count(*) from invoices`), led0 = sql(`select count(*) from ledger_entries`);
  await page.getByTestId('home-new-bill').click();
  await page.getByTestId('bill-search').fill('basm');
  await page.getByTestId('bill-search').press('Enter');
  await page.getByTestId('pick-customer').click();
  await page.getByText('Ramesh Patil').first().click();
  await page.getByTestId('review-bill').click();
  await page.getByTestId('save-challan').click();
  await page.getByTestId('challan-number').waitFor();
  const cno = await text(page, 'challan-number');
  expect(/^DC\/\d\d-\d\d\/0001$/.test(cno), `challan numbered ${cno}`);
  expect((await text(page, 'challan-status')) === 'Open', 'new challan is open');
  expect(sql(`select count(*) from invoices`) === bills0 && sql(`select count(*) from ledger_entries`) === led0, 'challan made no bill and no khata entry');
  const cTotal = await text(page, 'challan-total');
  await shot(page, 'phone-24-challan');
  await page.getByTestId('challan-make-bill').click();
  await page.getByTestId('from-challan').waitFor();
  expect((await text(page, 'bill-total-bar')) === cTotal, `bill from challan starts with the same total ${cTotal}`);
  await shot(page, 'phone-25-bill-from-challan');
  await page.getByTestId('review-bill').click();
  await page.getByTestId('save-bill').click();
  await page.getByTestId('bill-number').waitFor();
  const bno = await text(page, 'bill-number');
  expect(sql(`select status || ' ' || coalesce(invoice_number, '') from challans where number = '${cno}'`) === `billed ${bno}`, `challan marked billed as ${bno}`);
  expect(sql(`select count(*) from invoices i join challans c on i.client_ref = c.id where c.number = '${cno}'`) === '1', 'one bill from the challan');
  // The challan list shows it, marked billed.
  await page.getByTestId('tab-bills').click();
  await page.getByTestId('view-challans').click();
  await page.getByTestId(`challan-${cno}`).waitFor({ timeout: 8000 });
  await shot(page, 'phone-26-challans');
  await ctx.close();
}

await browser.close();
console.log(problems.length ? `\n${problems.length} problem(s):\n` + problems.join('\n') : '\nAll browser checks passed');
process.exit(problems.some((p) => p.startsWith('FAIL') || p.includes('pageerror')) ? 1 : 0);
