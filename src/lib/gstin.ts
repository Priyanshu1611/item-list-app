/** GSTIN format and check digit. Shared by billing and parties. */
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Checks the format and the GSTIN check digit, so typos are caught before the bill is made. */
export function isValidGstin(value: string): boolean {
  const g = value.trim().toUpperCase();
  if (!GSTIN_RE.test(g)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = GSTIN_CHARS.indexOf(g[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(v / 36) + (v % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36] === g[14];
}

/** GST slabs a bill line may use (GST 2.0 slabs from 22 Sep 2025, plus older ones still on the books). The database checks the same list. */
export const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28, 40] as const;
