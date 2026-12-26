import { supabase } from '../../lib/supabase';

export type PlanName = 'free' | 'dukan' | 'dukan_plus';
export interface PlanStatus { plan: PlanName; paid_until: string | null; paid: boolean; bills_this_month: number; free_limit: number | null }

/** free_limit is null while the free plan has no monthly limit (launch period). */
/** The caller's shop plan and this month's bill count. The limit itself is enforced in the database. */
export async function getPlanStatus(): Promise<PlanStatus> {
  const { data, error } = await supabase.rpc('plan_status');
  if (error) throw error;
  return data as PlanStatus;
}

/** When the free limit is this close, the meter starts warning. */
export const WARN_AT = 40;
