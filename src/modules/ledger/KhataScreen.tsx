import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Screen, Group, Divider, Row, Txt, Button, Field, Segmented, Loading, Empty, ErrorBox, useLayout, color as C, space, radius } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { rupees, shortDate } from '../../lib/format';
import { PartyFormSheet } from '../parties/PartyForm';
import { Balance, listBalances } from './api';

export function balanceTone(b: number) { return b > 0 ? C.lena : b < 0 ? C.mila : C.muted; }

export function KhataScreen({ shopId, isAdmin, onOpen }: { shopId: string; isAdmin: boolean; onOpen: (partyId: string) => void }) {
  const t = useT();
  const { wide } = useLayout();
  const { data, loading, error, reload, refreshing } = useQuery(`khata:${shopId}`, () => listBalances(shopId));
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'customer' | 'supplier'>('customer');
  const [adding, setAdding] = useState(false);

  const totals = useMemo(() => {
    let get = 0, give = 0, nGet = 0;
    for (const b of data ?? []) { if (b.balance > 0) { get += b.balance; nGet++; } else give -= b.balance; }
    return { get, give, nGet };
  }, [data]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data ?? []).filter((b) => b.kind === kind && (!s || b.name.toLowerCase().includes(s) || (b.phone ?? '').includes(s)))
      .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance) || a.name.localeCompare(b.name));
  }, [data, q, kind]);

  return (
    <Screen title={t('khata_title')} onRefresh={reload} refreshing={refreshing}
      actions={<Button title={t('add_party')} icon="account-plus-outline" size={wide ? 'md' : 'sm'} onPress={() => setAdding(true)} testID="khata-add" />}>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Total label={t('total_get')} value={totals.get} tone={C.lena} wash={C.lenaWash} testID="khata-total-get" />
        <Total label={t('total_give')} value={totals.give} tone={C.mila} wash={C.milaWash} />
      </View>
      <Segmented label={t('party_type')} value={kind} onChange={setKind} options={[{ value: 'customer', label: t('customers') }, { value: 'supplier', label: t('suppliers') }]} />
      <Field label={t('search')} value={q} onChangeText={setQ} placeholder={t('search_party')} compact returnKeyType="search" testID="khata-search" />
      {error ? <ErrorBox message={friendlyError(error)} onRetry={reload} retryLabel={t('retry')} /> : null}
      {loading && !data ? <Loading label={t('loading')} /> : shown.length === 0 && !q ? (
        <Empty icon="book-open-variant" title={t('khata_empty')} body={t('khata_empty_body')} action={{ title: t('add_party'), onPress: () => setAdding(true) }} />
      ) : (
        <Group>
          {shown.map((b, i) => <View key={b.party_id}>{i > 0 ? <Divider inset={space.lg} /> : null}<PartyRow b={b} onPress={() => onOpen(b.party_id)} /></View>)}
        </Group>
      )}
      <PartyFormSheet visible={adding} shopId={shopId} isAdmin={isAdmin} onClose={() => setAdding(false)} onSaved={(p) => { setAdding(false); onOpen(p.id); }} />
    </Screen>
  );
}

function Total({ label, value, tone, wash, testID }: { label: string; value: number; tone: string; wash: string; testID?: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: wash, borderRadius: radius.lg, padding: space.lg, gap: 2 }}>
      <Txt v="small" c={tone}>{label}</Txt>
      <Txt v="title" c={tone} num testID={testID}>{rupees(value)}</Txt>
    </View>
  );
}

function PartyRow({ b, onPress }: { b: Balance; onPress: () => void }) {
  const t = useT();
  const label = b.balance > 0 ? t('you_get') : b.balance < 0 ? t('you_give') : t('settled');
  return (
    <Row testID={`party-${b.name}`} title={b.name} subtitle={[b.phone, b.last_entry_date ? shortDate(b.last_entry_date) : null].filter(Boolean).join('  ·  ')}
      onPress={onPress} chevron rightText={rupees(Math.abs(b.balance))} rightColor={balanceTone(b.balance)} rightSub={label}
      accessibilityLabel={`${b.name}, ${label} ${rupees(Math.abs(b.balance))}`} />
  );
}
