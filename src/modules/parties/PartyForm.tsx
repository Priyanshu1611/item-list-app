import React, { useState } from 'react';
import { View } from 'react-native';
import { Field, Button, Segmented, Txt, Sheet, useToast, color as C, space } from '../../ui';
import { useT } from '../../lib/i18n';
import { friendlyError } from '../../lib/errors';
import { parseAmount } from '../../lib/format';
import { invalidate } from '../../lib/query';
import { isValidGstin } from '../../lib/gstin';
import { StatePicker } from './StatePicker';
import { Party, PartyKind, createParty, updateParty } from './api';

export function PartyFormSheet({ visible, shopId, party, isAdmin, initialName, initialKind, onClose, onSaved }: {
  visible: boolean; shopId: string; party?: Party | null; isAdmin: boolean; initialName?: string; initialKind?: PartyKind;
  onClose: () => void; onSaved: (p: Party) => void;
}) {
  const t = useT();
  const toast = useToast();
  const [kind, setKind] = useState<PartyKind>(party?.kind ?? initialKind ?? 'customer');
  const [name, setName] = useState(party?.name ?? initialName ?? '');
  const [phone, setPhone] = useState(party?.phone ?? '');
  const [gstin, setGstin] = useState(party?.gstin ?? '');
  const [state, setState] = useState<string | null>(party?.state_code ?? null);
  const [address, setAddress] = useState(party?.address ?? '');
  const [opening, setOpening] = useState(party?.opening_balance ? String(party.opening_balance) : '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  React.useEffect(() => {
    if (visible) {
      setKind(party?.kind ?? initialKind ?? 'customer'); setName(party?.name ?? initialName ?? ''); setPhone(party?.phone ?? '');
      setGstin(party?.gstin ?? ''); setState(party?.state_code ?? null); setAddress(party?.address ?? '');
      setOpening(party?.opening_balance ? String(party.opening_balance) : ''); setErrors({});
    }
  }, [visible, party, initialName, initialKind]);

  const save = async () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = t('name_needed');
    const digits = phone.replace(/\D/g, '');
    if (phone.trim() && !(digits.length === 10 || (digits.length === 12 && digits.startsWith('91')))) e.phone = t('phone_bad');
    if (gstin.trim() && !isValidGstin(gstin)) e.gstin = t('gstin_bad');
    const ob = opening.trim() ? parseAmount(opening) : 0;
    if (ob === null || Number.isNaN(ob)) e.opening = t('amount_needed');
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const g = gstin.trim().toUpperCase() || null;
      const input = { kind, name: name.trim(), phone: phone.trim() || null, gstin: g, state_code: state ?? (g ? g.slice(0, 2) : null), address: address.trim() || null,
        ...(party && !isAdmin ? {} : { opening_balance: ob ?? 0 }) };
      const saved = party ? await updateParty(party.id, input) : await createParty(shopId, input);
      invalidate('parties', 'khata');
      onSaved(saved);
    } catch (err) { toast.error(friendlyError(err)); } finally { setBusy(false); }
  };

  return (
    <Sheet visible={visible} title={party ? t('edit_party') : t('add_party')} onClose={onClose} closeLabel={t('close')}
      footer={<Button title={t('save')} full size="lg" loading={busy} onPress={save} testID="party-save" />}>
      <View style={{ marginBottom: space.lg }}>
        <Segmented label={t('party_type')} value={kind} onChange={setKind} options={[{ value: 'customer', label: t('customer_one') }, { value: 'supplier', label: t('supplier_one') }]} />
      </View>
      <Field label={t('party_name')} value={name} onChangeText={setName} error={errors.name} autoCapitalize="words" autoFocus={!party} testID="party-name" />
      <Field label={`${t('phone')} (${t('optional')})`} value={phone} onChangeText={setPhone} error={errors.phone} keyboardType="phone-pad" autoComplete="tel" placeholder="98xxxxxxxx" testID="party-phone" />
      {!party || isAdmin ? (
        <Field label={`${t('opening_balance')} (${t('optional')})`} prefix="₹" value={opening} onChangeText={setOpening} error={errors.opening} keyboardType="numbers-and-punctuation" hint={t('opening_hint')} testID="party-opening" />
      ) : null}
      <Field label={`${t('gstin')} (${t('optional')})`} value={gstin} onChangeText={(v) => setGstin(v.toUpperCase())} error={errors.gstin} autoCapitalize="characters" autoCorrect={false} maxLength={15} placeholder="27ABCDE1234F1Z5" />
      <StatePicker label={`${t('state')} (${t('optional')})`} value={state} onChange={setState} />
      <Field label={`${t('address')} (${t('optional')})`} value={address} onChangeText={setAddress} multiline />
      {party && !isAdmin ? <Txt v="small" c={C.muted}>{t('only_owner')}</Txt> : null}
    </Sheet>
  );
}
