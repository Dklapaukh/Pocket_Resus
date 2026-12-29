// A41 (approved 29 Dec 2026): age 14 fills in 50 kg, an adult weight (EAS 7.2 p1: 14 x 3 = 42, rounded up to 50,
// owner ruling). Ages 0 to 13 are unchanged, 15 is refused. RSI column: EAS 9.3 p2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers/dom-app.mjs';
import { ROOT } from './helpers/engines.mjs';

const LIST = 'Under 1 year: 5 kg. 1 year: 10 kg. 2–5 years: 20 kg. 6–10 years: 30 kg. 11–13 years: 40 kg. 14 years: 50 kg.';
const ADULT_TUBES = 'Not shown for adults (over 40 kg or 14 years).';
const REFUSED = 'Enter a whole number of years, from 0 (under 1 year) to 14.';

/* The real drawn app in the fake browser, with no case saved. */
function newApp() {
  const app = openApp({ appDir: ROOT });
  app.window.scrollTo = () => {}; // jsdom does not implement window scrolling.
  const doc = app.window.document;
  const p = {
    app, doc,
    tap(selector) { app.click(selector); return p; },
    saved: () => JSON.parse(app.window.localStorage.getItem('resus-pocket-v1')),
    text: (selector) => doc.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim(),
    lines: (selector) => [...doc.querySelectorAll(selector)].map((el) => el.textContent.replace(/\s+/g, ' ').trim()),
    // Weight pop-up: type an age and tap "Use age estimate".
    estimate(age) { p.tap('[data-action=weight]'); app.type('#ageInput', age); return p.tap('[data-action=estimate]'); },
  };
  return p;
}
const fourteen = () => newApp().estimate('14').tap('[data-action=save-weight]');

test('A41: age 14 fills in 50 kg, with the source line, in the box, the saved case and the Log', () => {
  // The screen writes "CPG 7.2" out as "EAS guideline 7.2", as for every age; the saved case keeps "CPG 7.2".
  const saved = 'Estimated from age 14 years · CPG 7.2', drawn = 'Estimated from age 14 years · EAS guideline 7.2';
  const p = newApp().estimate('14');
  assert.equal(p.doc.querySelector('#weightInput').value, '50');
  assert.equal(p.text('#weightBasis'), drawn);
  p.tap('[data-action=save-weight]');
  const s = p.saved();
  assert.deepEqual([s.weight, s.age, s.group, s.weightSource], ['50', '14', 'Adult', saved]);
  assert.equal(s.events.at(-1).details, '50 kg · ' + saved);
  p.tap('.bottom-nav [data-tab=log]');
  assert.ok(p.text('.log-entry').includes('50 kg · ' + drawn), p.text('.log-entry'));
});

test('A41: age 14 gives the adult adrenaline, amiodarone and energy', () => {
  const p = fourteen().tap('#startCycle');
  assert.equal(p.text('#adrenalineCard .drug-dose'), '1 mg IV for an adult.');
  assert.equal(p.text('#amiodaroneCard .drug-dose'), '300 mg IV for an adult.');
  assert.equal(p.text('.header-energy'), 'Maximum joule setting for an adult.');
});

test('A41: age 14 gives the 50 kg RSI column', () => {
  const p = fourteen().tap('.bottom-nav [data-tab=guidance]').tap('[data-reference=rsi]');
  assert.deepEqual(p.lines('#sheet dd'), ['100 mcg IV', '100 mg IV', '50 mg IV', '100 mg IV']);
});

test('A41: ages 0 to 13 fill the same weights as before', () => {
  const expected = [5, 10, 20, 20, 20, 20, 30, 30, 30, 30, 30, 40, 40, 40];
  expected.forEach((kg, age) => {
    const p = newApp().estimate(String(age)).tap('[data-action=save-weight]');
    assert.equal(p.saved().weight, String(kg), 'age ' + age);
    assert.equal(p.saved().group, 'Child', 'age ' + age);
  });
});

test('A41: age 15 is refused and nothing is saved', () => {
  const p = newApp().estimate('15');
  assert.equal(p.text('#sheetError'), REFUSED);
  assert.equal(p.doc.querySelector('#weightInput').value, '');
  p.tap('[data-action=save-weight]');
  assert.deepEqual([p.saved()?.weight ?? '', p.saved()?.age ?? '', p.saved()?.events.length ?? 0], ['', '', 0]);
});

test('A41: the age list ends "14 years: 50 kg." and no message says to enter the weight for age 14', () => {
  const p = newApp().tap('[data-action=weight]');
  assert.equal(p.text('#sheet details p.caption'), LIST);
  p.app.type('#ageInput', '14');
  p.tap('[data-action=estimate]');
  assert.doesNotMatch(p.doc.body.textContent, /14: adult|14 years: adult|Age 14/);
});

test('A41: Tube sizes with age 14 or 15 and no weight still shows the adult line', () => {
  for (const age of ['14', '15']) {
    const p = newApp().tap('.bottom-nav [data-tab=guidance]').tap('[data-reference=tubes]');
    p.app.type('#referenceAge', age);
    p.tap('[data-save-age]');
    assert.equal(p.saved().weight, '', 'age ' + age);
    assert.equal(p.lines('#sheet .sheet-content p:not(#sheetError):not([hidden])')[0], ADULT_TUBES, 'age ' + age);
    assert.ok(p.lines('#sheet .sheet-content p').includes(LIST), 'age ' + age);
  }
});
