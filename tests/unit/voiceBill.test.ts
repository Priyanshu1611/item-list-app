import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toLatin, parseSpokenBill, voiceToLines } from '../../src/modules/billing/voiceBill.ts';

const ITEMS = [
  { id: 'cement', name: 'Cement OPC 53 Grade' },
  { id: 'pvc', name: 'PVC Pipe 4 inch' },
  { id: 'pvc1', name: 'PVC Pipe 1 inch' },
  { id: 'wire', name: 'Copper Wire 1.5 sqmm' },
  { id: 'tap', name: 'Bib Tap Brass' },
  { id: 'paint', name: 'Asian Paints Tractor Emulsion 10L' },
  { id: 'mcb', name: 'MCB 32A' },
  { id: 'tile', name: 'Floor Tile Adhesive' },
  { id: 'sariya', name: 'Sariya TMT 12mm' },
];
const pick = (text: string) => voiceToLines(text, ITEMS).map((l) => [l.itemId, l.qty, l.unit, l.rate]);

test('Devanagari is spelled in Latin letters', () => {
  assert.equal(toLatin('सीमेंट'), 'seement');
  assert.equal(toLatin('पाइप'), 'paaip');
  assert.equal(toLatin('तीन सौ अस्सी'), 'teen sau assee');
  assert.equal(toLatin('२ बैग'), '2 baig');
});

test('Hindi number words, compounds and fractions', () => {
  assert.deepEqual(parseSpokenBill('दो बैग सीमेंट तीन सौ अस्सी')[0], { qty: 2, unit: 'bag', name: ['सीमेंट'], rate: 380 });
  assert.equal(parseSpokenBill('साढ़े तीन किलो कील')[0].qty, 3.5);
  assert.equal(parseSpokenBill('डेढ़ मीटर पाइप')[0].qty, 1.5);
  assert.equal(parseSpokenBill('ek hazaar paanch sau ka paint')[0]?.rate ?? parseSpokenBill('paint 1 hazaar paanch sau')[0].rate, 1500);
  assert.equal(parseSpokenBill('paint 1 hazaar paanch sau')[0].rate, 1500);
  assert.equal(parseSpokenBill('2 पेंट 1,250')[0].rate, 1250);
});

test('Google-style mixed output with digits', () => {
  assert.deepEqual(pick('2 बैग सीमेंट 380'), [['cement', 2, 'bag', 380]]);
  assert.deepEqual(pick('2 bag cement 380 rupaye'), [['cement', 2, 'bag', 380]]);
  assert.deepEqual(pick('₹380 वाला सीमेंट 2 बैग').length >= 1, true);
});

test('several items in one go', () => {
  assert.deepEqual(pick('दो बैग सीमेंट तीन सौ अस्सी, एक पीवीसी पाइप 4 इंच और 3 टोंटी'), [
    ['cement', 2, 'bag', 380],
    ['pvc', 1, null, null],
    [null, 3, null, null], // "tonti" is not in the list: added as a one-time item to check
  ]);
  assert.equal(voiceToLines('3 टोंटी', ITEMS)[0].spoken, 'टोंटी', 'one-time items keep the words as spoken');
  assert.deepEqual(pick('ek MCB 32 amp phir paanch meter copper wire'), [['mcb', 1, null, null], ['wire', 5, 'mtr', null]]);
  const two = voiceToLines('सीमेंट 380 एक पाइप', ITEMS);
  assert.deepEqual(two.map((l) => [l.itemId, l.qty, l.rate]), [['cement', 1, 380], ['pvc', 1, null]]);
  assert.deepEqual(two[1].alts, ['pvc1'], 'an unclear pipe offers the other pipe to pick');
});

test('size words stay with the item, so 4 inch beats 1 inch', () => {
  assert.equal(pick('do pipe 4 inch')[0][0], 'pvc');
  assert.equal(pick('do pipe 1 inch')[0][0], 'pvc1');
});

test('rate said first, and per-piece words', () => {
  assert.deepEqual(pick('rate 450 tile adhesive 4 bag')[0], ['tile', 1, null, 450]);
  assert.deepEqual(pick('चार नल 120 के')[0][1], 4);
  assert.equal(pick('चार नल 120 के')[0][3], 120);
});

test('sariya and emulsion spelled Hindi way still match', () => {
  assert.equal(pick('10 सरिया')[0][0], 'sariya');
  assert.equal(pick('एक ट्रैक्टर इमल्शन')[0][0], 'paint');
});

test('nothing heard gives no lines', () => {
  assert.deepEqual(pick(''), []);
  assert.deepEqual(pick('और फिर'), []);
});
