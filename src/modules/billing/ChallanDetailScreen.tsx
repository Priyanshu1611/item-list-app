import React, { useState } from 'react';
import { View } from 'react-native';
import { Screen, Divider, Txt, Button, Loading, ErrorBox, useToast, useLayout, color as C, space, radius } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { rupees, shortDate, qty } from '../../lib/format';
import { sendWhatsApp } from '../../lib/share';
import { getChallan, challanAsDoc } from './challans';
import { invoiceText } from './invoiceHtml';
import { printBill, shareBillPdf } from './print';

/** A delivery challan: send or print it like a bill, then turn it into a bill in one tap. */
export function ChallanDetailScreen({ challanId, onBack, onMakeBill, onOpenBill }: {
  challanId: string; onBack: () => void; onMakeBill: (challanId: string) => void; onOpenBill: (billId: string) => void;
}) {
  const t = useT();
  const toast = useToast();
  const { wide } = useLayout();
  const { data: c, loading, error, reload } = useQuery(`challans:detail:${challanId}`, () => getChallan(challanId));
  const [busy, setBusy] = useState<string | null>(null);

  if (loading && !c) return <Screen title={t('challan_title')} onBack={onBack} backLabel={t('back')}><Loading label={t('loading')} /></Screen>;
  if (error || !c) return <Screen title={t('challan_title')} onBack={onBack} backLabel={t('back')}><ErrorBox message={error ? friendlyError(error) : t('challan_none')} onRetry={reload} retryLabel={t('retry')} /></Screen>;

  const doc = challanAsDoc(c);
  const gst = c.kind === 'gst';
  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try { await fn(); } catch (err) { toast.error(friendlyError(err)); } finally { setBusy(null); }
  };
  const sumRow = (label: string, value: string) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }} key={label}>
      <Txt v="small" c={C.muted}>{label}</Txt>
      <Txt v="small" num>{value}</Txt>
    </View>
  );

  const actions = (
    <View style={{ gap: space.sm }}>
      {c.status === 'open'
        ? <Button title={t('challan_make_bill')} icon="receipt-text-outline" variant="brand" full onPress={() => onMakeBill(c.id)} testID="challan-make-bill" />
        : c.invoice_id ? <Button title={t('challan_view_bill', { no: c.invoice_number ?? '' })} icon="receipt-text" variant="secondary" full onPress={() => onOpenBill(c.invoice_id!)} testID="challan-open-bill" /> : null}
      <Button title={t('share_whatsapp')} icon="whatsapp" full loading={busy === 'share'} onPress={() => run('share', () => shareBillPdf(doc, c.lines, 'a4'))} testID="challan-whatsapp" />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button title={t('print_a4')} icon="printer-outline" variant="secondary" style={{ flex: 1 }} loading={busy === 'a4'} onPress={() => run('a4', () => printBill(doc, c.lines, 'a4'))} testID="challan-print" />
        <Button title={t('print_receipt')} icon="printer-outline" variant="secondary" style={{ flex: 1 }} loading={busy === '80'} onPress={() => run('80', () => printBill(doc, c.lines, '80mm'))} />
      </View>
      <Button title={t('send_text')} icon="message-text-outline" variant="ghost" full onPress={() => sendWhatsApp(invoiceText(doc, c.lines), c.buyer_phone)} testID="challan-send-text" />
    </View>
  );

  const paper = (
    <View style={{ backgroundColor: C.surface, borderRadius: radius.lg, padding: space.lg, gap: space.lg }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v="tiny" c={C.muted}>{t('challan_title').toUpperCase()}</Txt>
          <Txt v="heading" testID="challan-number">{c.number}</Txt>
          <Txt v="small" c={C.muted}>{shortDate(c.challan_date)}</Txt>
        </View>
        <View style={{ alignSelf: 'flex-start', backgroundColor: c.status === 'billed' ? C.milaWash : C.brandWash, paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.pill }}>
          <Txt v="smallStrong" c={c.status === 'billed' ? C.mila : C.brandDeep} testID="challan-status">{c.status === 'billed' ? t('challan_billed', { no: c.invoice_number ?? '' }) : t('challan_open')}</Txt>
        </View>
      </View>
      <View style={{ gap: 2 }}>
        <Txt v="tiny" c={C.muted}>{t('customer')}</Txt>
        <Txt v="bodyStrong">{c.buyer_name || t('walk_in')}</Txt>
        {[c.buyer_phone, c.buyer_gstin ? `GSTIN ${c.buyer_gstin}` : null, c.buyer_address].filter(Boolean).map((s) => <Txt key={s!} v="small" c={C.muted}>{s}</Txt>)}
      </View>
      <Divider />
      <View style={{ gap: space.md }}>
        {c.lines.map((l) => (
          <View key={l.line_no} style={{ flexDirection: 'row', gap: space.md }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt>{l.name}</Txt>
              <Txt v="tiny" c={C.muted}>{[`${qty(l.qty)} ${l.unit} × ${rupees(l.rate, { paise: 'auto' })}`, l.discount_percent ? `−${l.discount_percent}%` : null, gst ? `GST ${l.gst_rate}%` : null].filter(Boolean).join('  ·  ')}</Txt>
            </View>
            <Txt v="bodyStrong" num>{rupees(l.line_total, { paise: 'always' })}</Txt>
          </View>
        ))}
      </View>
      <Divider />
      <View style={{ gap: 2 }}>
        {c.discount_total > 0 ? sumRow(t('discount_total'), '−' + rupees(c.discount_total, { paise: 'always' })) : null}
        {gst ? sumRow(t('taxable'), rupees(c.taxable_total, { paise: 'always' })) : null}
        {gst && !c.is_inter_state ? sumRow(t('cgst'), rupees(c.cgst_total, { paise: 'always' })) : null}
        {gst && !c.is_inter_state ? sumRow(t('sgst'), rupees(c.sgst_total, { paise: 'always' })) : null}
        {gst && c.is_inter_state ? sumRow(t('igst'), rupees(c.igst_total, { paise: 'always' })) : null}
        {c.round_off ? sumRow(t('round_off'), rupees(c.round_off, { paise: 'always' })) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Txt v="heading">{t('total')}</Txt>
        <Txt v="title" num testID="challan-total">{rupees(c.grand_total)}</Txt>
      </View>
      {c.notes ? <Txt v="small" c={C.muted}>{c.notes}</Txt> : null}
      <Txt v="small" c={C.muted}>{t('challan_note')}</Txt>
    </View>
  );

  return (
    <Screen title={c.number} subtitle={c.buyer_name || t('walk_in')} onBack={onBack} backLabel={t('back')}>
      {wide ? (
        <View style={{ flexDirection: 'row', gap: space.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.4 }}>{paper}</View>
          <View style={{ flex: 1, minWidth: 300 }}>{actions}</View>
        </View>
      ) : <View style={{ gap: space.lg }}>{paper}{actions}</View>}
    </Screen>
  );
}
