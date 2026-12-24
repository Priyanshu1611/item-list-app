import React from 'react';
import { View } from 'react-native';
import { Txt, Button, color as C, space, radius } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery } from '../../lib/query';
import { shortDate } from '../../lib/format';
import { getPlanStatus, WARN_AT } from './api';

/** "12 of 50 free bills this month", with a bar. Paid shops see their plan and renewal date instead. */
export function PlanMeter({ shopId, onUpgrade }: { shopId: string; onUpgrade: () => void }) {
  const t = useT();
  const { data } = useQuery(`plan:${shopId}`, getPlanStatus);
  if (!data) return null;
  if (data.paid) {
    return (
      <Txt v="small" c={C.muted} testID="plan-paid">
        {t(data.plan === 'dukan_plus' ? 'plan_dukan_plus' : 'plan_dukan')} · {t('plan_renews', { date: shortDate(data.paid_until) })}
      </Txt>
    );
  }
  const limit = data.free_limit;
  if (limit === null) return null; // no monthly limit right now, so nothing to count down
  const used = Math.min(data.bills_this_month, limit);
  const full = used >= limit;
  const warn = used >= WARN_AT;
  const tone = full ? C.lena : warn ? C.haldiDeep : C.muted;
  return (
    <View style={{ backgroundColor: full ? C.lenaWash : warn ? C.haldiWash : C.surface, borderRadius: radius.lg, padding: space.lg, gap: space.sm }} testID="plan-meter">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.sm }}>
        <Txt v="smallStrong" c={full ? C.lena : C.ink}>{full ? t('plan_full') : t('plan_used', { n: used, limit })}</Txt>
        <Txt v="tiny" c={tone}>{t('plan_free')}</Txt>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: C.sunk, overflow: 'hidden' }} accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: limit, now: used }}>
        <View style={{ width: `${(used / limit) * 100}%`, height: '100%', backgroundColor: full ? C.lena : warn ? C.haldi : C.ink }} />
      </View>
      {warn ? (
        <View style={{ gap: space.sm }}>
          <Txt v="small" c={C.inkSoft}>{full ? t('plan_full_body') : t('plan_warn_body')}</Txt>
          <Button title={t('plan_see')} size="sm" variant={full ? 'primary' : 'secondary'} onPress={onUpgrade} style={{ alignSelf: 'flex-start' }} testID="plan-upgrade" />
        </View>
      ) : null}
    </View>
  );
}
