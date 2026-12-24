import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { Invoice, InvoiceLine } from './api';
import { invoiceHtml, PaperSize } from './invoiceHtml';

/** Prints through the system dialog. On web it uses a hidden frame, so no popup blocker gets in the way. */
export async function printBill(inv: Invoice, lines: InvoiceLine[], size: PaperSize) {
  const html = invoiceHtml(inv, lines, size);
  if (Platform.OS !== 'web') { await Print.printAsync({ html }); return; }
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

/** Makes a PDF and opens the share sheet (WhatsApp, email…). Phones only; web prints to PDF instead. */
export async function shareBillPdf(inv: Invoice, lines: InvoiceLine[]) {
  if (Platform.OS === 'web') return printBill(inv, lines, 'a4');
  const { uri } = await Print.printToFileAsync({ html: invoiceHtml(inv, lines, 'a4') });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: inv.number, UTI: 'com.adobe.pdf' });
}
