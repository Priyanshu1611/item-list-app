/**
 * Build-time feature flags for work whose backend isn't live yet.
 *
 * PURCHASES_LIVE: the supplier "New purchase" flow needs the create_purchase
 * RPC and the purchases table (migration 019). Until that migration is applied
 * to production, keep this false so the button stays hidden and nobody hits a
 * dead Save. Flip to true in the same change that confirms 019 is live.
 */
export const PURCHASES_LIVE = false;
