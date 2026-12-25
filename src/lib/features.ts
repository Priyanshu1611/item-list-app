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
