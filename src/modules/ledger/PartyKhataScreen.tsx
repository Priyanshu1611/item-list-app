import React, { useMemo, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Screen, Group, Divider, Txt, Button, IconButton, Field, Chips, Sheet, Loading, ErrorBox, Empty, useToast, useConfirm, useLayout, color as C, space, radius } from '../../ui';
import { useT } from '../../lib/i18n';
import { PURCHASES_LIVE } from '../../lib/features';
import { useQuery, invalidate } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { rupees, shortDate, parseAmount, todayIST } from '../../lib/format';
import { isUpiId, payPageUrl } from '../../lib/upi';
import { madeWithText } from '../../lib/madeWith';
import { sendWhatsApp, callPhone } from '../../lib/share';
import { canRecordVoice } from '../../lib/voiceNote';
import { VoiceReminderSheet } from './VoiceReminderSheet';
import { getParty } from '../parties/api';
import { PartyFormSheet } from '../parties/PartyForm';
import { Direction, Entry, EntryMode, addEntry, deleteEntry, getBalance, listEntries } from './api';
import { balanceTone } from './KhataScreen';

/**
 * onOpenSource is passed in by the app shell, so the khata never imports billing.
 */
export function PartyKhataScreen({ partyId, shopId, shopName, shopUpi, userId, isAdmin, onBack, onOpenSource, onNewBill, onNewPurchase }: {
  partyId: string; shopId: string; shopName: string; shopUpi?: string | null; userId: string; isAdmin: boolean; onBack: () => void;
  onOpenSource?: (kind: Entry['source_kind'], id: string) => void; onNewBill?: (partyId: string) => void; onNewPurchase?: (partyId: string) => void;
}) {
  const t = useT();
  const toast = useToast();
  const confirm = useConfirm();
  const { wide } = useLayout();
  const party = useQuery(`khata:party:${partyId}`, () => getParty(partyId));
  const bal = useQuery(`khata:bal:${partyId}`, () => getBalance(partyId));
  const entries = useQuery(`khata:entries:${partyId}`, () => listEntries(partyId));
  const [entry, setEntry] = useState<Direction | null>(null);
  const [editing, setEditing] = useState(false);
  const [voice, setVoice] = useState(false);
  const voiceOk = useMemo(() => canRecordVoice(), []);

  const p = party.data;
  const balance = bal.data?.balance ?? 0;

  // Running balance after each entry, newest first.
  const running = useMemo(() => {
    const list = entries.data ?? [];
    const out = new Map<string, number>();
    let b = balance;
    for (const e of list) { out.set(e.id, b); b -= e.direction === 'gave' ? e.amount : -e.amount; }
    return out;
  }, [entries.data, balance]);

  // A cancelled bill/purchase leaves up to four entries (the doc, its payment, and
  // two reversals) that net to zero. Show them as one struck-through "Cancelled"
  // row — like Khatabook — instead of four confusing lines. Balance is unaffected.
  const cancelled = useMemo(() => {
    const s = new Set<string>();
    for (const e of entries.data ?? []) if (e.source_id && (e.source_kind === 'invoice_cancel' || e.source_kind === 'purchase_cancel')) s.add(e.source_id);
    return s;
  }, [entries.data]);
  type Row = { kind: 'cancelled'; id: string; isPur: boolean; ref: string; date: string } | { kind: 'entry'; entry: Entry };
  const rows = useMemo<Row[]>(() => {
    const raw = entries.data ?? [];
    const seen = new Set<string>();
    const out: Row[] = [];
    for (const e of raw) {
      if (e.source_id && cancelled.has(e.source_id)) {
        if (seen.has(e.source_id)) continue;
        seen.add(e.source_id);
        const ref = raw.find((x) => x.source_id === e.source_id && x.source_ref)?.source_ref ?? '';
        out.push({ kind: 'cancelled', id: e.source_id, isPur: e.source_kind.startsWith('purchase'), ref, date: e.entry_date });
      } else {
        out.push({ kind: 'entry', entry: e });
      }
    }
    return out;
  }, [entries.data, cancelled]);

  if (party.loading && !p) return <Screen title={t('khata_title')} onBack={onBack} backLabel={t('back')}><Loading label={t('loading')} /></Screen>;
  if (!p) return <Screen title={t('khata_title')} onBack={onBack} backLabel={t('back')}><ErrorBox message={party.error ? friendlyError(party.error) : t('khata_empty')} onRetry={party.reload} retryLabel={t('retry')} /></Screen>;

  const remind = () => sendWhatsApp(
    t('reminder_text', { name: p.name, shop: shopName, amount: rupees(balance) })
      + (isUpiId(shopUpi) ? '\n\n' + t('reminder_upi', { amount: rupees(balance), link: payPageUrl({ pa: shopUpi, pn: shopName, am: balance, tn: `Khata ${p.name}`.slice(0, 40) }) }) : '')
      + madeWithText('reminder'),
    p.phone);
  const remove = async (e: Entry) => {
    const a = await confirm({ title: t('delete_entry'), body: t('delete_entry_body'), confirm: t('delete'), cancel: t('cancel'), danger: true });
    if (!a.ok) return;
    try { await deleteEntry(e.id); invalidate('khata', 'home'); } catch (err) { toast.error(friendlyError(err)); }
  };

  const head = (
    <View style={{ backgroundColor: C.surface, borderRadius: radius.lg, padding: space.lg, gap: space.lg }}>
      <View style={{ gap: 2 }}>
        <Txt v="small" c={balanceTone(balance)}>{balance > 0 ? t('you_get') : balance < 0 ? t('you_give') : t('settled')}</Txt>
        <Txt v="display" c={balanceTone(balance)} num testID="party-balance">{rupees(Math.abs(balance))}</Txt>
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button title={t('gave')} variant="danger" style={{ flex: 1 }} size="lg" onPress={() => setEntry('gave')} testID="entry-gave" />
        <Button title={t('got')} style={{ flex: 1, backgroundColor: C.mila }} size="lg" onPress={() => setEntry('got')} testID="entry-got" />
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
        {balance > 0 ? <Button title={t('remind')} icon="whatsapp" variant="secondary" size="sm" onPress={remind} testID="party-remind" /> : null}
        {balance > 0 && voiceOk ? <Button title={t('voice_btn')} icon="microphone-outline" variant="secondary" size="sm" onPress={() => setVoice(true)} testID="party-voice" /> : null}
        {p.phone ? <Button title={t('call')} icon="phone-outline" variant="secondary" size="sm" onPress={() => callPhone(p.phone!)} /> : null}
        {onNewBill && p.kind !== 'supplier' ? <Button title={t('new_bill')} icon="receipt-text-plus-outline" variant="secondary" size="sm" onPress={() => onNewBill(p.id)} /> : null}
        {PURCHASES_LIVE && onNewPurchase && p.kind === 'supplier' ? <Button title={t('new_purchase_btn')} icon="truck-plus-outline" variant="secondary" size="sm" onPress={() => onNewPurchase(p.id)} testID="party-new-purchase" /> : null}
      </View>
    </View>
  );

  const list = entries.loading && !entries.data ? <Loading label={t('loading')} /> : !rows.length ? (
    <Empty icon="notebook-outline" title={t('no_entries')} body={t('no_entries_body')} />
  ) : (
    <Group title={t('entries')}>
      {rows.map((row, i) => {
        if (row.kind === 'cancelled') {
          return (
            <View key={`c:${row.id}`}>
              {i > 0 ? <Divider inset={space.lg} /> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 60 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt numberOfLines={2} c={C.muted} style={{ textDecorationLine: 'line-through' }}>{t(row.isPur ? 'pur_from' : 'from_bill', { no: row.ref })}</Txt>
                  <Txt v="tiny" c={C.muted}>{shortDate(row.date)}</Txt>
                </View>
                <View style={{ paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.sm, backgroundColor: C.sunk }}>
                  <Txt v="tiny" c={C.muted}>{t('cancelled_tag')}</Txt>
                </View>
              </View>
            </View>
          );
        }
        const e = row.entry;
        const isInvoice = e.source_kind.startsWith('invoice');
        const isPurchase = e.source_kind.startsWith('purchase');
        const fromBill = isInvoice && e.source_id;
        const label = isPurchase
          ? t(e.source_kind === 'purchase_payment' ? 'pur_paid_on' : e.source_kind === 'purchase_cancel' ? 'pur_cancelled_entry' : 'pur_from', { no: e.source_ref ?? '' })
          : e.source_ref ? t(e.source_kind === 'invoice_payment' ? 'paid_on_bill' : e.source_kind === 'invoice_cancel' ? 'bill_cancelled_entry' : 'from_bill', { no: e.source_ref }) : e.note || (e.direction === 'gave' ? t('gave_hint') : t('got_hint'));
        const body = (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 60 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt numberOfLines={2}>{label}</Txt>
              <Txt v="tiny" c={C.muted}>{[shortDate(e.entry_date), e.mode ? t(`mode_${e.mode}` as any) : null, `${t('balance')} ${rupees(Math.abs(running.get(e.id) ?? 0))}`].filter(Boolean).join('  ·  ')}</Txt>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Txt v="bodyStrong" num c={e.direction === 'gave' ? C.lena : C.mila}>{(e.direction === 'gave' ? '' : '+') + rupees(e.amount)}</Txt>
              <Txt v="tiny" c={C.muted}>{e.direction === 'gave' ? t('gave') : t('got')}</Txt>
            </View>
            {isAdmin && e.source_kind === 'manual' ? <IconButton icon="trash-can-outline" label={`${t('delete')} ${label}`} onPress={() => remove(e)} size={18} c={C.muted} /> : null}
          </View>
        );
        return (
          <View key={e.id}>
            {i > 0 ? <Divider inset={space.lg} /> : null}
            {fromBill && onOpenSource ? (
              <Pressable onPress={() => onOpenSource(e.source_kind, e.source_id!)} accessibilityRole="button" style={({ hovered, pressed }: any) => ({ backgroundColor: pressed ? C.sunk : hovered ? '#F7F8F5' : 'transparent' })}>{body}</Pressable>
            ) : body}
          </View>
        );
      })}
    </Group>
  );

  return (
    <Screen title={p.name} subtitle={[p.phone, p.gstin].filter(Boolean).join('  ·  ') || undefined} onBack={onBack} backLabel={t('back')}
      onRefresh={() => { bal.reload(); entries.reload(); }} actions={<IconButton icon="pencil-outline" label={t('edit_party')} onPress={() => setEditing(true)} />}>
      {wide ? (
        <View style={{ flexDirection: 'row', gap: space.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, minWidth: 300 }}>{head}</View>
          <View style={{ flex: 1.5 }}>{list}</View>
        </View>
      ) : <View style={{ gap: space.lg }}>{head}{list}</View>}
      <EntrySheet direction={entry} onClose={() => setEntry(null)} onSave={async (v) => {
        await addEntry(shopId, userId, { party_id: p.id, direction: entry!, ...v });
        invalidate('khata', 'home');
        setEntry(null);
        toast.ok(t('entry_saved'));
      }} />
      <VoiceReminderSheet visible={voice} name={p.name} shop={shopName} amount={rupees(Math.round(balance))} hasUpi={isUpiId(shopUpi)}
        onSendText={remind} onClose={() => setVoice(false)} />
      <PartyFormSheet visible={editing} shopId={shopId} party={p} isAdmin={isAdmin} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); invalidate('khata'); }} />
    </Screen>
  );
}

function EntrySheet({ direction, onClose, onSave }: { direction: Direction | null; onClose: () => void; onSave: (v: { amount: number; mode: EntryMode | null; note: string | null; entry_date: string }) => Promise<void> }) {
  const t = useT();
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<EntryMode>('cash');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  React.useEffect(() => { if (direction) { setAmount(''); setNote(''); setErr(''); setMode('cash'); } }, [direction]);
  const gave = direction === 'gave';
  const save = async () => {
    const a = parseAmount(amount);
    if (!a || a <= 0) { setErr(t('amount_needed')); return; }
    setBusy(true);
    try { await onSave({ amount: a, mode: gave ? null : mode, note: note.trim() || null, entry_date: todayIST() }); }
    catch (e) { setErr(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet visible={!!direction} title={gave ? t('gave') : t('got')} onClose={onClose} closeLabel={t('cancel')}
      footer={<Button title={t('save')} full size="lg" loading={busy} onPress={save} variant={gave ? 'danger' : 'primary'} testID="entry-save" />}>
      <Txt v="small" c={C.muted}>{gave ? t('gave_hint') : t('got_hint')}</Txt>
      <Field label={t('amount')} prefix="₹" value={amount} onChangeText={(v) => { setAmount(v); setErr(''); }} keyboardType="decimal-pad" autoFocus error={err || undefined} testID="entry-amount" onSubmitEditing={save} />
      {!gave ? <Chips label={t('mode')} value={mode} onChange={setMode} options={(['cash', 'upi', 'bank', 'cheque'] as EntryMode[]).map((m) => ({ value: m, label: t(`mode_${m}` as any) }))} /> : null}
      <Field label={t('note')} value={note} onChangeText={setNote} placeholder={t('note_ph')} compact />
    </Sheet>
  );
}
