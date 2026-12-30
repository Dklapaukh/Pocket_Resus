// A51 (requested by the owner 29 Dec 2026): a message that only confirms a recording is no longer shown. The record is
// made as before (saved and in the Log). Warnings, faults and every other message still show.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers/dom-app.mjs';
import { ROOT } from './helpers/engines.mjs';
import { Resus as R } from '../src/engine/index.js';

const MIN = 60000;

function open() {
  const app = openApp({ appDir: ROOT });
  const w = app.window, doc = w.document, message = doc.getElementById('toast');
  w.scrollTo = () => {}; // jsdom does not implement window scrolling.
  const p = {
    app, doc,
    saved: () => JSON.parse(w.localStorage.getItem('resus-pocket-v1')),
    tap(...selectors) { for (const s of selectors) app.click(s); return p; },
    wait(ms) { app.advance(ms); return p; },
    clear() { message.textContent = ''; message.classList.remove('show'); return p; },
    shown: () => (message.classList.contains('show') ? message.textContent : ''),
    // The action makes one Log entry of this type and shows no message.
    records(type, action) {
      const before = p.saved().events.length;
      p.clear(); action();
      const events = p.saved().events;
      assert.equal(events.length, before + 1, type + ' is recorded');
      assert.equal(events.at(-1).type, type);
      assert.deepEqual([message.textContent, message.className], ['', ''], type + ' shows no message');
      return p;
    },
    says(words, action) { p.clear(); action(); assert.equal(p.shown(), words); return p; },
    rhythm(outcome, rhythm) { return p.wait(2 * MIN).tap('#rhythmCheck', `#sheet [data-outcome=${outcome}]`, `#sheet [data-record-rhythm="${rhythm}"]`); },
  };
  return p;
}

test('A51: each recording makes its Log entry and shows no message', () => {
  const p = open(), { app, doc } = p;
  p.records('shock', () => p.tap('[data-action=previous-shock]'));
  p.records('start', () => p.tap('#startCycle'));
  p.records('adrenaline', () => p.tap('[data-drug=adrenaline]'));
  p.records('shock', () => p.rhythm('shock', 'VF'));
  p.records('noshock', () => { p.rhythm('noshock', 'PEA'); p.tap('#sheet [data-close]'); });
  p.records('shock', () => p.rhythm('shock', 'Torsades').wait(1000).tap('[data-confirm-torsades]').wait(1000));
  p.records('magnesium', () => p.tap('[data-support=magnesium]'));
  p.records('medicine', () => {
    p.tap('[data-action=note]'); p.tap('#sheet [data-close]', '[data-custom-drug=adrenaline]');
    app.type('#drugForm [name=name]', 'Atropine'); app.type('#drugForm [name=dose]', '1');
    app.check('#drugForm [name=route][value=IV]'); app.submit('#drugForm');
  });
  p.records('equipment', () => { p.tap('[data-action=airway]', '#sheet [data-equipment]'); app.submit('#equipmentForm'); });
  p.records('note', () => { p.tap('[data-action=note]'); app.type('#noteForm [name=text]', 'Family present'); app.submit('#noteForm'); });
  p.records('rosc', () => p.tap('#unexpectedRosc', '#sheet [data-record-rhythm="Sinus rhythm"]'));
  p.tap('.check-back');
  p.records('rearrest', () => p.tap('#startCycle'));
  // Every one of them is in the Log.
  p.tap('.bottom-nav [data-tab=log]');
  assert.equal(doc.querySelectorAll('#main .log-entry').length, p.saved().events.length);
});

test('A51: the kept messages still show', async () => {
  const p = open(), { app, doc } = p, W = R.RULES.wording.toasts, w = app.window;
  const later = () => new Promise((resolve) => setImmediate(resolve));
  p.records('weight', () => p.tap('[data-action=weight]', '[data-key="7"]', '[data-action=save-weight]')); // A55
  p.says(W.resusDurationUpdated, () => p.tap('[data-action=resus-time]', '[data-action=save-resus-time]'));
  p.says(W.earlierCountsSaved, () => p.tap('[data-action=settings]', '[data-action=history]', '[data-action=save-history]'));
  p.tap('#startCycle');
  p.says(W.undone, () => p.tap('[data-action=settings]', '#undo'));
  p.tap('#startCycle', '[data-action=note]'); app.type('#noteForm [name=text]', 'Family present'); app.submit('#noteForm');
  p.tap('.bottom-nav [data-tab=log]');
  const id = p.saved().events.at(-1).id;
  p.says(W.eventCorrected, () => { p.tap(`[data-edit="${id}"]`); app.submit('#editForm'); });
  p.says(W.eventUpdated, () => p.tap(`[data-edit="${id}"]`, `[data-void="${id}"]`));

  p.clear().tap('[data-action=copy]'); await later();
  assert.equal(p.shown(), W.couldNotCopy);
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true });
  p.clear().tap('[data-action=copy]'); await later();
  assert.equal(p.shown(), W.recordCopied);

  p.tap('.bottom-nav [data-tab=live]', '[data-action=settings]');
  p.clear().tap('[data-action=wake]'); await later();
  assert.equal(p.shown(), W.wakeLockUnavailable);
  Object.defineProperty(w.navigator, 'wakeLock', { value: { request: async () => { throw new Error('refused'); } }, configurable: true });
  p.clear().tap('[data-action=wake]'); await later();
  assert.equal(p.shown(), W.keepAwakeFailed);

  p.says(W.sessionEnded, () => p.tap('#sheet [data-close]', '[data-action=settings]', '[data-action=end]', '[data-action=confirm-end]'));
  p.says(W.sessionEndedUndo, () => p.tap('[data-action=previous-shock]'));
  p.says(W.newPatient, () => p.tap('[data-action=settings]', '[data-action=new]', '[data-action=confirm-new]'));
  assert.ok(doc.querySelector('#startCycle'));
});

// The other-tab message is checked in cross-tab-session.test.mjs and the two recovery messages in the A6 test.
test('A51: exactly the confirmation wording is gone from the app text', () => {
  assert.deepEqual(Object.keys(R.RULES.wording.toasts).sort(), ['couldNotCopy', 'earlierCountsSaved', 'eventCorrected', 'eventUpdated', 'keepAwakeFailed',
    'newPatient', 'otherTab', 'recordCopied', 'recoveryBackedUp', 'recoveryNotBackedUp', 'resusDurationUpdated', 'sessionEnded', 'sessionEndedUndo',
    'undone', 'wakeLockUnavailable']);
});

test('A51: an earlier message is cleared as soon as something is recorded after it', () => {
  const p = open(), W = R.RULES.wording.toasts;
  p.tap('#startCycle', '[data-drug=adrenaline]', '[data-action=settings]', '#undo');
  assert.equal(p.shown(), W.undone);
  p.tap('[data-drug=adrenaline]');
  assert.equal(p.shown(), '', '"Last action undone" does not stay up over a new dose');
  assert.equal(p.saved().events.at(-1).type, 'adrenaline');
  // A55: saving a weight has no message of its own, and clears an earlier one in the same way.
  p.tap('[data-action=settings]', '#undo');
  assert.equal(p.shown(), W.undone);
  p.tap('[data-action=weight]', '[data-key="7"]', '[data-action=save-weight]');
  assert.equal(p.shown(), '');
});
