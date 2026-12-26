import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import type { Invoice, InvoiceLine } from './api';
import { invoiceHtml, PaperSize } from './invoiceHtml';

/** Builds a real PDF from the bill HTML, in the browser, with no server. */
export async function pdfBlobWeb(inv: Invoice, lines: InvoiceLine[], size: PaperSize): Promise<Blob> {
  const narrow = size === '80mm';
  const html = invoiceHtml(inv, lines, size, true); // raster QR renders reliably in html2canvas
  const widthPx = narrow ? 302 : 760; // ~72mm / ~190mm at 96dpi

  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = `position:fixed;left:-10000px;top:0;border:0;background:#fff;width:${widthPx}px;height:10px;`;
  document.body.appendChild(frame);
  try {
    const doc = frame.contentDocument!;
    doc.open(); doc.write(html); doc.close();
    await new Promise((r) => setTimeout(r, 300));
    await Promise.all(Array.from(doc.images ?? []).map((im) => im.complete ? null : new Promise((res) => { im.onload = im.onerror = () => res(null); })));
    const target = (doc.querySelector('.page') as HTMLElement) ?? doc.body;
    const canvas = await html2canvas(target, { scale: 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: widthPx });

    const pageW = narrow ? 226 : 595; // pt: 80mm or A4 width
    const margin = narrow ? 6 : 24;
    const imgW = pageW - margin * 2;
    const imgH = (imgW * canvas.height) / canvas.width;

    if (narrow) {
      const pdf = new jsPDF({ unit: 'pt', format: [pageW, imgH + margin * 2], compress: true });
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, imgW, imgH);
      return pdf.output('blob');
    }

    const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
    const pageContentH = pdf.internal.pageSize.getHeight() - margin * 2;
    if (imgH <= pageContentH) {
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, imgW, imgH);
    } else {
      const sliceSrcH = Math.floor((canvas.width * pageContentH) / imgW); // source px per page
      let sy = 0; let first = true;
      while (sy < canvas.height) {
        const h = Math.min(sliceSrcH, canvas.height - sy);
        const slice = document.createElement('canvas');
        slice.width = canvas.width; slice.height = h;
        slice.getContext('2d')!.drawImage(canvas, 0, sy, canvas.width, h, 0, 0, canvas.width, h);
        if (!first) pdf.addPage();
        pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, imgW, (h * imgW) / canvas.width);
        sy += h; first = false;
      }
    }
    return pdf.output('blob');
  } finally {
    frame.remove();
  }
}
