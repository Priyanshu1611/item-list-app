import React, { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Screen, Txt, Button, Field, Segmented, Chips, Divider, Row, color as C, space, radius, useToast } from '../../ui';
import { useT } from '../../lib/i18n';
import { invalidate } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { parseAmount, rupees, todayIST } from '../../lib/format';
import { uuid } from '../../lib/ids';
import { PartyPicker } from '../parties/PartyPicker';
import type { Party } from '../parties/api';
import type { Shop } from '../shop/api';
import { PurchaseKind, createPurchase } from './api';

type Paid = 'full' | 'part' | 'unpaid';
type Mode = 'cash' | 'upi' | 'bank' | 'cheque';

/**
 * Record a supplier's bill. The supplier already priced it, so the shop enters
 * the total (and the GST amount, if they want input credit tracked later), not
 * item lines. It posts to the supplier's khata as money owed.
 */
export function NewPurchaseScreen({ shop, initialSupplier, onBack, onSaved }: {
  shop: Shop; initialSupplier?: Party | null; onBack?: () => void; onSaved: (supplierId: string) => void;
}) {
  const t = useT();
  const toast = useToast();
  const ref = useRef(uuid());
  const [supplier, setSupplier] = useState<Party | null>(initialSupplier ?? null);
  const [picking, setPicking] = useState(false);
  const [kind, setKind] = useState<PurchaseKind>(shop.gstin ? 'gst' : 'non_gst');
  const [billNo, setBillNo] = useState('');
  const [date, setDate] = useState(todayIST());
  const [amount, setAmount] = useState('');
  const [gst, setGst] = useState('');
  const [paid, setPaid] = useState<Paid>('unpaid');
  const [paidText, setPaidText] = useState('');
  const [mode, setMode] = useState<Mode>('cash');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const n = (v: string) => parseAmount(v) || 0;
  const grand = n(amount);
  const paidAmount = paid === 'full' ? grand : paid === 'unpaid' ? 0 : n(paidText);
  const due = Math.max(0, Math.round((grand - paidAmount) * 100) / 100);

  const save = async () => {
    setErr('');
    if (!supplier) { setErr(t('pur_need_supplier')); return; }
    if (!(grand > 0)) { setErr(t('pur_need_amount')); return; }
    const taxN = kind === 'gst' ? n(gst) : 0;
    if (taxN > grand) { setErr(t('pur_gst_too_high')); return; }
    if (paidAmount > grand) { setErr(t('pur_paid_too_high')); return; }
    setBusy(true);
    try {
      await createPurchase({
        client_ref: ref.current, supplier_id: supplier.id, supplier_ref: billNo.trim() || null,
        purchase_date: date, kind, grand_total: grand, tax_total: taxN,
        paid_amount: paidAmount, payment_mode: paidAmount > 0 ? mode : null, notes: notes.trim() || null,
      });
      invalidate('khata', 'purchases', 'home');
      toast.ok(t('pur_saved'));
      onSaved(supplier.id);
    } catch (e) {
      setErr(friendlyError(e));
    } finally { setBusy(false); }
  };

  return (
    <Screen title={t('new_purchase')} subtitle={t('pur_subtitle')} onBack={onBack} backLabel={t('back')}>
      <View style={{ gap: space.lg }}>
        <View style={{ backgroundColor: C.surface, borderRadius: radius.lg, overflow: 'hidden' }}>
          <Row testID="pur-supplier"
            title={supplier ? supplier.name : t('pur_choose_supplier')}
            subtitle={supplier ? [supplier.phone, supplier.gstin].filter(Boolean).join('  ·  ') || t('supplier_one') : t('pur_choose_supplier_hint')}
            icon="truck-outline" onPress={() => setPicking(true)} />
        </View>

        {shop.gstin ? (
          <Segmented label={t('bill_type')} value={kind} onChange={setKind}
            options={[{ value: 'gst', label: t('gst_bill') }, { value: 'non_gst', label: t('non_gst_bill') }]} />
        ) : null}

        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <View style={{ flex: 1 }}><Field label={t('pur_bill_no')} value={billNo} onChangeText={setBillNo} compact placeholder={t('pur_bill_no_ph')} testID="pur-bill-no" /></View>
          <View style={{ flex: 1 }}><Field label={t('pur_date')} value={date} onChangeText={setDate} compact testID="pur-date" /></View>
        </View>

        <Field label={t('pur_amount')} prefix="₹" value={amount} onChangeText={(v) => { setAmount(v); setErr(''); }} keyboardType="decimal-pad" testID="pur-amount" />
        {kind === 'gst' ? (
          <Field label={t('pur_gst_amount')} prefix="₹" value={gst} onChangeText={setGst} keyboardType="decimal-pad" compact hint={t('pur_gst_hint')} testID="pur-gst" />
        ) : null}

        <View style={{ gap: space.md }}>
          <Txt v="smallStrong" c={C.inkSoft}>{t('pur_payment')}</Txt>
          <Segmented label={t('pur_payment')} value={paid} onChange={(v) => { setPaid(v); setErr(''); }}
            options={[{ value: 'unpaid', label: t('pur_unpaid'), testID: 'pur-unpaid', activeBg: C.lenaWash, activeFg: C.lena }, { value: 'part', label: t('part'), testID: 'pur-part' }, { value: 'full', label: t('pur_paid_full'), testID: 'pur-full' }]} />
          {paid === 'part' ? <Field label={t('pur_paid_now')} prefix="₹" value={paidText} onChangeText={setPaidText} keyboardType="decimal-pad" compact testID="pur-paid-amount" /> : null}
          {paidAmount > 0 ? <Chips label={t('mode')} value={mode} onChange={setMode} options={(['cash', 'upi', 'bank', 'cheque'] as Mode[]).map((m) => ({ value: m, label: t(`mode_${m}` as any) }))} testPrefix="pur-mode" /> : null}
          {due > 0 && supplier ? <Txt v="smallStrong" c={C.lena}>{t('pur_to_khata', { amount: rupees(due), name: supplier.name })}</Txt> : null}
        </View>

        <Field label={t('notes')} value={notes} onChangeText={setNotes} compact />
        {err ? <Txt v="smallStrong" c={C.lena} testID="pur-error">{err}</Txt> : null}
        <Button title={t('pur_save')} variant="primary" size="lg" full loading={busy} onPress={save} testID="pur-save" disabled={!supplier || !(grand > 0)} />
      </View>

      <PartyPicker visible={picking} shopId={shop.id} isAdmin kind="supplier" onClose={() => setPicking(false)} onPick={(p) => { if (p) { setSupplier(p); setErr(''); } }} />
    </Screen>
  );
}
