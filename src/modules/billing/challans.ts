import { supabase } from '../../lib/supabase';
import type { Invoice, InvoiceLine, NewBill } from './api';

/** A delivery challan — the slip that goes with goods on delivery. Not a sale:
 *  no khata, no GST report, not a tax invoice. Converts to at most one bill. */
export interface Challan extends Omit<Invoice, 'invoice_date' | 'paid_amount' | 'payment_mode' | 'status' | 'cancel_reason' | 'doc'> {
  challan_date: string;
  lines: InvoiceLine[];
  status: 'open' | 'billed';
  invoice_id: string | null;
  invoice_number: string | null;
}

export type NewChallan = Omit<NewBill, 'invoice_date' | 'payment_mode' | 'paid_amount'> & { challan_date?: string };

const MONEY = ['gross_total', 'discount_total', 'taxable_total', 'cgst_total', 'sgst_total', 'igst_total', 'round_off', 'grand_total'] as const;
const LINE_NUM = ['qty', 'rate', 'discount_percent', 'gst_rate', 'gross', 'discount', 'taxable_value', 'cgst', 'sgst', 'igst', 'line_total'] as const;
const norm = (r: any): Challan => {
  const o = { ...r };
  MONEY.forEach((k) => (o[k] = Number(o[k])));
  o.lines = (o.lines ?? []).map((l: any) => { const x = { ...l }; LINE_NUM.forEach((k) => (x[k] = Number(x[k]))); return x; });
  return o;
};

export async function createChallan(c: NewChallan): Promise<Challan> {
  const { data, error } = await supabase.rpc('create_challan', { p: c });
  if (error) throw error;
  return norm(data);
}

export async function markChallanBilled(id: string): Promise<Challan> {
  const { data, error } = await supabase.rpc('mark_challan_billed', { p_challan: id });
  if (error) throw error;
  return norm(data);
}

export async function listChallans(businessId: string, search?: string): Promise<Challan[]> {
  let q = supabase.from('challans').select('*').eq('business_id', businessId)
    .order('challan_date', { ascending: false }).order('created_at', { ascending: false }).limit(200);
  const s = search?.trim().replace(/[%,()]/g, '');
  if (s) q = q.or(`number.ilike.%${s}%,buyer_name.ilike.%${s}%`);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map(norm);
}

export async function getChallan(id: string): Promise<Challan | null> {
  const { data, error } = await supabase.from('challans').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? norm(data) : null;
}

/** The challan in the shape the bill printer and WhatsApp text use. */
export function challanAsDoc(c: Challan): Invoice {
  return { ...c, doc: 'challan', invoice_date: c.challan_date, paid_amount: 0, payment_mode: null, status: 'issued', cancel_reason: null } as Invoice;
}
