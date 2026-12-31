import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyReply, extractDate } from '../../src/modules/calling/intent.ts';

// Fixed reference day so date maths is deterministic: Wed 30 Dec 2026 (UTC).
const TODAY = new Date('2026-12-30T00:00:00Z');
const c = (t: string) => classifyReply(t, TODAY);
const dow = (iso: string) => new Date(iso + 'T00:00:00Z').getUTCDay();

test('pay today: aaj / abhi / today', () => {
  assert.equal(c('aaj hi bhej deta hoon').intent, 'pay_today');
  assert.equal(c('abhi UPI karta hoon').intent, 'pay_today');
  assert.equal(c('मैं आज भेज दूँगा').intent, 'pay_today');
  assert.equal(c('turant bhejta hoon').intent, 'pay_today');
});

test('promise tomorrow: kal', () => {
  const r = c('kal de dunga');
  assert.equal(r.intent, 'promise_date');
  assert.equal(r.date, '2026-12-31');
  assert.equal(c('कल तक दे दूँगा').date, '2026-12-31');
});

test('promise parso / narso', () => {
  assert.equal(c('parso de dunga').date, '2027-01-01');
  assert.equal(c('परसों दूँगा').date, '2027-01-01');
  assert.equal(c('narso tak').date, '2027-01-02');
});

test('a concrete date beats a vague aaj: "aaj nahi, kal"', () => {
  const r = c('aaj nahi, kal pakka');
  assert.equal(r.intent, 'promise_date');
  assert.equal(r.date, '2026-12-31');
});

test('day of month: N tareekh / N ko / pehli', () => {
  assert.equal(c('5 tareekh ko dunga').date, '2027-01-05'); // 5 < 30 → next month
  assert.equal(c('31 tareekh ko').date, '2026-12-31'); // 31 >= 30 → this month
  assert.equal(c('1 ko de dunga').date, '2027-01-01');
  assert.equal(c('pehli tareekh ko').date, '2027-01-01');
  assert.equal(c('१० तारीख को').date, '2027-01-10'); // Devanagari digits
});

test('weekday names resolve to the next such day within a week', () => {
  const r = c('shukravar ko dunga');
  assert.equal(r.intent, 'promise_date');
  assert.equal(dow(r.date!), 5); // Friday
  const diff = (new Date(r.date! + 'T00:00:00Z').getTime() - TODAY.getTime()) / 86400000;
  assert.ok(diff >= 1 && diff <= 7, `within a week, got ${diff}`);
  assert.equal(dow(c('सोमवार को').date!), 1); // Monday
});

test('agle hafte / next week → +7', () => {
  assert.equal(c('agle hafte de dunga').date, '2027-01-06');
  assert.equal(c('next week').date, '2027-01-06');
});

test('dispute: already paid / wrong (past tense)', () => {
  assert.equal(c('maine to de diya').intent, 'dispute');
  assert.equal(c('ye galat hai').intent, 'dispute');
  assert.equal(c('payment ho gaya').intent, 'dispute');
  assert.equal(c('मैंने दे दिया').intent, 'dispute');
  assert.equal(c('already paid').intent, 'dispute');
});

test('"de dunga" (future) is a promise, not a dispute', () => {
  // no date word, so it is unclear rather than wrongly a dispute
  assert.equal(c('de dunga').intent, 'unclear');
  assert.equal(c('kal de dunga').intent, 'promise_date');
});

test('stop: opt out', () => {
  assert.equal(c('call mat karo').intent, 'stop');
  assert.equal(c('band karo ye sab').intent, 'stop');
  assert.equal(c('फ़ोन मत करो').intent, 'stop');
});

test('busy: call back later', () => {
  assert.equal(c('baad mein baat karte hain').intent, 'busy');
  assert.equal(c('abhi busy hoon').intent, 'busy');
  assert.equal(c('बाद में').intent, 'busy');
});

test('empty or gibberish is unclear', () => {
  assert.equal(c('').intent, 'unclear');
  assert.equal(c('hmm acha').intent, 'unclear');
  assert.equal(c('   ').intent, 'unclear');
});

test('extractDate returns null when there is no date', () => {
  assert.equal(extractDate('aaj bhej dunga', TODAY), null);
  assert.equal(extractDate('galat hai', TODAY), null);
});
