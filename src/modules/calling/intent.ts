// Rule-based classifier for the udhaar reminder call.
//
// The calling agent never makes up words: it only sorts the customer's reply
// into a fixed set of intents and, for a promise, pulls out the promised date.
// This file is that classifier. It needs no model (the design's rules path),
// works on Hindi (Devanagari), romanized Hinglish and English, and is the
// reference the unit tests check. It imports nothing, so it is safe to transpile
// straight into a browser script for the "Test call" page.

export type CallIntent =
  | 'pay_today' // will pay now/today
  | 'promise_date' // will pay on a specific later day
  | 'dispute' // says it is wrong / already paid
  | 'busy' // call back later
  | 'stop' // opt out of reminder calls
  | 'unclear'; // couldn't tell

export interface Classification {
  intent: CallIntent;
  /** For promise_date: the promised day as yyyy-mm-dd (UTC date arithmetic). */
  date?: string;
  /** The matched phrase, for display/debugging. */
  matched?: string;
}

const DEVA_DIGITS: Record<string, string> = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };

function normalize(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[०-९]/g, (d) => DEVA_DIGITS[d] || d)
    .replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ') // drop punctuation; keep letters, numbers and combining marks (Devanagari matras/nukta)
    .replace(/\s+/g, ' ')
    .trim();
}

function has(hay: string, needles: string[]): string | null {
  for (const n of needles) if (hay.indexOf(n) >= 0) return n;
  return null;
}

// --- keyword sets (Devanagari + romanized + English) ---
const STOP = ['band karo', 'band kar', 'mat karo', 'call mat', 'mat kiya karo', 'pareshan mat', 'phone mat', 'stop calling', 'do not call', 'dont call', 'unsubscribe', 'बंद करो', 'बंद कर', 'मत करो', 'कॉल मत', 'फ़ोन मत', 'परेशान मत', 'दोबारा मत'];
// "de diya / de diye / diya tha / ho gaya / kar diya" = already paid (past tense) → dispute.
const DISPUTE = ['galat', 'ghalat', 'de diya', 'de diye', 'diya tha', 'diya hai', 'de chuka', 'de chuki', 'chukta kar', 'chuka diya', 'ho gaya', 'ho chuka', 'kar diya', 'already paid', 'already done', 'paid already', 'maine diya', 'payment ho', 'galat hai', 'गलत', 'ग़लत', 'दे दिया', 'दे दिये', 'दे दी', 'दे चुका', 'चुका दिया', 'हो गया', 'हो चुका', 'कर दिया', 'भेज दिया', 'bhej diya'];
const BUSY = ['baad me', 'baad mein', 'baad m', 'abhi busy', 'abhi vyast', 'thodi der', 'thode der', 'busy hoon', 'busy hu', 'call back', 'phir baat', 'phir baad', 'abhi nahi baat', 'बाद में', 'बाद मे', 'व्यस्त', 'थोड़ी देर', 'अभी बात नहीं', 'फिर बात'];
const PAY_TODAY = ['aaj', 'abhi', 'abhi bhej', 'abhi karta', 'turant', 'abhi de', 'abhi hi', 'today', 'right now', 'abhi bhejta', 'kar deta hoon', 'abhi upi', 'आज', 'अभी', 'तुरंत', 'अभी भेज', 'अभी देता', 'अभी करता'];

const WEEKDAYS: Record<string, number> = {
  // 0 = Sunday ... 6 = Saturday
  raviwar: 0, ravivar: 0, itwar: 0, itvaar: 0, sunday: 0, 'रविवार': 0, 'इतवार': 0,
  somwar: 1, somvar: 1, monday: 1, 'सोमवार': 1,
  mangalwar: 2, mangalvar: 2, tuesday: 2, 'मंगलवार': 2,
  budhwar: 3, budhvar: 3, wednesday: 3, 'बुधवार': 3,
  guruwar: 4, guruvar: 4, brihaspativar: 4, thursday: 4, 'गुरुवार': 4, 'बृहस्पतिवार': 4,
  shukrawar: 5, shukravar: 5, friday: 5, 'शुक्रवार': 5,
  shaniwar: 6, shanivar: 6, saturday: 6, 'शनिवार': 6,
};

function toISO(ms: number): string {
  const d = new Date(ms);
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${d.getUTCFullYear()}-${m}-${day}`;
}

function startOfDayUTC(today: Date): number {
  return Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
}

const DAY = 86400000;

/** Pull a promised date out of the reply, or null if none is found. */
export function extractDate(norm: string, today: Date = new Date()): string | null {
  const base = startOfDayUTC(today);
  const tokens = norm.split(' ');
  const tok = (list: string[]) => tokens.some((t) => list.indexOf(t) >= 0);

  // relative day words (token match, since \b is unreliable around Devanagari)
  if (tok(['narso', 'नरसों'])) return toISO(base + 3 * DAY);
  if (tok(['parso', 'parson', 'परसों'])) return toISO(base + 2 * DAY);
  if (tok(['kal', 'कल'])) return toISO(base + DAY);
  if (norm.indexOf('agle hafte') >= 0 || norm.indexOf('next week') >= 0 || norm.indexOf('अगले हफ') >= 0) return toISO(base + 7 * DAY);

  // "N tareekh" / "N tarikh" / "N ko" / "N taarikh" — a day of the month
  const dom = norm.match(/(\d{1,2})\s*(?:(?:tareekh|tareek|tarikh|taarikh|ko)\b|तारीख़|तारीख|को)/);
  const ord = tok(['pehli', 'pahli', 'पहली']) ? 1 : (dom ? parseInt(dom[1], 10) : 0);
  if (ord >= 1 && ord <= 31) {
    let y = today.getUTCFullYear(), mo = today.getUTCMonth();
    if (ord < today.getUTCDate()) { mo += 1; if (mo > 11) { mo = 0; y += 1; } }
    return toISO(Date.UTC(y, mo, ord));
  }

  // weekday name → the next such weekday (at least tomorrow)
  const words = norm.split(' ');
  for (const w of words) {
    if (w in WEEKDAYS) {
      const target = WEEKDAYS[w];
      const cur = new Date(base).getUTCDay();
      let add = (target - cur + 7) % 7;
      if (add === 0) add = 7; // "this Friday" when today is Friday → next Friday
      return toISO(base + add * DAY);
    }
  }
  return null;
}

/** Classify a customer's spoken or typed reply. */
export function classifyReply(text: string, today: Date = new Date()): Classification {
  const norm = normalize(text);
  if (!norm) return { intent: 'unclear' };

  let m: string | null;
  if ((m = has(norm, STOP))) return { intent: 'stop', matched: m };
  if ((m = has(norm, DISPUTE))) return { intent: 'dispute', matched: m };

  // A concrete future date beats a vague "aaj", e.g. "aaj nahi, kal dunga".
  const date = extractDate(norm, today);
  if (date) return { intent: 'promise_date', date, matched: 'date' };

  // BUSY before PAY_TODAY so "abhi busy hoon" is busy, not "pay now".
  if ((m = has(norm, BUSY))) return { intent: 'busy', matched: m };
  if ((m = has(norm, PAY_TODAY))) return { intent: 'pay_today', matched: m };
  return { intent: 'unclear' };
}
