// A43 (approved 29 Dec 2026; changes A23): the amiodarone card is on the Live screen from the start, before and after
// Start CPR, with the weight's dose. The record button is grey and says "If in VF or VT after three shocks" until there are 3
// shocks and the last recorded rhythm is VF or VT. "Administration" and "Other…" always work. Hidden while the last
// recorded rhythm is PEA or asystole, and for the rest of the case once torsades is recorded. EAS 3.14 p1, p2, EAS 7.2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { amiodaroneApp, SEC, MIN } from './helpers/amiodarone-app.mjs';
import { arrest, CARDS } from './helpers/card-sessions.mjs';
import { recordState } from '../src/cards/engine.js';

const WAIT = 'If in VF or VT after three shocks';
const PATIENTS = [ // weight, dose line, the button once it works, the amount recorded
  ['', '300 mg IV for an adult.', 'Record 300 mg IV', 300],
  ['70', '300 mg IV for an adult.', 'Record 300 mg IV', 300],
  ['15', '100 mg IV', 'Record 100 mg IV', 100],
];

function assertWaiting(p, dose) {
  assert.equal(p.dose(), dose);
  assert.equal(p.words(), WAIT);
  assert.equal(p.grey(), true);
  assert.equal(p.due(), false, 'no "a dose is due" highlight while waiting');
}

test('A43: the card file holds the wording, the conditions and the source', () => {
  const card = CARDS.cards.find((c) => c.id === 'amiodarone-1');
  assert.deepEqual(card.show_when, ['arrest_running', { latest_rhythm_not: ['PEA', 'Asystole'] }, { never_recorded: 'Torsades' }]);
  assert.deepEqual(card.wait, { until: [{ latest_rhythm: ['VF', 'VT'] }, { shocks_at_least: 3 }], app_text: WAIT, source: 'EAS 3.14 p1' });
});

for (const [weight, dose, works, mg] of PATIENTS) {
  test(`A43 (weight "${weight}"): grey card before Start CPR and at 0, 1, 2 shocks; works at 3 in VF`, () => {
    const p = amiodaroneApp({ weight, start: false });
    assertWaiting(p, dose);
    p.record().force();
    p.start(); assertWaiting(p, dose);
    for (let shocks = 1; shocks <= 2; shocks++) {
      p.shock(); assertWaiting(p, dose);
      p.record().record().force();
    }
    assert.deepEqual(p.doses(), [], 'a tap while waiting records nothing');
    p.shock();
    assert.deepEqual([p.words(), p.grey(), p.due()], [works, false, true]);
    p.record().record();
    assert.deepEqual(p.doses(), [mg], 'a double tap records one dose');
    assert.equal(p.status(), '1 dose recorded');
  });
}

test('A43: hidden after PEA and after asystole; back with VF or VT', () => {
  const p = amiodaroneApp({ weight: '70' }).shocks(3);
  for (const rhythm of ['PEA', 'Asystole']) {
    p.noShock(rhythm);
    assert.equal(p.card(), null, rhythm);
    p.shock('VT');
    assert.equal(p.words(), 'Record 300 mg IV', 'back after ' + rhythm);
  }
  const early = amiodaroneApp().noShock('Asystole');
  assert.equal(early.card(), null);
  early.shock('VF'); assertWaiting(early, '300 mg IV for an adult.');
});

test('A43: torsades hides the card for the rest of the case, also after VF', () => {
  const p = amiodaroneApp({ weight: '70' }).shocks(3).shock('Torsades');
  assert.equal(p.card(), null);
  p.shocks(4, 'VF');
  assert.equal(p.card(), null);
  p.noShock('PEA').shock('VT');
  assert.equal(p.card(), null);
});

test('A43: "Administration" and "Other…" work while the button is grey', () => {
  const p = amiodaroneApp({ weight: '15' });
  p.tap('[data-drug-info=amiodarone]');
  assert.match(p.doc.querySelector('#sheet').textContent, /100 mg IV.*administer IV undiluted as a bolus/);
  p.close().give('50');
  assert.deepEqual(p.doses(), [50]);
  assert.equal(p.status(), '1 dose recorded');
  assert.equal(p.words(), 'If in VF or VT after six shocks', 'the next dose shows at once (A46)');
});

test('A43: after ROSC and the end the card stays, greyed out; with the special situation on it says "Manual review"', () => {
  const rosc = amiodaroneApp({ weight: '70' }).shocks(2).rosc();
  assert.deepEqual([rosc.words(), rosc.grey(), rosc.due()], ['ROSC recorded', true, false]);
  rosc.force();
  const ended = amiodaroneApp().end();
  assert.deepEqual([ended.words(), ended.grey()], ['Session ended', true]);
  const special = amiodaroneApp().special();
  assert.deepEqual([special.words(), special.grey(), special.due()], ['Manual review', true, false]);
  special.shocks(3);
  assert.equal(special.words(), 'Manual review');
  for (const p of [rosc, ended, special]) assert.deepEqual(p.doses(), []);
});

test('A43: undoing or voiding a shock, 3 shocks to 2, greys the button again', () => {
  for (const takeBack of [(p) => p.undo().undo(), (p) => p.voidLast('shock')]) {
    const p = amiodaroneApp({ weight: '70' }).shocks(3);
    assert.equal(p.words(), 'Record 300 mg IV');
    takeBack(p); // a shock is saved in two steps (shock, then rhythm), so undo takes two taps
    assert.equal(p.saved().events.filter((e) => e.type === 'shock' && !e.voided).length, 2);
    assertWaiting(p, '300 mg IV for an adult.');
  }
});

test('A43: a shock corrected in the log changes the card', () => {
  const p = amiodaroneApp({ weight: '70' }).shocks(3);
  p.correct('shock', 'Torsades');
  assert.equal(p.card(), null);
  p.correct('shock', 'VT');
  assert.equal(p.words(), 'Record 300 mg IV');
});

test('A43: the 5-second lock still applies to the working button', () => {
  const p = amiodaroneApp({ weight: '70' }).shocks(3).record();
  p.wait(2 * SEC).record();
  assert.deepEqual(p.doses(), [300]);
});

test('A43 engine: recordState says "waiting" after rosc, ended, manual and complete, before weight and "Seek clinical advice"', () => {
  // The amiodarone card on screen: amiodarone-1 before the first dose, amiodarone-2 after it (A46).
  const state = (c) => recordState(c.card('amiodarone-1', { anyPhase: true }) ?? c.card('amiodarone-2', { anyPhase: true }), c.s);
  assert.equal(state(arrest({ start: false })), 'waiting');
  assert.equal(state(arrest().shock().shock()), 'waiting');
  assert.equal(state(arrest().shock().shock().shock()), 'ready');
  assert.equal(state(arrest().noShock('PEA').shock().shock()), 'waiting', 'two shocks in VF after PEA');
  assert.equal(state(arrest({ weight: 'abc' })), 'waiting');
  assert.equal(state(arrest({ weight: 'abc' }).shock().shock().shock()), 'needs_weight');
  assert.equal(state(arrest().dose('amiodarone', 300).dose('amiodarone', 150).advance(MIN)), 'complete');
  assert.equal(state(arrest().special()), 'manual');
  assert.equal(state(arrest().rosc()), 'rosc');
  assert.equal(state(arrest().end()), 'ended');
});
