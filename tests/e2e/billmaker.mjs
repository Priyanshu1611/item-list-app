// Free GST bill maker (/gst-bill-maker): same maths as the app, print, WhatsApp, and nothing sent anywhere.
// Run: node tests/e2e/billmaker.mjs <baseUrl> <outDir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.argv[2] ?? 'http://localhost:8787', OUT = process.argv[3] ?? '/tmp/shots';
const problems = [];
const expect = (c, m) => { if (!c) { problems.push(m); console.log('FAIL', m); } else console.log('ok  ', m); };
const browser = await chromium.launch();
for (const [vp, tag] of [[{ width: 375, height: 812 }, 'phone'], [{ width: 1366, height: 768 }, 'laptop']]) {
  const ctx = await browser.newContext({ viewport: vp });
  const page = await ctx.newPage();
  const sent = [];
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) sent.push(r.url()); });
  page.on('pageerror', (e) => problems.push(`[${tag}] pageerror ${e.message}`));
  await page.goto(BASE + '/gst-bill-maker/');
  await page.fill('[name=s_name]', 'Sharma Traders');
  await page.fill('[name=s_gstin]', '27AAPFS1234K1ZW');
  await page.selectOption('[name=s_state]', '27');
  await page.fill('[name=s_upi]', 'sharmatraders@upi');
  const row1 = page.locator('#items .item').nth(0);
  await row1.locator('[data-k=name]').fill('Basmati Rice 5kg');
  await row1.locator('[data-k=rate]').fill('350');
  await row1.locator('[data-k=gst]').selectOption('5');
  await page.click('#add');
  const row2 = page.locator('#items .item').nth(1);
  await row2.locator('[data-k=name]').fill('Surf Excel 1kg');
  await row2.locator('[data-k=qty]').fill('2');
  await row2.locator('[data-k=rate]').fill('135');
  await row2.locator('[data-k=disc]').fill('5');
  // Same two lines as the app's own test: 350 + 2 x 135 less 5% = 606.50, rounds to 607.
  expect((await page.textContent('#grand')) === '₹607', `${tag}: total ₹607 like the app`);
  expect((await page.textContent('#rows')).includes('CGST'), `${tag}: same state gives CGST and SGST`);
  await page.selectOption('[name=b_state]', '29');
  expect((await page.textContent('#rows')).includes('IGST') && (await page.textContent('#grand')) === '₹607', `${tag}: other state gives IGST, same total`);
  expect(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `${tag}: no sideways scroll`);
  await page.screenshot({ path: `${OUT}/${tag}-20-bill-maker.png`, fullPage: true });
  await page.evaluate(() => { window.open = (u) => { window.__wa = u; return null; }; });
  await page.check('[name=paid][value=no]');
  await page.click('#wa');
  const text = decodeURIComponent((await page.evaluate(() => window.__wa)).split('text=')[1]);
  expect(text.includes('Tax Invoice INV/') && text.includes('*Total: ₹607.00*') && text.includes('/pay/?pa=sharmatraders%40upi') && text.includes('utm_campaign=madewith'), `${tag}: WhatsApp text has total, pay link and the MyDukanBook line`);
  await page.evaluate(() => { HTMLIFrameElement.prototype.__p = 1; });
  await page.click('#print');
  await page.waitForTimeout(500);
  const printed = await page.evaluate(() => { const f = document.querySelector('iframe'); const d = f && f.contentDocument; return d ? { title: d.querySelector('.title')?.textContent, qr: !!d.querySelector('.upi svg'), made: !!d.querySelector('.made a[href*="utm_campaign=madewith"]'), igst: d.body.innerHTML.includes('IGST') } : null; });
  expect(printed && printed.title === 'Tax Invoice' && printed.qr && printed.made && printed.igst, `${tag}: printed tax invoice with IGST, UPI QR and the MyDukanBook line`);
  await page.check('[name=kind][value=non_gst]');
  expect(!(await page.textContent('#rows')).includes('GST') && (await page.locator('[name=b_gstin]').isHidden()), `${tag}: plain bill hides GST`);
  await page.reload();
  expect((await page.inputValue('[name=s_name]')) === 'Sharma Traders', `${tag}: shop details remembered in this browser`);
  expect(sent.length === 0, `${tag}: nothing sent to any server (${sent.join(', ')})`);
  await ctx.close();
}

// GST calculator and HSN finder
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await ctx.newPage();
  const sent = [];
  page.on('request', (r) => { if (!r.url().startsWith(BASE)) sent.push(r.url()); });
  page.on('pageerror', (e) => problems.push(`[calc] pageerror ${e.message}`));
  await page.goto(BASE + '/gst-calculator/');
  expect((await page.textContent('#grand')) === '₹1,180.00' && (await page.textContent('#rows')).includes('CGST 9%₹90.00'), 'calculator: ₹1,000 + 18% = ₹1,180 with ₹90 CGST and SGST');
  await page.check('[name=mode][value=remove]');
  await page.fill('[name=amount]', '1180');
  expect((await page.textContent('#rows')).includes('Price before GST₹1,000.00') && (await page.textContent('#grand')) === '₹1,180.00', 'calculator: removing 18% from ₹1,180 leaves ₹1,000');
  await page.check('[name=where][value=other]');
  await page.getByRole('radio', { name: '5%', exact: true }).click();
  await page.fill('[name=amount]', '350');
  expect((await page.textContent('#rows')).includes('IGST 5%₹16.67') && (await page.textContent('#grand')) === '₹350.00', 'calculator: ₹350 incl. 5% IGST is ₹16.67 tax, like the app');
  expect(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'calculator: no sideways scroll on phone');
  await page.screenshot({ path: `${OUT}/phone-21-gst-calculator.png`, fullPage: true });
  await page.goto(BASE + '/hsn-code-finder/');
  await page.fill('#q', 'sariya');
  await page.locator('#res li').first().waitFor();
  expect((await page.locator('#res li').first().innerText()).includes('7214'), 'HSN finder: sariya finds 7214');
  await page.fill('#q', 'pvc pipe');
  await page.waitForTimeout(400);
  expect((await page.locator('#res').innerText()).includes('3917'), 'HSN finder: pvc pipe finds 3917');
  await page.fill('#q', '8536');
  await page.waitForTimeout(400);
  expect((await page.locator('#res li').first().innerText()).includes('HSN 8536'), 'HSN finder: a code finds itself');
  expect(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'HSN finder: no sideways scroll on phone');
  await page.screenshot({ path: `${OUT}/phone-22-hsn-finder.png`, fullPage: true });
  await page.locator('#res li a').first().click();
  await page.locator('#items .item').first().waitFor();
  expect((await page.locator('#items [data-k=hsn]').first().inputValue()) === '8536', 'HSN finder: Use in a bill fills the HSN in the bill maker');
  expect(sent.length === 0, `calculator and HSN finder send nothing (${sent.join(', ')})`);
  await ctx.close();
}

// Ideas board (/ideas): offline it shows the roadmap seed and the form works; nothing is sent.
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await ctx.newPage();
  const sent = [];
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) sent.push(r.url()); });
  page.on('pageerror', (e) => problems.push(`[ideas] pageerror ${e.message}`));
  await page.goto(BASE + '/ideas/');
  await page.locator('#list .idea').first().waitFor();
  expect((await page.locator('#list .idea').count()) === 5, 'ideas: shows the 5 roadmap seed items');
  expect((await page.locator('#list').innerText()).includes('Supplier khata'), 'ideas: roadmap includes supplier khata');
  await page.fill('#title', 'Let me import my item list from Excel');
  await page.click('#send');
  await page.waitForFunction(() => /posted/i.test(document.getElementById('msg').textContent));
  expect(true, 'ideas: posting an idea shows a thank-you');
  expect(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'ideas: no sideways scroll on phone');
  await page.screenshot({ path: `${OUT}/phone-23-ideas.png`, fullPage: true });
  expect(sent.length === 0, `ideas board sends nothing offline (${sent.join(', ')})`);
  await ctx.close();
}
// Paid services (/services): Hindi-first, two order cards, offline the form shows a thank-you and sends nothing.
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await ctx.newPage();
  const sent = [];
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) sent.push(r.url()); });
  page.on('pageerror', (e) => problems.push(`[services] pageerror ${e.message}`));
  await page.goto(BASE + '/services/');
  await page.locator('.svc-form').first().waitFor();
  expect((await page.locator('.card').count()) === 2, 'services: shows both service cards');
  const bodyText = await page.locator('main').innerText();
  expect(bodyText.includes('₹499') && bodyText.includes('₹299'), 'services: shows ₹499 and ₹299 prices');
  expect((await page.evaluate(() => document.documentElement.lang)) === 'hi', 'services: defaults to Hindi');
  expect((await page.locator('h1').innerText()).trim().length > 0, 'services: Hindi heading renders');
  const form = page.locator('.svc-form').first();
  await form.locator('[name=name]').fill('Ramesh Kumar');
  await form.locator('[name=email]').fill('ramesh@example.com');
  await form.locator('button[type=submit]').click();
  await page.waitForFunction(() => { const m = document.querySelector('.svc-form .msg'); return m && m.classList.contains('ok') && m.textContent.trim().length > 0; });
  expect(true, 'services: submitting an order shows a thank-you');
  expect(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'services: no sideways scroll on phone');
  await page.screenshot({ path: `${OUT}/phone-24-services.png`, fullPage: true });
  expect(sent.length === 0, `services page sends nothing offline (${sent.join(', ')})`);
  await ctx.close();
}
// Udhaar khata (/udhaar-khata): Hindi-first ledger, balance maths, printable statement, sends nothing.
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await ctx.newPage();
  const sent = [];
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) sent.push(r.url()); });
  page.on('pageerror', (e) => problems.push(`[udhaar] pageerror ${e.message}`));
  await page.goto(BASE + '/udhaar-khata/');
  await page.locator('#rows .rowline').first().waitFor();
  expect((await page.evaluate(() => document.documentElement.lang)) === 'hi', 'udhaar: defaults to Hindi');
  expect((await page.locator('h1').innerText()).trim().length > 0, 'udhaar: Hindi heading renders');
  await page.fill('#party', 'Ramesh Kumar');
  await page.locator('#rows .rowline').nth(0).locator('[data-k=amt]').fill('1000');
  await page.click('#add');
  const r1 = page.locator('#rows .rowline').nth(1);
  await r1.locator('.got').check();
  await r1.locator('[data-k=amt]').fill('300');
  expect((await page.textContent('#balamt')).includes('700'), 'udhaar: 1000 gave − 300 got leaves ₹700');
  expect((await page.textContent('#ballbl')).trim().length > 0, 'udhaar: balance label shows who gets the money');
  await page.click('#print'); // opens a hidden print iframe; must not throw
  await page.waitForTimeout(400);
  expect(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'udhaar: no sideways scroll on phone');
  await page.screenshot({ path: `${OUT}/phone-25-udhaar.png`, fullPage: true });
  expect(sent.length === 0, `udhaar page sends nothing offline (${sent.join(', ')})`);
  await ctx.close();
}
// GST invoice format (/gst-invoice-format): Hindi-first, reuses the bill engine, A4 + thermal, sends nothing.
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await ctx.newPage();
  const sent = [];
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) sent.push(r.url()); });
  page.on('pageerror', (e) => problems.push(`[invoice-format] pageerror ${e.message}`));
  await page.goto(BASE + '/gst-invoice-format/');
  await page.locator('#items .item').first().waitFor();
  expect((await page.evaluate(() => document.documentElement.lang)) === 'hi', 'invoice-format: defaults to Hindi');
  expect((await page.locator('#a4').isVisible()) && (await page.locator('#thermal').isVisible()), 'invoice-format: has A4 and thermal buttons');
  await page.fill('[name=s_name]', 'Sharma Traders');
  await page.fill('[name=s_gstin]', '27AAPFS1234K1ZW');
  await page.selectOption('[name=s_state]', '27');
  const irow = page.locator('#items .item').nth(0);
  await irow.locator('[data-k=name]').fill('Basmati Rice 5kg');
  await irow.locator('[data-k=rate]').fill('350');
  await irow.locator('[data-k=gst]').selectOption('5');
  // Inclusive price: line total equals the shelf price, like the app.
  expect((await page.textContent('#grand')) === '₹350', 'invoice-format: inclusive 350 at 5% totals ₹350');
  await page.click('#a4'); await page.waitForTimeout(300);
  await page.click('#thermal'); await page.waitForTimeout(300);
  expect((await page.textContent('#problem')).trim() === '', 'invoice-format: a valid invoice shows no problem');
  expect(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'invoice-format: no sideways scroll on phone');
  await page.screenshot({ path: `${OUT}/phone-26-invoice-format.png`, fullPage: true });
  expect(sent.length === 0, `invoice-format page sends nothing offline (${sent.join(', ')})`);
  await ctx.close();
}
// Stock register (/stock-register): Hindi-first, closing stock maths, blank + filled print, CSV, sends nothing.
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const sent = [];
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) sent.push(r.url()); });
  page.on('pageerror', (e) => problems.push(`[stock] pageerror ${e.message}`));
  page.on('dialog', (d) => d.accept());
  await page.goto(BASE + '/stock-register/');
  await page.locator('#rows .item').first().waitFor();
  expect((await page.evaluate(() => document.documentElement.lang)) === 'hi', 'stock: defaults to Hindi');
  const printed = () => page.evaluate(() => { const d = [...document.querySelectorAll('iframe')].pop().contentDocument; return { pages: d.querySelectorAll('section').length, rows: d.querySelectorAll('tbody tr').length, text: d.body.textContent }; });
  await page.click('#blank');
  const blank = await printed();
  expect(blank.pages === 2 && blank.rows === 40 && blank.text.includes('स्टॉक रजिस्टर'), 'stock: blank register prints 2 ruled pages');
  await page.fill('#shop', 'Sharma Hardware');
  const row = page.locator('#rows .item').nth(0);
  await row.locator('[data-k=name]').fill('=Cement, 50kg');
  await row.locator('[data-k=open]').fill('40');
  await row.locator('[data-k=in]').fill('10');
  await row.locator('[data-k=out]').fill('45');
  await row.locator('[data-k=min]').fill('10');
  expect((await row.locator('[data-k=left]').textContent()).includes('5') && (await row.locator('[data-k=left]').getAttribute('class')).includes('low'), 'stock: 40 + 10 − 45 leaves 5 and flags low stock');
  await page.click('#print');
  expect((await printed()).text.includes('Cement, 50kg'), 'stock: filled register prints the item');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#csv')]);
  const csv = (await import('node:fs')).readFileSync(await dl.path(), 'utf8');
  expect(csv.includes('"\'=Cement, 50kg",pcs,40,10,45,5,10'), 'stock: CSV has the row, quoted and formula-safe');
  await page.reload();
  expect((await page.inputValue('#rows [data-k=open]')) === '40', 'stock: entries remembered in this browser');
  await page.click('#next');
  expect((await page.inputValue('#rows [data-k=open]')) === '5' && (await page.inputValue('#rows [data-k=out]')) === '', 'stock: next month carries closing to opening');
  expect(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'stock: no sideways scroll on phone');
  await page.screenshot({ path: `${OUT}/phone-28-stock-register.png`, fullPage: true });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.screenshot({ path: `${OUT}/laptop-28-stock-register.png`, fullPage: true });
  const sheet = await ctx.newPage();
  await page.click('#print');
  await sheet.setViewportSize({ width: 1060, height: 720 });
  await sheet.setContent(await page.evaluate(() => [...document.querySelectorAll('iframe')].pop().contentDocument.documentElement.outerHTML));
  await sheet.screenshot({ path: `${OUT}/laptop-29-stock-register-print.png`, fullPage: true });
  expect(sent.length === 0, `stock page sends nothing offline (${sent.join(', ')})`);
  await ctx.close();
}

// Udhaar call demo (/udhaar-call-demo): Hindi-first, plays the scripted reminder call, sends nothing.
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await ctx.newPage();
  const sent = [];
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) sent.push(r.url()); });
  page.on('pageerror', (e) => problems.push(`[call-demo] pageerror ${e.message}`));
  await page.goto(BASE + '/udhaar-call-demo/');
  await page.locator('#play').waitFor();
  expect((await page.evaluate(() => document.documentElement.lang)) === 'hi', 'call-demo: defaults to Hindi');
  expect((await page.locator('h1').innerText()).trim().length > 0, 'call-demo: Hindi heading renders');
  expect((await page.locator('#play').isVisible()), 'call-demo: has a play button');
  await page.click('#play'); // starts the scripted call; reveals the first bubble synchronously
  await page.waitForTimeout(1200);
  expect((await page.locator('#log .row.agent .bub').count()) >= 1, 'call-demo: playing reveals the first agent line');
  // Live test call: the reply classifier understands typed replies in the browser.
  expect((await page.evaluate(() => !!(window.MDBAgent && window.MDBAgent.classifyReply))), 'call-demo: agent engine loaded');
  const sayReply = async (t) => { await page.fill('#reply', t); await page.click('#send'); await page.waitForTimeout(120); return page.locator('#livelog .outcome').last().getAttribute('data-intent'); };
  expect((await sayReply('kal de dunga')) === 'promise_date', 'call-demo: "kal de dunga" classified as a promised date');
  expect((await sayReply('maine to de diya')) === 'dispute', 'call-demo: "maine de diya" classified as a dispute');
  expect((await sayReply('band karo')) === 'stop', 'call-demo: "band karo" classified as opt-out');
  expect((await page.locator('#livelog .row.agent').count()) >= 3, 'call-demo: agent replied to each live reply');
  expect(!(await page.evaluate(() => { const c = document.getElementById('livecard'); return c.scrollLeft > 0 || document.getElementById('livelog').getBoundingClientRect().left < 0; })), 'call-demo: live card does not overflow sideways');
  expect(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'call-demo: no sideways scroll on phone');
  await page.screenshot({ path: `${OUT}/phone-27-call-demo.png`, fullPage: true });
  expect(sent.length === 0, `call-demo page sends nothing offline (${sent.join(', ')})`);
  await ctx.close();
}
await browser.close();
console.log(problems.length ? `\n${problems.length} problem(s)` : '\nAll bill maker checks passed');
process.exit(problems.length ? 1 : 0);
