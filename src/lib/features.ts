/**
 * Build-time feature flags for work whose backend isn't live yet.
 *
 * PURCHASES_LIVE: the supplier "New purchase" flow needs the create_purchase
 * RPC and the purchases table (migration 019). Migration 019 is fully applied
 * to production (tables, RPCs, trigger, and the ledger source_kind constraint
 * widening) as of 2026-12-25, so the flow is now live.
 */
export const PURCHASES_LIVE = true;

/**
 * VOICE_BILL_LIVE: the "Speak the bill" (bolkar bill banayein) flow on the new
 * bill screen. Paused 2026-12-25 — speech recognition quality wasn't good
 * enough in real testing. The code is kept intact; flip to true to bring it
 * back once it's been fixed and retested.
 */
export const VOICE_BILL_LIVE = false;

/**
 * INVENTORY_LIVE: stock tracking (migration 023 — stock_movements table, the
 * sale/cancel triggers and the adjust_stock RPC). Live as of 2026-12-26:
 * migration 023 is applied to production and this flow is turned on. It was
 * only turned on in the same change that applied 023, so prod code never ran
 * against a schema without these objects.
 */
export const INVENTORY_LIVE = true;

/**
 * DELIVERY_CHALLAN_LIVE: the delivery-challan flow needs the create_challan /
 * mark_challan_billed RPCs and the challans table (migration 025), plus the
 * journey_events 'demo_open' kind (migration 024). Live as of 2026-12-26:
 * migrations 024 and 025 are applied to production (challans table, both RPCs,
 * counter kind 'challan') and verified, and this flow is turned on in the same
 * change that confirmed they're live, so prod code never ran against a schema
 * without these objects.
 */
export const DELIVERY_CHALLAN_LIVE = true;
