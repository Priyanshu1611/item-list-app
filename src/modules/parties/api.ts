import { supabase } from '../../lib/supabase';

export type PartyKind = 'customer' | 'supplier';

export interface Party {
  id: string; business_id: string; kind: PartyKind; name: string; phone: string | null;
  gstin: string | null; state_code: string | null; address: string | null;
  opening_balance: number; archived: boolean; created_at: string;
}

export type PartyInput = Pick<Party, 'kind' | 'name' | 'phone' | 'gstin' | 'state_code' | 'address'> & { opening_balance?: number };

const norm = (r: any): Party => ({ ...r, opening_balance: Number(r.opening_balance ?? 0) });

export async function listParties(businessId: string): Promise<Party[]> {
  const { data, error } = await supabase.from('parties').select('*').eq('business_id', businessId).eq('archived', false).order('name');
  if (error) throw error;
  return (data ?? []).map(norm);
}

export async function getParty(id: string): Promise<Party | null> {
  const { data, error } = await supabase.from('parties').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? norm(data) : null;
}

export async function createParty(businessId: string, input: PartyInput): Promise<Party> {
  const { data, error } = await supabase.from('parties').insert({ ...input, business_id: businessId }).select().single();
  if (error) throw error;
  return norm(data);
}

export async function updateParty(id: string, input: Partial<PartyInput> & { archived?: boolean }): Promise<Party> {
  const { data, error } = await supabase.from('parties').update(input).eq('id', id).select().single();
  if (error) throw error;
  return norm(data);
}
