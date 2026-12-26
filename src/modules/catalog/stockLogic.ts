// Pure stock helpers, kept free of supabase so they can be unit-tested under node.
export type StockItem = { track_stock: boolean; stock_qty: number; reorder_level?: number | null };

/** A tracked item is low when it has a reorder level and is at or below it. */
export const isLowStock = (i: StockItem) =>
  i.track_stock && i.reorder_level != null && i.stock_qty <= i.reorder_level;

export const isOutOfStock = (i: Pick<StockItem, 'track_stock' | 'stock_qty'>) =>
  i.track_stock && i.stock_qty <= 0;
