// A48 (approved 29 Dec 2026): the rhythm pop-up opened straight after "Shock" or "No shock" has "‹ Back": it takes the
// entry back, puts the clock back and shows the three choices; it is not there when the pop-up is reopened. The Log's
// "Correct event" gives a shock or no-shock entry an "Outcome" choice (EAS 3.14 p1: the shock count).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openApp } from './helpers/dom-app.mjs';
import { ROOT } from './helpers/engines.mjs';

const MIN = 60000;

/* The real drawn app. weight "" = none entered. */
function app(weight = '', savedState = null) {
  const a = openApp({ appDir: ROOT, savedState });
  a.window.scrollTo = () => {}; // jsdom does not implement window scrolling.
  const doc = a.window.document;
  const $ = (selector) => doc.querySelector(selector);
  const p = {
    a, $,
    raw: () => a.window.localStorage.getItem('resus-pocket-v1'),
    saved: () => JSON.parse(p.raw()),
    events: (type) => p.saved().events.filter((e) => e.type === type),
    tap(selector) { a.click(selector); return p; },
    due() { a.advance(2 * MIN); return p.tap('#rhythmCheck'); },
    choose: (outcome) => p.tap(`#sheet [data-outcome=${outcome}]`),
    rhythm: (name) => p.tap(`#sheet [data-record-rhythm="${name}"]`),
    record(outcome, rhythm, energy) {
      p.due().choose(outcome);
      if (energy !== undefined) a.type('#shockEnergy', energy);
      p.rhythm(rhythm);
      if (rhythm === 'Torsades') { a.advance(1000); p.tap('[data-confirm-torsades]'); a.advance(1000); } // A56 pause
      if (rhythm === 'PEA') p.tap('#sheet [data-close]');
      return p;
    },
    back: () => $('#sheet [data-back-outcome]'),
    title: () => $('#sheetTitle')?.textContent,
    open: () => $('#sheet').hasAttribute('open'),
    edit: (id) => p.tap('.bottom-nav [data-tab=log]').tap(`[data-edit="${id}"]`),
    field: (name) => $(`#editForm [name=${name}]`),
    options: () => [...$('#editForm [name=rhythm]').options].map((o) => o.value),
    outcome(value) { a.select('#editForm [name=outcome]', value); return p; },
    save() { a.submit('#editForm'); return p.tap('.bottom-nav [data-tab=live]'); },
    count: () => $('.shock-total')?.textContent ?? $('#timerPanel').textContent,
    amio: () => $('#amiodaroneCard button[data-drug=amiodarone]')?.textContent,
  };
  if (!savedState) {
    if (weight) {
      p.tap('[data-action=weight]');
      for (const key of weight) p.tap(`[data-key="${key}"]`);
      p.tap('[data-action=save-weight]');
    }
    p.tap('#startCycle');
  }
  return p;
}

for (const outcome of ['noshock', 'shock']) {
  test(`A48: "‹ Back" after ${outcome} puts everything back and the check is still due`, () => {
    const p = app('70').due();
    const before = p.saved();
    p.choose(outcome);
    assert.equal(p.back().textContent, '‹ Back');
    assert.equal(p.saved().cycle, before.cycle + 1);
    p.a.advance(5000);
    p.tap('#sheet [data-back-outcome]');
    assert.deepEqual(p.saved(), before, 'entry, clock, cycle number, rhythm and undo list as before the tap');
    assert.equal(p.title(), 'Rhythm check');
    p.choose('shock').rhythm('VF');
    assert.deepEqual(p.events('shock').map((e) => e.details), ['VF · 200 J']);
    assert.deepEqual(p.events('noshock'), []);
  });
}

test('A48: ROSC has no "‹ Back"; nor has the pop-up reopened after the app was closed', () => {
  assert.equal(app().due().choose('rosc').back(), null);
  for (const outcome of ['shock', 'noshock']) {
    const p = app().due().choose(outcome);
    const again = app('', p.raw());
    assert.ok(again.open(), 'the pop-up is reopened');
    assert.equal(again.back(), null);
    assert.equal(again.$('#sheet').style.minHeight, '', 'no blank gap');
    assert.equal(again.$('#sheet').classList.contains('tall-noshock'), false);
  }
});

test('A48: "‹ Back" is still there after Torsades and "Back to rhythms", with the typed energy kept', () => {
  const p = app('70').due();
  const before = p.saved();
  p.choose('shock');
  p.a.type('#shockEnergy', '150');
  p.rhythm('Torsades').a.advance(1000); // A56 pause
  p.tap('#sheet [data-back-rhythms]');
  assert.equal(p.$('#shockEnergy').value, '150');
  p.tap('#sheet [data-back-outcome]');
  assert.deepEqual(p.saved(), before);
});

test('A48: "‹ Back" refuses if the case changed after the tap, or the entry is no longer pending', async () => {
  const { Resus: R } = await import('../src/engine/index.js');
  const session = R.fresh();
  R.begin(session, 0);
  const id = R.startOutcome(session, 'shock', 10 * MIN);
  const after = JSON.stringify(session);
  assert.equal(R.takeBackOutcome(session, 'another', after), null);
  session.priorShocks = 1;
  assert.equal(R.takeBackOutcome(session, id, after), null);
  session.priorShocks = 0;
  R.completeOutcome(session, id, 'VF', '');
  assert.equal(R.takeBackOutcome(session, id, after), null);
});

test('A48 Log: no shock turned into a shock: list, empty energy box, title, count, cards; clock unchanged', () => {
  const p = app('70').record('shock', 'VF').record('shock', 'VF').record('noshock', 'Asystole');
  const old = p.saved();
  const event = old.events.at(-1);
  p.edit(event.id);
  assert.equal(p.$('#editForm [name=outcome]').closest('label').firstChild.textContent, 'Outcome');
  assert.deepEqual([...p.field('outcome').options].map((o) => o.textContent), ['Shock delivered', 'No shock · rhythm check']);
  assert.deepEqual([p.options(), p.field('energy')], [['PEA', 'Asystole', 'Unknown'], null]);
  p.outcome('shock');
  assert.deepEqual([p.options(), p.field('rhythm').value, p.field('energy').value], [['Unknown', 'VF', 'VT', 'Torsades'], 'Unknown', '']);
  p.a.select('#editForm [name=rhythm]', 'VF');
  p.save();
  const now = p.saved();
  const changed = now.events.at(-1);
  assert.deepEqual([changed.type, changed.title, changed.rhythm, changed.energy, changed.details], ['shock', 'Shock delivered', 'VF', '', 'VF · energy not recorded']);
  assert.deepEqual([changed.audit[0].before.type, changed.audit[0].before.rhythm], ['noshock', 'Asystole']);
  assert.deepEqual([changed.at, now.deadline, now.cycle, now.rhythm], [event.at, old.deadline, old.cycle, 'VF']);
  assert.equal(p.amio(), 'Record 300 mg IV', 'three shocks now');

  p.tap('[data-action=settings]').tap('#undo');
  assert.deepEqual(p.events('noshock').map((e) => e.details), ['Asystole']);
  assert.equal(p.events('shock').length, 2);
});

test('A48 Log: a shock turned into a no-shock cycle: energy gone, amiodarone count back below 3', () => {
  const p = app('70').record('shock', 'VF').record('shock', 'VF').record('shock', 'VF', '150');
  assert.equal(p.amio(), 'Record 300 mg IV');
  const old = p.saved();
  p.edit(old.events.at(-1).id);
  assert.equal(p.field('energy').value, '150', 'an existing shock opens with its recorded energy');
  p.outcome('noshock');
  assert.deepEqual([p.field('rhythm').value, p.field('energy')], ['Unknown', null]);
  p.outcome('shock');
  assert.deepEqual([p.field('rhythm').value, p.field('energy').value], ['VF', '150'], 'back to the saved outcome shows what was saved');
  p.outcome('noshock').save();
  const changed = p.saved().events.at(-1);
  assert.deepEqual([changed.type, changed.title, changed.energy, changed.details], ['noshock', 'No shock · rhythm check', '', 'Unknown']);
  assert.equal(changed.audit[0].before.energy, '150');
  assert.deepEqual([p.saved().deadline, p.saved().cycle], [old.deadline, old.cycle]);
  assert.equal(p.amio(), 'If in VF or VT after three shocks');
});

test('A48 Log: the second amiodarone dose follows the count across 6, both ways', () => {
  const p = app('70');
  for (let i = 0; i < 5; i++) p.record('shock', 'VF');
  p.tap('[data-drug=amiodarone]').record('noshock', 'Asystole');
  const id = p.saved().events.filter((e) => e.type === 'noshock').at(-1).id;
  p.edit(id).outcome('shock').a.select('#editForm [name=rhythm]', 'VF');
  p.save();
  assert.equal(p.amio(), 'Record 150 mg IV');
  p.edit(id).outcome('noshock').a.select('#editForm [name=rhythm]', 'Unknown');
  p.save();
  assert.notEqual(p.amio(), 'Record 150 mg IV');
});

test('A48 Log: an entry still waiting for its rhythm keeps its pop-up in step with the new outcome', () => {
  const p = app().due().choose('noshock').tap('#sheet [data-close]');
  p.edit(p.saved().pendingRhythm.id).outcome('shock').save();
  assert.equal(p.saved().pendingRhythm.outcome, 'shock');
  const again = app('', p.raw());
  assert.equal(again.title(), 'Record shock delivered');
  again.rhythm('VF');
  assert.deepEqual(again.events('shock').map((e) => e.details), ['VF · 200 J']);
});

test('A48 Log: a "+ Previous shock" entry can be changed, and keeps its place before the app start', () => {
  const p = app().tap('[data-action=previous-shock]');
  const event = p.events('shock')[0];
  p.edit(event.id);
  p.a.type('#editForm [name=at]', '00:00');
  p.outcome('noshock').save();
  const [changed] = p.events('noshock');
  assert.deepEqual([changed.title, changed.details, changed.preApp, p.events('shock').length], ['No shock · rhythm check', 'Unknown', true, 0]);
});

test('A48 Log: an energy that cannot be recorded is refused and nothing changes', () => {
  const p = app().record('noshock', 'Asystole');
  p.edit(p.saved().events.at(-1).id).outcome('shock');
  const before = p.raw();
  p.a.type('#editForm [name=energy]', '5000');
  p.a.submit('#editForm');
  assert.equal(p.raw(), before);
  assert.equal(p.$('#sheetError').textContent, 'Check the recorded energy.');
});

test('A48 Log: an old rhythm no longer offered stays for its own outcome only', () => {
  const old = app().record('noshock', 'Asystole').saved();
  old.events.at(-1).rhythm = 'Other';
  const p = app('', JSON.stringify(old));
  p.edit(old.events.at(-1).id);
  assert.equal(p.field('rhythm').value, 'Other');
  p.outcome('shock');
  assert.deepEqual([p.options().includes('Other'), p.field('rhythm').value], [false, 'Unknown']);
});

test('A48 Log: correcting the outcome part-way through a cycle leaves the deadline, cycle and clock on screen alone', () => {
  const p = app('70').record('shock', 'VF').record('noshock', 'Asystole');
  p.a.advance(40000);
  const old = p.saved(), clock = p.$('#cycleClock').textContent;
  assert.equal(clock, '01:20');
  p.edit(old.events.at(-1).id).outcome('shock').save();
  assert.deepEqual([p.saved().deadline, p.saved().cycle, p.$('#cycleClock').textContent], [old.deadline, old.cycle, clock]);
  p.edit(old.events.at(-1).id).outcome('noshock').save();
  assert.deepEqual([p.saved().deadline, p.saved().cycle, p.$('#cycleClock').textContent], [old.deadline, old.cycle, clock]);
});

/* The fake browser lays nothing out, so the shock pop-up is given a height and the others another. This shows the
   no-shock pop-up takes its min-height from a measured shock pop-up, and that it is cleared afterwards. */
test('A48: the no-shock pop-up is given the shock pop-up\'s measured height, cleared on close and reopen', () => {
  const p = app();
  p.a.window.HTMLDialogElement.prototype.getBoundingClientRect = function () { return { height: this.querySelector('#shockEnergy') ? 419 : 250 }; };
  const sheet = () => [p.$('#sheet').classList.contains('tall-noshock'), p.$('#sheet').style.minHeight, !!p.$('#sheet .rhythm-back')];
  p.due().choose('noshock');
  assert.deepEqual(sheet(), [true, '419px', true]);
  p.tap('#sheet [data-close]');
  assert.deepEqual(sheet().slice(0, 2), [false, '']);
  p.due().choose('shock');
  assert.deepEqual(sheet(), [false, '', true], 'the shock pop-up keeps its own height, with Back spaced the same way');
  p.tap('#sheet [data-back-outcome]');
  assert.deepEqual(sheet(), [false, '', false]);
  p.choose('noshock');
  const again = app('', p.raw());
  assert.deepEqual([again.$('#sheet').classList.contains('tall-noshock'), again.$('#sheet').style.minHeight, again.$('#sheet .rhythm-back')], [false, '', null]);
});

/* The fake browser lays nothing out, so the space under "‹ Back" is checked in the style file. With 40px, real Chromium
   shows at least 28px between "‹ Back" and where "Shock" appears next; with the earlier 8px a double tap recorded a shock. */
test('A48: the space under "‹ Back" that keeps a double tap off "Shock" is still there', () => {
  const css = readFileSync(new URL('../rhythm-care.css', import.meta.url), 'utf8');
  const margins = [...css.matchAll(/\.rhythm-back\{margin:0 0 (\d+)px\}/g)].map((m) => +m[1]);
  assert.equal(margins.length, 1);
  assert.ok(margins[0] >= 40, `${margins[0]}px`);
});
