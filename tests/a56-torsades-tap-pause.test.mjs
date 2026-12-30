// A56 (approved 30 Dec 2026): after "Torsades de pointes" opens its confirmation, and after "Confirm Torsades" records,
// every tap is ignored for 1 second (the A54 pause), so a fast second tap cannot confirm torsades or record the
// magnesium lying under the button on a small phone. App mechanic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers/dom-app.mjs';
import { ROOT } from './helpers/engines.mjs';

/* The real drawn app with the shock pop-up open. weight "" = none entered. */
function shockPopUp(weight) {
  const app = openApp({ appDir: ROOT });
  app.window.scrollTo = () => {}; // jsdom does not implement window scrolling.
  const doc = app.window.document;
  const p = {
    app,
    saved: () => JSON.parse(app.window.localStorage.getItem('resus-pocket-v1')),
    tap(selector) { app.click(selector); return p; },
    wait(ms) { app.advance(ms); return p; },
    title: () => doc.querySelector('#sheetTitle').textContent,
    open: () => doc.querySelector('#sheet').hasAttribute('open'),
    magnesium: () => p.saved().events.filter((e) => e.type === 'magnesium').length,
    rhythms: () => p.saved().events.filter((e) => e.type === 'shock').map((e) => e.rhythm),
  };
  if (weight) {
    p.tap('[data-action=weight]');
    for (const key of weight) p.tap(`[data-key="${key}"]`);
    p.tap('[data-action=save-weight]');
  }
  return p.tap('#startCycle').wait(120000).tap('#rhythmCheck').tap('#sheet [data-outcome=shock]');
}

for (const [who, weight] of [['adult, no weight', ''], ['child, 15 kg', '15']]) {
  test(`A56 (${who}): taps within 1 second of "Torsades de pointes" do nothing; after 1 second Confirm works`, () => {
    const p = shockPopUp(weight).tap('[data-record-rhythm=Torsades]');
    const before = p.saved();
    for (const ms of [0, 500, 499]) {
      p.wait(ms).tap('[data-confirm-torsades]').tap('[data-back-rhythms]').tap('#sheet [data-close]');
      assert.deepEqual([p.open(), p.title(), p.saved()], [true, 'Confirm Torsades', before], ms + ' ms');
    }
    p.wait(1).tap('[data-confirm-torsades]');
    assert.deepEqual(p.rhythms(), ['Torsades']);
  });

  test(`A56 (${who}): a tap on magnesium within 1 second of "Confirm Torsades" records nothing; after 1 second it does`, () => {
    const p = shockPopUp(weight).tap('[data-record-rhythm=Torsades]').wait(1000).tap('[data-confirm-torsades]');
    p.tap('[data-support=magnesium]').wait(999).tap('[data-support=magnesium]');
    assert.equal(p.magnesium(), 0);
    p.wait(1).tap('[data-support=magnesium]');
    assert.equal(p.magnesium(), 1);
  });
}

test('A56: no pause after the other rhythm buttons', () => {
  const p = shockPopUp('').tap('[data-record-rhythm=VF]').tap('[data-drug=adrenaline]');
  assert.equal(p.saved().events.at(-1).type, 'adrenaline');
});
