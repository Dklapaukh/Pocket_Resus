// A54 (approved 30 Dec 2026, app mechanic): after an age button saves the weight (A42), taps are ignored for 1 second,
// so a fast second tap cannot record a dose lying under the button. Nothing is greyed out or looks different.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers/dom-app.mjs';
import { ROOT } from './helpers/engines.mjs';

const AGE_2_TO_5 = '[data-age-band="2"]'; // 20 kg
const MIN = 60000;

/* A case in the real drawn app: CPR started, then the given rhythm checks. */
function arrest(...checks) {
  const app = openApp({ appDir: ROOT });
  app.window.scrollTo = () => {}; // jsdom does not implement window scrolling.
  const doc = app.window.document;
  const p = {
    app, doc,
    tap(selector) { app.click(selector); return p; },
    wait(ms) { app.advance(ms); return p; },
    saved: () => JSON.parse(app.window.localStorage.getItem('resus-pocket-v1')),
    types: () => p.saved().events.map((e) => e.type),
    open: () => doc.querySelector('#sheet').hasAttribute('open'),
    screen: () => { const s = app.surfaces(); return [s.header, s.main, s.sheet, s.nav, s.body]; },
  };
  p.tap('#startCycle');
  for (const [outcome, rhythm] of checks) {
    p.wait(2 * MIN).tap('#rhythmCheck').tap(`#sheet [data-outcome=${outcome}]`).tap(`#sheet [data-record-rhythm="${rhythm}"]`);
    if (rhythm === 'Torsades') p.wait(1000).tap('[data-confirm-torsades]').wait(1000); // A56 pause
    if (p.open()) p.tap('#sheet [data-close]');
  }
  return p;
}
const byAge = (p) => p.tap('[data-action=weight]').tap(AGE_2_TO_5);

const ASYSTOLE = ['noshock', 'Asystole'], VF = ['shock', 'VF'];
const DOSES = [
  ['adrenaline', [ASYSTOLE], '[data-drug=adrenaline]'],
  ['amiodarone', [VF, VF, VF], '[data-drug=amiodarone]'],
  ['magnesium', [['shock', 'Torsades']], '[data-support=magnesium]'],
];

for (const [drug, checks, button] of DOSES) {
  test(`A54: a second tap on ${drug} straight after an age button records nothing; after 1 second it records once`, () => {
    const p = byAge(arrest(...checks));
    const events = p.types();
    assert.equal(events.at(-1), 'weight');
    assert.equal(p.doc.querySelector(button).disabled, false, 'not greyed out');
    p.tap(button);
    p.wait(999).tap(button);
    assert.deepEqual(p.types(), events);
    p.wait(1).tap(button);
    assert.deepEqual(p.types(), [...events, drug]);
  });
}

test('A54: fluids, rhythm check, tabs, header and Settings ignore taps during the pause, and the screen is unchanged', () => {
  const p = byAge(arrest(['noshock', 'PEA']));
  p.wait(0);
  const before = p.screen(), saved = p.saved();
  for (const selector of ['[data-support=fluids]', '.bottom-nav [data-tab=log]', '.bottom-nav [data-tab=guidance]', '[data-action=weight]', '[data-action=settings]']) p.tap(selector);
  assert.equal(p.open(), false);
  assert.deepEqual([p.screen(), p.saved()], [before, saved]);
  p.wait(1000).tap('[data-support=fluids]');
  assert.equal(p.open(), true);

  const due = arrest().wait(2 * MIN - 500);
  byAge(due).wait(600);
  due.tap('#rhythmCheck');
  assert.equal(due.open(), false, 'rhythm check ignored');
  due.wait(400).tap('#rhythmCheck');
  assert.equal(due.open(), true);
});

test('A54: the screen looks the same as after "Use weight", which has no pause', () => {
  const aged = byAge(arrest(ASYSTOLE));
  const typed = arrest(ASYSTOLE).tap('[data-action=weight]').tap('[data-key="2"]').tap('[data-key="0"]').tap('[data-action=save-weight]');
  assert.equal(aged.screen()[1], typed.screen()[1]);
  typed.tap('[data-drug=adrenaline]');
  assert.equal(typed.types().at(-1), 'adrenaline');
});

test('A54: a phone clock set back does not lock the screen', () => {
  const p = byAge(arrest(ASYSTOLE));
  p.app.setNow(p.app.now - 10 * MIN);
  p.tap('[data-drug=adrenaline]');
  assert.equal(p.types().at(-1), 'adrenaline');
});
