import { supabase } from '../../lib/supabase';
import { logJourney } from '../../lib/siteVisit';
import type { BillKind } from './gst';

export type PayMode = 'cash' | 'upi' | 'card' | 'bank';

export interface Invoice {
  id: string; business_id: string; kind: BillKind; number: string; invoice_date: string; fy: string;
  party_id: string | null; seller: { name: string; trade_name: string; gstin: string | null; state_code: string | null; address: string | null; phone: string | null; upi_id: string | null; footer: string | null };
  buyer_name: string | null; buyer_phone: string | null; buyer_gstin: string | null; buyer_address: string | null; buyer_state_code: string | null;
  place_of_supply: string | null; is_inter_state: boolean; line_count: number;
  gross_total: number; discount_total: number; taxable_total: number; cgst_total: number; sgst_total: number; igst_total: number;
  round_off: number; grand_total: number; paid_amount: number; payment_mode: PayMode | null; notes: string | null;
  status: 'issued' | 'cancelled'; cancel_reason: string | null; created_at: string;
  /** Set only when an estimate or delivery challan is shown or printed through the bill layout. */
  doc?: 'estimate' | 'challan';
}

export interface InvoiceLine {
  id: string; line_no: number; item_id: string | null; name: string; hsn: string | null; unit: string;
  qty: number; rate: number; price_includes_gst: boolean; discount_percent: number; gst_rate: number;
  gross: number; discount: number; taxable_value: number; cgst: number; sgst: number; igst: number; line_total: number;
}

export interface NewBill {
  client_ref: string;
  kind: BillKind;
  invoice_date?: string;
  party_id?: string | null;
  buyer?: { name?: string; phone?: string; gstin?: string; address?: string; state_code?: string };
  payment_mode?: PayMode;
  paid_amount?: number | null;
  notes?: string;
  lines: { item_id?: string | null; name: string; hsn?: string | null; unit?: string; qty: number; rate: number; discount_percent?: number; gst_rate?: number; price_includes_gst?: boolean }[];
}

const MONEY = ['gross_total', 'discount_total', 'taxable_total', 'cgst_total', 'sgst_total', 'igst_total', 'round_off', 'grand_total', 'paid_amount'] as const;
const LINE_NUM = ['qty', 'rate', 'discount_percent', 'gst_rate', 'gross', 'discount', 'taxable_value', 'cgst', 'sgst', 'igst', 'line_total'] as const;
const normInv = (r: any): Invoice => { const o = { ...r }; MONEY.forEach((k) => (o[k] = Number(o[k]))); return o; };
const normLine = (r: any): InvoiceLine => { const o = { ...r }; LINE_NUM.forEach((k) => (o[k] = Number(o[k]))); return o; };

export async function createBill(bill: NewBill): Promise<Invoice> {
  const { data, error } = await supabase.rpc('create_invoice', { p: bill });
  if (error) throw error;
  // Count the first bill this browser makes in the anonymous journey (web only, once per browser).
  logJourney('first_bill', 'visitor');
  return normInv(data);
}

export async function cancelBill(id: string, reason: string): Promise<Invoice> {
  const { data, error } = await supabase.rpc('cancel_invoice', { p_invoice: id, p_reason: reason });
  if (error) throw error;
  return normInv(data);
}

export interface BillFilter { from?: string; to?: string; search?: string; partyId?: string; limit?: number }

export async function listBills(businessId: string, f: BillFilter = {}): Promise<Invoice[]> {
  let q = supabase.from('invoices').select('*').eq('business_id', businessId)
    .order('invoice_date', { ascending: false }).order('created_at', { ascending: false }).order('number', { ascending: false }).limit(f.limit ?? 100);
  if (f.from) q = q.gte('invoice_date', f.from);
  if (f.to) q = q.lte('invoice_date', f.to);
  if (f.partyId) q = q.eq('party_id', f.partyId);
  const s = f.search?.trim();
  if (s) q = q.or(`number.ilike.%${s.replace(/[%,()]/g, '')}%,buyer_name.ilike.%${s.replace(/[%,()]/g, '')}%`);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map(normInv);
}

export async function getBill(id: string): Promise<{ invoice: Invoice; lines: InvoiceLine[] } | null> {
  const [{ data: inv, error: e1 }, { data: lines, error: e2 }] = await Promise.all([
    supabase.from('invoices').select('*').eq('id', id).maybeSingle(),
    supabase.from('invoice_lines').select('*').eq('invoice_id', id).order('line_no'),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  if (!inv) return null;
  return { invoice: normInv(inv), lines: (lines ?? []).map(normLine) };
}

export interface SummaryRow { kind: BillKind; gst_rate: number; bills: number; taxable: number; cgst: number; sgst: number; igst: number; total: number }

export async function salesSummary(from: string, to: string): Promise<SummaryRow[]> {
  const { data, error } = await supabase.rpc('sales_summary', { p_from: from, p_to: to });
  if (error) throw error;
  return (data ?? []).map((r: any) => ({ ...r, gst_rate: Number(r.gst_rate), bills: Number(r.bills), taxable: Number(r.taxable), cgst: Number(r.cgst), sgst: Number(r.sgst), igst: Number(r.igst), total: Number(r.total) }));
}
