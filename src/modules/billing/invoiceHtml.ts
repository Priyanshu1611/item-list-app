/**
 * Printable bill as HTML (A4 or an 80 mm thermal receipt). Pure: same output on
 * web (printed from a hidden frame) and phones (expo-print, or a shared PDF).
 * GST bills carry the Rule 46 particulars: seller and buyer GSTIN, serial
 * number, date, HSN, taxable value, rate and amount of each tax, place of
 * supply, reverse charge, and a signature line.
 */
import { amountInWords } from './amountInWords';
import { plainAmount, qty as fmtQty, shortDate } from '../../lib/format';
import { stateName } from '../../lib/states';
import type { Invoice, InvoiceLine } from './api';
import { isUpiId, payPageUrl, upiQrSvg, upiQrImg } from '../../lib/upi';
import { madeWithHtml, madeWithText } from '../../lib/madeWith';

const upiFor = (inv: Invoice, amount: number) => ({ pa: inv.seller.upi_id ?? '', pn: inv.seller.trade_name || inv.seller.name, am: amount, tn: inv.number });

export type PaperSize = 'a4' | '80mm';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const money = (n: number) => plainAmount(n);
const MODE: Record<string, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', bank: 'Bank transfer' };

function taxRows(lines: InvoiceLine[]) {
  const m = new Map<number, { taxable: number; cgst: number; sgst: number; igst: number }>();
  for (const l of lines) {
    const a = m.get(l.gst_rate) ?? { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    a.taxable = Math.round((a.taxable + l.taxable_value) * 100) / 100;
    a.cgst = Math.round((a.cgst + l.cgst) * 100) / 100;
    a.sgst = Math.round((a.sgst + l.sgst) * 100) / 100;
    a.igst = Math.round((a.igst + l.igst) * 100) / 100;
    m.set(l.gst_rate, a);
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]);
}

export function invoiceTitle(inv: Pick<Invoice, 'kind' | 'doc'>) {
  if (inv.doc === 'estimate') return 'Estimate';
  if (inv.doc === 'challan') return 'Delivery Challan';
  return inv.kind === 'gst' ? 'Tax Invoice' : 'Bill';
}

export function invoiceHtml(inv: Invoice, lines: InvoiceLine[], size: PaperSize = 'a4', rasterQr = false): string {
  const s = inv.seller;
  const gst = inv.kind === 'gst';
  const est = inv.doc === 'estimate';
  const challan = inv.doc === 'challan';
  const nonBill = est || challan; // neither an estimate nor a challan is a tax invoice or a sale
  const due = nonBill ? 0 : Math.round((inv.grand_total - inv.paid_amount) * 100) / 100;
  const cancelled = inv.status === 'cancelled';
  const narrow = size === '80mm';
  const buyerLines = [
    inv.buyer_name ?? 'Cash customer',
    inv.buyer_address,
    inv.buyer_phone ? `Ph: ${inv.buyer_phone}` : null,
    inv.buyer_gstin ? `GSTIN: ${inv.buyer_gstin}` : null,
    gst && inv.buyer_state_code ? `State: ${stateName(inv.buyer_state_code)} (${inv.buyer_state_code})` : null,
  ].filter(Boolean);

  const css = `
    *{box-sizing:border-box} body{margin:0;font-family:"Mukta","Noto Sans Devanagari","Segoe UI",Arial,sans-serif;color:#16202B;font-size:${narrow ? 11 : 12}px;line-height:1.35}
    .page{width:${narrow ? '72mm' : '190mm'};margin:0 auto;padding:${narrow ? '2mm 0' : '8mm 0'}}
    h1{font-size:${narrow ? 15 : 20}px;margin:0} .muted{color:#5D6773} .r{text-align:right} .c{text-align:center}
    .title{font-size:${narrow ? 12 : 14}px;font-weight:700;letter-spacing:.02em;text-transform:none;border:1px solid #16202B;display:inline-block;padding:1px 8px;margin:6px 0}
    table{width:100%;border-collapse:collapse} th,td{padding:${narrow ? '2px 1px' : '5px 6px'};vertical-align:top}
    .items th{border-bottom:1px solid #16202B;text-align:left;font-weight:700;font-size:${narrow ? 10 : 11}px}
    .items td{border-bottom:1px solid #DADDD7} .num,.items th.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
    .tot td{padding:2px 6px} .grand td{font-size:${narrow ? 14 : 16}px;font-weight:700;border-top:2px solid #16202B;padding-top:6px}
    .box{display:flex;gap:16px;${narrow ? 'flex-direction:column;gap:4px' : ''}} .box>div{flex:1}
    .stamp{color:#B3261E;border:2px solid #B3261E;font-weight:700;font-size:18px;padding:4px 12px;display:inline-block;transform:rotate(-4deg)}
    .upi{display:flex;align-items:center;gap:10px;margin-top:8px;${narrow ? 'justify-content:center;' : ''}} .upi svg{display:block}
    .made{margin-top:10px;text-align:center;color:#87938D;font-size:${narrow ? 9 : 10}px} .made a{color:inherit}
    .sign{margin-top:28px;text-align:right} hr{border:0;border-top:1px dashed #8A929B;margin:6px 0}
    @page{size:${narrow ? '80mm auto' : 'A4'};margin:${narrow ? '3mm' : '10mm'}} @media print{.page{padding:0}}
  `;

  const itemRows = lines.map((l) => narrow
    ? `<tr><td colspan="3">${esc(l.name)}${l.hsn ? ` <span class="muted">HSN ${esc(l.hsn)}</span>` : ''}</td></tr>
       <tr><td class="muted">${fmtQty(l.qty)} ${esc(l.unit)} × ${money(l.rate)}${l.discount_percent ? ` −${l.discount_percent}%` : ''}${gst && l.gst_rate ? ` · ${l.gst_rate}%` : ''}</td><td></td><td class="num">${money(l.line_total)}</td></tr>`
    : `<tr><td>${l.line_no}</td><td>${esc(l.name)}</td>${gst ? `<td>${esc(l.hsn ?? '')}</td>` : ''}
       <td class="num">${fmtQty(l.qty)} ${esc(l.unit)}</td><td class="num">${money(l.rate)}</td>
       <td class="num">${l.discount_percent ? l.discount_percent + '%' : ''}</td>
       ${gst ? `<td class="num">${money(l.taxable_value)}</td><td class="num">${l.gst_rate}%</td>` : ''}
       <td class="num">${money(l.line_total)}</td></tr>`).join('');

  const head = narrow ? '' : `<tr><th>#</th><th>Item</th>${gst ? '<th>HSN</th>' : ''}<th class="num">Qty</th><th class="num">Rate</th><th class="num">Disc</th>${gst ? '<th class="num">Taxable</th><th class="num">GST</th>' : ''}<th class="num">Amount</th></tr>`;

  const taxTable = gst && (inv.cgst_total + inv.sgst_total + inv.igst_total) > 0 ? `
    <table class="items" style="margin-top:8px"><tr><th>GST rate</th><th class="num">Taxable</th>${inv.is_inter_state ? '<th class="num">IGST</th>' : '<th class="num">CGST</th><th class="num">SGST</th>'}</tr>
    ${taxRows(lines).filter(([r]) => r > 0).map(([r, v]) => `<tr><td>${r}%</td><td class="num">${money(v.taxable)}</td>${inv.is_inter_state ? `<td class="num">${money(v.igst)}</td>` : `<td class="num">${money(v.cgst)} <span class="muted">(${r / 2}%)</span></td><td class="num">${money(v.sgst)} <span class="muted">(${r / 2}%)</span></td>`}</tr>`).join('')}
    </table>` : '';

  const totals = [
    inv.discount_total > 0 ? ['Discount', '−' + money(inv.discount_total)] : null,
    gst ? ['Taxable value', money(inv.taxable_total)] : null,
    gst && inv.cgst_total ? ['CGST', money(inv.cgst_total)] : null,
    gst && inv.sgst_total ? ['SGST', money(inv.sgst_total)] : null,
    gst && inv.igst_total ? ['IGST', money(inv.igst_total)] : null,
    inv.round_off ? ['Round off', (inv.round_off > 0 ? '+' : '') + money(inv.round_off)] : null,
  ].filter(Boolean) as [string, string][];

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(inv.number)}</title><style>${css}</style></head><body><div class="page">
  <div class="${narrow ? 'c' : ''}">
    <h1>${esc(s.name)}</h1>
    ${s.trade_name && s.trade_name !== s.name ? `<div>${esc(s.trade_name)}</div>` : ''}
    ${s.address ? `<div class="muted">${esc(s.address)}</div>` : ''}
    <div class="muted">${[s.phone ? 'Ph: ' + esc(s.phone) : '', s.gstin ? 'GSTIN: ' + esc(s.gstin) : '', gst && s.state_code ? 'State: ' + esc(stateName(s.state_code)) + ' (' + esc(s.state_code) + ')' : ''].filter(Boolean).join(' &nbsp;·&nbsp; ')}</div>
    <div class="title">${invoiceTitle(inv)}</div> ${cancelled ? '<span class="stamp">CANCELLED</span>' : ''}
  </div>
  <div class="box" style="margin:6px 0 8px">
    <div><b>Bill to</b><br>${buyerLines.map(esc).join('<br>')}</div>
    <div class="${narrow ? '' : 'r'}"><b>${est ? 'Estimate no.' : challan ? 'Challan no.' : gst ? 'Invoice no.' : 'Bill no.'}</b> ${esc(inv.number)}<br><b>Date</b> ${esc(shortDate(inv.invoice_date))}
      ${gst && !nonBill ? `<br><b>Place of supply</b> ${esc(stateName(inv.place_of_supply) || '-')}${inv.place_of_supply ? ' (' + esc(inv.place_of_supply) + ')' : ''}<br><b>Reverse charge</b> No` : ''}</div>
  </div>
  ${narrow ? '<hr>' : ''}
  <table class="items">${head}${itemRows}</table>
  <table class="tot" style="margin-top:6px">${totals.map(([k, v]) => `<tr><td class="r muted">${k}</td><td class="num" style="width:${narrow ? '40%' : '22%'}">${v}</td></tr>`).join('')}
    <tr class="grand"><td class="r">Total</td><td class="num">₹${money(inv.grand_total)}</td></tr>
    ${inv.paid_amount > 0 ? `<tr><td class="r muted">Paid${inv.payment_mode ? ' (' + MODE[inv.payment_mode] + ')' : ''}</td><td class="num">${money(inv.paid_amount)}</td></tr>` : ''}
    ${due > 0 ? `<tr><td class="r"><b>Balance due</b></td><td class="num"><b>₹${money(due)}</b></td></tr>` : ''}
  </table>
  <div style="margin-top:6px"><span class="muted">Amount in words:</span> ${esc(amountInWords(inv.grand_total))}</div>
  ${taxTable}
  ${inv.notes ? `<div style="margin-top:6px"><span class="muted">Note:</span> ${esc(inv.notes)}</div>` : ''}
  ${est ? '<div style="margin-top:8px"><b>This is an estimate, not a tax invoice.</b> Prices may change.</div>' : ''}
  ${challan ? '<div style="margin-top:8px"><b>Delivery challan, not a tax invoice.</b> A separate bill may follow.</div>' : ''}
  ${nonBill ? '' : isUpiId(s.upi_id) && due > 0 ? `<div class="upi"><div>${(rasterQr ? upiQrImg : upiQrSvg)(upiFor(inv, due), narrow ? 110 : 120)}</div><div>Scan to pay <b>₹${money(due)}</b><br>with any UPI app<br><span class="muted">UPI: ${esc(s.upi_id)}</span></div></div>` : s.upi_id ? `<div style="margin-top:6px" class="muted">UPI: ${esc(s.upi_id)}</div>` : ''}
  ${s.footer ? `<div style="margin-top:8px" class="${narrow ? 'c' : ''}">${esc(s.footer)}</div>` : ''}
  ${cancelled && inv.cancel_reason ? `<div style="margin-top:6px;color:#B3261E">Cancelled: ${esc(inv.cancel_reason)}</div>` : ''}
  ${challan && !narrow ? `<div class="sign">Received the goods above in good condition<br><br><br>Receiver's signature</div>` : gst && !narrow && !est ? `<div class="sign">For ${esc(s.name)}<br><br><br>Authorised signatory</div>` : ''}
  ${narrow && !nonBill ? '<hr><div class="c muted">Thank you, visit again</div>' : ''}
  ${madeWithHtml(challan ? 'challan' : est ? 'estimate' : 'bill')}
  </div></body></html>`;
}

/** Plain text for WhatsApp, kept short so it reads well on a phone. */
export function invoiceText(inv: Invoice, lines: InvoiceLine[]): string {
  const est = inv.doc === 'estimate';
  const challan = inv.doc === 'challan';
  const nonBill = est || challan;
  const due = nonBill ? 0 : Math.round((inv.grand_total - inv.paid_amount) * 100) / 100;
  return [
    `*${inv.seller.name}*`,
    `${invoiceTitle(inv)} ${inv.number} · ${shortDate(inv.invoice_date)}`,
    '',
    ...lines.map((l) => `${l.name}  ${fmtQty(l.qty)} ${l.unit} × ${money(l.rate)} = ₹${money(l.line_total)}`),
    '',
    `*Total: ₹${money(inv.grand_total)}*`,
    inv.paid_amount > 0 && due > 0 ? `Paid: ₹${money(inv.paid_amount)}` : null,
    due > 0 ? `*Balance due: ₹${money(due)}*` : null,
    est ? '_This is an estimate, not a tax invoice. Prices may change._' : null,
    challan ? '_Delivery challan, not a tax invoice. A separate bill may follow._' : null,
    isUpiId(inv.seller.upi_id) && due > 0 ? `\nPay ₹${money(due)} by UPI (GPay, PhonePe, Paytm):\n${payPageUrl(upiFor(inv, due))}` : null,
    isUpiId(inv.seller.upi_id) && due > 0 ? `UPI ID: ${inv.seller.upi_id}` : null,
  ].filter((x) => x !== null).join('\n') + madeWithText(challan ? 'challan' : est ? 'estimate' : 'bill');
}
