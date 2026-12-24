import React from 'react';
import { View } from 'react-native';
import { Screen, Txt, Icon, useLayout, color as C, space, radius } from '../../ui';
import { useT, Key } from '../../lib/i18n';
import { useQuery } from '../../lib/query';
import { getPlanStatus, PlanName } from './api';

const PLANS: { id: PlanName; name: Key; price: string; note: Key; points: Key[]; soon?: boolean }[] = [
  { id: 'free', name: 'plan_free', price: '₹0', note: 'plan_free_note', points: ['plan_pt_50', 'plan_pt_all'] },
  { id: 'dukan', name: 'plan_dukan', price: '₹999', note: 'plan_dukan_note', points: ['plan_pt_unlimited', 'plan_pt_all', 'plan_pt_setup'] },
  { id: 'dukan_plus', name: 'plan_dukan_plus', price: '₹1,999', note: 'plan_soon', points: [], soon: true },
];

/** Plans and where the shop stands. Online payment is not open yet, so this screen only informs. */
export function UpgradeScreen({ shopId, onBack }: { shopId: string; onBack: () => void }) {
  const t = useT();
  const { wide } = useLayout();
  const { data } = useQuery(`plan:${shopId}`, getPlanStatus);
  const current: PlanName = data?.paid ? data.plan : 'free';
  const limit = data?.free_limit ?? null;
  const plans = limit === null ? PLANS.map((p) => (p.id === 'free' ? { ...p, note: 'plan_free_open' as Key, points: ['plan_pt_open', 'plan_pt_all'] as Key[] } : p)) : PLANS;
  return (
    <Screen title={t('plan_title')} onBack={onBack} backLabel={t('back')}>
      {data && !data.paid && limit !== null ? (
        <Txt c={C.inkSoft} testID="plan-usage">{t('plan_used', { n: Math.min(data.bills_this_month, limit), limit })}. {t('plan_resets')}</Txt>
      ) : null}
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: space.md, alignItems: wide ? 'flex-start' : 'stretch' }}>
        {plans.map((p) => {
          const isCurrent = p.id === current;
          return (
            <View key={p.id} style={{ flex: wide ? 1 : undefined, backgroundColor: C.surface, borderRadius: radius.lg, padding: space.lg, gap: space.sm,
              borderWidth: p.id === 'dukan' ? 2 : 1, borderColor: p.id === 'dukan' ? C.ink : C.line, opacity: p.soon ? 0.75 : 1 }} testID={`plan-${p.id}`}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Txt v="bodyStrong">{t(p.name)}</Txt>
                {isCurrent ? <Txt v="tiny" c={C.mila}>{t('plan_current')}</Txt> : null}
              </View>
              <Txt v="title" num>{p.price}{p.id !== 'free' ? <Txt c={C.muted}> {t('plan_per_year')}</Txt> : null}</Txt>
              <Txt v="small" c={p.id === 'dukan' ? C.haldiDeep : C.muted}>{t(p.note)}</Txt>
              {p.points.map((k) => (
                <View key={k} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
                  <Icon name="check" size={18} c={C.mila} /><Txt v="small">{t(k)}</Txt>
                </View>
              ))}
            </View>
          );
        })}
      </View>
      <View style={{ backgroundColor: C.haldiWash, borderRadius: radius.lg, padding: space.lg, gap: space.xs }} testID="plan-soon">
        <Txt v="bodyStrong" c={C.haldiDeep}>{t('plan_pay_soon')}</Txt>
        <Txt v="small" c={C.inkSoft}>{t('plan_pay_soon_body')}</Txt>
      </View>
    </Screen>
  );
}
