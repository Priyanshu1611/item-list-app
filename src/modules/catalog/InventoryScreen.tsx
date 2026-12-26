import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Screen, Group, Divider, Row, Txt, Button, Chips, Loading, Empty, ErrorBox, color as C, space, radius, useLayout } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { rupees, todayIST } from '../../lib/format';
import { downloadText } from '../../lib/fileio';
import type { Role } from '../shop/api';
import { Item, listItems, isLowStock, isOutOfStock } from './api';
import { stockToCsv } from './itemsCsv';
import { StockSheet } from './StockSheet';
import { InventorySetupSheet } from './InventorySetupSheet';

type Filter = 'all' | 'low' | 'out';

/** Inventory overview: stock value, low/out counts, per-item quantities and history. */
export function InventoryScreen({ shopId, role, onBack }: { shopId: string; role: Role; onBack: () => void }) {
  const t = useT();
  const { wide } = useLayout();
  const isAdmin = role === 'admin';
  const { data, loading, error, reload, refreshing } = useQuery(`stock:items:${shopId}:${role}`, () => listItems(shopId, role));
  const [filter, setFilter] = useState<Filter>('all');
  const [sel, setSel] = useState<Item | null>(null);
  const [setup, setSetup] = useState(false);

  const tracked = useMemo(() => (data ?? []).filter((i) => i.track_stock), [data]);
  const summary = useMemo(() => {
    let value = 0, low = 0, out = 0;
    for (const i of tracked) {
      if (isAdmin && i.buying_price != null) value += i.stock_qty * i.buying_price;
      if (isOutOfStock(i)) out++; else if (isLowStock(i)) low++;
    }
    return { value, low, out, count: tracked.length };
  }, [tracked, isAdmin]);
  const shown = useMemo(() => tracked.filter((i) => filter === 'all' || (filter === 'out' ? isOutOfStock(i) : isLowStock(i) && !isOutOfStock(i))), [tracked, filter]);

  const exportCsv = () => downloadText(`stock-${todayIST()}.csv`, stockToCsv(tracked, { withValue: isAdmin }));

  const stat = (label: string, value: string, tone: string = C.ink) => (
    <View style={{ flex: 1, backgroundColor: C.surface, borderRadius: radius.lg, padding: space.md, gap: 2, minWidth: 120 }}>
      <Txt v="tiny" c={C.muted}>{label}</Txt>
      <Txt v="title" c={tone} num>{value}</Txt>
    </View>
  );

  return (
    <Screen title={t('inv_title')} onBack={onBack} backLabel={t('back')} onRefresh={reload} refreshing={refreshing}
      actions={tracked.length ? <Button title={t('export_excel')} icon="file-download-outline" size={wide ? 'md' : 'sm'} variant="secondary" onPress={exportCsv} testID="stock-export" /> : null}>
      {error ? <ErrorBox message={friendlyError(error)} onRetry={reload} retryLabel={t('retry')} /> : null}
      {loading && !data ? <Loading label={t('loading')} /> : !tracked.length ? (
        (data?.length ? (
          <Empty icon="package-variant" title={t('inv_empty')} body={t('inv_empty_body')}
            action={{ title: t('inv_track_all'), onPress: () => setSetup(true) }} />
        ) : (
          <Empty icon="package-variant" title={t('inv_no_items')} body={t('inv_no_items_body')} />
        ))
      ) : (
        <View style={{ gap: space.lg }}>
          <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
            {isAdmin ? stat(t('inv_value'), rupees(summary.value)) : stat(t('inv_items'), String(summary.count))}
            {stat(t('inv_low'), String(summary.low), summary.low ? C.lena : C.ink)}
            {stat(t('inv_out'), String(summary.out), summary.out ? C.lena : C.ink)}
          </View>
          <Chips label={t('show')} value={filter} onChange={setFilter} testPrefix="stock-filter"
            options={[{ value: 'all', label: t('inv_f_all') }, { value: 'low', label: t('inv_f_low') }, { value: 'out', label: t('inv_f_out') }]} />
          {!shown.length ? <Empty icon="check-circle-outline" title={t('inv_none_here')} body={t('inv_none_here_body')} /> : (
            <Group>
              {shown.map((i, idx) => {
                const badge = isOutOfStock(i) ? t('stk_out') : isLowStock(i) ? t('stk_low') : null;
                const sub = [isAdmin && i.buying_price != null ? t('inv_value_each', { amount: rupees(i.stock_qty * i.buying_price) }) : null, badge].filter(Boolean).join('  ·  ');
                return (
                  <View key={i.id}>
                    {idx > 0 ? <Divider inset={space.lg} /> : null}
                    <Row testID={`stock-${i.name}`} title={i.name} subtitle={sub || undefined} onPress={() => setSel(i)} chevron
                      rightText={`${i.stock_qty} ${i.unit}`} />
                  </View>
                );
              })}
            </Group>
          )}
        </View>
      )}
      <StockSheet item={sel ? (data ?? []).find((i) => i.id === sel.id) ?? sel : null} onClose={() => setSel(null)} onChanged={reload} />
      <InventorySetupSheet visible={setup} items={data ?? []} onClose={() => setSetup(false)} onDone={() => { setSetup(false); reload(); }} />
    </Screen>
  );
}
