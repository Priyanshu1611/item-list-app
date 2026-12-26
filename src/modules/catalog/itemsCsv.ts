// Map shop items to/from CSV so a shopkeeper can export their price list to Excel
// and bulk-add items from a spreadsheet. Header-based and forgiving: column order
// does not matter and common aliases (Price/Rate/MRP, Tax, Discount) are accepted.
import { toCsv, parseCsv } from '../../lib/csv';
import type { Item, ItemInput } from './api';

// Mirror of api.UNITS, kept here so this module (and its tests) don't pull in the
// Supabase client. An unknown unit falls back to 'pcs' anyway.
const UNITS = ['pcs', 'kg', 'g', 'ltr', 'ml', 'mtr', 'box', 'pack', 'dozen', 'bag', 'set', 'pair'] as const;

const HEADERS = ['Name', 'Category', 'Selling price', 'Discount %', 'GST %', 'HSN', 'Unit', 'Price includes GST'] as const;
const COST = 'Buying price';

const yesNo = (b: boolean) => (b ? 'Yes' : 'No');

/** Export items as CSV rows. withCost adds the owner-only buying price column. */
export function itemsToCsv(items: Item[], opts: { withCost?: boolean } = {}): string {
  const header = opts.withCost ? [...HEADERS, COST] : [...HEADERS];
  const rows = items.map((i) => {
    const base = [i.name, i.category ?? '', i.selling_price, i.discount_percent ?? 0, i.gst_rate ?? 0, i.hsn ?? '', i.unit ?? 'pcs', yesNo(i.price_includes_gst)];
    return opts.withCost ? [...base, i.buying_price ?? ''] : base;
  });
  return toCsv([header, ...rows]);
}

/** Export a stock snapshot. withValue adds the owner-only stock value (qty × buying price). */
export function stockToCsv(items: Item[], opts: { withValue?: boolean } = {}): string {
  const header = ['Name', 'Unit', 'In stock', 'Reorder level'];
  if (opts.withValue) header.push('Stock value');
  const rows = items.map((i) => {
    const base: (string | number)[] = [i.name, i.unit ?? 'pcs', i.stock_qty, i.reorder_level ?? ''];
    if (opts.withValue) base.push(i.buying_price != null ? Math.round(i.stock_qty * i.buying_price * 100) / 100 : '');
    return base;
  });
  return toCsv([header, ...rows]);
}

/** A ready-to-fill template with the headers and one example row. */
export function itemsCsvTemplate(): string {
  return toCsv([[...HEADERS], ['Aashirvaad Atta 10kg', 'Grocery', 550, 0, 5, '1101', 'bag', 'Yes']]);
}

const norm = (s: string) => s.trim().toLowerCase().replace(/[%()]/g, '').replace(/\s+/g, ' ').trim();
// Header text -> item field. Aliases keep imports from breaking on small wording changes.
const FIELD: Record<string, keyof ItemInput> = {
  name: 'name', 'item name': 'name', item: 'name', product: 'name',
  category: 'category', group: 'category',
  'selling price': 'selling_price', price: 'selling_price', rate: 'selling_price', mrp: 'selling_price', 'sale price': 'selling_price',
  'discount': 'discount_percent', 'discount %': 'discount_percent',
  'gst': 'gst_rate', 'gst %': 'gst_rate', 'gst rate': 'gst_rate', tax: 'gst_rate', 'tax %': 'gst_rate',
  hsn: 'hsn', 'hsn code': 'hsn', 'hsn/sac': 'hsn',
  unit: 'unit', uom: 'unit',
  'price includes gst': 'price_includes_gst', inclusive: 'price_includes_gst', 'gst included': 'price_includes_gst',
  'buying price': 'buying_price', cost: 'buying_price', 'purchase price': 'buying_price',
};

const num = (v: string) => { const n = Number(String(v).replace(/[₹,\s]/g, '')); return Number.isFinite(n) ? n : NaN; };
const unitOf = (v: string) => { const u = v.trim().toLowerCase(); return (UNITS as readonly string[]).includes(u) ? u : 'pcs'; };
const inclusiveOf = (v: string) => { const s = v.trim().toLowerCase(); return !['no', 'n', 'false', '0', 'exclusive', 'excl', 'extra'].includes(s); };

export interface ParsedItems { inputs: ItemInput[]; errors: string[]; total: number }

/** Parse an uploaded CSV into item inputs, with per-row errors for anything skipped. */
export function parseItemsCsv(text: string): ParsedItems {
  const rows = parseCsv(text);
  if (!rows.length) return { inputs: [], errors: ['The file is empty.'], total: 0 };
  const cols = rows[0].map((h) => FIELD[norm(h)]);
  if (!cols.includes('name') || !cols.includes('selling_price')) {
    return { inputs: [], errors: ['The file needs at least a "Name" and a "Selling price" column.'], total: 0 };
  }
  const inputs: ItemInput[] = [];
  const errors: string[] = [];
  const body = rows.slice(1);
  body.forEach((row, idx) => {
    if (row.every((c) => c.trim() === '')) return; // skip blank lines silently
    const get = (f: keyof ItemInput) => { const at = cols.indexOf(f); return at >= 0 ? (row[at] ?? '').trim() : ''; };
    const line = idx + 2; // 1-based incl. header
    const name = get('name');
    if (!name) { errors.push(`Row ${line}: no name — skipped.`); return; }
    const price = num(get('selling_price'));
    if (!Number.isFinite(price) || price < 0) { errors.push(`Row ${line} (${name}): price is not a number — skipped.`); return; }
    const disc = num(get('discount_percent'));
    const gst = num(get('gst_rate'));
    const cost = get('buying_price') ? num(get('buying_price')) : null;
    inputs.push({
      name: name.slice(0, 120),
      category: get('category').slice(0, 60),
      selling_price: price,
      discount_percent: Number.isFinite(disc) && disc > 0 ? Math.min(disc, 100) : 0,
      gst_rate: Number.isFinite(gst) && gst >= 0 ? gst : 0,
      hsn: get('hsn') || null,
      unit: unitOf(get('unit')),
      price_includes_gst: cols.includes('price_includes_gst') ? inclusiveOf(get('price_includes_gst')) : true,
      image_path: null,
      buying_price: cost !== null && Number.isFinite(cost) ? cost : null,
    });
  });
  return { inputs, errors, total: body.filter((r) => r.some((c) => c.trim() !== '')).length };
}
