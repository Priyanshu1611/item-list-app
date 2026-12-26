import React, { useMemo, useRef, useState } from 'react';
import { View, Pressable, Switch, TextInput, Platform } from 'react-native';
import { Screen, Txt, Button, IconButton, Field, Segmented, Chips, Sheet, Divider, Icon, useToast, useConfirm, useLayout, color as C, space, radius, type } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery, invalidate } from '../../lib/query';
import { friendlyError, isFreeLimit } from '../../lib/errors';
import { parseAmount, rupees, todayIST } from '../../lib/format';
import { uuid } from '../../lib/ids';
import { stateName } from '../../lib/states';
import { isValidGstin } from '../../lib/gstin';
import { listItems, Item } from '../catalog/api';
import { PartyPicker } from '../parties/PartyPicker';
import type { Party } from '../parties/api';
import type { Shop, Role } from '../shop/api';
import { StatePicker } from '../parties/StatePicker';
import { BillKind, GST_RATES, computeBill, isInterState } from './gst';
import { createBill, Invoice, PayMode } from './api';
import { createEstimate, markEstimateBilled, Estimate } from './estimates';
import { createChallan, markChallanBilled, Challan } from './challans';
import { VoiceBillSheet } from './VoiceBillSheet';
import { VoiceLine } from './voiceBill';
import { VOICE_BILL_LIVE, DELIVERY_CHALLAN_LIVE } from '../../lib/features';

interface Draft { key: string; item_id: string | null; name: string; hsn: string | null; unit: string; qty: string; rate: string; disc: string; gst: number; incl: boolean }
type PaidChoice = 'full' | 'udhaar' | 'part';

const n = (s: string) => { const v = parseAmount(s); return v === null || Number.isNaN(v) ? 0 : v; };

export function NewBillScreen({ shop, role, onBack, onSaved, onOpenSettings, onLimit, initialParty, fromEstimate, onEstimateSaved, fromChallan, onChallanSaved }: {
  shop: Shop; role: Role; onBack?: () => void; onSaved: (inv: Invoice) => void; onOpenSettings: () => void;
  /** Called when the shop's plan does not allow another bill this month. */
  onLimit?: () => void; initialParty?: Party | null;
  /** Start from a saved estimate: same customer, items and rates. The bill is made once per estimate. */
  fromEstimate?: Estimate | null; onEstimateSaved?: (e: Estimate) => void;
  /** Start from a saved delivery challan: same customer, items and rates. The bill is made once per challan. */
  fromChallan?: Challan | null; onChallanSaved?: (c: Challan) => void;
}) {
  const t = useT();
  const toast = useToast();
  const confirm = useConfirm();
  const { wide } = useLayout();
  const { data: items } = useQuery(`items:${shop.id}:${role}`, () => listItems(shop.id, role));

  const est = fromEstimate ?? null;
  const chl = fromChallan ?? null;
  const src = est ?? chl; // a saved estimate or challan we're turning into a bill (prefills the form)
  const [kind, setKind] = useState<BillKind>(src ? src.kind : shop.gstin ? 'gst' : 'non_gst');
  const [party, setParty] = useState<Party | null>(initialParty ?? null);
  const [picking, setPicking] = useState(false);
  const [buyer, setBuyer] = useState(src && !src.party_id
    ? { name: src.buyer_name ?? '', phone: src.buyer_phone ?? '', gstin: src.buyer_gstin ?? '', address: src.buyer_address ?? '', state_code: src.buyer_state_code }
    : { name: '', phone: '', gstin: '', address: '', state_code: null as string | null });
  const [showBuyer, setShowBuyer] = useState(false);
  const [lines, setLines] = useState<Draft[]>(() => (src ? src.lines.map((l) => ({
    key: uuid(), item_id: l.item_id, name: l.name, hsn: l.hsn, unit: l.unit, qty: String(l.qty), rate: String(l.rate),
    disc: l.discount_percent ? String(l.discount_percent) : '', gst: l.gst_rate, incl: l.price_includes_gst,
  })) : []));
  const [q, setQ] = useState('');
  const [paid, setPaid] = useState<PaidChoice>('full');
  const [paidText, setPaidText] = useState('');
  const [mode, setMode] = useState<PayMode>('cash');
  const [date] = useState(todayIST());
  const [notes, setNotes] = useState(src?.notes ?? '');
  const [review, setReview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // A bill from an estimate or challan uses that doc's id, so it can only ever be made once.
  const ref = useRef(src ? src.id : uuid());
  const estRef = useRef(uuid());
  const challanRef = useRef(uuid());
  const [savingEst, setSavingEst] = useState(false);
  const [savingChl, setSavingChl] = useState(false);
  const [voice, setVoice] = useState(false);
  const searchRef = useRef<TextInput>(null);

  const buyerGstin = (buyer.gstin.trim().toUpperCase() || party?.gstin || '') || null;
  const buyerState = buyer.state_code || party?.state_code || (buyerGstin ? buyerGstin.slice(0, 2) : null);
  const inter = isInterState(kind, shop.state_code, buyerState);
  const totals = useMemo(() => computeBill(lines.map((l) => ({ qty: n(l.qty), rate: n(l.rate), discountPercent: n(l.disc), gstRate: l.gst, priceIncludesGst: l.incl })), kind, inter), [lines, kind, inter]);

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [] as Item[];
    return (items ?? []).filter((i) => i.name.toLowerCase().includes(s)).slice(0, wide ? 8 : 5);
  }, [items, q, wide]);

  const addItem = (i: Item) => {
    setLines((ls) => {
      const at = ls.findIndex((l) => l.item_id === i.id);
      if (at >= 0) return ls.map((l, k) => (k === at ? { ...l, qty: String(n(l.qty) + 1) } : l));
      return [...ls, { key: uuid(), item_id: i.id, name: i.name, hsn: i.hsn, unit: i.unit, qty: '1', rate: String(i.selling_price), disc: i.discount_percent ? String(i.discount_percent) : '', gst: i.gst_rate, incl: i.price_includes_gst }];
    });
    setQ(''); setError('');
    searchRef.current?.focus();
  };
  const addCustom = () => {
    const name = q.trim(); if (!name) return;
    setLines((ls) => [...ls, { key: uuid(), item_id: null, name, hsn: null, unit: 'pcs', qty: '1', rate: '', disc: '', gst: 0, incl: true }]);
    setQ('');
  };
  const addVoiceLines = (vls: VoiceLine[]) => {
    setLines((ls) => {
      const out = [...ls];
      for (const v of vls) {
        const it = v.itemId ? (items ?? []).find((i) => i.id === v.itemId) : null;
        const at = it ? out.findIndex((l) => l.item_id === it.id) : -1;
        if (it && at >= 0) { out[at] = { ...out[at], qty: String(n(out[at].qty) + v.qty) }; continue; }
        out.push(it
          ? { key: uuid(), item_id: it.id, name: it.name, hsn: it.hsn, unit: v.unit ?? it.unit, qty: String(v.qty), rate: v.rate != null ? String(v.rate) : String(it.selling_price), disc: it.discount_percent ? String(it.discount_percent) : '', gst: it.gst_rate, incl: it.price_includes_gst }
          : { key: uuid(), item_id: null, name: v.spoken, hsn: null, unit: v.unit ?? 'pcs', qty: String(v.qty), rate: v.rate != null ? String(v.rate) : '', disc: '', gst: 0, incl: true });
      }
      return out;
    });
    setVoice(false); setError('');
  };
  const patch = (key: string, p: Partial<Draft>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const removeLine = (key: string) => setLines((ls) => ls.filter((l) => l.key !== key));

  const paidAmount = paid === 'full' ? totals.grandTotal : paid === 'udhaar' ? 0 : n(paidText);
  const due = Math.round((totals.grandTotal - paidAmount) * 100) / 100;
  const customerName = party?.name ?? (buyer.name.trim() || t('walk_in'));

  const problem = (): string | null => {
    if (kind === 'gst' && !shop.gstin) return t('need_gstin');
    if (!lines.length) return t('empty_bill');
    if (lines.some((l) => !(n(l.qty) > 0))) return t('qty') + ' > 0';
    if (buyer.gstin.trim() && !isValidGstin(buyer.gstin)) return t('gstin_bad');
    if (paid === 'part' && (paidAmount < 0 || paidAmount > totals.grandTotal)) return t('paid_must');
    if (due > 0 && !party) return t('need_customer_udhaar');
    if (kind === 'gst' && !buyerGstin && totals.grandTotal >= 50000 && (!(buyer.name.trim() || party?.name) || !(buyer.address.trim() || party?.address) || !buyerState)) return t('big_b2c');
    return null;
  };

  const save = async () => {
    const p = problem();
    if (p) { setError(p); return; }
    setSaving(true); setError('');
    try {
      const inv = await createBill({
        client_ref: ref.current, kind, invoice_date: date, party_id: party?.id ?? null,
        buyer: { name: buyer.name.trim() || undefined, phone: buyer.phone.trim() || undefined, gstin: buyer.gstin.trim().toUpperCase() || undefined, address: buyer.address.trim() || undefined, state_code: buyer.state_code ?? undefined },
        payment_mode: paidAmount > 0 ? mode : undefined, paid_amount: paidAmount, notes: notes.trim() || undefined,
        lines: lines.map((l) => ({ item_id: l.item_id, name: l.name, hsn: l.hsn, unit: l.unit, qty: n(l.qty), rate: n(l.rate), discount_percent: n(l.disc), gst_rate: l.gst, price_includes_gst: l.incl })),
      });
      if (est) { try { await markEstimateBilled(est.id); } catch { /* the bill is saved; the estimate link can be redone */ } }
      if (chl) { try { await markChallanBilled(chl.id); } catch { /* the bill is saved; the challan link can be redone */ } }
      invalidate('bills', 'home', 'khata', 'gst', 'plan', 'estimates', 'challans');
      ref.current = uuid();
      setReview(false);
      toast.ok(t('bill_saved', { no: inv.number }));
      onSaved(inv);
    } catch (e) {
      if (isFreeLimit(e)) { setError(t('limit_reached')); setReview(false); onLimit?.(); }
      else setError(friendlyError(e));
    } finally { setSaving(false); }
  };

  const saveEstimate = async () => {
    const p = !lines.length ? t('empty_bill') : lines.some((l) => !(n(l.qty) > 0)) ? t('qty') + ' > 0' : buyer.gstin.trim() && !isValidGstin(buyer.gstin) ? t('gstin_bad') : null;
    if (p) { setError(p); return; }
    setSavingEst(true); setError('');
    try {
      const e = await createEstimate({
        client_ref: estRef.current, kind: kind === 'gst' && !shop.gstin ? 'non_gst' : kind, estimate_date: date, party_id: party?.id ?? null,
        buyer: { name: buyer.name.trim() || undefined, phone: buyer.phone.trim() || undefined, gstin: buyer.gstin.trim().toUpperCase() || undefined, address: buyer.address.trim() || undefined, state_code: buyer.state_code ?? undefined },
        notes: notes.trim() || undefined,
        lines: lines.map((l) => ({ item_id: l.item_id, name: l.name, hsn: l.hsn, unit: l.unit, qty: n(l.qty), rate: n(l.rate), discount_percent: n(l.disc), gst_rate: l.gst, price_includes_gst: l.incl })),
      });
      invalidate('estimates');
      estRef.current = uuid();
      setReview(false);
      toast.ok(t('est_saved', { no: e.number }));
      onEstimateSaved?.(e);
    } catch (e) { setError(friendlyError(e)); } finally { setSavingEst(false); }
  };

  const saveChallan = async () => {
    const p = !lines.length ? t('empty_bill') : lines.some((l) => !(n(l.qty) > 0)) ? t('qty') + ' > 0' : buyer.gstin.trim() && !isValidGstin(buyer.gstin) ? t('gstin_bad') : null;
    if (p) { setError(p); return; }
    setSavingChl(true); setError('');
    try {
      const c = await createChallan({
        client_ref: challanRef.current, kind: kind === 'gst' && !shop.gstin ? 'non_gst' : kind, challan_date: date, party_id: party?.id ?? null,
        buyer: { name: buyer.name.trim() || undefined, phone: buyer.phone.trim() || undefined, gstin: buyer.gstin.trim().toUpperCase() || undefined, address: buyer.address.trim() || undefined, state_code: buyer.state_code ?? undefined },
        notes: notes.trim() || undefined,
        lines: lines.map((l) => ({ item_id: l.item_id, name: l.name, hsn: l.hsn, unit: l.unit, qty: n(l.qty), rate: n(l.rate), discount_percent: n(l.disc), gst_rate: l.gst, price_includes_gst: l.incl })),
      });
      invalidate('challans');
      challanRef.current = uuid();
      setReview(false);
      toast.ok(t('challan_saved', { no: c.number }));
      onChallanSaved?.(c);
    } catch (e) { setError(friendlyError(e)); } finally { setSavingChl(false); }
  };

  const clear = async () => {
    if (!lines.length) return;
    const a = await confirm({ title: t('discard_bill'), body: t('discard_body'), confirm: t('clear'), cancel: t('cancel'), danger: true });
    if (a.ok) { setLines([]); setParty(initialParty ?? null); setPaid('full'); setNotes(''); }
  };

  // ---------- pieces ----------
  const typeAndCustomer = (
    <View style={{ gap: space.md }}>
      <Segmented label={t('bill_type')} value={kind} onChange={(k) => { setKind(k); setError(''); }}
        options={[{ value: 'gst', label: t('gst_bill'), testID: 'kind-gst' }, { value: 'non_gst', label: t('non_gst_bill'), testID: 'kind-nongst' }]} />
      {kind === 'gst' && !shop.gstin ? (
        <View style={{ backgroundColor: C.brandWash, borderRadius: radius.md, padding: space.md, gap: space.sm }}>
          <Txt v="small" c={C.brandDeep}>{t('need_gstin')}</Txt>
          <Button title={t('open_settings')} size="sm" variant="secondary" onPress={onOpenSettings} style={{ alignSelf: 'flex-start' }} />
        </View>
      ) : null}
      <Pressable testID="pick-customer" onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel={`${t('customer')}: ${customerName}. ${t('change')}`}
        style={({ hovered }: any) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: hovered ? '#F7F8F5' : C.surface })}>
        <Icon name={party ? 'account' : 'account-outline'} c={C.inkSoft} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v="tiny" c={C.muted}>{t('customer')}</Txt>
          <Txt v="bodyStrong" numberOfLines={1}>{customerName}</Txt>
        </View>
        <Txt v="smallStrong" c={C.inkSoft}>{t('change')}</Txt>
      </Pressable>
      <Pressable onPress={() => setShowBuyer((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showBuyer }} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, alignSelf: 'flex-start', minHeight: 32 }}>
        <Icon name={showBuyer ? 'chevron-up' : 'chevron-down'} size={18} c={C.muted} />
        <Txt v="small" c={C.muted}>{t('buyer_details')}{inter ? `  ·  ${t('inter_state')}` : ''}</Txt>
      </Pressable>
      {showBuyer ? (
        <View>
          {!party ? <Field label={t('buyer_name')} value={buyer.name} onChangeText={(v) => setBuyer({ ...buyer, name: v })} compact autoCapitalize="words" /> : null}
          {!party ? <Field label={t('buyer_phone')} value={buyer.phone} onChangeText={(v) => setBuyer({ ...buyer, phone: v })} compact keyboardType="phone-pad" /> : null}
          {kind === 'gst' ? <Field label={t('buyer_gstin')} value={buyer.gstin} onChangeText={(v) => setBuyer({ ...buyer, gstin: v.toUpperCase() })} placeholder={party?.gstin ?? '27ABCDE1234F1Z5'} autoCapitalize="characters" maxLength={15} compact /> : null}
          <Field label={t('buyer_address')} value={buyer.address} onChangeText={(v) => setBuyer({ ...buyer, address: v })} placeholder={party?.address ?? ''} compact />
          {kind === 'gst' ? <StatePicker label={t('buyer_state')} value={buyer.state_code ?? party?.state_code ?? null} onChange={(c) => setBuyer({ ...buyer, state_code: c })} /> : null}
          <Field label={t('notes')} value={notes} onChangeText={setNotes} compact />
        </View>
      ) : null}
    </View>
  );

  const search = (
    <View style={{ zIndex: 2 }}>
      {VOICE_BILL_LIVE ? (
        <Button title={t('vb_open')} icon="microphone" variant="secondary" size="sm" onPress={() => setVoice(true)} testID="bill-voice" style={{ alignSelf: 'flex-start', marginBottom: space.sm }} />
      ) : null}
      <Field ref={searchRef} label={t('search_items')} value={q} onChangeText={setQ} compact testID="bill-search"
        returnKeyType="done" blurOnSubmit={false} onSubmitEditing={() => (matches[0] ? addItem(matches[0]) : addCustom())}
        hint={wide && q ? t('add_by_enter') : undefined} />
      {q.trim() ? (
        <View style={{ backgroundColor: C.surface, borderRadius: radius.md, overflow: 'hidden', marginBottom: space.md, borderWidth: 1, borderColor: C.line }}>
          {matches.map((i, k) => (
            <View key={i.id}>
              {k > 0 ? <Divider inset={space.lg} /> : null}
              <Pressable testID={`add-${i.name}`} onPress={() => addItem(i)} accessibilityRole="button"
                style={({ pressed, hovered }: any) => ({ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, minHeight: 48, gap: space.md, backgroundColor: pressed ? C.sunk : hovered || (wide && k === 0) ? '#F7F8F5' : C.surface })}>
                <Txt style={{ flex: 1 }} numberOfLines={1}>{i.name}</Txt>
                <Txt v="small" c={C.muted}>{i.unit}</Txt>
                <Txt v="bodyStrong" num>{rupees(i.selling_price)}</Txt>
                <Icon name="plus-circle-outline" c={C.inkSoft} />
              </Pressable>
            </View>
          ))}
          <Divider />
          <Pressable testID="add-custom" onPress={addCustom} accessibilityRole="button" style={({ hovered }: any) => ({ paddingHorizontal: space.lg, minHeight: 48, justifyContent: 'center', backgroundColor: hovered ? '#F7F8F5' : C.surface })}>
            <Txt v="smallStrong" c={C.inkSoft}>{t('add_one_time', { name: q.trim() })}</Txt>
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  const lineList = lines.length === 0 ? (
    <View style={{ paddingVertical: space.xxl, alignItems: 'center', gap: space.sm }}>
      <Icon name="receipt-text-outline" size={32} c={C.faint} />
      <Txt c={C.muted} center>{t('empty_bill')}</Txt>
    </View>
  ) : (
    <View style={{ backgroundColor: C.surface, borderRadius: radius.lg, overflow: 'hidden' }}>
      {lines.map((l, k) => (
        <View key={l.key}>
          {k > 0 ? <Divider /> : null}
          <LineEditor line={l} kind={kind} total={totals.lines[k]?.total ?? 0} onChange={(p) => patch(l.key, p)} onRemove={() => removeLine(l.key)} />
        </View>
      ))}
    </View>
  );

  const totalsBlock = (
    <View style={{ gap: 2 }}>
      {totals.discount > 0 ? <TotalRow label={t('discount_total')} value={'−' + rupees(totals.discount, { paise: 'always' })} /> : null}
      {kind === 'gst' ? <TotalRow label={t('taxable')} value={rupees(totals.taxable, { paise: 'always' })} /> : null}
      {kind === 'gst' && !inter ? <TotalRow label={t('cgst')} value={rupees(totals.cgst, { paise: 'always' })} /> : null}
      {kind === 'gst' && !inter ? <TotalRow label={t('sgst')} value={rupees(totals.sgst, { paise: 'always' })} /> : null}
      {kind === 'gst' && inter ? <TotalRow label={t('igst')} value={rupees(totals.igst, { paise: 'always' })} /> : null}
      {totals.roundOff !== 0 ? <TotalRow label={t('round_off')} value={(totals.roundOff > 0 ? '+' : '') + rupees(totals.roundOff, { paise: 'always' })} /> : null}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: space.sm }}>
        <Txt v="heading">{t('total')}</Txt>
        <Txt v="title" num testID="bill-total">{rupees(totals.grandTotal)}</Txt>
      </View>
    </View>
  );

  const payment = (
    <View style={{ gap: space.md }}>
      <Txt v="smallStrong" c={C.inkSoft}>{t('payment')}</Txt>
      <Segmented label={t('payment')} value={paid} onChange={(v) => { setPaid(v); setError(''); }}
        options={[{ value: 'full', label: t('full'), testID: 'paid-full' }, { value: 'part', label: t('part'), testID: 'paid-part' }, { value: 'udhaar', label: t('udhaar'), testID: 'paid-udhaar', activeBg: C.lenaWash, activeFg: C.lena }]} />
      {paid === 'part' ? <Field label={t('paid_now')} prefix="₹" value={paidText} onChangeText={setPaidText} keyboardType="decimal-pad" compact testID="paid-amount" /> : null}
      {paidAmount > 0 ? <Chips label={t('mode')} value={mode} onChange={setMode} options={(['cash', 'upi', 'card', 'bank'] as PayMode[]).map((m) => ({ value: m, label: t(`mode_${m}` as any) }))} testPrefix="mode" /> : null}
      {due > 0 ? (
        <Txt v="smallStrong" c={party ? C.lena : C.brandDeep}>{party ? t('to_khata', { amount: rupees(due), name: party.name }) : t('need_customer_udhaar')}</Txt>
      ) : null}
    </View>
  );

  const saveButton = (
    <View style={{ gap: space.sm }}>
      <Button title={t('save_bill')} variant="primary" size="lg" full loading={saving} onPress={save} testID="save-bill" disabled={!lines.length || savingEst || savingChl} />
      {!src && onEstimateSaved ? <Button title={t('est_save')} icon="file-document-outline" variant="secondary" full loading={savingEst} onPress={saveEstimate} testID="save-estimate" disabled={!lines.length || saving || savingChl} /> : null}
      {!src && DELIVERY_CHALLAN_LIVE && onChallanSaved ? <Button title={t('challan_save')} icon="truck-outline" variant="secondary" full loading={savingChl} onPress={saveChallan} testID="save-challan" disabled={!lines.length || saving || savingEst} /> : null}
    </View>
  );
  const estBanner = est ? (
    <View style={{ backgroundColor: C.brandWash, borderRadius: radius.md, padding: space.md }} testID="from-estimate">
      <Txt v="smallStrong" c={C.brandDeep}>{t('est_from', { no: est.number })}</Txt>
    </View>
  ) : chl ? (
    <View style={{ backgroundColor: C.brandWash, borderRadius: radius.md, padding: space.md }} testID="from-challan">
      <Txt v="smallStrong" c={C.brandDeep}>{t('challan_from', { no: chl.number })}</Txt>
    </View>
  ) : null;
  const errorText = error ? <Txt v="smallStrong" c={C.lena} accessibilityLiveRegion="polite" testID="bill-error">{error}</Txt> : null;

  const voiceSheet = VOICE_BILL_LIVE ? <VoiceBillSheet visible={voice} items={items ?? []} onAdd={addVoiceLines} onClose={() => setVoice(false)} /> : null;
  const picker = <PartyPicker visible={picking} shopId={shop.id} isAdmin={role === 'admin'} onClose={() => setPicking(false)} onPick={(p) => { setParty(p); if (!p) setPaid('full'); setError(''); }} />;
  const actions = <IconButton icon="broom" label={t('clear')} onPress={clear} />;

  if (wide) {
    return (
      <Screen title={t('new_bill')} subtitle={stateLine(shop)} onBack={onBack} backLabel={t('back')} actions={actions}>
        <View style={{ flexDirection: 'row', gap: space.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.35, gap: space.md, minWidth: 0 }}>
            {estBanner}
            {search}
            {lineList}
          </View>
          <View style={{ flex: 1, gap: space.lg, minWidth: 320 }}>
            {typeAndCustomer}
            <View style={{ backgroundColor: C.surface, borderRadius: radius.lg, padding: space.lg, gap: space.lg, borderTopWidth: 6, borderTopColor: C.mint }}>
              {totalsBlock}
              <Divider />
              {payment}
              {errorText}
              {saveButton}
            </View>
          </View>
        </View>
        {picker}{voiceSheet}
      </Screen>
    );
  }

  return (
    <Screen title={t('new_bill')} onBack={onBack} backLabel={t('back')} actions={actions}
      footer={
        <View style={{ backgroundColor: C.mint, paddingHorizontal: space.lg, paddingVertical: space.md, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <Txt v="tiny" c={C.ink}>{t('items_n', { n: lines.length })}</Txt>
            <Txt v="title" num testID="bill-total-bar">{rupees(totals.grandTotal)}</Txt>
          </View>
          <Button title={t('review_bill')} onPress={() => { setError(problem() ?? ''); setReview(true); }} disabled={!lines.length} testID="review-bill" />
        </View>
      }>
      <View style={{ gap: space.md }}>
        {estBanner}
        {typeAndCustomer}
        {search}
        {lineList}
      </View>
      {picker}{voiceSheet}
      <Sheet visible={review} title={`${t('total')} ${rupees(totals.grandTotal)}`} onClose={() => setReview(false)} closeLabel={t('edit_items')}
        footer={<View style={{ gap: space.sm }}>{errorText}{saveButton}</View>}>
        <View style={{ gap: space.lg }}>
          <Txt c={C.muted}>{`${kind === 'gst' ? t('gst_bill') : t('non_gst_bill')}  ·  ${customerName}  ·  ${t('items_n', { n: lines.length })}`}</Txt>
          {totalsBlock}
          <Divider />
          {payment}
        </View>
      </Sheet>
    </Screen>
  );
}

const stateLine = (shop: Shop) => [shop.legal_name || shop.name, shop.gstin, shop.state_code ? stateName(shop.state_code) : null].filter(Boolean).join('  ·  ');

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Txt v="small" c={C.muted}>{label}</Txt>
      <Txt v="small" num>{value}</Txt>
    </View>
  );
}

function LineEditor({ line, kind, total, onChange, onRemove }: { line: Draft; kind: BillKind; total: number; onChange: (p: Partial<Draft>) => void; onRemove: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const step = (d: number) => { const v = Math.max(0, Math.round((n(line.qty) + d) * 1000) / 1000); onChange({ qty: String(v || 1) }); };
  const input = [type.bodyStrong, { color: C.ink, backgroundColor: C.sunk, borderRadius: radius.sm, paddingHorizontal: space.sm, height: 40, textAlign: 'right' as const, fontVariant: ['tabular-nums' as const] }, Platform.OS === 'web' && ({ outlineColor: C.ink } as any)];
  const meta = [line.disc && n(line.disc) ? `−${line.disc}%` : null, kind === 'gst' ? `GST ${line.gst}%${line.incl ? '' : ' +'}` : null].filter(Boolean).join('  ·  ');
  return (
    <View style={{ padding: space.md, gap: space.sm }} testID={`line-${line.name}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Txt v="bodyStrong" style={{ flex: 1 }} numberOfLines={2}>{line.name}</Txt>
        <IconButton icon="close" label={`${t('remove')} ${line.name}`} onPress={onRemove} size={18} c={C.muted} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <IconButton icon="minus" label={`${t('qty')} −1`} onPress={() => step(-1)} size={18} />
          <TextInput accessibilityLabel={`${t('qty')} ${line.name}`} value={line.qty} onChangeText={(v) => onChange({ qty: v })} keyboardType="decimal-pad" selectTextOnFocus style={[...input, { width: 64, textAlign: 'center' }]} testID={`qty-${line.name}`} />
          <IconButton icon="plus" label={`${t('qty')} +1`} onPress={() => step(1)} size={18} />
        </View>
        <Txt v="small" c={C.muted}>{line.unit}  ×</Txt>
        <TextInput accessibilityLabel={`${t('rate')} ${line.name}`} value={line.rate} onChangeText={(v) => onChange({ rate: v })} keyboardType="decimal-pad" placeholder="₹" placeholderTextColor={C.faint} selectTextOnFocus style={[...input, { width: 96 }]} testID={`rate-${line.name}`} />
        <Txt v="bodyStrong" num style={{ flex: 1, textAlign: 'right', minWidth: 80 }}>{rupees(total)}</Txt>
      </View>
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, alignSelf: 'flex-start', minHeight: 28 }}>
        <Icon name={open ? 'chevron-up' : 'tune-variant'} size={16} c={C.muted} />
        <Txt v="tiny" c={C.muted}>{meta || `${t('discount')}${kind === 'gst' ? ' · GST' : ''}`}</Txt>
      </Pressable>
      {open ? (
        <View style={{ gap: space.md, paddingTop: space.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Txt v="small" c={C.inkSoft} style={{ width: 70 }}>{t('discount')}</Txt>
            <TextInput accessibilityLabel={`${t('discount')} ${line.name}`} value={line.disc} onChangeText={(v) => onChange({ disc: v })} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={C.faint} style={[...input, { width: 72 }]} />
          </View>
          {kind === 'gst' ? (
            <>
              <Chips label={t('gst_pct')} value={line.gst} onChange={(g) => onChange({ gst: g })} options={GST_RATES.map((r) => ({ value: r, label: `${r}%` }))} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <Switch value={line.incl} onValueChange={(v) => onChange({ incl: v })} accessibilityLabel={t('price_incl')} trackColor={{ true: C.ink, false: C.line }} />
                <Txt v="small">{t('price_incl')}</Txt>
              </View>
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
