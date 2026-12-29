// A44 (approved 29 Dec 2026; changes A23): for the amiodarone card only, a shock with no recorded rhythm counts as VF
// or VT: "+ Previous shock", an earlier shock count, and an in-app shock whose rhythm was not recorded. A later
// recorded rhythm wins (PEA or asystole hides the card; torsades for the rest of the case). The Log wording, fluids and
// magnesium are unchanged. EAS 3.14 p1; assuming the rhythm is an owner ruling.
import test from 'node:test';
import assert from 'node:assert/strict';
import { amiodaroneApp, MIN } from './helpers/amiodarone-app.mjs';
import { arrest, CARDS } from './helpers/card-sessions.mjs';
import { latestRhythm } from '../src/cards/engine.js';

const WORKS = ['Record 300 mg IV', false];
const state = (p) => [p.words(), p.grey()];
// A shock in the app with its rhythm never chosen: the rhythm pop-up is closed.
const unrecorded = (p) => p.wait(2 * MIN).tap('#rhythmCheck').tap('#sheet [data-outcome=shock]').close();
// Earlier shocks entered as a count in Settings.
const earlierCount = (p, shocks) => {
  p.tap('[data-action=settings]').tap('#sheet [data-action=history]');
  p.app.type('#priorShocks', String(shocks));
  return p.tap('#sheet [data-action=save-history]');
};
const lower = (c) => c.cards().filter((card) => card.place === 'lower').map((card) => card.id + (card.waiting ? ' (grey)' : ''));

test('A44: both amiodarone cards, and no other card, count an unrecorded shock as VF', () => {
  const marked = CARDS.cards.filter((c) => 'shock_without_rhythm' in c);
  assert.deepEqual(marked.map((c) => [c.id, c.shock_without_rhythm]), [['amiodarone-2', 'VF'], ['amiodarone-1', 'VF']]);
});

const WAYS = [
  ['3 x "+ Previous shock"', (p) => p.previousShock(3)],
  ['2 x "+ Previous shock" and 1 shock in VF', (p) => p.previousShock(2).shock('VF')],
  ['an earlier count of 3 shocks', (p) => earlierCount(p, 3)],
  ['3 shocks in the app with no rhythm', (p) => unrecorded(unrecorded(unrecorded(p)))],
];
for (const [name, shockThrice] of WAYS) {
  test('A44: ' + name + ' makes the button work (adult and 15 kg)', () => {
    for (const [weight, words, mg] of [['', 'Record 300 mg IV', 300], ['15', 'Record 100 mg IV', 100]]) {
      const p = shockThrice(amiodaroneApp({ weight }));
      assert.deepEqual(state(p), [words, false]);
      assert.equal(p.due(), true);
      p.record();
      assert.deepEqual(p.doses(), [mg]);
    }
  });
}

test('A44: two shocks with no rhythm are not enough; voiding one of three greys the button again', () => {
  const p = amiodaroneApp().previousShock(2);
  assert.deepEqual(state(p), ['If in VF or VT after three shocks', true]);
  p.previousShock();
  assert.deepEqual(state(p), WORKS);
  p.voidLast('shock');
  assert.deepEqual(state(p), ['If in VF or VT after three shocks', true]);
});

test('A44: "+ Previous shock" works before Start CPR too', () => {
  const p = amiodaroneApp({ start: false }).previousShock(3);
  assert.deepEqual(state(p), WORKS);
});

test('A44: a later PEA or asystole hides the card; a later shock with no rhythm brings it back', () => {
  for (const rhythm of ['PEA', 'Asystole']) {
    const p = amiodaroneApp().previousShock(3).noShock(rhythm);
    assert.equal(p.card(), null, rhythm);
    p.previousShock(); // timed before the app was opened, so the recorded rhythm still wins
    assert.equal(p.card(), null, rhythm + ', then "+ Previous shock"');
    unrecorded(p);
    assert.deepEqual(state(p), WORKS, rhythm + ', then a shock with no rhythm');
  }
});

test('A44: PEA with an earlier count of 3: the count comes first, so the card is hidden', () => {
  const p = earlierCount(amiodaroneApp().noShock('PEA'), 3);
  assert.equal(p.card(), null);
});

test('A44: torsades hides the card for the rest of the case, whatever shocks follow', () => {
  const p = unrecorded(amiodaroneApp().previousShock(3).shock('Torsades'));
  p.previousShock();
  assert.equal(p.card(), null);
});

test('A44: a no-shock check with no rhythm changes nothing; a voided shock does not count', () => {
  assert.deepEqual(lower(arrest().previousShock().previousShock().previousShock().notRecorded('noshock')), ['amiodarone-1']);
  assert.deepEqual(lower(arrest().notRecorded('noshock')), ['amiodarone-1 (grey)']);
  assert.equal(latestRhythm(arrest().notRecorded('noshock').s, 'VF'), null);
  const c = arrest().noShock('PEA').notRecorded('shock').voidLast('shock');
  assert.deepEqual(lower(c), ['fluids']);
  assert.equal(latestRhythm(c.s, 'VF'), 'PEA');
});

test('A44: fluids and magnesium are unaffected: an unrecorded shock after PEA leaves fluids on screen', () => {
  const c = arrest().shock().shock().noShock('PEA').notRecorded('shock');
  assert.equal(latestRhythm(c.s), 'PEA', 'every other card still reads PEA');
  assert.deepEqual(lower(c), ['amiodarone-1', 'fluids']);
  assert.deepEqual(lower(arrest().previousShock().previousShock().previousShock()), ['amiodarone-1'], 'no magnesium, no fluids');
  assert.deepEqual(lower(arrest().shock('Torsades').notRecorded('shock')), ['magnesium']);
});

test('A44: the Log wording is unchanged: the shock still says its rhythm was not recorded', () => {
  const p = unrecorded(amiodaroneApp().previousShock());
  assert.deepEqual(p.saved().events.filter((e) => e.type === 'shock').map((e) => [e.rhythm, e.details]),
    [['Unknown', 'Before app opened · time/details not recorded'], ['Unknown', 'Rhythm not recorded']]);
  p.tap('.bottom-nav [data-tab=log]');
  const log = p.doc.querySelector('#main').textContent;
  assert.match(log, /Rhythm not recorded/);
  assert.doesNotMatch(log, /\bVF\b/);
});
