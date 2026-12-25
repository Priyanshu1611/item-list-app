import React, { useMemo, useState } from 'react';
import { View, Platform } from 'react-native';
import { Screen, Group, Divider, Txt, Button, IconButton, Loading, ErrorBox, Empty, useLayout, color as C, space, radius } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { rupees, plainAmount, todayIST, monthRange } from '../../lib/format';
import { shareText } from '../../lib/share';
import { listBills } from './api';
import { listPurchases } from '../purchases/api';

// Only the balance figure is needed here. The loader is injected by the app layer
// (src/app), so billing never imports the ledger module directly (see scripts/check-boundaries.mjs).
type BalanceRow = { balance: number };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shift = (ym: string, d: number) => { const [y, m] = ym.split('-').map(Number); const k = y * 12 + (m - 1) + d; return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`; };
const MODES = ['cash', 'upi', 'card', 'bank'] as const;

/**
 * Business report for a month: sales (cash vs credit, by how the money came in),
 * purchases, and the live to-collect / to-pay snapshot. Read-only; it only calls
 * the billing, purchases and ledger public APIs.
 */
export function ReportsScreen({ shopId, onBack, loadBalances }: { shopId: string; onBack: () => void; loadBalances: () => Promise<BalanceRow[]> }) {
  const t = useT();
  const { wide } = useLayout();
  const thisMonth = todayIST().slice(0, 7);
  const [ym, setYm] = useState(thisMonth);
  const { from, to } = monthRange(`${ym}-01`);
  const [y, m] = ym.split('-').map(Number);
  const label = `${MONTHS[m - 1]} ${y}`;

  const bills = useQuery(`rep:bills:${shopId}:${ym}`, () => listBills(shopId, { from, to, limit: 2000 }));
  // listPurchases can fail if the purchases table isn't live yet (migration 019); treat that as no purchases.
  const purch = useQuery(`rep:pur:${shopId}:${ym}`, () => listPurchases(shopId, { from, to, limit: 2000 }).catch(() => []));
  const bal = useQuery(`rep:bal:${shopId}`, loadBalances);

  const r = useMemo(() => {
    const issued = (bills.data ?? []).filter((b) => b.status === 'issued');
    const sales = issued.reduce((s, b) => s + b.grand_total, 0);
    const received = issued.reduce((s, b) => s + b.paid_amount, 0);
    const credit = Math.max(0, sales - received);
    const byMode: Record<string, number> = {};
    for (const b of issued) {
      if (b.paid_amount <= 0) continue;
      byMode[b.payment_mode ?? 'none'] = (byMode[b.payment_mode ?? 'none'] ?? 0) + b.paid_amount;
    }
    const pIssued = (purch.data ?? []).filter((p) => p.status === 'issued');
    const purTotal = pIssued.reduce((s, p) => s + p.grand_total, 0);
    const purPaid = pIssued.reduce((s, p) => s + p.paid_amount, 0);
    const balances = bal.data ?? [];
    const toCollectRows = balances.filter((b) => b.balance > 0);
    const toPayRows = balances.filter((b) => b.balance < 0);
    const toCollect = toCollectRows.reduce((s, b) => s + b.balance, 0);
    const toPay = toPayRows.reduce((s, b) => s - b.balance, 0);
    return {
      bills: issued.length, sales, received, credit, byMode,
      pur: pIssued.length, purTotal, purPaid, purDue: Math.max(0, purTotal - purPaid),
      toCollect, toCollectN: toCollectRows.length, toPay, toPayN: toPayRows.length,
    };
  }, [bills.data, purch.data, bal.data]);

  const loading = bills.loading || purch.loading || bal.loading;
  const error = bills.error || purch.error || bal.error;
  const reload = () => { bills.reload(); purch.reload(); bal.reload(); };
  const empty = !loading && r.bills === 0 && r.pur === 0;

  const csv = () => {
    const rows: (string | number)[][] = [
      ['Report', label],
      [],
      ['Sales', ''],
      ['Bills', r.bills],
      ['Total sales', plainAmount(r.sales)],
      ['Received', plainAmount(r.received)],
      ['On credit', plainAmount(r.credit)],
      ...MODES.map((md) => [`Received by ${md}`, plainAmount(r.byMode[md] ?? 0)]),
      ['Received not recorded', plainAmount(r.byMode['none'] ?? 0)],
      [],
      ['Purchases', ''],
      ['Purchase bills', r.pur],
      ['Total purchases', plainAmount(r.purTotal)],
      ['Paid to suppliers', plainAmount(r.purPaid)],
      ['Yet to pay suppliers', plainAmount(r.purDue)],
      [],
      ['Outstanding right now', ''],
      ['To collect', plainAmount(r.toCollect)],
      ['To pay', plainAmount(r.toPay)],
    ];
    const text = rows.map((row) => row.join(',')).join('\n');
    if (Platform.OS === 'web') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
      a.download = `report-${ym}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } else shareText(text, `${t('reports')} ${label}`);
  };

  const line = (lbl: string, value: number, tone: string = C.ink, strong = false) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space.lg, paddingVertical: space.md }}>
      <Txt v={strong ? 'smallStrong' : 'small'} c={strong ? C.ink : C.muted}>{lbl}</Txt>
      <Txt v={strong ? 'bodyStrong' : 'body'} c={tone} num>{rupees(value)}</Txt>
    </View>
  );

  return (
    <Screen title={t('reports')} subtitle={label} onBack={onBack} backLabel={t('back')} onRefresh={reload} refreshing={bills.refreshing}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconButton icon="chevron-left" label={MONTHS[(m + 10) % 12]} onPress={() => setYm(shift(ym, -1))} />
        <Txt v="heading">{label}</Txt>
        <IconButton icon="chevron-right" label={MONTHS[m % 12]} onPress={() => ym < thisMonth && setYm(shift(ym, 1))} c={ym < thisMonth ? C.ink : C.faint} />
      </View>

      {error ? <ErrorBox message={friendlyError(error)} onRetry={reload} retryLabel={t('retry')} /> : null}
      {loading && !bills.data ? <Loading label={t('loading')} /> : empty ? <Empty icon="chart-box-outline" title={t('rep_no_data')} /> : (
        <>
          <Group title={t('rep_sales')}>
            {line(r.bills === 1 ? t('home_bills_1') : t('home_bills_n', { n: r.bills }), r.sales, C.ink, true)}
            <Divider inset={space.lg} />
            {line(t('rep_received'), r.received, C.mila)}
            {r.credit > 0 ? line(t('rep_on_credit'), r.credit, C.lena) : null}
          </Group>

          {r.received > 0 ? (
            <Group title={t('rep_received_by')}>
              {MODES.filter((md) => (r.byMode[md] ?? 0) > 0).map((md, i) => (
                <View key={md}>{i > 0 ? <Divider inset={space.lg} /> : null}{line(t(`mode_${md}` as any), r.byMode[md])}</View>
              ))}
              {(r.byMode['none'] ?? 0) > 0 ? <>{Object.keys(r.byMode).some((k) => MODES.includes(k as any) && r.byMode[k] > 0) ? <Divider inset={space.lg} /> : null}{line(t('rep_mode_none'), r.byMode['none'])}</> : null}
            </Group>
          ) : null}

          {r.pur > 0 ? (
            <Group title={t('rep_purchases')}>
              {line(r.pur === 1 ? t('home_bills_1') : t('home_bills_n', { n: r.pur }), r.purTotal, C.ink, true)}
              {r.purDue > 0 ? <>{<Divider inset={space.lg} />}{line(t('rep_pur_due'), r.purDue, C.lena)}</> : null}
            </Group>
          ) : null}

          <Group title={t('rep_outstanding')}>
            {line(`${t('rep_to_collect')}${r.toCollectN ? '  ·  ' + t(r.toCollectN === 1 ? 'rep_from_parties_1' : 'rep_from_parties_n', { n: r.toCollectN }) : ''}`, r.toCollect, C.lena, r.toCollect > 0)}
            <Divider inset={space.lg} />
            {line(`${t('rep_to_pay')}${r.toPayN ? '  ·  ' + t(r.toPayN === 1 ? 'rep_to_parties_1' : 'rep_to_parties_n', { n: r.toPayN }) : ''}`, r.toPay, C.ink, r.toPay > 0)}
          </Group>

          <Button title={t('download_csv')} icon="download" variant="secondary" onPress={csv} style={{ alignSelf: wide ? 'flex-start' : 'stretch' }} testID="rep-csv" />
        </>
      )}
      <Txt v="tiny" c={C.muted}>{t('gst_report_note')}</Txt>
    </Screen>
  );
}
