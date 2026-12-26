import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Screen, Group, Divider, Row, Button, Field, Chips, Segmented, Loading, Empty, ErrorBox, Txt, color as C, space, useLayout } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { rupees, shortDate, todayIST, monthRange } from '../../lib/format';
import { Invoice, listBills } from './api';
import { Estimate, listEstimates } from './estimates';
import { Challan, listChallans } from './challans';
import { DELIVERY_CHALLAN_LIVE } from '../../lib/features';

type Range = 'today' | 'month' | 'all';
type BillsView = 'bills' | 'estimates' | 'challans';

export function BillsScreen({ shopId, onNew, onOpen, onGstReport, onOpenEstimate, onOpenChallan }: { shopId: string; onNew: () => void; onOpen: (inv: Invoice) => void; onGstReport?: () => void; onOpenEstimate?: (e: Estimate) => void; onOpenChallan?: (c: Challan) => void }) {
  const t = useT();
  const { wide } = useLayout();
  const [view, setView] = useState<BillsView>('bills');
  const [range, setRange] = useState<Range>('month');
  const [q, setQ] = useState('');
  const today = todayIST();
  const f = range === 'today' ? { from: today, to: today } : range === 'month' ? monthRange(today) : {};
  const { data, loading, error, reload, refreshing } = useQuery(`bills:${shopId}:${range}:${q.trim()}`, () => listBills(shopId, { ...f, search: q, limit: 200 }));
  const showChallans = DELIVERY_CHALLAN_LIVE && !!onOpenChallan;
  const toggleOpts = [
    { value: 'bills' as BillsView, label: t('est_tab_bills'), testID: 'view-bills' },
    ...(onOpenEstimate ? [{ value: 'estimates' as BillsView, label: t('est_list'), testID: 'view-estimates' }] : []),
    ...(showChallans ? [{ value: 'challans' as BillsView, label: t('challan_list'), testID: 'view-challans' }] : []),
  ];
  const toggle = toggleOpts.length > 1 ? (
    <Segmented label={t('bills_title')} value={view} onChange={(v) => { setView(v); setQ(''); }} options={toggleOpts} />
  ) : null;

  const total = useMemo(() => (data ?? []).filter((b) => b.status === 'issued').reduce((s, b) => s + b.grand_total, 0), [data]);
  const count = (data ?? []).filter((b) => b.status === 'issued').length;
  if (view === 'estimates' && onOpenEstimate) return <EstimatesList shopId={shopId} toggle={toggle} onNew={onNew} onOpen={onOpenEstimate} />;
  if (view === 'challans' && onOpenChallan) return <ChallansList shopId={shopId} toggle={toggle} onNew={onNew} onOpen={onOpenChallan} />;

  return (
    <Screen title={t('bills_title')} onRefresh={reload} refreshing={refreshing}
      subtitle={data ? `${count === 1 ? t('home_bills_1') : t('home_bills_n', { n: count })}  ·  ${rupees(total)}` : undefined}
      actions={
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {onGstReport && wide ? <Button title={t('gst_report')} variant="secondary" icon="file-chart-outline" onPress={onGstReport} /> : null}
          <Button title={t('new_bill')} icon="plus" size={wide ? 'md' : 'sm'} onPress={onNew} testID="bills-new" />
        </View>
      }>
      {toggle}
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

function EstimatesList({ shopId, toggle, onNew, onOpen }: { shopId: string; toggle: React.ReactNode; onNew: () => void; onOpen: (e: Estimate) => void }) {
  const t = useT();
  const { wide } = useLayout();
  const [q, setQ] = useState('');
  const { data, loading, error, reload, refreshing } = useQuery(`estimates:${shopId}:${q.trim()}`, () => listEstimates(shopId, q));
  return (
    <Screen title={t('est_list')} onRefresh={reload} refreshing={refreshing}
      actions={<Button title={t('new_bill')} icon="plus" size={wide ? 'md' : 'sm'} onPress={onNew} testID="bills-new" />}>
      {toggle}
      <Field label={t('search')} value={q} onChangeText={setQ} placeholder={t('est_search')} compact returnKeyType="search" testID="est-search" />
      {error ? <ErrorBox message={friendlyError(error)} onRetry={reload} retryLabel={t('retry')} /> : null}
      {loading && !data ? <Loading label={t('loading')} /> : data && data.length === 0 ? (
        <Empty icon="file-document-outline" title={t('est_none')} body={t('est_none_body')} action={{ title: t('new_bill'), onPress: onNew }} />
      ) : (
        <Group>
          {(data ?? []).map((e, i) => (
            <View key={e.id}>
              {i > 0 ? <Divider inset={space.lg} /> : null}
              <Row testID={`est-${e.number}`} title={e.buyer_name || t('walk_in')} subtitle={[e.number, shortDate(e.estimate_date)].join('  ·  ')} onPress={() => onOpen(e)} chevron
                rightText={rupees(e.grand_total)} rightColor={C.ink}
                rightSub={e.status === 'billed' ? t('est_billed', { no: e.invoice_number ?? '' }) : t('est_open')}
                accessibilityLabel={`${e.buyer_name || t('walk_in')}, ${e.number}, ${rupees(e.grand_total)}`} />
            </View>
          ))}
        </Group>
      )}
    </Screen>
  );
}

function ChallansList({ shopId, toggle, onNew, onOpen }: { shopId: string; toggle: React.ReactNode; onNew: () => void; onOpen: (c: Challan) => void }) {
  const t = useT();
  const { wide } = useLayout();
  const [q, setQ] = useState('');
  const { data, loading, error, reload, refreshing } = useQuery(`challans:${shopId}:${q.trim()}`, () => listChallans(shopId, q));
  return (
    <Screen title={t('challan_list')} onRefresh={reload} refreshing={refreshing}
      actions={<Button title={t('new_bill')} icon="plus" size={wide ? 'md' : 'sm'} onPress={onNew} testID="bills-new" />}>
      {toggle}
      <Field label={t('search')} value={q} onChangeText={setQ} placeholder={t('challan_search')} compact returnKeyType="search" testID="challan-search" />
      {error ? <ErrorBox message={friendlyError(error)} onRetry={reload} retryLabel={t('retry')} /> : null}
      {loading && !data ? <Loading label={t('loading')} /> : data && data.length === 0 ? (
        <Empty icon="truck-outline" title={t('challan_none')} body={t('challan_none_body')} action={{ title: t('new_bill'), onPress: onNew }} />
      ) : (
        <Group>
          {(data ?? []).map((c, i) => (
            <View key={c.id}>
              {i > 0 ? <Divider inset={space.lg} /> : null}
              <Row testID={`challan-${c.number}`} title={c.buyer_name || t('walk_in')} subtitle={[c.number, shortDate(c.challan_date)].join('  ·  ')} onPress={() => onOpen(c)} chevron
                rightText={rupees(c.grand_total)} rightColor={C.ink}
                rightSub={c.status === 'billed' ? t('challan_billed', { no: c.invoice_number ?? '' }) : t('challan_open')}
                accessibilityLabel={`${c.buyer_name || t('walk_in')}, ${c.number}, ${rupees(c.grand_total)}`} />
            </View>
          ))}
        </Group>
      )}
    </Screen>
  );
}
