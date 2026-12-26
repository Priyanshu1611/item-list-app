# PriceList: how the code is laid out

```
src/
  ui/        design system (Mukta font, dark green ink on paper, logo green #0E7A4F for New bill, mint #8FD6B0 for the bill total and current tab; logo files come from /mnt/project-files/brand-logo)
  lib/       shared helpers: money formatting, GSTIN check, states, i18n (English, Hindi), cache
  app/       session, router, AppShell: the only place billing and khata are wired together
  modules/
    shop/     sign in, shop setup, shop settings, staff join code
    catalog/  items and prices
    parties/  customers and suppliers (used by both billing and khata)
    billing/  GST and non-GST bills, print (A4 and 80 mm), WhatsApp, GST summary
    ledger/   khata: balances, "You gave" / "You got", reminders
    home/     today's numbers; reads billing and ledger through their APIs only
```

## Billing and khata are decoupled

- `billing` never imports `ledger`, and `ledger` never imports `billing`. `npm run check:boundaries` fails the build if they do.
- In the database, `008_billing.sql` and `009_ledger.sql` don't reference each other. The only link is the trigger in
  `010_ledger_billing_link.sql`: a bill with a customer writes "You gave" (bill total) and "You got" (amount paid)
  entries, and cancelling the bill writes reversal entries. Drop that one trigger and both modules still work alone.
- In the app, the shell passes callbacks (`onOpenParty`, `onOpenSource`) so a bill can open the customer's khata
  and a khata entry can open its bill.

## Money and GST

- All bill maths are in whole paise (BigInt), in `src/modules/billing/gst.ts`, mirrored step for step by
  `create_invoice()` in SQL. The server computes and saves the bill; the screen shows the same number.
  `npm run test:db` checks 400 random bills give identical results in both.
- Shelf prices include GST by default: the tax is taken out of the price, so a ₹350 item is ₹350 on the bill.
- Same state: CGST + SGST. Other state (from the customer's GSTIN or chosen state): IGST.
- Numbering: `INV/26-27/0001` for GST bills, `B/26-27/0001` for non-GST, per shop, gapless, restarting each financial year.

## Security (enforced in the database, not the app)

- Staff read items through `items_staff_view`, which has no buying price, and can't read the `items` table.
- Staff can't make themselves owner, can't cancel bills, can't delete khata entries, can't change opening balances.
- Bills can't be edited or deleted, only cancelled with a reason by the owner.

## Tests

- `npm run check`: type check, module boundaries, unit tests.
- `supabase/tests/run_local.sh new` then `psql -f supabase/tests/02_checks.sql`: database rules on a throwaway local Postgres.
- `POSTGREST=/path/to/postgrest npm run test:e2e`: full browser run on phone, tablet and laptop sizes against local data.

## Website layout

- `/` is the public home page (`web/landing/index.html`), plain HTML with no framework, so it loads fast on mobile data. `/privacy` and `/terms` sit beside it.
- `/app` is the Expo web app. `npm run build:web` runs `expo export` and then `scripts/build-web.mjs`, which moves the app shell to `app.html` and copies the home page in. `vercel.json` (Vercel) and `dist/_redirects` (Cloudflare Pages) send `/app/*` to it.
- The home page sends signed-in visitors, and visitors coming back from Google sign-in, straight to `/app`.
- Demo requests and visit counts go to `demo_requests` and `site_events` (migration 012). Anyone can insert, and nobody can read them through the API. To read them, run `select * from private.growth_daily` in the Supabase SQL editor.
- To rebuild the home page screenshots from sample data, run `tests/e2e/landing-shots.sh` and then `tests/e2e/render-receipt.mjs`.
