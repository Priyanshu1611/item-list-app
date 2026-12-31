/**
 * Turns a spoken bill ("do bag cement teen sau assi, ek PVC pipe") into bill lines.
 *
 * Speech comes from the phone's own recogniser in Hindi, so text arrives in
 * Devanagari, Latin or a mix ("2 बैग सीमेंट 380"). Everything is first spelled
 * in Latin letters, then numbers, units and rates are read, and the rest is
 * matched to the shop's items by sound. The shop always checks the lines
 * before they go on the bill.
 */

export type VoiceLine = {
  /** The words heard for the item, as spoken. */
  spoken: string;
  qty: number;
  unit: string | null;
  rate: number | null;
  itemId: string | null;
  /** Other items that matched just as well, for the shop to pick from. */
  alts: string[];
  /** 0..1. Below MATCH_OK the line is added as a one-time item for the shop to check. */
  score: number;
};

export const MATCH_OK = 0.6;

// ---------- Devanagari to Latin ----------

const CONS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'f', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h', 'ळ': 'l', 'क़': 'k', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f',
};
const NUKTA: Record<string, string> = { 'क': 'क़', 'ख': 'ख़', 'ग': 'ग़', 'ज': 'ज़', 'ड': 'ड़', 'ढ': 'ढ़', 'फ': 'फ़' };
const VOW: Record<string, string> = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o', 'ऍ': 'e' };
const MATRA: Record<string, string> = { 'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' };
const DIGITS = '०१२३४५६७८९';

/** Spells Devanagari in Latin letters, dropping the silent final "a". Other text passes through. */
export function toLatin(text: string): string {
  const s = text.normalize('NFC');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    let ch = s[i];
    if (s[i + 1] === '़' && NUKTA[ch]) { ch = NUKTA[ch]; i++; }
    const d = DIGITS.indexOf(ch);
    if (d >= 0) { out += String(d); continue; }
    if (CONS[ch]) {
      out += CONS[ch];
      const nx = s[i + 1];
      if (nx === '्') { i++; continue; }
      if (nx && MATRA[nx]) { out += MATRA[nx]; i++; continue; }
      // Inherent "a", unless this is the last letter of the word.
      const end = !nx || !/[\u0900-\u097F]/.test(nx) || nx === 'ं' || nx === 'ँ' || nx === 'ः';
      if (!end || nx === 'ं' || nx === 'ँ') out += 'a';
      continue;
    }
    if (VOW[ch]) { out += VOW[ch]; continue; }
    if (ch === 'ं' || ch === 'ँ') { out += 'n'; continue; }
    if (ch === 'ः') { out += 'h'; continue; }
    if (ch === '।' || ch === '॥') { out += '.'; continue; }
    if (ch === '़' || ch === '्') continue;
    out += ch;
  }
  return out;
}

/** A loose spelling key: Hindi and English spellings of the same sound come out alike. */
function soundKey(word: string): string {
  let w = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!w) return '';
  if (/^[a-z]{2,4}$/.test(w) && !/[aeiou]/.test(w)) w = w.split('').map((c) => LETTER[c] ?? c).join(''); // PVC, MCB said as letters
  w = w.replace(/c(?=[eiy])/g, 's').replace(/ck/g, 'k').replace(/c/g, 'k').replace(/q/g, 'k').replace(/x/g, 'ks')
    .replace(/ph/g, 'f').replace(/w/g, 'v').replace(/z/g, 'j').replace(/sh/g, 's').replace(/([kgcjtdpb])h/g, '$1')
    .replace(/(.)\1+/g, '$1');
  const head = w[0];
  const rest = w.slice(1).replace(/[aeiouy]/g, '');
  return (/[aeiouy]/.test(head) ? 'a' : head) + rest;
}
const LETTER: Record<string, string> = { b: 'bi', c: 'si', d: 'di', f: 'ef', g: 'ji', h: 'ech', j: 'je', k: 'ke', l: 'el', m: 'em', n: 'en', p: 'pi', q: 'kyu', r: 'ar', s: 'es', t: 'ti', v: 'vi', w: 'dablyu', x: 'eks', z: 'jed' };

/** Lighter key for number and unit words, where vowels matter (do / das). */
function wordKey(word: string): string {
  return word.toLowerCase().replace(/[^a-z0-9.]/g, '').replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/w/g, 'v').replace(/(.)\1+/g, '$1');
}

// ---------- Numbers ----------

const HI_NUM = [
  'शून्य', 'एक', 'दो', 'तीन', 'चार', 'पांच', 'छह', 'सात', 'आठ', 'नौ', 'दस', 'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस',
  'बीस', 'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस', 'उनतीस', 'तीस', 'इकतीस', 'बत्तीस', 'तैंतीस', 'चौंतीस', 'पैंतीस', 'छत्तीस', 'सैंतीस', 'अड़तीस', 'उनतालीस',
  'चालीस', 'इकतालीस', 'बयालीस', 'तैंतालीस', 'चवालीस', 'पैंतालीस', 'छियालीस', 'सैंतालीस', 'अड़तालीस', 'उनचास', 'पचास', 'इक्यावन', 'बावन', 'तिरेपन', 'चौवन', 'पचपन', 'छप्पन', 'सत्तावन', 'अट्ठावन', 'उनसठ',
  'साठ', 'इकसठ', 'बासठ', 'तिरेसठ', 'चौंसठ', 'पैंसठ', 'छियासठ', 'सड़सठ', 'अड़सठ', 'उनहत्तर', 'सत्तर', 'इकहत्तर', 'बहत्तर', 'तिहत्तर', 'चौहत्तर', 'पचहत्तर', 'छिहत्तर', 'सतहत्तर', 'अठहत्तर', 'उन्यासी',
  'अस्सी', 'इक्यासी', 'बयासी', 'तिरासी', 'चौरासी', 'पचासी', 'छियासी', 'सत्तासी', 'अट्ठासी', 'नवासी', 'नब्बे', 'इक्यानवे', 'बानवे', 'तिरानवे', 'चौरानवे', 'पचानवे', 'छियानवे', 'सत्तानवे', 'अट्ठानवे', 'निन्यानवे',
];
const NUM = new Map<string, number>();
HI_NUM.forEach((w, i) => NUM.set(wordKey(toLatin(w)), i));
const NUM_EXTRA: Record<string, number> = {
  ek: 1, do: 2, dou: 2, teen: 3, tin: 3, char: 4, chaar: 4, panch: 5, paanch: 5, paach: 5, chhe: 6, che: 6, chhah: 6, chah: 6, cheh: 6, saat: 7, sat: 7, aath: 8, nau: 9, no: 9, das: 10,
  gyarah: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20, bis: 20, pachchis: 25, pachis: 25, tees: 30, tis: 30, chalis: 40, pachas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100,
  'पाँच': 5, 'छः': 6, 'छे': 6,
};
for (const [w, v] of Object.entries(NUM_EXTRA)) NUM.set(wordKey(toLatin(w)), v);
const MULT = new Map<string, number>([['sau', 100], ['so', 100], ['hundred', 100], ['hajar', 1000], ['hazar', 1000], ['hajaar', 1000], ['thousand', 1000], ['lakh', 100000], ['lac', 100000], ['lakh', 100000]].map(([k, v]) => [wordKey(k as string), v as number]));
const FRAC = new Map<string, number>([['dedh', 1.5], ['derh', 1.5], ['dhai', 2.5], ['dhaai', 2.5], ['adha', 0.5], ['aadha', 0.5], ['half', 0.5]].map(([k, v]) => [wordKey(k as string), v as number]));
const PRE = new Map<string, number>([['sadhe', 0.5], ['saadhe', 0.5], ['sarhe', 0.5], ['saarhe', 0.5], ['sava', 0.25], ['savaa', 0.25], ['paune', -0.25]].map(([k, v]) => [wordKey(k as string), v as number]));

// ---------- Units and markers ----------

const UNIT_WORDS: Record<string, string> = {
  bag: 'bag', bags: 'bag', baig: 'bag', bori: 'bag', katta: 'bag',
  pcs: 'pcs', pc: 'pcs', piece: 'pcs', pieces: 'pcs', pis: 'pcs', nag: 'pcs', nug: 'pcs', adad: 'pcs',
  kg: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', gram: 'g', gm: 'g', gms: 'g', gram_: 'g',
  litre: 'ltr', liter: 'ltr', ltr: 'ltr', litar: 'ltr', ml: 'ml',
  meter: 'mtr', metre: 'mtr', mtr: 'mtr', mitar: 'mtr', mitr: 'mtr',
  box: 'box', dibba: 'box', dabba: 'box', dibbe: 'box', dabbe: 'box', packet: 'pack', paket: 'pack', pack: 'pack',
  dozen: 'dozen', darjan: 'dozen', set: 'set', pair: 'pair', jodi: 'pair', joda: 'pair', jore: 'pair', jodre: 'pair', jodaa: 'pair',
};
const UNIT = new Map<string, string>();
for (const [w, u] of Object.entries(UNIT_WORDS)) UNIT.set(wordKey(w), u);
for (const [w, u] of Object.entries({ 'बैग': 'bag', 'बोरी': 'bag', 'कट्टा': 'bag', 'पीस': 'pcs', 'नग': 'pcs', 'किलो': 'kg', 'ग्राम': 'g', 'लीटर': 'ltr', 'मीटर': 'mtr', 'डिब्बा': 'box', 'डिब्बे': 'box', 'डब्बा': 'box', 'बॉक्स': 'box', 'पैकेट': 'pack', 'दर्जन': 'dozen', 'सेट': 'set', 'जोड़ी': 'pair', 'जोड़ा': 'pair', 'जोड़े': 'pair' })) UNIT.set(wordKey(toLatin(w)), u);
/** Size words stay with the item name: "4 inch pipe", "2.5 mm taar". */
const SIZE = new Set(['inch', 'inc', 'ich', 'mm', 'em', 'emem', 'sut', 'sutar', 'foot', 'fut', 'feet', 'ft', 'sq', 'sqmm', 'amp', 'ampere', 'vat', 'watt', 'volt', 'kv', 'number', 'nambar', 'no.'].map(wordKey));
/** Words that mark the number next to them as the price. */
const RATE_AFTER = new Set(['ka', 'ke', 'ki', 'rupaye', 'rupay', 'rupe', 'rupee', 'rupees', 'rs', 'rs.', 'mein', 'me', 'vala', 'vale', 'vali', 'each', 'per', 'prati', 'rupaya'].map(wordKey));
const RATE_BEFORE = new Set(['rate', 'ret', 'rs', 'rs.', 'price', 'dam', 'daam', 'bhav', 'bhaav'].map(wordKey));
const FILLER = new Set(['aur', 'or', 'and', 'phir', 'fir', 'bhi', 'ji', 'bhai', 'dena', 'de', 'do_', 'dijiye', 'chahiye', 'lagao', 'likho', 'add', 'karo', 'kar', 'ek_', 'the', 'a', 'of', 'wala_'].map(wordKey));
const SPLIT = new Set(['aur', 'or', 'and', 'phir', 'fir', 'then', 'uske', 'baad', 'next'].map(wordKey));

type Tok = { raw: string; key: string; num?: number; mult?: number; frac?: number; pre?: number; unit?: string; size?: boolean; rateAfter?: boolean; rateBefore?: boolean; split?: boolean; filler?: boolean; cut?: boolean };

function tokenize(text: string): Tok[] {
  // Split on the original words so one-time items keep the shop's own script ("टोंटी", not "tontee").
  const prepared = text.normalize('NFC').replace(/[०-९]/g, (d) => String(DIGITS.indexOf(d))).replace(/₹\s*/g, ' ₹ ')
    .replace(/(\d),(?=\d{2,3}\b)/g, '$1').replace(/(\d)(?=[^\d\s.,\/])/g, '$1 ').replace(/([^\d\s.,\/₹])(?=\d)/g, '$1 ');
  const toks: Tok[] = [];
  for (const orig of prepared.split(/([,;!?\n।]|\.(?!\d)|\s+)/)) {
    if (!orig || /^\s+$/.test(orig)) continue;
    if (/^[,;!?\n।.]$/.test(orig)) { if (toks.length) toks[toks.length - 1].cut = true; continue; }
    const part = orig === '₹' ? 'rs' : toLatin(orig);
    const key = wordKey(part);
    if (!key) continue;
    const t: Tok = { raw: orig, key };
    if (/^\d+(\.\d+)?$/.test(part)) t.num = Number(part);
    else if (/^\d+\/\d+$/.test(part)) t.size = true;
    else if (NUM.has(key)) t.num = NUM.get(key);
    else if (MULT.has(key)) t.mult = MULT.get(key);
    else if (FRAC.has(key)) t.frac = FRAC.get(key);
    else if (PRE.has(key)) t.pre = PRE.get(key);
    if (t.num === undefined && t.mult === undefined && t.frac === undefined && t.pre === undefined && !t.size) {
      if (UNIT.has(key)) t.unit = UNIT.get(key);
      else if (SIZE.has(key)) t.size = true;
      else if (RATE_BEFORE.has(key)) t.rateBefore = true;
      else if (RATE_AFTER.has(key)) t.rateAfter = true;
      if (SPLIT.has(key)) t.split = true;
      else if (FILLER.has(key)) t.filler = true;
    }
    toks.push(t);
  }
  return toks;
}

/** Reads a number starting at i ("teen sau assi", "saadhe teen", "1250", "dedh sau"). */
function readNumber(toks: Tok[], i: number): { value: number; next: number } | null {
  let total = 0, cur = 0, any = false, pre = 0, j = i;
  if (toks[j]?.pre !== undefined && (toks[j + 1]?.num !== undefined)) { pre = toks[j].pre!; j++; }
  for (; j < toks.length; j++) {
    const t = toks[j];
    if (t.num !== undefined) { if (any && cur && t.num >= 1 && cur % 100 === 0 && t.num < 100) cur += t.num; else if (any && cur && !(cur % 100 === 0)) break; else cur = cur ? cur + t.num : t.num; any = true; }
    else if (t.frac !== undefined) { if (any && cur) break; cur = t.frac; any = true; }
    else if (t.mult !== undefined && any) {
      if (t.mult >= 1000) { total = (total + (cur || 1)) * t.mult; cur = 0; } else cur = (cur || 1) * t.mult;
    } else break;
    if (t.cut) { j++; break; }
  }
  if (!any) return null;
  let value = total + cur;
  if (pre) value = pre < 0 ? value - 0.25 : value + pre;
  return { value: Math.round(value * 100) / 100, next: j };
}

type Raw = { qty: number | null; unit: string | null; name: string[]; rate: number | null };

/** Splits the words into lines of quantity, unit, item words and price. */
export function parseSpokenBill(text: string): Raw[] {
  const toks = tokenize(text);
  const lines: Raw[] = [];
  let cur: Raw = { qty: null, unit: null, name: [], rate: null };
  const flush = () => { if (cur.name.length || cur.rate !== null) lines.push(cur); cur = { qty: null, unit: null, name: [], rate: null }; };
  let rateNext = false;
  for (let i = 0; i < toks.length;) {
    const t = toks[i];
    const n = readNumber(toks, i);
    if (n) {
      const after = toks[n.next];
      const cutAfter = toks[n.next - 1]?.cut;
      if (after?.size && !cutAfter) { cur.name.push(`${n.value} ${after.raw}`); i = n.next + 1; continue; }
      if (rateNext || (after?.rateAfter && !cutAfter && cur.name.length)) {
        cur.rate = n.value; rateNext = false; i = n.next + (after?.rateAfter && !cutAfter ? 1 : 0);
        if (toks[i - 1]?.cut) flush();
        continue;
      }
      if (!cur.name.length && cur.qty === null) { cur.qty = n.value; i = n.next; if (cutAfter) { /* number alone */ } continue; }
      if (cur.name.length && cur.rate === null && (!after || cutAfter || after.num !== undefined || after.pre !== undefined || after.frac !== undefined)) {
        cur.rate = n.value; i = n.next; if (cutAfter) flush(); continue;
      }
      flush(); cur.qty = n.value; i = n.next; continue;
    }
    if (t.rateBefore) { rateNext = true; i++; continue; }
    if (t.unit && !cur.unit && !cur.name.length) { cur.unit = t.unit; if (t.cut) flush(); i++; continue; }
    if (t.split) { if (cur.name.length) flush(); i++; continue; }
    if (t.rateAfter || t.filler) { if (t.cut && cur.name.length) flush(); i++; continue; }
    if (t.unit && cur.name.length && cur.rate === null) { cur.unit = cur.unit ?? t.unit; i++; continue; }
    if (cur.rate !== null && cur.name.length) flush();
    cur.name.push(t.raw);
    if (t.cut) flush();
    i++;
  }
  flush();
  return lines;
}

// ---------- Matching to items ----------

function keysOf(name: string): string[] {
  return toLatin(name).toLowerCase().split(/[^a-z0-9.\/]+/).filter(Boolean).map((w) => (/\d/.test(w) ? w.replace(/[^0-9a-z.\/]/g, '') : soundKey(w))).filter(Boolean);
}

function near(a: string, b: string): boolean {
  if (a === b) return true;
  if (/\d/.test(a) || /\d/.test(b)) return a.replace(/[a-z]+$/, '') === b.replace(/[a-z]+$/, '') && !!a.replace(/[a-z]+$/, '');
  if (Math.min(a.length, b.length) < 3) return false;
  if (a.startsWith(b) || b.startsWith(a)) return true;
  // One letter apart, only for longer words: short keys like tnt/tmt are different words.
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}

export function matchItem<T extends { id: string; name: string }>(spoken: string[], items: T[]): { item: T | null; score: number; alts: T[] } {
  const sk = keysOf(spoken.join(' '));
  if (!sk.length) return { item: null, score: 0, alts: [] };
  const scored = items.map((it) => {
    const ik = keysOf(it.name);
    if (!ik.length) return { it, score: 0, len: 99 };
    const hit = sk.filter((k) => ik.some((x) => near(k, x))).length;
    const cov = ik.filter((x) => sk.some((k) => near(k, x))).length;
    return { it, score: Math.round(((hit / sk.length) * 0.7 + (cov / ik.length) * 0.3) * 100) / 100, len: ik.length };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.len - b.len);
  if (!scored.length) return { item: null, score: 0, alts: [] };
  const top = scored[0];
  return { item: top.it, score: top.score, alts: scored.slice(1, 4).filter((x) => x.score >= top.score - 0.05 && x.score >= MATCH_OK).map((x) => x.it) };
}

/** The whole job: spoken text in, checked-ready bill lines out. */
export function voiceToLines<T extends { id: string; name: string }>(text: string, items: T[]): VoiceLine[] {
  return parseSpokenBill(text).filter((l) => l.name.length).map((l) => {
    const m = matchItem(l.name, items);
    const ok = m.score >= MATCH_OK;
    return { spoken: l.name.join(' '), qty: l.qty && l.qty > 0 ? l.qty : 1, unit: l.unit, rate: l.rate, itemId: ok && m.item ? m.item.id : null, alts: ok ? m.alts.map((a) => a.id) : [], score: m.score };
  });
}
