// A47 (approved 29 Dec 2026): on "Record shock delivered" the energy box starts at 200 J (the machine's starting
// setting, an owner addition: EAS 3.14 p1 prints no number) for an adult weight and with no weight, and is empty for a
// child (40 kg and under). The energy is saved only when the rhythm is tapped; closing records none; "+ Previous
// shock" has none. 200 lives in the card file's settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openApp } from './helpers/dom-app.mjs';
import { ROOT } from './helpers/engines.mjs';
import { CARDS } from './helpers/card-sessions.mjs';
import { RULES } from '../src/engine/core.js';
import { checkCardFile } from '../src/cards/check.js';

const GUIDELINE_TEXT = JSON.parse(readFileSync(new URL('../src/cards/guideline-text.json', import.meta.url), 'utf8'));
const MIN = 60000;

/* The real drawn app with CPR started and this saved weight ("" = none entered). */
function running(weight = '', savedState = null) {
  const app = openApp({ appDir: ROOT, savedState });
  app.window.scrollTo = () => {}; // jsdom does not implement window scrolling.
  const doc = app.window.document;
  const p = {
    app,
    saved: () => JSON.parse(app.window.localStorage.getItem('resus-pocket-v1')),
    tap(selector) { app.click(selector); return p; },
    box: () => doc.querySelector('#shockEnergy').value,
    openShock() { app.advance(2 * MIN); return p.tap('#rhythmCheck').tap('#sheet [data-outcome=shock]'); },
    rhythm: (name) => p.tap(`#sheet [data-record-rhythm="${name}"]`),
    shocks: () => p.saved().events.filter((e) => e.type === 'shock'),
    last: () => p.shocks().at(-1),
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

for (const [weight, start] of [['', '200'], ['60', '200'], ['41', '200'], ['40', ''], ['15', '']]) {
  test(`A47 (weight "${weight}"): the energy box starts ${start || 'empty'} and that is what the rhythm tap saves`, () => {
    const p = running(weight).openShock();
    assert.equal(p.box(), start);
    p.rhythm('VF');
    assert.equal(p.last().details, start ? 'VF · 200 J' : 'VF · energy not recorded');
  });
}

test('A47: a saved weight that cannot be used gives an empty box', () => {
  const old = running('60').saved();
  old.weight = '600';
  assert.equal(running('', JSON.stringify(old)).openShock().box(), '');
});

test('A47: a typed number replaces the 200, and the next shock starts at 200 again', () => {
  const p = running('60').openShock();
  p.app.type('#shockEnergy', '150');
  p.rhythm('VF');
  assert.equal(p.last().details, 'VF · 150 J');
  assert.equal(p.openShock().box(), '200');
});

test('A47: closing the pop-up records no shock and no energy', () => {
  const p = running('60').openShock().tap('#sheet [data-close]');
  // Tapping "shock delivered" already logs the shock (rhythm not yet recorded); no energy goes with it.
  assert.deepEqual(p.shocks().map((shock) => [shock.rhythm, shock.energy]), [['Unknown', '']]);
});

test('A47: Torsades, then back to the rhythms, keeps what the box held, including an emptied box', () => {
  for (const [typed, kept] of [[null, '200'], ['120', '120'], ['', '']]) {
    const p = running('60').openShock();
    if (typed !== null) p.app.type('#shockEnergy', typed);
    p.rhythm('Torsades').app.advance(1000); // A56 pause
    p.tap('#sheet [data-back-rhythms]');
    assert.equal(p.box(), kept);
    assert.equal(p.last().energy, '', 'nothing saved before a rhythm is confirmed');
    p.rhythm('Torsades').app.advance(1000); // A56 pause
    p.tap('[data-confirm-torsades]');
    assert.equal(p.last().details, kept ? `Torsades · ${kept} J` : 'Torsades · energy not recorded');
  }
});

test('A47: "+ Previous shock" has no energy, and the Log correction form is not pre-filled', () => {
  const p = running('60').tap('[data-action=previous-shock]');
  assert.equal(p.shocks().length, 1, 'the previous shock is in the log');
  assert.ok(!p.last().energy, 'no energy');
  p.openShock().app.type('#shockEnergy', '');
  p.rhythm('VF').tap('.bottom-nav [data-tab=log]').tap(`[data-edit="${p.last().id}"]`);
  assert.equal(p.app.window.document.querySelector('#editForm [name=energy]').value, '');
});

test('A47: 200 is in the card file settings; the checker refuses a missing, non-numeric or too large value', () => {
  assert.equal(CARDS.settings.shock_energy_start.joules, 200);
  assert.match(CARDS.settings.shock_energy_start.source, /A47.*3\.14/);
  const problems = (change) => {
    const file = structuredClone(CARDS);
    change(file.settings);
    return checkCardFile(file, GUIDELINE_TEXT).join('\n');
  };
  assert.equal(problems(() => {}), '');
  assert.match(problems((s) => { delete s.shock_energy_start; }), /shock_energy_start: needs joules and source/);
  assert.match(problems((s) => { delete s.shock_energy_start.joules; }), /shock_energy_start\.joules: must be a whole number/);
  assert.match(problems((s) => { delete s.shock_energy_start.source; }), /shock_energy_start\.source: needs a source/);
  const max = RULES.settings.maxRecordableJ;
  for (const bad of ['200', 'two hundred', null, 0, 200.5, max + 1]) {
    assert.match(problems((s) => { s.shock_energy_start.joules = bad; }), /shock_energy_start\.joules: must be a whole number/, String(bad));
  }
  assert.equal(problems((s) => { s.shock_energy_start.joules = max; }), '', 'the checker and the app use the same maximum');
});
