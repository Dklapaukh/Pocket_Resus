// A46 (approved 29 Dec 2026): after the first amiodarone dose the card shows the next one at once: adult
// "150 mg IV for an adult.", child "Seek clinical advice". The grey button says "If in VF or VT after six shocks" until 6
// shocks in VF or VT; "1 dose recorded" and the time since the dose stay. From 6 shocks as before. EAS 3.14 p1;
// child: ruling A10.
import test from 'node:test';
import assert from 'node:assert/strict';
import { amiodaroneApp, SEC, MIN } from './helpers/amiodarone-app.mjs';
import { arrest, CARDS, fileLines } from './helpers/card-sessions.mjs';
import { recordState } from '../src/cards/engine.js';

const WAIT = 'If in VF or VT after six shocks';
const PATIENTS = [ // weight, first dose, the second dose line, the button from 6 shocks, greyed out then
  ['', 300, '150 mg IV for an adult.', 'Record 150 mg IV', false],
  ['70', 300, '150 mg IV for an adult.', 'Record 150 mg IV', false],
  ['15', 100, 'Seek clinical advice', 'Seek clinical advice', true],
];

function assertNext(p, dose) {
  assert.equal(p.dose(), dose);
  assert.doesNotMatch(p.card().textContent, /(300|100) mg/, 'the first dose is gone');
  assert.equal(p.words(), WAIT);
  assert.equal(p.grey(), true);
  assert.equal(p.status(), '1 dose recorded');
  assert.equal(p.due(), false, 'no "a dose is due" highlight while waiting');
}

test('A46: the card file holds the wording, the conditions and the source', () => {
  const card = CARDS.cards.find((c) => c.id === 'amiodarone-2');
  assert.deepEqual(card.show_when, ['arrest_running', { latest_rhythm_not: ['PEA', 'Asystole'] }, { never_recorded: 'Torsades' }, { doses_at_least: 1 }]);
  assert.deepEqual(card.wait, { until: [{ latest_rhythm: ['VF', 'VT'] }, { shocks_at_least: 6 }], app_text: WAIT, source: 'EAS 3.14 p1' });
  assert.deepEqual(fileLines('amiodarone-2', 'dose.child'), ['Seek clinical advice [app]']);
});

for (const [weight, first, dose, atSix, grey] of PATIENTS) {
  test(`A46 (weight "${weight}"): next dose at once, grey at 3, 4 and 5 shocks; at 6 as before`, () => {
    const p = amiodaroneApp({ weight }).shocks(3).record();
    assert.deepEqual(p.doses(), [first]);
    assertNext(p, dose);
    p.wait(MIN);
    assert.equal(p.since(), '01:00', 'time since the dose');
    for (const shocks of [4, 5]) {
      p.shock(); assertNext(p, dose);
      p.record().force();
      assert.deepEqual(p.doses(), [first], 'nothing recorded at ' + shocks + ' shocks');
    }
    p.shock();
    assert.deepEqual([p.dose(), p.words(), p.grey(), p.due()], [dose, atSix, grey, true]);
    p.record().record();
    assert.deepEqual(p.doses(), grey ? [first] : [first, 150], 'a double tap records one dose at most');
  });
}

test('A46: after two doses the card says "2 doses recorded" at any shock count', () => {
  for (const shocks of [0, 3, 6]) {
    const p = amiodaroneApp({ weight: '70' }).shocks(shocks).give('300').give('150');
    assert.deepEqual([p.words(), p.grey(), p.due()], ['2 doses recorded', true, false], shocks + ' shocks');
  }
});

test('A46: a dose given before 3 shocks by "Other…", or entered as an earlier dose, also brings the next one', () => {
  const other = amiodaroneApp({ weight: '70' }).give('300');
  assertNext(other, '150 mg IV for an adult.');
  const earlier = amiodaroneApp({ weight: '70' }).tap('[data-action=settings]').tap('#sheet [data-action=history]');
  earlier.app.select('#priorAmio', '1');
  earlier.tap('#sheet [data-action=save-history]');
  assertNext(earlier, '150 mg IV for an adult.');
});

test('A46: "Administration" and "Other…" work while the button is grey', () => {
  const p = amiodaroneApp({ weight: '15' }).shocks(3).record();
  p.tap('[data-drug-info=amiodarone]');
  assert.match(p.doc.querySelector('#sheet').textContent, /Seek clinical advice.*administer IV undiluted as a bolus/);
  p.close().wait(6 * SEC).give('50');
  assert.deepEqual(p.doses(), [100, 50]);
  assert.equal(p.words(), '2 doses recorded');
});

test('A46: undoing or voiding the first dose brings the first dose back', () => {
  for (const takeBack of [(p) => p.undo(), (p) => p.voidLast('amiodarone')]) {
    const p = amiodaroneApp({ weight: '70' }).shocks(3).record();
    takeBack(p);
    assert.deepEqual([p.dose(), p.words(), p.grey()], ['300 mg IV for an adult.', 'Record 300 mg IV', false]);
  }
});

test('A46: PEA and asystole hide it and VF brings it back; torsades hides it for the case', () => {
  const p = amiodaroneApp({ weight: '70' }).shocks(3).record();
  for (const rhythm of ['PEA', 'Asystole']) {
    p.noShock(rhythm);
    assert.equal(p.card(), null, rhythm);
    p.shock('VF');
    assert.equal(p.dose(), '150 mg IV for an adult.');
  }
  p.shock('Torsades').shock('VF');
  assert.equal(p.card(), null);
});

test('A46: taking back the sixth shock greys the button again; a shock corrected to Torsades hides the card', () => {
  const p = amiodaroneApp({ weight: '70' }).shocks(3).record().shocks(3);
  assert.equal(p.words(), 'Record 150 mg IV');
  p.voidLast('shock');
  assertNext(p, '150 mg IV for an adult.');
  p.correct('shock', 'Torsades');
  assert.equal(p.card(), null);
});

test('A46, A44: six shocks with no recorded rhythm make the second dose work', () => {
  const p = amiodaroneApp().previousShock(3).record().previousShock(2);
  assertNext(p, '150 mg IV for an adult.');
  p.previousShock();
  assert.deepEqual([p.words(), p.grey()], ['Record 150 mg IV', false]);
});

test('A46: after ROSC and the end the card stays, greyed out; with the special situation on it says "Manual review"', () => {
  const rosc = amiodaroneApp({ weight: '70' }).shocks(3).record().rosc();
  assert.deepEqual([rosc.dose(), rosc.words(), rosc.grey()], ['150 mg IV for an adult.', 'ROSC recorded', true]);
  const ended = amiodaroneApp({ weight: '70' }).shocks(3).record().end();
  assert.deepEqual([ended.words(), ended.grey()], ['Session ended', true]);
  const special = amiodaroneApp({ weight: '70' }).shocks(3).record().special();
  assert.deepEqual([special.words(), special.grey(), special.due()], ['Manual review', true, false]);
});

test('A46 engine: waiting comes before "Seek clinical advice" for a child, and before the 5-second lock', () => {
  const state = (c) => recordState(c.card('amiodarone-2', { anyPhase: true }), c.s);
  const after = (weight, more) => {
    const c = arrest({ weight }).shock().shock().shock().dose('amiodarone', 100);
    for (let i = 0; i < more; i++) c.shock();
    return c;
  };
  assert.equal(state(after('15', 0)), 'waiting');
  assert.equal(state(after('15', 2)), 'waiting');
  assert.equal(state(after('15', 3)), 'seek_advice');
  assert.equal(state(after('', 2)), 'waiting');
  assert.equal(state(after('', 3)), 'ready');
  assert.equal(state(after('', 3).dose('amiodarone', 150)), 'complete');
});
