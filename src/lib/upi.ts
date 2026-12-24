/**
 * UPI pay links. WhatsApp does not make upi:// links tappable, so messages carry
 * a link to our own /pay page, which opens the customer's UPI app with the
 * amount filled in (and shows a QR code when opened on a computer).
 */
import qrcode from 'qrcode-generator';

export const SITE = 'https://mydukanbook.pages.dev';

export interface UpiPay { pa: string; pn: string; am?: number | null; tn?: string | null }

export const isUpiId = (v: string | null | undefined): v is string => !!v && /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9]{2,64}$/.test(v.trim());

function params({ pa, pn, am, tn }: UpiPay) {
  const q = new URLSearchParams();
  q.set('pa', pa.trim());
  q.set('pn', pn.trim().slice(0, 60));
  if (am && am > 0) q.set('am', am.toFixed(2));
  q.set('cu', 'INR');
  if (tn) q.set('tn', tn.trim().slice(0, 60));
  return q.toString().replace(/\+/g, '%20');
}

/** The standard UPI intent (NPCI linking spec): opens any UPI app. */
export const upiUri = (p: UpiPay) => `upi://pay?${params(p)}`;

/** An https link that works inside WhatsApp and SMS. */
export const payPageUrl = (p: UpiPay) => `${SITE}/pay/?${params(p)}`;

/** A QR code of the UPI intent as an inline SVG, for printed bills. */
export function upiQrSvg(p: UpiPay, px = 120): string {
  const qr = qrcode(0, 'M');
  qr.addData(upiUri(p));
  qr.make();
  const cell = Math.max(2, Math.floor(px / (qr.getModuleCount() + 4)));
  return qr.createSvgTag({ cellSize: cell, margin: cell * 2, scalable: false });
}
