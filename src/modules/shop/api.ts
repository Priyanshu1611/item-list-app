import { supabase } from '../../lib/supabase';

export type Role = 'admin' | 'staff';

export interface Profile { id: string; email: string; business_id: string | null; role: Role; created_at: string }

export interface Shop {
  id: string; name: string; owner_id: string; created_at: string;
  legal_name: string | null; gstin: string | null; state_code: string | null; address: string | null;
  phone: string | null; upi_id: string | null; invoice_prefix: string; bill_prefix: string;
  bill_footer: string | null; join_code: string;
}

export type ShopUpdate = Partial<Pick<Shop, 'name' | 'legal_name' | 'gstin' | 'state_code' | 'address' | 'phone' | 'upi_id' | 'invoice_prefix' | 'bill_prefix' | 'bill_footer'>>;

export interface Member { id: string; email: string; role: Role; joined_at: string }

export async function getMyProfile(): Promise<Profile | null> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', u.user.id).maybeSingle();
  if (error) throw error;
  return data as Profile | null;
}

export async function getShop(id: string): Promise<Shop | null> {
  const { data, error } = await supabase.from('businesses').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data as Shop | null;
}

export async function createShop(name: string): Promise<{ id: string }> {
  const { data, error } = await supabase.rpc('create_business_for_user', { business_name: name });
  if (error) throw error;
  return data as { id: string };
}

export async function joinShop(code: string): Promise<{ id: string; name: string }> {
  const { data, error } = await supabase.rpc('join_business_by_code', { p_code: code });
  if (error) throw error;
  return data as { id: string; name: string };
}

export async function updateShop(id: string, patch: ShopUpdate): Promise<void> {
  const { error } = await supabase.from('businesses').update(patch).eq('id', id);
  if (error) throw error;
}

export async function listMembers(): Promise<Member[]> {
  const { data, error } = await supabase.rpc('list_members');
  if (error) throw error;
  return (data ?? []) as Member[];
}

export async function removeMember(id: string): Promise<void> {
  const { error } = await supabase.rpc('remove_member', { p_member: id });
  if (error) throw error;
}

export async function newJoinCode(): Promise<string> {
  const { data, error } = await supabase.rpc('regenerate_join_code');
  if (error) throw error;
  return data as string;
}

/** "H7LLDUL4" -> "H7LL-DUL4", easier to read out over the phone. */
export const prettyCode = (c: string) => (c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);
