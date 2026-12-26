import { supabase } from '../../lib/supabase';
import type { Role } from '../shop/api';

export interface Item {
  id: string; business_id: string; name: string; category: string;
  selling_price: number; discount_percent: number; image_path: string | null;
  hsn: string | null; gst_rate: number; unit: string; price_includes_gst: boolean;
  created_at: string; updated_at: string;
  /** Inventory (migration 023). track_stock off = not counted; stock_qty may go negative. */
  track_stock: boolean; stock_qty: number; reorder_level: number | null;
  /** Only present for the owner. Staff read items through items_staff_view, which has no cost column. */
  buying_price?: number | null;
}

export type ItemInput = Pick<Item, 'name' | 'category' | 'selling_price' | 'discount_percent' | 'hsn' | 'gst_rate' | 'unit' | 'price_includes_gst' | 'image_path'>
  & { buying_price?: number | null; track_stock?: boolean; reorder_level?: number | null };

export type StockKind = 'opening' | 'purchase' | 'sale' | 'adjust' | 'return' | 'cancel';
export interface StockMovement {
  id: string; item_id: string; qty_change: number; kind: StockKind;
  note: string | null; source_kind: string | null; source_ref: string | null; created_at: string;
}

export const UNITS = ['pcs', 'kg', 'g', 'ltr', 'ml', 'mtr', 'box', 'pack', 'dozen', 'bag', 'set', 'pair'] as const;

const num = (v: unknown) => (v === null || v === undefined ? v : Number(v));
function normalise(r: any): Item {
  return { ...r, selling_price: Number(r.selling_price), discount_percent: Number(r.discount_percent ?? 0), gst_rate: Number(r.gst_rate ?? 0),
    track_stock: !!r.track_stock, stock_qty: Number(r.stock_qty ?? 0), reorder_level: num(r.reorder_level ?? null) as number | null,
    buying_price: num(r.buying_price) as any };
}

export async function listItems(businessId: string, role: Role): Promise<Item[]> {
  const table = role === 'admin' ? 'items' : 'items_staff_view';
  const { data, error } = await supabase.from(table).select('*').eq('business_id', businessId).order('name');
  if (error) throw error;
  return (data ?? []).map(normalise);
}

export async function createItem(businessId: string, input: ItemInput): Promise<Item> {
  const { data, error } = await supabase.from('items').insert({ ...input, business_id: businessId }).select().single();
  if (error) throw error;
  return normalise(data);
}

/** Bulk insert (CSV import). Inserts in chunks and returns how many rows were saved. */
export async function createItems(businessId: string, inputs: ItemInput[]): Promise<number> {
  let saved = 0;
  for (let i = 0; i < inputs.length; i += 200) {
    const chunk = inputs.slice(i, i + 200).map((input) => ({ ...input, business_id: businessId }));
    const { data, error } = await supabase.from('items').insert(chunk).select('id');
    if (error) throw error;
    saved += data?.length ?? 0;
  }
  return saved;
}

export async function updateItem(id: string, input: Partial<ItemInput>): Promise<Item> {
  const { data, error } = await supabase.from('items').update(input).eq('id', id).select().single();
  if (error) throw error;
  return normalise(data);
}

export async function deleteItem(id: string): Promise<void> {
  const { error } = await supabase.rpc('delete_item_for_user', { item_id: id });
  if (error) throw error;
}

export async function uploadItemImage(businessId: string, itemId: string, uri: string): Promise<string> {
  const response = await fetch(uri);
  const blob = await response.blob();
  const type = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
  const ext = type.split('/')[1].replace('jpeg', 'jpg');
  const path = `${businessId}/${itemId}.${ext}`;
  const { error } = await supabase.storage.from('item-images').upload(path, blob, { upsert: true, contentType: type });
  if (error) throw error;
  const { data } = supabase.storage.from('item-images').getPublicUrl(path);
  return `${data.publicUrl}?v=${Date.now()}`;
}

/** Record a manual stock change (receive, opening, adjust, return). qtyChange is a delta: + in, − out. */
export async function adjustStock(itemId: string, qtyChange: number, kind: Exclude<StockKind, 'sale' | 'cancel'>, note?: string | null): Promise<Item> {
  const { data, error } = await supabase.rpc('adjust_stock', { p_item: itemId, p_qty: qtyChange, p_kind: kind, p_note: note ?? null });
  if (error) throw error;
  return normalise(data);
}

/** Stock history for one item, newest first. */
export async function listStockMovements(itemId: string): Promise<StockMovement[]> {
  const { data, error } = await supabase.from('stock_movements').select('id,item_id,qty_change,kind,note,source_kind,source_ref,created_at')
    .eq('item_id', itemId).order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  return (data ?? []).map((r: any) => ({ ...r, qty_change: Number(r.qty_change) }));
}

export { isLowStock, isOutOfStock } from './stockLogic';

/** Price the customer pays after the item's own discount. */
export const priceAfterDiscount = (i: Pick<Item, 'selling_price' | 'discount_percent'>) =>
  i.discount_percent ? Math.round(i.selling_price * (100 - i.discount_percent)) / 100 : i.selling_price;
