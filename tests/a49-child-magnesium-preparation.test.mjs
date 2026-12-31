// A49 (approved 29 Dec 2026): a child's magnesium "Administration" pop-up shows the volume beside the dose and, below,
// EAS 7.2 dilution 13 word for word. Nowhere else: not the main screen or the torsades confirmation. 5 and 10 kg bands:
// "Seek clinical advice", no steps. Adult unchanged. EAS 7.2 p4, p5, p11, p13, p15.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openApp } from './helpers/dom-app.mjs';
import { ROOT } from './helpers/engines.mjs';
import { CARDS } from './helpers/card-sessions.mjs';
import { checkCardFile, pageBody, sameWords } from '../src/cards/check.js';

const GUIDELINE_TEXT = JSON.parse(readFileSync(new URL('../src/cards/guideline-text.json', import.meta.url), 'utf8'));
const HEADING = '13. Magnesium IV 1 mmol/ml';
const STEPS = [
  'Draw up 5 ml of magnesium from a 10 mmol/5 ml ampoule.',
  'Dilute to a total volume of 10 ml using 0.9% sodium chloride.',
  'Discard unrequired drug and administer the volume from the tables IV over approximately 15 minutes, preferably into a running line.',
];
const VOLUME = /\d ml \(1 mmol\/ml\)/;

/* The real drawn app after torsades: what the confirmation showed, then the magnesium Administration pop-up. */
function afterTorsades(weight) {
  const app = openApp({ appDir: ROOT });
  app.window.scrollTo = () => {}; // jsdom does not implement window scrolling.
  const doc = app.window.document;
  const sheet = () => doc.querySelector('#sheet').textContent;
  if (weight) {
    app.click('[data-action=weight]');
    for (const key of weight) app.click(`[data-key="${key}"]`);
    app.click('[data-action=save-weight]');
  }
  app.click('#startCycle');
  app.advance(120000);
  app.click('#rhythmCheck');
  app.click('#sheet [data-outcome=shock]');
  app.click('#sheet [data-record-rhythm=Torsades]');
  const confirmation = sheet();
  app.advance(1000); // A56 pause
  app.click('[data-confirm-torsades]');
  app.advance(1000);
  const main = doc.querySelector('#main').textContent;
  app.click('[data-drug-info=magnesium]');
  return {
    confirmation, main, popup: sheet(),
    panel: doc.querySelector('#sheet .guideline-panel'),
    dose: [...doc.querySelectorAll('#sheet :is(.ref-dose, .ref-volume)')].map((p) => p.textContent).join(' · '),
    steps: [...doc.querySelectorAll('#sheet .guideline-panel li')].map((li) => li.textContent),
  };
}

for (const [weight, dose] of [['15', '4 mmol IV · 4 ml (1 mmol/ml)'], ['25', '6 mmol IV · 6 ml (1 mmol/ml)'], ['35', '8 mmol IV · 8 ml (1 mmol/ml)']]) {
  test(`A49: ${weight} kg: volume and dilution 13 in the Administration pop-up only`, () => {
    const p = afterTorsades(weight);
    assert.equal(p.dose, dose);
    assert.equal(p.panel.querySelector('.panel-band b').textContent, 'Paediatric Equipment and Drug Doses');
    assert.equal(p.panel.querySelector('.panel-band span').textContent, 'CPG EAS 7.2', 'not restyled as a reference');
    assert.equal(p.panel.querySelector('h3').textContent, HEADING);
    assert.deepEqual(p.steps, STEPS);
    assert.doesNotMatch(p.popup, /Administration time/);
    for (const elsewhere of [p.confirmation, p.main]) {
      assert.doesNotMatch(elsewhere, VOLUME);
      assert.doesNotMatch(elsewhere, /Dilute|Draw up 5 ml|Administration time/);
    }
  });
}

test('A49: 5 and 10 kg: "Seek clinical advice", no volume, no steps', () => {
  for (const weight of ['5', '10']) {
    const p = afterTorsades(weight);
    assert.equal(p.dose, 'Seek clinical advice');
    assert.equal(p.panel, null);
    assert.doesNotMatch(p.popup, VOLUME);
  }
});

test('A49: the adult pop-up (70 kg, or no weight) has no volume or panel', () => {
  for (const weight of ['70', '']) {
    const p = afterTorsades(weight);
    assert.equal(p.dose, '10 mmol (2.5 g) over 1-2 minutes for an adult.');
    assert.equal(p.panel, null);
    assert.doesNotMatch(p.popup, VOLUME);
  }
});

test('A49: the words are the PDF\'s, and the volumes are the ones printed on the band pages', () => {
  const page = (n) => sameWords(pageBody(GUIDELINE_TEXT['cpg-paediatric-equipment.pdf'][n - 1]));
  for (const words of [HEADING, STEPS[0], STEPS[1]]) assert.ok(page(4).includes(sameWords(words)), words);
  assert.ok(page(5).includes(sameWords(STEPS[2])));
  const printed = [null, null, '4 ml (1 mmol/ml)', '6 ml (1 mmol/ml)', '8 ml (1 mmol/ml)'];
  assert.deepEqual(CARDS.tables.eas72.rows.map((row) => row.magnesiumVolume), printed);
  for (const [n, mmol, volume] of [[11, 4, printed[2]], [13, 6, printed[3]], [15, 8, printed[4]]]) {
    assert.ok(page(n).includes(sameWords(`Magnesium IV ${mmol} mmol ${volume}`)), 'page ' + n);
  }
});

test('A49: the checker refuses a changed or missing part', () => {
  const problems = (change) => {
    const file = structuredClone(CARDS);
    change(file.cards.find((card) => card.id === 'magnesium').administration, file);
    return checkCardFile(file, GUIDELINE_TEXT).join('\n');
  };
  assert.equal(problems(() => {}), '');
  assert.match(problems((a) => { a.panel.steps[2].text = a.panel.steps[2].text.replace('15', '5'); }), /not found word for word/);
  assert.match(problems((a) => { a.panel.heading.text = '13. Magnesium IV 2 mmol/ml'; }), /not found word for word/);
  assert.match(problems((a) => { a.panel.steps = []; }), /steps: must be a list/);
  assert.match(problems((a) => { a.panel.guideline = '9.9'; }), /panel\.guideline/);
  assert.match(problems((a) => { a.volume.column = 'magnesiumLitres'; }), /volume/);
  assert.match(problems((a, file) => { file.tables.eas72.rows[2].magnesiumVolume = null; }), /volume exactly when it has a dose/);
});
