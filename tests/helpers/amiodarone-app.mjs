// The real drawn app, with short names for what a person does with the amiodarone card (tests for A43, A44 and A46).
// check() compares every medicine card on screen with the approved behaviour (helpers/approved-model.mjs).
import assert from 'node:assert/strict';
import { openApp } from './dom-app.mjs';
import { ROOT } from './engines.mjs';
import { approvedCards, drawnCards } from './approved-model.mjs';

export const SEC = 1000, MIN = 60000;
const BUTTON = '#amiodaroneCard button[data-drug=amiodarone]';

export function amiodaroneApp({ weight = '', start = true } = {}) {
  const app = openApp({ appDir: ROOT });
  app.window.scrollTo = () => {}; // jsdom does not implement window scrolling.
  const doc = app.window.document;
  const p = {
    app, doc,
    saved: () => JSON.parse(app.window.localStorage.getItem('resus-pocket-v1')),
    check() {
      if (doc.body.classList.contains('live-mode')) assert.deepEqual(drawnCards(doc), approvedCards(p.saved(), app.now));
      return p;
    },
    tap(selector) { app.click(selector); return p.check(); },
    wait(ms) { app.advance(ms); return p.check(); },
    close() { return p.tap('#sheet [data-close]'); },
    start() { return p.tap('#startCycle'); },
    rhythm(outcome, rhythm) { return p.wait(2 * MIN).tap('#rhythmCheck').tap(`#sheet [data-outcome=${outcome}]`).tap(`#sheet [data-record-rhythm="${rhythm}"]`); },
    shock(rhythm = 'VF') { p.rhythm('shock', rhythm); return rhythm === 'Torsades' ? p.wait(SEC).tap('[data-confirm-torsades]').wait(SEC) : p; }, // A56 pause
    shocks(count, rhythm = 'VF') { for (let i = 0; i < count; i++) p.shock(rhythm); return p; },
    noShock(rhythm) { p.rhythm('noshock', rhythm); return rhythm === 'PEA' ? p.close() : p; },
    previousShock(count = 1) { for (let i = 0; i < count; i++) p.tap('[data-action=previous-shock]'); return p; },
    rosc() { return p.tap('#unexpectedRosc').tap('#sheet [data-record-rhythm="Sinus rhythm"]').tap('.check-back'); },
    end() { return p.tap('[data-action=settings]').tap('[data-action=end]').tap('[data-action=confirm-end]'); },
    undo() { return p.tap('[data-action=settings]').tap('#undo'); },
    special() { p.tap('[data-action=settings]'); app.check('#specialInput'); return p.close(); },
    // "Other…": a dose typed by hand.
    give(dose) {
      p.tap('[data-custom-drug=amiodarone]');
      app.type('#drugForm [name=dose]', dose); app.check('#drugForm [name=route][value=IV]'); app.submit('#drugForm');
      return p.check();
    },
    // The Log tab: open the latest event of a type, then cross it out or change its rhythm.
    edit(type) {
      const event = p.saved().events.filter((e) => e.type === type && !e.voided).at(-1);
      return p.tap('.bottom-nav [data-tab=log]').tap(`[data-edit="${event.id}"]`);
    },
    voidLast(type) { const id = p.saved().events.filter((e) => e.type === type && !e.voided).at(-1).id; return p.edit(type).tap(`[data-void="${id}"]`).live(); },
    correct(type, rhythm) { p.edit(type); app.select('#editForm [name=rhythm]', rhythm); app.submit('#editForm'); return p.live(); },
    live() { return p.tap('.bottom-nav [data-tab=live]'); },
    // The amiodarone card as drawn.
    card: () => doc.querySelector('#amiodaroneCard'),
    dose: () => doc.querySelector('#amiodaroneCard .drug-dose')?.textContent,
    status: () => doc.querySelector('#amiodaroneCard .caption')?.textContent,
    // An old case with earlier shocks or doses entered as counts (that screen is gone, A45), loaded as from another tab.
    earlierCounts(counts) {
      const newValue = JSON.stringify({ ...p.saved(), ...counts }), key = 'resus-pocket-v1';
      app.window.localStorage.setItem(key, newValue);
      app.window.dispatchEvent(new app.window.StorageEvent('storage', { key, newValue }));
      return p.check();
    },
    since: () => doc.querySelector('#amiodaroneClock')?.textContent,
    button: () => doc.querySelector(BUTTON),
    words: () => doc.querySelector(BUTTON)?.textContent,
    grey: () => doc.querySelector(BUTTON)?.disabled,
    due: () => doc.querySelector('#amiodaroneCard')?.classList.contains('attention'), // the "a dose is due" highlight
    // A tap on the record button (a greyed-out button gets the click too, so the recording check itself is tested).
    record() { p.button().dispatchEvent(new app.window.MouseEvent('click', { bubbles: true })); app.tick(); return p.check(); },
    force() { p.button().disabled = false; return p.record(); },
    doses: () => p.saved().events.filter((e) => e.type === 'amiodarone' && !e.voided).map((e) => Number(e.dose)),
  };
  p.check();
  if (weight) {
    p.tap('[data-action=weight]');
    for (const key of weight) p.tap(`[data-key="${key}"]`);
    p.tap('[data-action=save-weight]');
  }
  if (start) p.start();
  return p;
}
