import React from 'react';
import { View, Pressable, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt, Icon, IconName, Button, useLayout, color as C, space, radius } from '../ui';
import { useT, Key } from '../lib/i18n';
import { useQuery, invalidate } from '../lib/query';
import { useShop } from './session';
import { useNav, Tab, Route } from './router';
import { HomeScreen } from '../modules/home/HomeScreen';
import { BillsScreen } from '../modules/billing/BillsScreen';
import { NewBillScreen } from '../modules/billing/NewBillScreen';
import { BillDetailScreen } from '../modules/billing/BillDetailScreen';
import { EstimateDetailScreen } from '../modules/billing/EstimateDetailScreen';
import { getEstimate } from '../modules/billing/estimates';
import { ChallanDetailScreen } from '../modules/billing/ChallanDetailScreen';
import { getChallan } from '../modules/billing/challans';
import { GstSummaryScreen } from '../modules/billing/GstSummaryScreen';
import { KhataScreen } from '../modules/ledger/KhataScreen';
import { PartyKhataScreen } from '../modules/ledger/PartyKhataScreen';
import { listBalances } from '../modules/ledger/api';
import { NewPurchaseScreen } from '../modules/purchases/NewPurchaseScreen';
import { ReportsScreen } from '../modules/billing/ReportsScreen';
import { ItemsScreen } from '../modules/catalog/ItemsScreen';
import { ItemFormScreen } from '../modules/catalog/ItemFormScreen';
import { InventoryScreen } from '../modules/catalog/InventoryScreen';
import { ShopScreen } from '../modules/shop/ShopScreen';
import { getParty } from '../modules/parties/api';
import { UpgradeScreen } from '../modules/plan/UpgradeScreen';
import { InstallButton } from '../modules/install/InstallButton';

const TABS: { tab: Tab; label: Key; icon: IconName; on: IconName }[] = [
  { tab: 'home', label: 'tab_home', icon: 'view-dashboard-outline', on: 'view-dashboard' },
  { tab: 'bills', label: 'tab_bills', icon: 'receipt-text-outline', on: 'receipt-text' },
  { tab: 'khata', label: 'tab_khata', icon: 'book-open-outline', on: 'book-open-variant' },
  { tab: 'items', label: 'tab_items', icon: 'package-variant', on: 'package-variant-closed' },
  { tab: 'shop', label: 'tab_shop', icon: 'storefront-outline', on: 'storefront' },
];

// Which bottom-tab section a screen belongs to, so opening a bill or party
// from Today highlights Bills/Khata, not Today. (newbill hides the tab bar.)
const SECTION: Record<string, Tab> = {
  home: 'home',
  bills: 'bills', bill: 'bills', estimate: 'bills', challan: 'bills', gst: 'bills',
  khata: 'khata', party: 'khata', newpurchase: 'khata',
  items: 'items', item: 'items', inventory: 'items',
  shop: 'shop', reports: 'shop', upgrade: 'shop',
  newbill: 'home',
};
const sectionOf = (name: string): Tab => SECTION[name] ?? 'home';

/**
 * The only place billing and khata meet: each gets callbacks
 * (open a party, open a bill) instead of importing the other.
 */
function Screens({ route }: { route: Route }) {
  const s = useShop();
  const nav = useNav();
  const isAdmin = s.role === 'admin';
  const p = route.params ?? {};
  const openBill = (id: string) => nav.push({ name: 'bill', params: { id } });
  const openParty = (id: string) => nav.push({ name: 'party', params: { id } });
  const newBill = (partyId?: string) => nav.push({ name: 'newbill', params: { partyId } });
  const newPurchase = (supplierId?: string) => nav.push({ name: 'newpurchase', params: { supplierId } });
  const gst = () => nav.push({ name: 'gst' });
  const reports = () => nav.push({ name: 'reports' });
  const inventory = () => nav.push({ name: 'inventory' });

  switch (route.name) {
    case 'home':
      return <HomeScreen shop={s.shop} isAdmin={isAdmin} onNewBill={() => newBill()} onOpenBill={(b) => openBill(b.id)} onAllBills={() => nav.go('bills')} onKhata={() => nav.go('khata')} onShopDetails={() => nav.go('shop')} onPlans={() => nav.push({ name: 'upgrade' })} onInventory={inventory} />;
    case 'bills':
      return <BillsScreen shopId={s.shopId} onNew={() => newBill()} onOpen={(b) => openBill(b.id)} onGstReport={gst} onOpenEstimate={(e) => nav.push({ name: 'estimate', params: { id: e.id } })} onOpenChallan={(c) => nav.push({ name: 'challan', params: { id: c.id } })} />;
    case 'newbill':
      return <NewBillRoute partyId={p.partyId} estimateId={p.estimateId} challanId={p.challanId} />;
    case 'estimate':
      return <EstimateDetailScreen estimateId={p.id} onBack={nav.back} onOpenBill={openBill} onMakeBill={(id) => nav.push({ name: 'newbill', params: { estimateId: id } })} />;
    case 'challan':
      return <ChallanDetailScreen challanId={p.id} onBack={nav.back} onOpenBill={openBill} onMakeBill={(id) => nav.push({ name: 'newbill', params: { challanId: id } })} />;
    case 'bill':
      return <BillDetailScreen billId={p.id} isAdmin={isAdmin} onBack={nav.back} onOpenParty={openParty} />;
    case 'gst':
      return <GstSummaryScreen shopId={s.shopId} onBack={nav.back} />;
    case 'reports':
      return <ReportsScreen shopId={s.shopId} onBack={nav.back} loadBalances={() => listBalances(s.shopId)} />;
    case 'khata':
      return <KhataScreen shopId={s.shopId} isAdmin={isAdmin} onOpen={openParty} />;
    case 'party':
      return <PartyKhataScreen partyId={p.id} shopId={s.shopId} shopName={s.shop.legal_name || s.shop.name} shopUpi={s.shop.upi_id} userId={s.profile.id} isAdmin={isAdmin} onBack={nav.back}
        onOpenSource={(_k, id) => openBill(id)} onNewBill={(id) => newBill(id)} onNewPurchase={(id) => newPurchase(id)} />;
    case 'newpurchase':
      return <NewPurchaseRoute supplierId={p.supplierId} />;
    case 'items':
      return <ItemsScreen shopId={s.shopId} role={s.role} onAdd={() => nav.push({ name: 'item' })} onEdit={(item) => nav.push({ name: 'item', params: { item } })} onInventory={inventory} />;
    case 'item':
      return <ItemFormScreen shopId={s.shopId} item={p.item} onDone={() => { invalidate('items'); nav.back(); }} />;
    case 'inventory':
      return <InventoryScreen shopId={s.shopId} role={s.role} onBack={nav.back} />;
    case 'upgrade':
      return <UpgradeScreen shopId={s.shopId} onBack={nav.back} />;
    case 'shop':
      return <ShopScreen shop={s.shop} role={s.role} email={s.profile.email} onChanged={s.refresh} onSignOut={s.signOut} onGstReport={gst} onReports={reports} onInventory={inventory} onPlans={() => nav.push({ name: 'upgrade' })} />;
    default:
      return null;
  }
}

function NewPurchaseRoute({ supplierId }: { supplierId?: string }) {
  const s = useShop();
  const nav = useNav();
  const supp = useQuery(supplierId ? `parties:one:${supplierId}` : null, () => getParty(supplierId!));
  if (supplierId && supp.loading) return null;
  return <NewPurchaseScreen key={supplierId ?? 'none'} shop={s.shop} initialSupplier={supp.data ?? null}
    onBack={nav.canGoBack ? nav.back : undefined} onSaved={(id) => nav.replace({ name: 'party', params: { id } })} />;
}

function NewBillRoute({ partyId, estimateId, challanId }: { partyId?: string; estimateId?: string; challanId?: string }) {
  const s = useShop();
  const nav = useNav();
  const est = useQuery(estimateId ? `estimates:detail:${estimateId}` : null, () => getEstimate(estimateId!));
  const chl = useQuery(challanId ? `challans:detail:${challanId}` : null, () => getChallan(challanId!));
  const pid = partyId ?? est.data?.party_id ?? chl.data?.party_id ?? undefined;
  const party = useQuery(pid ? `parties:one:${pid}` : null, () => getParty(pid!));
  if ((estimateId && !est.data && !est.error) || (challanId && !chl.data && !chl.error) || (pid && party.loading)) return null;
  return (
    <NewBillScreen key={`${pid ?? 'none'}:${estimateId ?? ''}:${challanId ?? ''}`} shop={s.shop} role={s.role} initialParty={party.data ?? null} onBack={nav.canGoBack ? nav.back : undefined}
      fromEstimate={est.data ?? null} fromChallan={chl.data ?? null}
      onSaved={(inv) => nav.replace({ name: 'bill', params: { id: inv.id } })} onOpenSettings={() => nav.go('shop')} onLimit={() => nav.push({ name: 'upgrade' })}
      onEstimateSaved={(e) => nav.replace({ name: 'estimate', params: { id: e.id } })}
      onChallanSaved={(c) => nav.replace({ name: 'challan', params: { id: c.id } })} />
  );
}

export function AppShell() {
  const nav = useNav();
  const t = useT();
  const s = useShop();
  const { wide } = useLayout();
  const insets = useSafeAreaInsets();
  const screen = <View style={{ flex: 1 }} key={`${nav.tab}:${nav.stack.length}`}><Screens route={nav.route} /></View>;
  const inBill = nav.route.name === 'newbill';
  const activeTab = sectionOf(nav.route.name);

  if (wide) {
    return (
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: C.paper }}>
        <View accessibilityRole="tablist" style={{ width: 232, backgroundColor: C.surface, borderRightWidth: 1, borderRightColor: C.line, paddingVertical: space.lg, paddingHorizontal: space.md, gap: space.xs }}>
          <View style={{ paddingHorizontal: space.md, paddingBottom: space.lg, gap: 2 }}>
            <Txt v="heading" numberOfLines={1}>{s.shop.name}</Txt>
            <Txt v="tiny" c={C.muted}>{s.role === 'admin' ? t('owner') : t('staff')}</Txt>
          </View>
          <Button title={t('new_bill')} icon="plus" variant="brand" onPress={() => { if (!inBill) nav.push({ name: 'newbill' }); }} testID="rail-new-bill" style={{ marginBottom: space.md }} />
          <View style={{ position: 'absolute', left: space.md, right: space.md, bottom: space.lg }}><InstallButton /></View>
          {TABS.map((x) => {
            const on = activeTab === x.tab;
            return (
              <Pressable key={x.tab} testID={`tab-${x.tab}`} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => nav.go(x.tab)}
                style={({ hovered }: any) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.md, height: 44, borderRadius: radius.md, backgroundColor: on ? C.brandWash : hovered ? C.sunk : 'transparent' })}>
                <Icon name={on ? x.on : x.icon} c={on ? C.ink : C.inkSoft} size={20} />
                <Txt v={on ? 'bodyStrong' : 'body'} c={on ? C.ink : C.inkSoft}>{t(x.label)}</Txt>
              </Pressable>
            );
          })}
        </View>
        {screen}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      {screen}
      {!inBill ? (
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: C.surface, borderTopWidth: 1, borderTopColor: C.line, paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 0 : space.xs) }}>
          {TABS.map((x) => {
            const on = activeTab === x.tab;
            return (
              <Pressable key={x.tab} testID={`tab-${x.tab}`} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t(x.label)} onPress={() => nav.go(x.tab)}
                style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: space.sm, paddingBottom: space.xs, minHeight: 56, gap: 2 }}>
                <View style={{ paddingHorizontal: space.lg, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: on ? C.mint : 'transparent' }}>
                  <Icon name={on ? x.on : x.icon} c={C.ink} size={22} />
                </View>
                <Txt v="tiny" c={on ? C.ink : C.muted} style={{ fontFamily: on ? 'Mukta_600SemiBold' : undefined }}>{t(x.label)}</Txt>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
