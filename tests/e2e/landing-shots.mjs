// Takes the app screenshots used on the home page, in English and Hindi, from the
// local stand-in seeded with marketing_seed.sql. Run through tests/e2e/landing-shots.sh.
import { createRequire } from 'node:module';
import { createHmac } from 'node:crypto';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = process.argv[2] ?? 'web/landing/img'; mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:8787';
const SECRET = 'local-e2e-secret-local-e2e-secret-0123456789';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (c) => { const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ iss: 'local', exp: 4102444800, ...c }); return `${h}.${p}.${createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`; };
const id = 'a0000000-0000-0000-0000-00000000000a', email = 'owner@a.in';
const session = JSON.stringify({ access_token: jwt({ sub: id, email, role: 'authenticated', aud: 'authenticated' }), refresh_token: 'x', token_type: 'bearer', expires_in: 3600 * 24 * 365 * 50, expires_at: 4102444000, user: { id, email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } });

const browser = await chromium.launch();
const PHONE = { width: 375, height: 740 }, LAPTOP = { width: 1366, height: 768 };
async function open(lang, viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  await ctx.addInitScript(([s, l]) => { localStorage.setItem('sb-localhost-auth-token', s); localStorage.setItem('pl.lang', l); }, [session, lang]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto(BASE + '/app');
  await page.getByTestId(viewport.width >= 900 ? 'rail-new-bill' : 'home-new-bill').waitFor({ timeout: 20000 });
  await page.waitForTimeout(800);
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 82 });
const add = async (page, search, name, qty) => {
  await page.getByTestId('bill-search').fill(search);
  await page.getByTestId(`add-${name}`).click();
  if (qty) await page.getByTestId(`qty-${name}`).fill(String(qty));
};

for (const lang of ['en', 'hi']) {
  { // phone: home, bill review with part payment, the contractor's khata
    const { ctx, page } = await open(lang, PHONE);
    await shot(page, `${lang}-phone-home`);
    await page.getByTestId('home-new-bill').click();
    await add(page, 'pvc', 'PVC Pipe 1 inch, 3 m', 10);
    await add(page, 'elbow', 'CPVC Elbow 3/4 inch', 20);
    await add(page, 'valve', 'Brass Ball Valve 1/2 inch', 4);
    await page.getByTestId('pick-customer').click();
    await page.getByText('Patil Construction').first().click();
    await page.getByTestId('review-bill').click();
    await page.getByTestId('paid-part').click();
    await page.getByTestId('paid-amount').fill('2000');
    await page.waitForTimeout(400);
    await shot(page, `${lang}-phone-review`);
    await page.getByTestId('save-bill').click();
    await page.getByTestId('bill-number').waitFor();
    await page.getByTestId('open-khata').or(page.getByText(lang === 'hi' ? 'खाता खोलें' : 'Open khata')).first().click();
    await page.getByTestId('party-balance').waitFor();
    await page.waitForTimeout(4500); // let the 'bill saved' toast go
    await shot(page, `${lang}-phone-khata`);
    await ctx.close();
  }
  { // laptop: a GST bill being made
    const { ctx, page } = await open(lang, LAPTOP);
    await page.getByTestId('rail-new-bill').click();
    await add(page, 'wire', 'Copper Wire 1.5 sq mm, 90 m', 3);
    await add(page, 'switch', 'Modular Switch 6A', 24);
    await add(page, 'led', 'LED Bulb 9W', 12);
    await add(page, 'putty', 'Wall Putty 20 kg', 2);
    await page.getByTestId('pick-customer').click();
    await page.getByText('Anil Electricals').first().click();
    await page.waitForTimeout(500);
    await shot(page, `${lang}-laptop-bill`);
    await ctx.close();
  }
}
await browser.close();
console.log('screenshots in', OUT);
