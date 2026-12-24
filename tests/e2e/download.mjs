// Home page "Download app" button. Run against a built site: node tests/e2e/download.mjs <baseUrl> <outDir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.argv[2] ?? 'http://localhost:8787', OUT = process.argv[3] ?? '/tmp/shots';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const b = await chromium.launch(); let bad = 0;
const expect = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
async function page(vp, ua, lang = 'en') {
  const ctx = await b.newContext({ viewport: vp, userAgent: ua, deviceScaleFactor: 1 });
  await ctx.addInitScript((l) => localStorage.setItem('pl.lang', l), lang);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/'); await p.waitForTimeout(400); return { ctx, p, errs };
}
for (const [name, vp] of [['phone', { width: 360, height: 760 }], ['laptop', { width: 1366, height: 800 }]]) {
  const { ctx, p, errs } = await page(vp, vp.width < 500 ? ANDROID : undefined);
  expect(await p.locator('.dl-top').isVisible() && await p.locator('.dl-hero').isVisible(), `${name}: Download app in the header and the hero`);
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: header fits without sideways scroll`);
  await p.evaluate(() => { window.__mdbInstall = { prompt() { window.__prompted = true; }, userChoice: Promise.resolve({ outcome: 'dismissed' }) }; });
  await p.locator('.dl-hero').click();
  expect(await p.evaluate(() => window.__prompted === true), `${name}: the button opens the install offer straight away`);
  await p.screenshot({ path: `${OUT}/home-${name}-download.png` });
  expect(errs.length === 0, `${name}: no page errors ${errs.join(' ')}`);
  await ctx.close();
}
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
// iPhone Safari: the button downloads the install profile, served with Apple's profile type.
{
  const { ctx, p } = await page({ width: 390, height: 844 }, IPHONE);
  const got = p.waitForResponse((r) => r.url().endsWith('/MyDukanBook.mobileconfig'), { timeout: 5000 }).catch(() => null);
  await p.locator('.dl-hero').click();
  const res = await got;
  expect(res && res.status() === 200, 'iphone safari: Download app fetches the install profile');
  const body = await (await fetch(BASE + '/MyDukanBook.mobileconfig')).text();
  expect(body.includes('com.apple.webClip.managed') && body.includes('https://mydukanbook.pages.dev/app'), 'iphone safari: profile adds a web clip for the app');
  await ctx.close();
}
for (const [name, ua, list, arrow] of [['iphone', IPHONE, 'ios', null], ['iphone-chrome', IPHONE_CHROME, 'iosx', 'up'], ['android', ANDROID, 'and', 'up']]) {
  for (const lang of ['en', 'hi']) {
    const { ctx, p } = await page({ width: 390, height: 844 }, ua, lang);
    await p.locator('.dl-top').click();
    await p.locator('#dl-steps[open]').waitFor({ timeout: 3000 });
    expect(await p.locator(`#dl-steps ol.${list}`).isVisible() && (arrow ? await p.locator(`.dl-arrow.${arrow}`).isVisible() : !(await p.locator('.dl-arrow').isVisible())), `${name} ${lang}: the right steps show`);
    expect(!(await p.locator(`#dl-steps ol.${list} li`).first().innerText()).includes('<b>'), `${name} ${lang}: step text renders bold, not tags`);
    await p.screenshot({ path: `${OUT}/home-${name}-${lang}-steps.png` });
    await p.locator('#dl-steps [data-close]').click();
    expect(!(await p.locator('#dl-steps[open]').count()), `${name} ${lang}: OK closes the steps`);
    await ctx.close();
  }
}
await b.close(); process.exit(bad ? 1 : 0);
