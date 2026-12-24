import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Screen, Group, Divider, Row, Button, Field, Chips, Loading, Empty, ErrorBox, Txt, color as C, space, useLayout } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { rupees, shortDate, todayIST, monthRange } from '../../lib/format';
import { Invoice, listBills } from './api';

type Range = 'today' | 'month' | 'all';

export function BillsScreen({ shopId, onNew, onOpen, onGstReport }: { shopId: string; onNew: () => void; onOpen: (inv: Invoice) => void; onGstReport?: () => void }) {
  const t = useT();
  const { wide } = useLayout();
  const [range, setRange] = useState<Range>('month');
  const [q, setQ] = useState('');
  const today = todayIST();
  const f = range === 'today' ? { from: today, to: today } : range === 'month' ? monthRange(today) : {};
  const { data, loading, error, reload, refreshing } = useQuery(`bills:${shopId}:${range}:${q.trim()}`, () => listBills(shopId, { ...f, search: q, limit: 200 }));

  const total = useMemo(() => (data ?? []).filter((b) => b.status === 'issued').reduce((s, b) => s + b.grand_total, 0), [data]);
  const count = (data ?? []).filter((b) => b.status === 'issued').length;

  return (
    <Screen title={t('bills_title')} onRefresh={reload} refreshing={refreshing}
      subtitle={data ? `${count === 1 ? t('home_bills_1') : t('home_bills_n', { n: count })}  ·  ${rupees(total)}` : undefined}
      actions={
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {onGstReport && wide ? <Button title={t('gst_report')} variant="secondary" icon="file-chart-outline" onPress={onGstReport} /> : null}
          <Button title={t('new_bill')} icon="plus" size={wide ? 'md' : 'sm'} onPress={onNew} testID="bills-new" />
        </View>
      }>
      <Field label={t('search')} value={q} onChangeText={setQ} placeholder={t('search_bills')} compact returnKeyType="search" testID="bills-search" />
      <Chips label={t('date')} value={range} onChange={setRange} options={[{ value: 'today', label: t('f_today') }, { value: 'month', label: t('f_month') }, { value: 'all', label: t('f_all') }]} testPrefix="range" />
      {error ? <ErrorBox message={friendlyError(error)} onRetry={reload} retryLabel={t('retry')} /> : null}
      {loading && !data ? <Loading label={t('loading')} /> : data && data.length === 0 ? (
        <Empty icon="receipt-text-outline" title={t('no_bills')} body={t('no_bills_body')} action={{ title: t('new_bill'), onPress: onNew }} />
      ) : (
        <Group>
          {(data ?? []).map((b, i) => <View key={b.id}>{i > 0 ? <Divider inset={space.lg} /> : null}<BillRow bill={b} onPress={() => onOpen(b)} /></View>)}
        </Group>
      )}
      {onGstReport && !wide ? <Button title={t('gst_report')} variant="ghost" icon="file-chart-outline" onPress={onGstReport} style={{ alignSelf: 'center' }} /> : null}
    </Screen>
  );
}

export function BillRow({ bill: b, onPress }: { bill: Invoice; onPress: () => void }) {
  const t = useT();
  const due = Math.round((b.grand_total - b.paid_amount) * 100) / 100;
  const cancelled = b.status === 'cancelled';
  const sub = [b.number, shortDate(b.invoice_date), b.kind === 'gst' ? 'GST' : null].filter(Boolean).join('  ·  ');
  return (
    <Row testID={`bill-${b.number}`} title={b.buyer_name || t('walk_in')} subtitle={sub} onPress={onPress} chevron
      rightText={rupees(b.grand_total)} rightColor={cancelled ? C.faint : C.ink}
      rightSub={cancelled ? t('cancelled') : due > 0 ? t('due_amount', { amount: rupees(due) }) : t('paid')}
      accessibilityLabel={`${b.buyer_name || t('walk_in')}, ${b.number}, ${rupees(b.grand_total)}, ${cancelled ? t('cancelled') : due > 0 ? t('due_amount', { amount: rupees(due) }) : t('paid')}`} />
  );
}
