// A41 (approved 29 Dec 2026): age 14 fills in 50 kg, an adult weight (EAS 7.2 p1: 14 x 3 = 42, rounded up to 50,
// owner ruling). Ages 0 to 13 are unchanged, 15 fills none.
// Since A42 the weight pop-up fills it from the "14 years 50 kg" button. RSI column: EAS 9.3 p2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers/dom-app.mjs';
import { ROOT } from './helpers/engines.mjs';
import { estimate } from '../src/engine/core.js';

const LIST = 'If the weight is not known, it can be estimated from the child’s age using formulae, noting that the formulae are a guide only and tend to underestimate true weight.';
const ADULT_TUBES = 'Not shown for adults (over 40 kg or 14 years).';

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
  };
  return p;
}
// The age tap, then the pause after it passes (A54).
const fourteen = () => { const p = newApp().tap('[data-action=weight]').tap('[data-age-band="14"]'); p.app.advance(1000); return p; };

test('A41: age 14 fills in 50 kg, with the source line, in the box, the saved case and the Log', () => {
  // The screen writes "CPG 7.2" out as "EAS guideline 7.2", as for every age; the saved case keeps "CPG 7.2".
  const saved = 'Estimated from age 14 years · CPG 7.2', drawn = 'Estimated from age 14 years · EAS guideline 7.2';
  const p = fourteen();
  const s = p.saved();
  assert.deepEqual([s.weight, s.group, s.weightSource], ['50', 'Adult', saved]);
  assert.equal(s.events.at(-1).details, '50 kg · ' + saved);
  p.tap('.bottom-nav [data-tab=log]');
  assert.ok(p.text('.log-entry').includes('50 kg · ' + drawn), p.text('.log-entry'));
  p.tap('[data-action=weight]');
  assert.equal(p.doc.querySelector('#weightInput').value, '50');
  assert.equal(p.text('#weightBasis'), drawn);
});

test('A41: age 14 gives the adult adrenaline, amiodarone and energy', () => {
  const p = fourteen().tap('#startCycle');
  assert.equal(p.text('#adrenalineCard .drug-dose'), '1 mg IV for an adult.');
  assert.equal(p.text('#amiodaroneCard .drug-dose'), '300 mg IV for an adult.');
  assert.equal(p.text('.header-energy'), 'Maximum joule setting for an adult.');
});

test('A41: age 14 gives the 50 kg RSI column', () => {
  const p = fourteen().tap('.bottom-nav [data-tab=guidance]').tap('[data-reference=rsi]');
  assert.deepEqual(p.lines('#sheet dd b'), ['100 mcg IV', '100 mg IV', '50 mg IV', '100 mg IV', '100 mg IV']);
});

test('A41: ages 0 to 14 give these weights, and 15 gives none', () => {
  const expected = [5, 10, 20, 20, 20, 20, 30, 30, 30, 30, 30, 40, 40, 40, 50];
  assert.deepEqual(expected.map((kg, age) => estimate(String(age))), expected);
  assert.equal(estimate('15'), null);
  const p = newApp().tap('[data-action=weight]');
  assert.equal(p.doc.querySelector('[data-age-band="15"]'), null);
});

test('A41: no message says to enter the weight for age 14', () => {
  const p = fourteen();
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
