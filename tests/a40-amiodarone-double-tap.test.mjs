// A40 (decision 31, 29 Dec 2026): protection against accidental double-taps on the amiodarone card. For 5 s after a
// dose is recorded the amiodarone button does nothing, but it keeps its normal look and words (NOT greyed out).
// Undoing or voiding the dose frees it at once; "Other…" is not affected. Dose, wording and when the card shows are
// unchanged. App mechanic, built as lock_s: 5 on both amiodarone cards.
// Checked: an adult with 6 shocks in VF, where quick taps would otherwise record 300 mg and then 150 mg; the 5 s edge;
// undo, void and "Other…"; a 15 kg child, whose second dose is "Seek clinical advice" (A10).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers/dom-app.mjs';
import { ROOT } from './helpers/engines.mjs';

const SEC = 1000, MIN = 60000;
const weight = (a, digits) => { a.click('[data-action=weight]'); for (const k of digits) a.click(`[data-key="${k}"]`); a.click('[data-action=save-weight]'); };
const shock = (a) => { a.advance(2 * MIN); a.click('[data-action=rhythm-check]'); a.click('[data-outcome=shock]'); a.click('[data-record-rhythm=VF]'); };
const sixShocks = (kg) => {
  const a = openApp({ appDir: ROOT });
  a.window.scrollTo = () => {}; // jsdom does not implement window scrolling.
  weight(a, kg); a.click('[data-action=start]');
  for (let i = 0; i < 6; i++) shock(a);
  return a;
};
const doses = a => JSON.parse(a.surfaces().stored).events.filter(e => e.type === 'amiodarone' && !e.voided);
const mg = a => doses(a).map(e => Number(e.dose));
const btn = a => a.window.document.querySelector('#amiodaroneCard button[data-drug=amiodarone]');
const tap = a => a.click('#amiodaroneCard button[data-drug=amiodarone]');
const assertNormalSecondDoseButton = (a) => {
  assert.equal(btn(a).disabled, false, 'not greyed out');
  assert.equal(btn(a).textContent, 'Record 150 mg IV');
};

test('A40: two and three quick taps record ONE 300 mg dose; the button is not greyed out', () => {
  for (const taps of [2, 3]) {
    const a = sixShocks('70');
    for (let i = 0; i < taps; i++) tap(a);
    assert.deepEqual(mg(a), [300], taps + ' taps');
    assertNormalSecondDoseButton(a);
  }
});

test('A40: still ignored at 4.999 s; works at 5 s and records 150 mg; a quick tap after that adds nothing', () => {
  const a = sixShocks('70');
  tap(a);
  a.advance(5 * SEC - 1); tap(a);
  assert.deepEqual(mg(a), [300], 'tap at 4.999 s is ignored');
  assertNormalSecondDoseButton(a);
  a.advance(1); tap(a);
  assert.deepEqual(mg(a), [300, 150], 'free at 5 s');
  tap(a);
  assert.deepEqual(mg(a), [300, 150]);
});

test('A40: undoing the dose frees the button at once', () => {
  const a = sixShocks('70');
  tap(a);
  a.click('[data-action=settings]'); a.click('#undo');
  assert.deepEqual(mg(a), []);
  tap(a);
  assert.deepEqual(mg(a), [300]);
});

test('A40: voiding the dose frees the button at once', () => {
  const a = sixShocks('70');
  tap(a);
  const [dose] = doses(a);
  a.click('[data-tab=log]'); a.click(`[data-edit="${dose.id}"]`); a.click(`[data-void="${dose.id}"]`);
  a.click('[data-tab=live]');
  assert.deepEqual(mg(a), []);
  tap(a);
  assert.deepEqual(mg(a), [300]);
});

test('A40: "Other…" still records inside the 5 seconds', () => {
  const a = sixShocks('70');
  tap(a);
  a.click('[data-custom-drug=amiodarone]');
  a.type('#drugForm [name=dose]', '150'); a.check('#drugForm [name=route][value=IV]'); a.submit('#drugForm');
  assert.deepEqual(mg(a), [300, 150]);
});

test('A40: a child (15 kg): a quick second tap records nothing and the card says "Seek clinical advice"', () => {
  const a = sixShocks('15');
  tap(a);
  assert.equal(doses(a).length, 1);
  tap(a);
  assert.equal(doses(a).length, 1);
  assert.match(a.window.document.querySelector('#amiodaroneCard .drug-dose').textContent, /^Seek clinical advice$/);
  a.advance(6 * SEC); tap(a);
  assert.equal(doses(a).length, 1, 'still nothing to record once the lock has ended');
});

test('A40: a 300 mg dose entered by "Other…" also starts the 5-second lock', () => {
  const a = sixShocks('70');
  a.click('[data-custom-drug=amiodarone]');
  a.type('#drugForm [name=dose]', '300'); a.check('#drugForm [name=route][value=IV]'); a.submit('#drugForm');
  a.click('[data-tab=live]');
  tap(a);
  assert.deepEqual(mg(a), [300], 'a tap straight after is ignored');
  a.advance(5 * SEC); tap(a);
  assert.deepEqual(mg(a), [300, 150]);
});

test('A40: the amiodarone lock does not stop another medicine: adrenaline is recorded straight after', () => {
  const a = sixShocks('70');
  tap(a);
  a.click('[data-drug=adrenaline]');
  assert.equal(JSON.parse(a.surfaces().stored).events.filter(e => e.type === 'adrenaline').length, 1);
});
