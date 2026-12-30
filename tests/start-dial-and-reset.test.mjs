// Owner requests of 31 Dec 2026: both clocks wait for the case to start; the minute dial; the shorter ••• menu;
// one-tap New patient after the end; a new case after two hours without a tap; "Reopen last case". App mechanics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers/dom-app.mjs';
import { ROOT } from './helpers/engines.mjs';

const MIN = 60000, HOUR = 60 * MIN;
function app(savedState = null) {
  const a = openApp({ appDir: ROOT, savedState }), doc = a.window.document;
  a.window.scrollTo = () => {};
  const p = {
    a, $: (s) => doc.querySelector(s),
    tap(...selectors) { for (const s of selectors) a.click(s); return p; },
    wait(ms) { a.advance(ms); return p; },
    dial(n) { for (let i = 0; i < Math.abs(n); i++) a.click(`[data-dial-step="${n < 0 ? -1 : 1}"]`); return p; },
    clocks: () => [p.$('#appClock').textContent, p.$('#resusClock').textContent],
    saved: () => JSON.parse(a.window.localStorage.getItem('resus-pocket-v1')),
    weigh: () => p.tap('[data-action=weight]', '[data-key="7"]', '[data-action=save-weight]'),
    menu() { p.tap('[data-action=settings]'); const out = [...doc.querySelectorAll('#sheet .stack [data-action]')].map((b) => b.dataset.action); p.tap('#sheet [data-close]'); return out; },
  };
  return p;
}

test('opened on the way: both clocks stay at 00:00, also after a weight, a previous shock and special situation; Start CPR starts both', () => {
  const p = app().wait(10 * MIN).weigh().tap('[data-action=previous-shock]', '[data-action=settings]');
  p.a.check('#specialInput'); p.tap('#sheet [data-close]').wait(5 * MIN);
  assert.deepEqual(p.clocks(), ['00:00', '00:00']);
  p.tap('#startCycle').wait(MIN);
  assert.deepEqual(p.clocks(), ['01:00', '01:00']);
  const s = p.saved();
  assert.equal(s.events.find((e) => e.preApp).at, s.appStart - 1, 'the previous shock stays before the start');
});

test('a dose or ROSC before Start CPR also starts the clocks; Undo puts them back to waiting', () => {
  for (const act of [['[data-drug=adrenaline]'], ['#unexpectedRosc', '#sheet [data-record-rhythm="Sinus rhythm"]', '.check-back']]) {
    const p = app().wait(3 * MIN).tap(...act);
    assert.notEqual(p.saved().events.length, 0);
    assert.equal(p.saved().appStart, p.a.now);
    p.tap('[data-action=settings]', '#undo').wait(MIN);
    assert.deepEqual(p.clocks(), ['00:00', '00:00']);
  }
});

test('dial +: already running from that moment, kept at Start CPR', () => {
  const p = app().wait(20 * MIN).dial(10);
  assert.deepEqual(p.clocks(), ['00:00', '10:00']);
  p.wait(3 * MIN);
  assert.equal(p.$('.dial-words').textContent, 'Already running 13 min');
  p.tap('#startCycle').wait(MIN);
  assert.deepEqual(p.clocks(), ['01:00', '14:00']);
});

test('dial −: counts down to arrival, then waits; the real Start CPR sets the start', () => {
  const p = app().dial(-5);
  assert.deepEqual(p.clocks(), ['00:00', '−05:00']);
  p.wait(2 * MIN);
  assert.equal(p.$('.dial-words').textContent, 'Arriving in 3 min');
  p.wait(6 * MIN);
  assert.deepEqual(p.clocks(), ['00:00', '00:00']);
  p.tap('#startCycle').wait(1000);
  assert.deepEqual(p.clocks(), ['00:01', '00:01']);
  const early = app().dial(-5).tap('#startCycle');
  assert.deepEqual(early.clocks(), ['00:00', '00:00']);
});

test('sliding the ruler sets the same value as the buttons', () => {
  const p = app(), strip = p.$('.dial-strip');
  strip.scrollLeft = (30 + 12) * 14;
  strip.dispatchEvent(new p.a.window.Event('scroll'));
  p.a.tick();
  assert.equal(p.clocks()[1], '12:00');
});

test('during a case the dial in the pop-up corrects the duration, never to less than the app clock', () => {
  const p = app().tap('#startCycle').wait(4 * MIN).tap('[data-action=resus-time]').dial(3).tap('[data-action=save-resus-time]');
  assert.deepEqual(p.clocks(), ['04:00', '07:00']);
  p.tap('[data-action=resus-time]').dial(-20).tap('[data-action=save-resus-time]');
  assert.deepEqual(p.clocks(), ['04:00', '04:00']);
});

test('the ••• menu: only case actions during a case', () => {
  const p = app();
  assert.deepEqual(p.menu(), ['explain-me', 'large', 'install']);
  p.tap('#startCycle');
  assert.deepEqual(p.menu(), ['end', 'new']);
});

test('after ROSC "End" and after the end "New patient" are on the Live screen; the last case can be reopened', () => {
  const p = app().tap('#startCycle', '#unexpectedRosc', '#sheet [data-record-rhythm="Sinus rhythm"]', '.check-back');
  p.tap('.end-button', '[data-action=confirm-end]');
  const old = p.saved();
  p.tap('.end-button');
  assert.equal(p.saved().phase, 'Ready');
  p.tap('[data-action=settings]', '[data-action=reopen-last]');
  assert.deepEqual(p.saved(), old);
});

test('two hours without a tap: a new case, the old one kept; just under two hours, nothing', () => {
  const p = app().tap('#startCycle').wait(2 * HOUR - 1000);
  assert.equal(p.saved().phase, 'Active');
  const old = p.saved();
  p.wait(1000);
  assert.deepEqual([p.saved().phase, p.saved().events.length], ['Ready', 0]);
  assert.deepEqual(JSON.parse(p.a.window.localStorage.getItem('resus-pocket-v1-last-case')), old);
});

test('any tap restarts the two hours; the tap that wakes an idle app records nothing', () => {
  const p = app().tap('#startCycle').wait(HOUR).tap('.bottom-nav [data-tab=log]', '.bottom-nav [data-tab=live]').wait(1.5 * HOUR);
  assert.equal(p.saved().phase, 'Active');
  const RealTick = p.a.tick; p.a.tick = () => {}; // the phone was asleep: no timer ran
  p.a.setNow(p.a.now + 3 * HOUR);
  p.a.click('[data-drug=adrenaline]');
  p.a.tick = RealTick;
  assert.deepEqual([p.saved().phase, p.saved().events.length], ['Ready', 0]);
});

test('a case without a saved last tap (older version) is not reset when opened', () => {
  const saved = JSON.stringify(app().tap('#startCycle').saved());
  assert.equal(app(saved).saved().phase, 'Active');
});
