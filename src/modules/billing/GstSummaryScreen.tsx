import React, { useMemo, useState } from 'react';
import { View, Platform } from 'react-native';
import { Screen, Group, Divider, Txt, Button, IconButton, Loading, ErrorBox, Empty, color as C, space } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { rupees, plainAmount, todayIST, monthRange } from '../../lib/format';
import { shareText } from '../../lib/share';
import { salesSummary, SummaryRow } from './api';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shift = (ym: string, d: number) => { const [y, m] = ym.split('-').map(Number); const k = y * 12 + (m - 1) + d; return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`; };

export function GstSummaryScreen({ shopId, onBack }: { shopId: string; onBack: () => void }) {
  const t = useT();
  const thisMonth = todayIST().slice(0, 7);
  const [ym, setYm] = useState(thisMonth);
  const { from, to } = monthRange(`${ym}-01`);
  const { data, loading, error, reload } = useQuery(`gst:${shopId}:${ym}`, () => salesSummary(from, to));
  const [y, m] = ym.split('-').map(Number);
  const label = `${MONTHS[m - 1]} ${y}`;

  const gstRows = useMemo(() => (data ?? []).filter((r) => r.kind === 'gst'), [data]);
  const non = useMemo(() => (data ?? []).filter((r) => r.kind === 'non_gst'), [data]);
  const sum = (rows: SummaryRow[], k: keyof SummaryRow) => rows.reduce((s, r) => s + (r[k] as number), 0);

  const csv = () => {
    const head = 'Month,Bill type,GST rate %,Bills,Taxable value,CGST,SGST,IGST,Total';
    const body = (data ?? []).map((r) => [label, r.kind === 'gst' ? 'GST' : 'Non-GST', r.gst_rate, r.bills, plainAmount(r.taxable), plainAmount(r.cgst), plainAmount(r.sgst), plainAmount(r.igst), plainAmount(r.total)].join(','));
    const text = [head, ...body].join('\n');
    if (Platform.OS === 'web') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
      a.download = `gst-summary-${ym}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } else shareText(text, `GST summary ${label}`);
  };

  const cell = (s: string, strong = false, flex = 1) => <Txt v={strong ? 'smallStrong' : 'small'} num style={{ flex, textAlign: 'right' }}>{s}</Txt>;

  return (
    <Screen title={t('gst_report')} subtitle={label} onBack={onBack} backLabel={t('back')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconButton icon="chevron-left" label={MONTHS[(m + 10) % 12]} onPress={() => setYm(shift(ym, -1))} />
        <Txt v="heading">{label}</Txt>
        <IconButton icon="chevron-right" label={MONTHS[m % 12]} onPress={() => ym < thisMonth && setYm(shift(ym, 1))} c={ym < thisMonth ? C.ink : C.faint} />
      </View>
      {error ? <ErrorBox message={friendlyError(error)} onRetry={reload} retryLabel={t('retry')} /> : null}
      {loading && !data ? <Loading label={t('loading')} /> : !data?.length ? <Empty icon="file-chart-outline" title={t('no_sales_month')} /> : (
        <>
          <Group title={t('gst_bill')}>
            <View style={{ flexDirection: 'row', paddingHorizontal: space.lg, paddingVertical: space.sm, gap: space.sm }}>
              <Txt v="tiny" c={C.muted} style={{ flex: 0.6 }}>{t('gst_pct')}</Txt>
              {[t('taxable_value'), t('total_tax'), t('total')].map((h) => <Txt key={h} v="tiny" c={C.muted} style={{ flex: 1, textAlign: 'right' }}>{h}</Txt>)}
            </View>
            {gstRows.map((r) => (
              <View key={r.gst_rate}>
                <Divider inset={space.lg} />
                <View style={{ flexDirection: 'row', paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.sm }}>
                  <Txt v="smallStrong" style={{ flex: 0.6 }}>{r.gst_rate}%</Txt>
                  {cell(rupees(r.taxable))}{cell(rupees(r.cgst + r.sgst + r.igst))}{cell(rupees(r.total), true)}
                </View>
              </View>
            ))}
            <Divider />
            <View style={{ flexDirection: 'row', paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.sm }}>
              <Txt v="smallStrong" style={{ flex: 0.6 }}>{t('total')}</Txt>
              {cell(rupees(sum(gstRows, 'taxable')), true)}{cell(rupees(sum(gstRows, 'cgst') + sum(gstRows, 'sgst') + sum(gstRows, 'igst')), true)}{cell(rupees(sum(gstRows, 'total')), true)}
            </View>
            <View style={{ paddingHorizontal: space.lg, paddingBottom: space.md, gap: 2 }}>
              <Txt v="tiny" c={C.muted}>{`${t('cgst')} ${rupees(sum(gstRows, 'cgst'))}  ·  ${t('sgst')} ${rupees(sum(gstRows, 'sgst'))}  ·  ${t('igst')} ${rupees(sum(gstRows, 'igst'))}`}</Txt>
            </View>
          </Group>
          {non.length ? (
            <Group title={t('non_gst_sales')}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: space.lg }}>
                <Txt>{(sum(non, 'bills') === 1 ? t('home_bills_1') : t('home_bills_n', { n: sum(non, 'bills') }))}</Txt>
                <Txt v="bodyStrong" num>{rupees(sum(non, 'total'))}</Txt>
              </View>
            </Group>
          ) : null}
          <Button title={t('download_csv')} icon="download" variant="secondary" onPress={csv} style={{ alignSelf: 'flex-start' }} />
        </>
      )}
      <Txt v="tiny" c={C.muted}>{t('gst_report_note')}</Txt>
    </Screen>
  );
}
