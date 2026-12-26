import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { Invoice, InvoiceLine } from './api';
import { invoiceHtml, invoiceText, PaperSize } from './invoiceHtml';
import { sendWhatsApp } from '../../lib/share';
import { pdfBlobWeb } from './webPdf';

/** True inside an iOS "Add to Home Screen" app, where the browser print dialog is unavailable. */
export function isIosStandalone(): boolean {
  if (Platform.OS !== 'web') return false;
  const nav: any = typeof navigator !== 'undefined' ? navigator : {};
  const ua = nav.userAgent ?? '';
  const isIos = /iP(ad|hone|od)/.test(ua) || (nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1);
  const standalone = nav.standalone === true || (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches);
  return isIos && !!standalone;
}

/** Opens the print dialog. Native and desktop web print directly; an iOS home-screen app can't, so it shares a PDF instead (the share sheet offers Print and Save to Files). */
export async function printBill(inv: Invoice, lines: InvoiceLine[], size: PaperSize) {
  if (Platform.OS !== 'web') { await Print.printAsync({ html: invoiceHtml(inv, lines, size) }); return; }
  if (isIosStandalone()) { await shareBillPdf(inv, lines, size); return; }
  const html = invoiceHtml(inv, lines, size);
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open(); doc.write(html); doc.close();
  await new Promise((r) => setTimeout(r, 250));
  frame.contentWindow!.focus();
  frame.contentWindow!.print();
  setTimeout(() => frame.remove(), 60_000);
}

/** Makes a PDF of the bill and opens the share sheet (WhatsApp, email, Save to Files…). Works on phones and in the web/PWA app. */
export async function shareBillPdf(inv: Invoice, lines: InvoiceLine[], size: PaperSize = 'a4') {
  if (Platform.OS !== 'web') {
    const { uri } = await Print.printToFileAsync({ html: invoiceHtml(inv, lines, size) });
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: inv.number, UTI: 'com.adobe.pdf' });
    return;
  }
  const blob = await pdfBlobWeb(inv, lines, size);
  const file = new File([blob], `${inv.number.replace(/[/\\]/g, '-')}.pdf`, { type: 'application/pdf' });
  const nav: any = navigator;
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: inv.number }); return; }
    catch (e: any) { if (e?.name === 'AbortError') return; /* fall through to download */ }
  }
  // No file-share support (most desktops): download the PDF and open WhatsApp with the text + pay link.
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  await sendWhatsApp(invoiceText(inv, lines), inv.buyer_phone);
}
