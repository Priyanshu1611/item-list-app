import { supabase } from '../../lib/supabase';
import type { Invoice, InvoiceLine, NewBill } from './api';

/** An estimate (quotation). Not a sale: no khata, no GST report, not a tax invoice. */
export interface Estimate extends Omit<Invoice, 'invoice_date' | 'paid_amount' | 'payment_mode' | 'status' | 'cancel_reason' | 'doc'> {
  estimate_date: string;
  lines: InvoiceLine[];
  status: 'open' | 'billed';
  invoice_id: string | null;
  invoice_number: string | null;
}

export type NewEstimate = Omit<NewBill, 'invoice_date' | 'payment_mode' | 'paid_amount'> & { estimate_date?: string };

const MONEY = ['gross_total', 'discount_total', 'taxable_total', 'cgst_total', 'sgst_total', 'igst_total', 'round_off', 'grand_total'] as const;
const LINE_NUM = ['qty', 'rate', 'discount_percent', 'gst_rate', 'gross', 'discount', 'taxable_value', 'cgst', 'sgst', 'igst', 'line_total'] as const;
const norm = (r: any): Estimate => {
  const o = { ...r };
  MONEY.forEach((k) => (o[k] = Number(o[k])));
  o.lines = (o.lines ?? []).map((l: any) => { const x = { ...l }; LINE_NUM.forEach((k) => (x[k] = Number(x[k]))); return x; });
  return o;
};

export async function createEstimate(e: NewEstimate): Promise<Estimate> {
  const { data, error } = await supabase.rpc('create_estimate', { p: e });
  if (error) throw error;
  return norm(data);
}

export async function markEstimateBilled(id: string): Promise<Estimate> {
  const { data, error } = await supabase.rpc('mark_estimate_billed', { p_estimate: id });
  if (error) throw error;
  return norm(data);
}

export async function listEstimates(businessId: string, search?: string): Promise<Estimate[]> {
  let q = supabase.from('estimates').select('*').eq('business_id', businessId)
    .order('estimate_date', { ascending: false }).order('created_at', { ascending: false }).limit(200);
  const s = search?.trim().replace(/[%,()]/g, '');
  if (s) q = q.or(`number.ilike.%${s}%,buyer_name.ilike.%${s}%`);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map(norm);
}

export async function getEstimate(id: string): Promise<Estimate | null> {
  const { data, error } = await supabase.from('estimates').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? norm(data) : null;
}

/** The estimate in the shape the bill printer and WhatsApp text use. */
export function estimateAsDoc(e: Estimate): Invoice {
  return { ...e, doc: 'estimate', invoice_date: e.estimate_date, paid_amount: 0, payment_mode: null, status: 'issued', cancel_reason: null } as Invoice;
}
