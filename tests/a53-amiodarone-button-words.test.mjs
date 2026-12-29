// A53 (approved 30 Dec 2026): the grey amiodarone button says "If in VF or VT after three shocks" for the first dose
// and "If in VF or VT after six shocks" for the second. Only the words change: when the button works is as before.
// EAS 3.14 p1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { amiodaroneApp } from './helpers/amiodarone-app.mjs';
import { CARDS } from './helpers/card-sessions.mjs';

const FIRST = 'If in VF or VT after three shocks';
const SECOND = 'If in VF or VT after six shocks';

test('A53: the card file holds the two new wordings', () => {
  const words = (id) => CARDS.cards.find((card) => card.id === id).wait.app_text;
  assert.deepEqual([words('amiodarone-1'), words('amiodarone-2')], [FIRST, SECOND]);
});

test('A53: first dose: the new words, grey, until the third shock; then it works', () => {
  const p = amiodaroneApp({ weight: '70' });
  for (let shocks = 0; shocks < 3; shocks++) {
    assert.deepEqual([p.words(), p.grey()], [FIRST, true], shocks + ' shocks');
    p.shock();
  }
  assert.deepEqual([p.words(), p.grey()], ['Record 300 mg IV', false]);
});

test('A53: second dose: the new words, grey, until the sixth shock; then it works', () => {
  const p = amiodaroneApp({ weight: '70' }).shocks(3).record();
  for (let shocks = 3; shocks < 6; shocks++) {
    assert.deepEqual([p.words(), p.grey()], [SECOND, true], shocks + ' shocks');
    p.shock();
  }
  assert.deepEqual([p.words(), p.grey()], ['Record 150 mg IV', false]);
});
