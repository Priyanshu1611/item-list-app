import { supabase } from '../../lib/supabase';

export type Direction = 'gave' | 'got';
export type EntryMode = 'cash' | 'upi' | 'card' | 'bank' | 'cheque' | 'other';

export interface Entry {
  id: string; party_id: string; entry_date: string; direction: Direction; amount: number;
  mode: EntryMode | null; note: string | null; source_kind: 'manual' | 'invoice' | 'invoice_payment' | 'invoice_cancel' | 'purchase' | 'purchase_payment' | 'purchase_cancel';
  source_id: string | null; source_ref: string | null; created_at: string; deleted_at: string | null;
}

export interface Balance {
  party_id: string; kind: 'customer' | 'supplier'; name: string; phone: string | null; archived: boolean;
  opening_balance: number; balance: number; last_entry_date: string | null; entry_count: number;
}

export async function listBalances(businessId: string): Promise<Balance[]> {
  const { data, error } = await supabase.from('party_balances').select('*').eq('business_id', businessId).eq('archived', false).order('name');
  if (error) throw error;
  return (data ?? []).map((r: any) => ({ ...r, opening_balance: Number(r.opening_balance), balance: Number(r.balance), entry_count: Number(r.entry_count) }));
}

export async function getBalance(partyId: string): Promise<Balance | null> {
  const { data, error } = await supabase.from('party_balances').select('*').eq('party_id', partyId).maybeSingle();
  if (error) throw error;
  return data ? { ...data, opening_balance: Number(data.opening_balance), balance: Number(data.balance), entry_count: Number(data.entry_count) } as Balance : null;
}

export async function listEntries(partyId: string): Promise<Entry[]> {
  const { data, error } = await supabase.from('ledger_entries').select('*').eq('party_id', partyId).is('deleted_at', null)
    .order('entry_date', { ascending: false }).order('seq', { ascending: false }).limit(500);
  if (error) throw error;
  return (data ?? []).map((r: any) => ({ ...r, amount: Number(r.amount) }));
}

export async function addEntry(businessId: string, userId: string, e: { party_id: string; direction: Direction; amount: number; mode?: EntryMode | null; note?: string | null; entry_date?: string }): Promise<void> {
  const { error } = await supabase.from('ledger_entries').insert({ ...e, business_id: businessId, created_by: userId, source_kind: 'manual' });
  if (error) throw error;
}

export async function deleteEntry(id: string): Promise<void> {
  const { error } = await supabase.rpc('delete_ledger_entry', { p_entry: id });
  if (error) throw error;
}

/** Money received outside bills (manual "You got" entries) on one day. */
export async function manualReceipts(businessId: string, date: string): Promise<number> {
  const { data, error } = await supabase.from('ledger_entries').select('amount').eq('business_id', businessId)
    .eq('source_kind', 'manual').eq('direction', 'got').eq('entry_date', date).is('deleted_at', null);
  if (error) throw error;
  return (data ?? []).reduce((s: number, r: any) => s + Number(r.amount), 0);
}
