import React from 'react';
import { View } from 'react-native';
import { Screen, Group, Divider, Row, Txt, Button, useLayout, color as C, space, radius } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery, invalidate } from '../../lib/query';
import { rupees, todayIST } from '../../lib/format';
import { INVENTORY_LIVE } from '../../lib/features';
import type { Shop } from '../shop/api';
import { listBills, Invoice } from '../billing/api';
import { BillRow } from '../billing/BillsScreen';
import { listBalances, manualReceipts } from '../ledger/api';
import { listItems, isLowStock, isOutOfStock } from '../catalog/api';
import { PlanMeter } from '../plan/PlanMeter';
import { InstallButton } from '../install/InstallButton';

/**
 * The one screen that reads both billing and khata. It only calls their public APIs;
 * neither module knows about the other.
 */
export function HomeScreen({ shop, isAdmin, onNewBill, onOpenBill, onAllBills, onKhata, onShopDetails, onPlans, onInventory }: {
  shop: Shop; isAdmin: boolean; onNewBill: () => void; onOpenBill: (inv: Invoice) => void; onAllBills: () => void; onKhata: () => void; onShopDetails: () => void; onPlans: () => void; onInventory?: () => void;
}) {
  const t = useT();
  const { wide } = useLayout();
  const today = todayIST();
  const bills = useQuery(`home:bills:${shop.id}:${today}`, () => listBills(shop.id, { from: today, to: today, limit: 200 }));
  const khata = useQuery(`home:khata:${shop.id}`, () => listBalances(shop.id));
  const got = useQuery(`home:got:${shop.id}:${today}`, () => manualReceipts(shop.id, today));
  const stock = useQuery(INVENTORY_LIVE ? `home:stock:${shop.id}` : null, () => listItems(shop.id, isAdmin ? 'admin' : 'staff'));
  const tracked = (stock.data ?? []).filter((i) => i.track_stock);
  const stockOut = tracked.filter(isOutOfStock).length;
  const stockLow = tracked.filter((i) => isLowStock(i) && !isOutOfStock(i)).length;

  const issued = (bills.data ?? []).filter((b) => b.status === 'issued');
  const sales = issued.reduce((s, b) => s + b.grand_total, 0);
  const received = issued.reduce((s, b) => s + b.paid_amount, 0) + (got.data ?? 0);
  const owing = (khata.data ?? []).filter((b) => b.balance > 0);
  const toCollect = owing.reduce((s, b) => s + b.balance, 0);
  const reload = () => { bills.reload(); khata.reload(); got.reload(); invalidate('plan'); };
  const dateLabel = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }).format(new Date());

  const stat = (label: string, value: number, sub?: string, tone: string = C.ink, onPress?: () => void, testID?: string) => (
    <View style={{ flex: 1, minWidth: wide ? 0 : 140, backgroundColor: C.surface, borderRadius: radius.lg, padding: space.lg, gap: 2 }}>
      <Txt v="small" c={C.muted}>{label}</Txt>
      <Txt v="title" c={tone} num testID={testID}>{rupees(value)}</Txt>
      {sub ? <Txt v="tiny" c={C.muted}>{sub}</Txt> : null}
      {onPress ? <Button title={t('see_all')} variant="ghost" size="sm" onPress={onPress} style={{ alignSelf: 'flex-start', marginLeft: -space.sm }} /> : null}
    </View>
  );

  return (
    <Screen title={shop.name} subtitle={dateLabel} onRefresh={reload} refreshing={bills.refreshing} actions={!wide ? <InstallButton compact /> : undefined}>
      {/* On wide screens the side rail already has New bill. */}
      {!wide ? <Button title={t('new_bill')} icon="plus" size="lg" variant="brand" full onPress={onNewBill} testID="home-new-bill" /> : null}
      {isAdmin && !shop.gstin && !shop.address ? (
        <View style={{ backgroundColor: C.brandWash, borderRadius: radius.lg, padding: space.lg, gap: space.sm }}>
          <Txt v="small" c={C.brandDeep}>{t('home_setup_gst')}</Txt>
          <Button title={t('home_setup_gst_btn')} size="sm" variant="secondary" onPress={onShopDetails} style={{ alignSelf: 'flex-start' }} />
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: space.md, flexWrap: 'wrap' }}>
        {stat(t('home_sales_today'), sales, issued.length === 1 ? t('home_bills_1') : t('home_bills_n', { n: issued.length }), C.ink, undefined, 'home-sales')}
        {stat(t('home_got_today'), received, undefined, C.mila)}
        {stat(t('home_to_collect'), toCollect, owing.length === 1 ? t('home_from_1') : t('home_from_n', { n: owing.length }), C.lena, onKhata, 'home-collect')}
      </View>
      {INVENTORY_LIVE && onInventory && tracked.length ? (
        <Group>
          <Row icon="warehouse" title={t('inv_title')}
            subtitle={stockLow || stockOut ? t('home_stock_sub', { low: stockLow, out: stockOut }) : t('home_stock_ok')}
            rightText={stockOut ? String(stockOut) : stockLow ? String(stockLow) : undefined}
            rightColor={stockOut || stockLow ? C.lena : C.ink}
            onPress={onInventory} chevron testID="home-stock" />
        </Group>
      ) : null}
      <PlanMeter shopId={shop.id} onUpgrade={onPlans} />
      <Group title={t('recent_bills')} right={issued.length ? <Button title={t('see_all')} variant="ghost" size="sm" onPress={onAllBills} /> : undefined}>
        {(bills.data ?? []).length === 0 ? (
          <View style={{ padding: space.lg }}><Txt c={C.muted}>{t('no_bills_today')}</Txt></View>
        ) : (bills.data ?? []).slice(0, 8).map((b, i) => <View key={b.id}>{i > 0 ? <Divider inset={space.lg} /> : null}<BillRow bill={b} onPress={() => onOpenBill(b)} /></View>)}
      </Group>
    </Screen>
  );
}
