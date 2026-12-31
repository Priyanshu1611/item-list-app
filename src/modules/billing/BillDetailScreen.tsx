import React, { useState } from 'react';
import { View } from 'react-native';
import { Screen, Group, Divider, Txt, Button, Loading, ErrorBox, useToast, useConfirm, useLayout, color as C, space, radius } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery, invalidate } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { rupees, shortDate, qty } from '../../lib/format';
import { sendWhatsApp } from '../../lib/share';
import { stateName } from '../../lib/states';
import { cancelBill, getBill } from './api';
import { invoiceText, invoiceTitle } from './invoiceHtml';
import { printBill, shareBillPdf } from './print';

/**
 * onOpenParty is passed in by the app shell, so billing never imports the khata module.
 */
export function BillDetailScreen({ billId, isAdmin, onBack, onOpenParty }: { billId: string; isAdmin: boolean; onBack: () => void; onOpenParty?: (partyId: string) => void }) {
  const t = useT();
  const toast = useToast();
  const confirm = useConfirm();
  const { wide } = useLayout();
  const { data, loading, error, reload } = useQuery(`bills:detail:${billId}`, () => getBill(billId));
  const [busy, setBusy] = useState<string | null>(null);

  if (loading && !data) return <Screen title={t('bill_no')} onBack={onBack} backLabel={t('back')}><Loading label={t('loading')} /></Screen>;
  if (error || !data) return <Screen title={t('bill_no')} onBack={onBack} backLabel={t('back')}><ErrorBox message={error ? friendlyError(error) : t('no_bills')} onRetry={reload} retryLabel={t('retry')} /></Screen>;

  const { invoice: inv, lines } = data;
  const gst = inv.kind === 'gst';
  const due = Math.round((inv.grand_total - inv.paid_amount) * 100) / 100;
  const cancelled = inv.status === 'cancelled';

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try { await fn(); } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(null); }
  };

  const doCancel = async () => {
    const a = await confirm({ title: t('cancel_title', { no: inv.number }), body: t('cancel_body'), confirm: t('cancel_bill'), cancel: t('keep_bill'), danger: true, reasonLabel: t('cancel_reason') });
    if (!a.ok) return;
    await run('cancel', async () => {
      await cancelBill(inv.id, a.reason ?? '');
      invalidate('bills', 'home', 'khata', 'gst');
      toast.ok(t('bill_cancelled'));
    });
  };

  const actions = (
    <View style={{ gap: space.sm }}>
      <Button title={t('share_whatsapp')} icon="whatsapp" full loading={busy === 'share'} onPress={() => run('share', () => shareBillPdf(inv, lines, 'a4'))} testID="bill-whatsapp" />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button title={t('print_a4')} icon="printer-outline" variant="secondary" style={{ flex: 1 }} loading={busy === 'a4'} onPress={() => run('a4', () => printBill(inv, lines, 'a4'))} testID="bill-print" />
        <Button title={t('print_receipt')} icon="printer-outline" variant="secondary" style={{ flex: 1 }} loading={busy === '80'} onPress={() => run('80', () => printBill(inv, lines, '80mm'))} testID="bill-print-receipt" />
      </View>
      <Button title={t('send_text')} icon="message-text-outline" variant="ghost" full onPress={() => sendWhatsApp(invoiceText(inv, lines), inv.buyer_phone)} testID="bill-send-text" />
      {inv.party_id && onOpenParty ? <Button title={t('open_khata')} icon="book-open-variant" variant="ghost" full onPress={() => onOpenParty(inv.party_id!)} /> : null}
      {isAdmin && !cancelled ? <Button title={t('cancel_bill')} icon="close-circle-outline" variant="danger" full loading={busy === 'cancel'} onPress={doCancel} testID="bill-cancel" /> : null}
    </View>
  );

  const sumRow = (label: string, value: string, strong = false) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }} key={label}>
      <Txt v={strong ? 'bodyStrong' : 'small'} c={strong ? C.ink : C.muted}>{label}</Txt>
      <Txt v={strong ? 'bodyStrong' : 'small'} num>{value}</Txt>
    </View>
  );

  const paper = (
    <View style={{ backgroundColor: C.surface, borderRadius: radius.lg, padding: space.lg, gap: space.lg, borderWidth: cancelled ? 2 : 0, borderColor: C.lena }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v="tiny" c={C.muted}>{invoiceTitle(inv).toUpperCase()}</Txt>
          <Txt v="heading" testID="bill-number">{inv.number}</Txt>
          <Txt v="small" c={C.muted}>{shortDate(inv.invoice_date)}</Txt>
        </View>
        {cancelled ? <View style={{ alignSelf: 'flex-start', backgroundColor: C.lenaWash, paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.pill }}><Txt v="smallStrong" c={C.lena}>{t('cancelled')}</Txt></View> : null}
      </View>
      {cancelled && inv.cancel_reason ? <Txt v="small" c={C.lena}>{inv.cancel_reason}</Txt> : null}
      <View style={{ gap: 2 }}>
        <Txt v="tiny" c={C.muted}>{t('customer')}</Txt>
        <Txt v="bodyStrong">{inv.buyer_name || t('walk_in')}</Txt>
        {[inv.buyer_phone, inv.buyer_gstin ? `GSTIN ${inv.buyer_gstin}` : null, inv.buyer_address].filter(Boolean).map((s) => <Txt key={s!} v="small" c={C.muted}>{s}</Txt>)}
        {gst && inv.place_of_supply ? <Txt v="small" c={C.muted}>{t('place_of_supply')}: {stateName(inv.place_of_supply)}</Txt> : null}
      </View>
      <Divider />
      <View style={{ gap: space.md }}>
        {lines.map((l) => (
          <View key={l.id} style={{ flexDirection: 'row', gap: space.md }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt>{l.name}</Txt>
              <Txt v="tiny" c={C.muted}>{[`${qty(l.qty)} ${l.unit} × ${rupees(l.rate, { paise: 'auto' })}`, l.discount_percent ? `−${l.discount_percent}%` : null, gst ? `GST ${l.gst_rate}%` : null, gst && l.hsn ? `${t('hsn')} ${l.hsn}` : null].filter(Boolean).join('  ·  ')}</Txt>
            </View>
            <Txt v="bodyStrong" num>{rupees(l.line_total, { paise: 'always' })}</Txt>
          </View>
        ))}
      </View>
      <Divider />
      <View style={{ gap: 2 }}>
        {inv.discount_total > 0 ? sumRow(t('discount_total'), '−' + rupees(inv.discount_total, { paise: 'always' })) : null}
        {gst ? sumRow(t('taxable'), rupees(inv.taxable_total, { paise: 'always' })) : null}
        {gst && !inv.is_inter_state ? sumRow(t('cgst'), rupees(inv.cgst_total, { paise: 'always' })) : null}
        {gst && !inv.is_inter_state ? sumRow(t('sgst'), rupees(inv.sgst_total, { paise: 'always' })) : null}
        {gst && inv.is_inter_state ? sumRow(t('igst'), rupees(inv.igst_total, { paise: 'always' })) : null}
        {inv.round_off ? sumRow(t('round_off'), rupees(inv.round_off, { paise: 'always' })) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Txt v="heading">{t('total')}</Txt>
        <Txt v="title" num testID="detail-total">{rupees(inv.grand_total)}</Txt>
      </View>
      <View style={{ gap: 2 }}>
        {sumRow(inv.payment_mode ? t('paid_by', { mode: t(`mode_${inv.payment_mode}` as any) }) : t('paid'), rupees(inv.paid_amount))}
        {due > 0 ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Txt v="bodyStrong" c={C.lena}>{t('balance_due')}</Txt><Txt v="bodyStrong" c={C.lena} num>{rupees(due)}</Txt></View> : null}
      </View>
      {inv.notes ? <Txt v="small" c={C.muted}>{inv.notes}</Txt> : null}
    </View>
  );

  return (
    <Screen title={inv.number} subtitle={inv.buyer_name || t('walk_in')} onBack={onBack} backLabel={t('back')}>
      {wide ? (
        <View style={{ flexDirection: 'row', gap: space.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.4 }}>{paper}</View>
          <View style={{ flex: 1, minWidth: 300 }}>{actions}</View>
        </View>
      ) : (
        <View style={{ gap: space.lg }}>{paper}{actions}</View>
      )}
    </Screen>
  );
}
