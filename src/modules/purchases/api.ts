import { supabase } from '../../lib/supabase';

export type PurchaseKind = 'gst' | 'non_gst';
export type PurchaseStatus = 'issued' | 'cancelled';

export interface Purchase {
  id: string; business_id: string; supplier_id: string; fy: string; seq: number;
  number: string; supplier_ref: string | null; purchase_date: string; kind: PurchaseKind;
  taxable_total: number; tax_total: number; grand_total: number; paid_amount: number;
  payment_mode: string | null; notes: string | null; status: PurchaseStatus; created_at: string;
}

export interface PurchaseInput {
  client_ref: string; supplier_id: string; supplier_ref?: string | null; purchase_date?: string;
  kind: PurchaseKind; grand_total: number; tax_total?: number; paid_amount?: number;
  payment_mode?: string | null; notes?: string | null;
}

const norm = (r: any): Purchase => ({
  ...r,
  taxable_total: Number(r.taxable_total), tax_total: Number(r.tax_total), grand_total: Number(r.grand_total),
  paid_amount: Number(r.paid_amount), seq: Number(r.seq),
});

export async function createPurchase(input: PurchaseInput): Promise<Purchase> {
  const { data, error } = await supabase.rpc('create_purchase', { p: input });
  if (error) throw error;
  return norm(data);
}

export async function cancelPurchase(id: string): Promise<Purchase> {
  const { data, error } = await supabase.rpc('cancel_purchase', { p_purchase: id });
  if (error) throw error;
  return norm(data);
}

export interface PurchaseFilter { supplierId?: string; from?: string; to?: string; limit?: number }

export async function listPurchases(businessId: string, f: PurchaseFilter = {}): Promise<Purchase[]> {
  let q = supabase.from('purchases').select('*').eq('business_id', businessId).order('purchase_date', { ascending: false }).order('created_at', { ascending: false }).limit(f.limit ?? 500);
  if (f.supplierId) q = q.eq('supplier_id', f.supplierId);
  if (f.from) q = q.gte('purchase_date', f.from);
  if (f.to) q = q.lte('purchase_date', f.to);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map(norm);
}

export async function getPurchase(id: string): Promise<Purchase | null> {
  const { data, error } = await supabase.from('purchases').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? norm(data) : null;
}
