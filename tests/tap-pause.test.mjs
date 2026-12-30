// One short pause after a tap changes the screen (owner, 30 Dec 2026; replaces A54 and A56): a fast second tap does
// nothing, whatever lies under the finger. The tabs and the weight keypad always work. App mechanic.
// Also: the rhythm check has no ×, only "Back" or a choice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers/dom-app.mjs';
import { ROOT } from './helpers/engines.mjs';

const MIN = 60000, PAUSE = 500;
/* The real drawn app with CPR started and the pause running in real time. */
function app(savedState = null) {
  const a = openApp({ appDir: ROOT, savedState }), doc = a.window.document;
  a.window.scrollTo = () => {};
  a.quick = true;
  const p = {
    a,
    $: (selector) => doc.querySelector(selector),
    tap(...selectors) { for (const s of selectors) a.click(s); return p; },
    wait(ms = PAUSE) { a.advance(ms); return p; },
    slow(...selectors) { for (const s of selectors) p.tap(s).wait(); return p; },
    raw: () => a.window.localStorage.getItem('resus-pocket-v1'),
    saved: () => JSON.parse(p.raw()),
    types: () => p.saved().events.map((e) => e.type),
    title: () => (p.$('#sheet').hasAttribute('open') ? p.$('#sheetTitle').textContent : null),
    due: () => p.wait(2 * MIN).slow('#rhythmCheck'),
    escape() { const e = new a.window.Event('cancel', { cancelable: true }); p.$('#sheet').dispatchEvent(e); return e.defaultPrevented; },
  };
  return savedState ? p : p.slow('#startCycle');
}
const SHOCK = '#sheet [data-outcome=shock]', NO_SHOCK = '#sheet [data-outcome=noshock]', ROSC = '#sheet [data-outcome=rosc]';
const rhythm = (name) => `#sheet [data-record-rhythm="${name}"]`;

test('a second tap straight after a pop-up closes, opens or changes does nothing; half a second later it works', () => {
  const dose = '[data-drug=adrenaline]';
  const p = app().slow('[data-action=weight]').tap('[data-age-band="2"]').tap(dose).wait(PAUSE - 1).tap(dose);
  assert.deepEqual(p.types(), ['start', 'weight']);
  p.wait(1).tap(dose);
  assert.equal(p.types().at(-1), 'adrenaline');

  p.due().tap(SHOCK).tap(rhythm('VF'));
  assert.equal(p.title(), 'Record shock delivered');
  p.wait().tap(rhythm('Torsades')).tap('[data-confirm-torsades]');
  assert.equal(p.title(), 'Confirm Torsades');
  p.wait().tap('[data-confirm-torsades]').tap('[data-support=magnesium]');
  assert.deepEqual([p.title(), p.types().includes('magnesium')], [null, false]);
  p.wait().tap('[data-support=magnesium]');
  assert.equal(p.types().at(-1), 'magnesium');
});

test('the pause follows forms, tabs and Start CPR, and holds tick boxes too', () => {
  const p = app().slow('[data-custom-drug=adrenaline]');
  p.a.type('#drugForm [name=dose]', '1'); p.a.check('#drugForm [name=route][value=IV]'); p.a.submit('#drugForm');
  p.tap('[data-action=note]');
  assert.equal(p.title(), null);
  p.wait().tap('.bottom-nav [data-tab=checks]').tap('[data-check]');
  assert.equal(p.types().includes('checklist'), false);
  p.wait().tap('[data-check]');
  assert.equal(p.types().includes('checklist'), true);
  const fresh = app(JSON.stringify({ ...p.saved(), phase: 'Ready', events: [], cycle: 0, deadline: null })).tap('#startCycle', '#unexpectedRosc');
  assert.equal(fresh.title(), null);
});

test('the tabs work straight after a weight is saved; keypad digits are never dropped; repeated taps in place all count', () => {
  const p = app().tap('[data-action=weight]', '[data-key="1"]', '[data-key="2"]').wait().tap('[data-action=save-weight]', '.bottom-nav [data-tab=log]');
  assert.equal(p.saved().weight, '12');
  assert.equal(p.$('.bottom-nav [data-tab=log]').getAttribute('aria-current'), 'page');
  p.wait().slow('.bottom-nav [data-tab=live]').tap('[data-action=previous-shock]', '[data-action=previous-shock]');
  assert.equal(p.types().filter((type) => type === 'shock').length, 2);
});

test('no step of the rhythm check has ×; each has a way back or a choice', () => {
  const steps = [[], [SHOCK], [SHOCK, rhythm('Torsades')], [NO_SHOCK], [NO_SHOCK, rhythm('PEA')], [ROSC]];
  for (const taps of steps) {
    const p = app().due().slow(...taps);
    assert.ok(p.title(), 'a pop-up is open');
    assert.equal(p.$('#sheet .sheet-heading button'), null, p.title());
    assert.ok(p.$('[data-back-outcome],[data-back-rhythms],#sheet [data-close]'), p.title());
  }
});

test('Back from the three choices and from ROSC records nothing', () => {
  const p = app().due(), before = p.raw();
  assert.equal(p.slow(ROSC, '[data-back-outcome]').title(), 'Rhythm check');
  assert.equal(p.slow('#sheet [data-close]').title(), null);
  assert.equal(p.slow('#unexpectedRosc', '[data-back-outcome]').title(), null);
  assert.equal(p.raw(), before);
});

test('the phone\'s Back gesture goes back one step and never leaves a shock without its rhythm', () => {
  const p = app().due(), before = p.raw();
  p.slow(SHOCK, rhythm('Torsades'));
  assert.equal(p.escape(), true);
  assert.equal(p.wait().title(), 'Record shock delivered');
  p.$('#sheet').close(); // a phone that closes the pop-up regardless
  assert.equal(p.title(), 'Record shock delivered');
  p.escape();
  assert.equal(p.wait().title(), 'Rhythm check');
  assert.deepEqual(p.saved(), JSON.parse(before));
  p.escape();
  assert.equal(p.title(), null);
});

test('reopening: a rhythm still owed is asked for, but not once the case has ended or the entry was voided', () => {
  const p = app().due().slow(SHOCK), s = p.saved();
  assert.equal(app(p.raw()).title(), 'Record shock delivered');
  assert.equal(app(JSON.stringify({ ...s, phase: 'Ended', deadline: null })).title(), null);
  assert.equal(app(JSON.stringify({ ...s, events: s.events.map((e) => ({ ...e, voided: e.type === 'shock' })) })).title(), null);
});

test('Correct event: no "Recorded details" box for a rhythm check; still there for other events', () => {
  const p = app().slow('[data-action=note]');
  p.a.type('#noteForm [name=text]', 'Family present'); p.a.submit('#noteForm');
  p.wait().due().slow(SHOCK, rhythm('VF'), '.bottom-nav [data-tab=log]');
  const id = (type) => p.saved().events.find((e) => e.type === type).id;
  p.slow(`[data-edit="${id('shock')}"]`);
  assert.equal(p.$('#editForm [name=details]'), null);
  p.a.submit('#editForm');
  assert.equal(p.saved().events.find((e) => e.type === 'shock').details, 'VF · 200 J');
  p.wait().slow(`[data-edit="${id('note')}"]`);
  assert.equal(p.$('#editForm [name=details]').value, 'Family present');
});

test('A45: the "Earlier shocks / doses / cycles" button is gone; an old case still counts; earlier doses are recorded by "Other…" and "+ Event"', () => {
  const p = app().slow('[data-action=settings]');
  assert.equal(p.$('[data-action=history]'), null);
  assert.doesNotMatch(p.$('#sheet').textContent, /Earlier shocks/);
  const old = app(JSON.stringify({ ...p.saved(), priorShocks: 3, priorAmio: 1 }));
  assert.match(old.$('#timerPanel').textContent, /3\s*shocks/);
  assert.equal(old.$('#amiodaroneCard .record').textContent, 'If in VF or VT after six shocks', 'one dose already given');
  assert.match(old.$('#amiodaroneStatus').textContent, /1 dose/);

  const q = app().slow('[data-custom-drug=amiodarone]');
  const give = (dose) => { q.a.type('#drugForm [name=dose]', dose); q.a.check('#drugForm [name=route][value=IV]'); q.a.submit('#drugForm'); q.wait(); };
  give('300');
  assert.match(q.$('#amiodaroneStatus').textContent, /1 dose/);
  q.slow('[data-action=note]', '[data-custom-drug=other]');
  q.a.type('#drugForm [name=name]', 'Adrenaline');
  give('1');
  assert.deepEqual(q.types(), ['start', 'amiodarone', 'adrenaline']);
  assert.equal(q.$('#adrenalineCard .record').disabled, true, 'counts as a dose');
});

test('starting a new case shows no message', () => {
  const p = app().slow('[data-action=settings]', '[data-action=new]', '[data-action=confirm-new]');
  assert.equal(p.$('#toast').classList.contains('show'), false);
  assert.deepEqual(p.saved().events, []);
});
