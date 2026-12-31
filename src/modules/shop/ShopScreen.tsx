import React, { useEffect, useState } from 'react';
import { View, Linking } from 'react-native';
import { Screen, Group, Divider, Row, Txt, Button, IconButton, Field, Segmented, useToast, useConfirm, useLayout, color as C, space } from '../../ui';
import { useI18n } from '../../lib/i18n';
import { useQuery, invalidate } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { isValidGstin } from '../../lib/gstin';
import { INVENTORY_LIVE } from '../../lib/features';
import { shareText } from '../../lib/share';
import { StatePicker } from '../parties/StatePicker';
import { Shop, Role, listMembers, removeMember, newJoinCode, prettyCode, updateShop } from './api';

export function ShopScreen({ shop, role, email, onChanged, onSignOut, onGstReport, onReports, onInventory, onPlans }: {
  shop: Shop; role: Role; email: string; onChanged: () => Promise<void>; onSignOut: () => void; onGstReport: () => void; onReports: () => void; onInventory?: () => void; onPlans: () => void;
}) {
  const { t, lang, setLang } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const { wide } = useLayout();
  const isAdmin = role === 'admin';
  const members = useQuery(isAdmin ? `shop:members:${shop.id}` : null, listMembers);

  const [f, setF] = useState(() => pick(shop));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { setF(pick(shop)); }, [shop]);
  const dirty = JSON.stringify(f) !== JSON.stringify(pick(shop));
  const set = (k: keyof ReturnType<typeof pick>) => (v: string) => { setF({ ...f, [k]: v }); setErrors({ ...errors, [k]: '' }); };

  const save = async () => {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = t('need_name');
    if (f.gstin.trim() && !isValidGstin(f.gstin)) e.gstin = t('gstin_bad');
    if (!/^[A-Z0-9]{1,4}$/.test(f.invoice_prefix)) e.invoice_prefix = t('prefix_hint', { example: 'INV/26-27/0001' });
    if (!/^[A-Z0-9]{1,4}$/.test(f.bill_prefix)) e.bill_prefix = t('prefix_hint', { example: 'B/26-27/0001' });
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    setBusy(true);
    try {
      const gstin = f.gstin.trim().toUpperCase() || null;
      await updateShop(shop.id, {
        name: f.name.trim(), legal_name: f.legal_name.trim() || null, gstin, address: f.address.trim() || null, phone: f.phone.trim() || null,
        state_code: f.state_code || (gstin ? gstin.slice(0, 2) : null), upi_id: f.upi_id.trim() || null,
        invoice_prefix: f.invoice_prefix, bill_prefix: f.bill_prefix, bill_footer: f.bill_footer.trim() || null,
      });
      await onChanged();
      toast.ok(t('saved'));
    } catch (err) { toast.error(friendlyError(err)); } finally { setBusy(false); }
  };

  const code = prettyCode(shop.join_code);
  const url = typeof window !== 'undefined' && window.location ? `${window.location.origin}/app` : 'MyDukanBook';
  const regen = async () => {
    const a = await confirm({ title: t('new_code'), body: t('new_code_body'), confirm: t('new_code'), cancel: t('cancel') });
    if (!a.ok) return;
    try { await newJoinCode(); await onChanged(); } catch (e) { toast.error(friendlyError(e)); }
  };
  const kick = async (id: string, mail: string) => {
    const a = await confirm({ title: t('remove_member', { email: mail }), body: t('remove_member_body'), confirm: t('remove'), cancel: t('cancel'), danger: true });
    if (!a.ok) return;
    try { await removeMember(id); invalidate('shop'); } catch (e) { toast.error(friendlyError(e)); }
  };

  const details = (
    <Group title={t('shop_details')}>
      <View style={{ padding: space.lg }}>
        <Txt v="small" c={C.muted} style={{ marginBottom: space.md }}>{isAdmin ? t('shop_details_body') : t('only_owner')}</Txt>
        <Field label={t('shop_name')} value={f.name} onChangeText={set('name')} error={errors.name || null} editable={isAdmin} testID="shop-name-edit" />
        <Field label={t('legal_name')} hint={t('legal_name_hint')} value={f.legal_name} onChangeText={set('legal_name')} editable={isAdmin} />
        <Field label={`${t('gstin')} (${t('optional')})`} value={f.gstin} onChangeText={(v) => set('gstin')(v.toUpperCase())} autoCapitalize="characters" maxLength={15} placeholder="27ABCDE1234F1Z5" error={errors.gstin || null} editable={isAdmin} testID="shop-gstin" />
        <StatePicker label={t('state_label')} value={f.state_code || (f.gstin.length >= 2 && /^\d\d/.test(f.gstin) ? f.gstin.slice(0, 2) : null)} onChange={(c) => isAdmin && setF({ ...f, state_code: c ?? '' })} />
        <Field label={t('address')} value={f.address} onChangeText={set('address')} multiline editable={isAdmin} testID="shop-address" />
        <Field label={t('phone')} value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" editable={isAdmin} />
        <Field label={t('upi_id')} hint={t('upi_hint')} value={f.upi_id} onChangeText={set('upi_id')} autoCapitalize="none" placeholder="name@upi" editable={isAdmin} />
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1 }}><Field label={t('prefix_gst')} value={f.invoice_prefix} onChangeText={(v) => set('invoice_prefix')(v.toUpperCase().replace(/[^A-Z0-9]/g, ''))} maxLength={4} error={errors.invoice_prefix || null} editable={isAdmin} /></View>
          <View style={{ flex: 1 }}><Field label={t('prefix_bill')} value={f.bill_prefix} onChangeText={(v) => set('bill_prefix')(v.toUpperCase().replace(/[^A-Z0-9]/g, ''))} maxLength={4} error={errors.bill_prefix || null} editable={isAdmin} /></View>
        </View>
        <Field label={t('footer')} value={f.bill_footer} onChangeText={set('bill_footer')} placeholder={t('footer_ph')} editable={isAdmin} />
        {isAdmin ? <Button title={t('save')} full loading={busy} disabled={!dirty} onPress={save} testID="shop-save" /> : null}
      </View>
    </Group>
  );

  const side = (
    <View style={{ gap: space.md }}>
      {isAdmin ? (
        <Group title={t('join_code_title')}>
          <View style={{ padding: space.lg, gap: space.md }}>
            <Txt v="small" c={C.muted}>{t('join_code_body')}</Txt>
            <Txt v="display" num testID="join-code-value" selectable>{code}</Txt>
            <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
              <Button title={t('share_code')} icon="share-variant-outline" size="sm" onPress={async () => { const r = await shareText(t('join_invite', { shop: shop.name, url, code }), shop.name); if (r === 'copied') toast.ok(t('copied')); }} />
              <Button title={t('new_code')} icon="refresh" size="sm" variant="secondary" onPress={regen} />
            </View>
          </View>
        </Group>
      ) : null}
      {isAdmin ? (
        <Group title={t('staff_title')}>
          <View style={{ paddingHorizontal: space.lg, paddingTop: space.md }}><Txt v="small" c={C.muted}>{t('staff_body')}</Txt></View>
          {(members.data ?? []).map((m, i) => (
            <View key={m.id}>
              {i > 0 ? <Divider inset={space.lg} /> : null}
              <Row title={m.email} subtitle={m.role === 'admin' ? t('owner') : t('staff')} right={m.role === 'staff' ? <IconButton icon="account-remove-outline" label={t('remove_member', { email: m.email })} onPress={() => kick(m.id, m.email)} c={C.lena} /> : undefined} />
            </View>
          ))}
        </Group>
      ) : null}
      <Group title={t('reports')}>
        {INVENTORY_LIVE && onInventory ? <Row title={t('inv_title')} icon="warehouse" onPress={onInventory} chevron testID="open-inventory" /> : null}
        <Row title={t('reports')} icon="chart-box-outline" onPress={onReports} chevron testID="open-reports" />
        <Row title={t('gst_report')} icon="file-chart-outline" onPress={onGstReport} chevron testID="open-gst-report" />
        <Row title={t('plan_title')} icon="crown-outline" onPress={onPlans} chevron testID="open-plans" />
        <Row title={t('services_title')} icon="storefront-outline" onPress={() => Linking.openURL('https://mydukanbook.pages.dev/services/')} chevron testID="open-services" />
        <Row title={t('suggest_feature')} icon="lightbulb-outline" onPress={() => Linking.openURL('https://mydukanbook.pages.dev/ideas/')} chevron testID="open-ideas" />
      </Group>
      <Group title={t('account')}>
        <View style={{ padding: space.lg, gap: space.md }}>
          <Segmented label={t('language')} value={lang} onChange={setLang} options={[{ value: 'en', label: t('english') }, { value: 'hi', label: t('hindi') }]} />
          <Txt v="small" c={C.muted}>{t('signed_in_as', { email })}{'  ·  '}{isAdmin ? t('owner') : t('staff')}</Txt>
          <Button title={t('sign_out')} variant="secondary" icon="logout" onPress={onSignOut} style={{ alignSelf: 'flex-start' }} />
        </View>
      </Group>
    </View>
  );

  return (
    <Screen title={t('shop_title')} subtitle={shop.name}>
      {wide ? (
        <View style={{ flexDirection: 'row', gap: space.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.3 }}>{details}</View>
          <View style={{ flex: 1, minWidth: 300 }}>{side}</View>
        </View>
      ) : <>{side}{details}</>}
    </Screen>
  );
}

const pick = (s: Shop) => ({
  name: s.name ?? '', legal_name: s.legal_name ?? '', gstin: s.gstin ?? '', state_code: s.state_code ?? '', address: s.address ?? '',
  phone: s.phone ?? '', upi_id: s.upi_id ?? '', invoice_prefix: s.invoice_prefix ?? 'INV', bill_prefix: s.bill_prefix ?? 'B', bill_footer: s.bill_footer ?? '',
});
