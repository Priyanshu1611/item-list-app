/** Turns Supabase and network errors into a sentence a shopkeeper can act on. */
export function friendlyError(e: unknown): string {
  const err = e as { message?: string; code?: string; details?: string } | null;
  const msg = err?.message ?? String(e ?? '');
  if (/Failed to fetch|Network request failed|NetworkError|fetch failed/i.test(msg)) {
    return 'No internet connection. Check your network and try again.';
  }
  if (/JWT expired|invalid JWT|not signed in/i.test(msg)) return 'You were signed out. Please sign in again.';
  if (err?.code === '42501' || /permission denied|row-level security/i.test(msg)) {
    return /shop owner/i.test(msg) ? msg : 'Only the shop owner can do this.';
  }
  if (err?.code === '23514' || /violates check constraint/i.test(msg)) {
    if (/gstin/i.test(msg)) return 'GSTIN is not valid. It has 15 characters, like 27ABCDE1234F1Z5.';
    if (/phone/i.test(msg)) return 'Phone number is not valid.';
    if (/upi/i.test(msg)) return 'UPI ID is not valid. It looks like shopname@okaxis.';
    if (/hsn/i.test(msg)) return 'HSN code should be 4 to 8 digits.';
    if (/prefix/i.test(msg)) return 'Bill prefix can be 1 to 4 capital letters or digits.';
    return 'Some details are not valid. Check the fields and try again.';
  }
  if (err?.code === '23503') return 'This is still used elsewhere, so it cannot be removed.';
  return msg || 'Something did not work. Try again.';
}

/** The database refused a bill because the shop's free bills for the month are used up. */
export function isFreeLimit(e: unknown): boolean {
  return /FREE_LIMIT/.test((e as { message?: string } | null)?.message ?? '');
}
