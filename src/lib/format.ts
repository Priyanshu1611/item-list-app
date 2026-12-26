/** Indian digit grouping without relying on Intl (older Android builds lack full Intl). */
export function groupIndian(intText: string): string {
  if (intText.length <= 3) return intText;
  const last3 = intText.slice(-3);
  const rest = intText.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return rest + ',' + last3;
}

/** 123456.5 -> "₹1,23,456.50"; whole rupees drop the paise unless always is set. */
export function rupees(value: number | null | undefined, opts: { paise?: 'auto' | 'always'; sign?: boolean } = {}): string {
  const v = Number(value ?? 0);
  const neg = v < 0;
  const abs = Math.abs(v);
  const fixed = abs.toFixed(2);
  const [i, f] = fixed.split('.');
  const showPaise = opts.paise === 'always' || f !== '00';
  const body = '₹' + groupIndian(i) + (showPaise ? '.' + f : '');
  if (neg) return '-' + body;
  return opts.sign && v > 0 ? '+' + body : body;
}

export function plainAmount(value: number): string {
  const [i, f] = Math.abs(value).toFixed(2).split('.');
  return (value < 0 ? '-' : '') + groupIndian(i) + '.' + f;
}

/** Quantity without trailing zeros: 2 -> "2", 0.250 -> "0.25". */
export function qty(value: number): string {
  return String(Number(value.toFixed(3)));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-24" -> "24 Dec 2026" */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Today's date in India as YYYY-MM-DD, whatever the device time zone. */
export function todayIST(now: Date = new Date()): string {
  const ist = new Date(now.getTime() + (330 + now.getTimezoneOffset()) * 60000);
  return `${ist.getFullYear()}-${String(ist.getMonth() + 1).padStart(2, '0')}-${String(ist.getDate()).padStart(2, '0')}`;
}

export function monthRange(iso: string): { from: string; to: string } {
  const [y, m] = iso.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const mm = String(m).padStart(2, '0');
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(last).padStart(2, '0')}` };
}

/** Parse a typed amount: "1,200.50" -> 1200.5, "" -> null. */
export function parseAmount(text: string): number | null {
  const cleaned = text.replace(/[,\s₹]/g, '');
  if (cleaned === '') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

/** Digits only, Indian mobile as 10 digits; WhatsApp needs the 91 prefix. */
export function whatsappNumber(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length === 10) return '91' + digits;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  return null;
}
