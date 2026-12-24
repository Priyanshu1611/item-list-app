import React, { useState } from 'react';
import { View, Platform } from 'react-native';
import { Screen, Divider, Txt, Button, Loading, ErrorBox, useToast, useLayout, color as C, space, radius } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { rupees, shortDate, qty } from '../../lib/format';
import { sendWhatsApp } from '../../lib/share';
import { getEstimate, estimateAsDoc } from './estimates';
import { invoiceText } from './invoiceHtml';
import { printBill, shareBillPdf } from './print';

/** An estimate: send or print it like a bill, then turn it into a bill in one tap. */
export function EstimateDetailScreen({ estimateId, onBack, onMakeBill, onOpenBill }: {
  estimateId: string; onBack: () => void; onMakeBill: (estimateId: string) => void; onOpenBill: (billId: string) => void;
}) {
  const t = useT();
  const toast = useToast();
  const { wide } = useLayout();
  const { data: e, loading, error, reload } = useQuery(`estimates:detail:${estimateId}`, () => getEstimate(estimateId));
  const [busy, setBusy] = useState<string | null>(null);

  if (loading && !e) return <Screen title={t('est_title')} onBack={onBack} backLabel={t('back')}><Loading label={t('loading')} /></Screen>;
  if (error || !e) return <Screen title={t('est_title')} onBack={onBack} backLabel={t('back')}><ErrorBox message={error ? friendlyError(error) : t('est_none')} onRetry={reload} retryLabel={t('retry')} /></Screen>;

  const doc = estimateAsDoc(e);
  const gst = e.kind === 'gst';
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
      {e.status === 'open'
        ? <Button title={t('est_make_bill')} icon="receipt-text-outline" variant="brand" full onPress={() => onMakeBill(e.id)} testID="est-make-bill" />
        : e.invoice_id ? <Button title={t('est_view_bill', { no: e.invoice_number ?? '' })} icon="receipt-text" variant="secondary" full onPress={() => onOpenBill(e.invoice_id!)} testID="est-open-bill" /> : null}
      <Button title={t('share_whatsapp')} icon="whatsapp" full onPress={() => sendWhatsApp(invoiceText(doc, e.lines), e.buyer_phone)} testID="est-whatsapp" />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button title={t('print_a4')} icon="printer-outline" variant="secondary" style={{ flex: 1 }} loading={busy === 'a4'} onPress={() => run('a4', () => printBill(doc, e.lines, 'a4'))} testID="est-print" />
        <Button title={t('print_receipt')} icon="receipt" variant="secondary" style={{ flex: 1 }} loading={busy === '80'} onPress={() => run('80', () => printBill(doc, e.lines, '80mm'))} />
      </View>
      {Platform.OS !== 'web' ? <Button title={t('share_pdf')} icon="file-pdf-box" variant="secondary" full loading={busy === 'pdf'} onPress={() => run('pdf', () => shareBillPdf(doc, e.lines))} /> : null}
    </View>
  );

  const paper = (
    <View style={{ backgroundColor: C.surface, borderRadius: radius.lg, padding: space.lg, gap: space.lg }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v="tiny" c={C.muted}>{t('est_title').toUpperCase()}</Txt>
          <Txt v="heading" testID="est-number">{e.number}</Txt>
          <Txt v="small" c={C.muted}>{shortDate(e.estimate_date)}</Txt>
        </View>
        <View style={{ alignSelf: 'flex-start', backgroundColor: e.status === 'billed' ? C.milaWash : C.brandWash, paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.pill }}>
          <Txt v="smallStrong" c={e.status === 'billed' ? C.mila : C.brandDeep} testID="est-status">{e.status === 'billed' ? t('est_billed', { no: e.invoice_number ?? '' }) : t('est_open')}</Txt>
        </View>
      </View>
      <View style={{ gap: 2 }}>
        <Txt v="tiny" c={C.muted}>{t('customer')}</Txt>
        <Txt v="bodyStrong">{e.buyer_name || t('walk_in')}</Txt>
        {[e.buyer_phone, e.buyer_gstin ? `GSTIN ${e.buyer_gstin}` : null, e.buyer_address].filter(Boolean).map((s) => <Txt key={s!} v="small" c={C.muted}>{s}</Txt>)}
      </View>
      <Divider />
      <View style={{ gap: space.md }}>
        {e.lines.map((l) => (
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
        {e.discount_total > 0 ? sumRow(t('discount_total'), '−' + rupees(e.discount_total, { paise: 'always' })) : null}
        {gst ? sumRow(t('taxable'), rupees(e.taxable_total, { paise: 'always' })) : null}
        {gst && !e.is_inter_state ? sumRow(t('cgst'), rupees(e.cgst_total, { paise: 'always' })) : null}
        {gst && !e.is_inter_state ? sumRow(t('sgst'), rupees(e.sgst_total, { paise: 'always' })) : null}
        {gst && e.is_inter_state ? sumRow(t('igst'), rupees(e.igst_total, { paise: 'always' })) : null}
        {e.round_off ? sumRow(t('round_off'), rupees(e.round_off, { paise: 'always' })) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Txt v="heading">{t('total')}</Txt>
        <Txt v="title" num testID="est-total">{rupees(e.grand_total)}</Txt>
      </View>
      {e.notes ? <Txt v="small" c={C.muted}>{e.notes}</Txt> : null}
      <Txt v="small" c={C.muted}>{t('est_note')}</Txt>
    </View>
  );

  return (
    <Screen title={e.number} subtitle={e.buyer_name || t('walk_in')} onBack={onBack} backLabel={t('back')}>
      {wide ? (
        <View style={{ flexDirection: 'row', gap: space.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.4 }}>{paper}</View>
          <View style={{ flex: 1, minWidth: 300 }}>{actions}</View>
        </View>
      ) : <View style={{ gap: space.lg }}>{paper}{actions}</View>}
    </Screen>
  );
}
