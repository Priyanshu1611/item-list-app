/**
 * Build-time feature flags for work whose backend isn't live yet.
 *
 * PURCHASES_LIVE: the supplier "New purchase" flow needs the create_purchase
 * RPC and the purchases table (migration 019). Migration 019 is fully applied
 * to production (tables, RPCs, trigger, and the ledger source_kind constraint
 * widening) as of 2026-12-25, so the flow is now live.
 */
export const PURCHASES_LIVE = true;
