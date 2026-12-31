/**
 * The small "Made free with MyDukanBook" line on bills, estimates, reminders and
 * shared prices. Each carries utm_campaign=madewith so visits it brings show up
 * in site_events. Shops can't turn it off for now, so it stays one short line.
 */
import { SITE } from './upi';

export type MadeWithSource = 'bill' | 'estimate' | 'challan' | 'reminder' | 'ratelist';

export const madeWithUrl = (source: MadeWithSource, medium: 'whatsapp' | 'print' = 'whatsapp') =>
  `${SITE}/?utm_source=${source}&utm_medium=${medium}&utm_campaign=madewith`;

/** For WhatsApp text: one italic line, after a blank line. */
export const madeWithText = (source: MadeWithSource) => `\n\n_Made free with MyDukanBook: ${madeWithUrl(source)}_`;

/** For printed bills and PDFs: a quiet line with a working link in the PDF. */
export const madeWithHtml = (source: MadeWithSource) =>
  `<div class="made">Made free with <a href="${madeWithUrl(source, 'print')}">MyDukanBook</a> · mydukanbook.pages.dev</div>`;
