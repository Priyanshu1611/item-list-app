// Native fallback. The web/PWA build resolves webPdf.web.ts instead; PDF
// generation (jsPDF + html2canvas) is browser-only. On native we make PDFs with
// expo-print, so this is never called.
import type { Invoice, InvoiceLine } from './api';
import type { PaperSize } from './invoiceHtml';

export async function pdfBlobWeb(_inv: Invoice, _lines: InvoiceLine[], _size: PaperSize): Promise<Blob> {
  throw new Error('PDF generation is web-only');
}
