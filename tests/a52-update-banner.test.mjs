// A52 (requested by the owner 29 Dec 2026): "A new version is ready." with "Update now", once a new version has
// downloaded completely, only while no case is in progress. Nothing updates by itself; one tap switches and reopens.
// The real drawn app with a pretend navigator.serviceWorker; then sw.js's own message listener.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { buildSync } from 'esbuild';
import { openApp } from './helpers/dom-app.mjs';
import { rulesBundleOptions } from './helpers/rules-for-fake-browser.mjs';
import { ROOT } from './helpers/engines.mjs';
import { Resus as R } from '../src/engine/index.js';

const KEY = 'resus-pocket-v1', MIN = 60000;
// The app's script, with "location" swapped for a pretend page so that a reload can be counted.
const BUNDLE = buildSync({ entryPoints: [path.join(ROOT, 'src/app/main.js')], bundle: true, format: 'iife', write: false, ...rulesBundleOptions }).outputFiles[0].text;
const later = () => new Promise((resolve) => setImmediate(resolve));

function emitter(extra) {
  const listeners = {};
  return Object.assign(extra, {
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    emit(type) { for (const fn of listeners[type] || []) fn(); },
  });
}

/* waiting: a downloaded version is already waiting; controller: an older version runs this page. */
function pretendWorker({ waiting = true, controller = true } = {}) {
  const posted = [];
  const version = () => emitter({ postMessage: (message) => posted.push(message) });
  const registration = emitter({ waiting: waiting ? version() : null, installing: null, updates: 0, async update() { this.updates++; } });
  const container = emitter({ controller: controller ? {} : null, registrations: [], async register(url) { this.registrations.push(url); return registration; } });
  return { container, registration, posted, version };
}

async function open({ sw = pretendWorker(), saved = null, before } = {}) {
  const page = { reloads: 0, reload() { this.reloads++; } }, timers = [];
  const app = openApp({
    appDir: ROOT, savedState: saved,
    scriptLoader(w, dir, srcs, dom) {
      if (sw) Object.defineProperty(w.navigator, 'serviceWorker', { value: sw.container, configurable: true });
      w.scrollTo = () => {};
      w.setTimeout = (fn, ms) => timers.push({ fn, ms });
      w.page = page;
      before?.(w);
      new vm.Script(`(function (location) { "use strict";\n${BUNDLE}\n})(window.page);`).runInContext(dom.getInternalVMContext());
    },
  });
  await later();
  const w = app.window, doc = w.document, $ = (id) => doc.getElementById(id);
  const p = {
    app, w, doc, sw, page, timers,
    stored: () => w.localStorage.getItem(KEY),
    shown: () => !$('updateBanner').hidden,
    button: () => $('updateButton'),
    tap(...selectors) { for (const s of selectors) app.click(s); return p; },
    update() { return p.tap('[data-action=update-app]'); },
    takeOver() { sw.registration.waiting = null; sw.container.emit('controllerchange'); return p; },
    endSession: () => p.tap('[data-action=settings]', '[data-action=end]', '[data-action=confirm-end]'),
    visible() { doc.dispatchEvent(new w.Event('visibilitychange')); return later(); },
  };
  return p;
}

test('A52: the bar sits under the header, in the existing bar style, with the approved words', async () => {
  const p = await open(), bar = p.doc.getElementById('updateBanner');
  assert.equal(bar.previousElementSibling.id, 'storageError');
  assert.deepEqual([bar.className, bar.getAttribute('role')], ['notice', 'status']);
  assert.equal(p.doc.getElementById('updateText').textContent, 'A new version is ready.');
  assert.deepEqual([p.button().textContent, p.button().dataset.action], ['Update now', 'update-app']);
  assert.equal(p.shown(), true);
  assert.deepEqual(p.sw.container.registrations, ['sw.js']);
  const css = readFileSync(ROOT + '/cards.css', 'utf8');
  assert.match(css, /#updateBanner button\{[^}]*min-height:44px/);
  assert.match(css, /\.checklist-mode #updateBanner\{display:none\}/, 'the checklist screen has no header');
  assert.match(css, /\.live-mode #updateBanner:not\(\[hidden\]\) ~ #main \.live-dashboard\{grid-template-rows:minmax\(185px,1fr\)/, 'the timer box is not squeezed');
});

test('A52: hidden without a new version, and on the first install', async () => {
  assert.equal((await open({ sw: pretendWorker({ waiting: false }) })).shown(), false);
  assert.equal((await open({ sw: pretendWorker({ controller: false }) })).shown(), false);
});

test('A52: a version that finishes downloading while the app is open shows the bar', async () => {
  const sw = pretendWorker({ waiting: false }), p = await open({ sw });
  const next = sw.version();
  sw.registration.installing = next;
  sw.registration.emit('updatefound');
  next.emit('statechange');
  assert.equal(p.shown(), false, 'still downloading');
  sw.registration.installing = null;
  sw.registration.waiting = next;
  next.emit('statechange');
  assert.equal(p.shown(), true);
});

test('A52: never during an arrest or after ROSC; shown again once the session has ended', async () => {
  const p = await open();
  assert.equal(p.shown(), true);
  p.tap('#startCycle');
  assert.equal(p.shown(), false, 'arrest running');
  p.app.advance(2 * MIN);
  assert.equal(p.shown(), false, 'rhythm check due');
  p.tap('#unexpectedRosc', '#sheet [data-record-rhythm="Sinus rhythm"]');
  assert.equal(p.shown(), false, 'after ROSC, checklist screen');
  p.tap('.check-back');
  assert.equal(p.shown(), false, 'after ROSC');
  p.endSession();
  assert.equal(p.shown(), true, 'ended');
});

test('A52: hidden in Ready once anything is recorded or entered; back after Undo', async () => {
  const p = await open();
  p.tap('[data-action=previous-shock]');
  assert.equal(p.shown(), false, 'a previous shock');
  p.tap('[data-action=settings]', '#undo');
  assert.equal(p.shown(), true, 'undone, nothing left');
  p.tap('[data-action=weight]', '[data-key="7"]', '[data-action=save-weight]');
  assert.equal(p.shown(), false, 'a weight');
  // Each thing on its own, as a saved case reopened.
  const note = { id: 'n', at: 1700000000000, type: 'note', title: 'Note', details: 'x' };
  for (const extra of [{ events: [note] }, { events: [{ ...note, voided: true }] }, { weight: '70' }, { priorShocks: 1 }, { priorNoShock: 1 }, { priorStreak: 1 }, { priorAmio: 1 }, { phase: 'Active' }, { phase: 'ROSC' }]) {
    const q = await open({ saved: JSON.stringify({ ...R.fresh(1700000000000), ...extra }) });
    assert.equal(q.shown(), false, JSON.stringify(extra));
  }
  assert.equal((await open({ saved: JSON.stringify(R.fresh(1700000000000)) })).shown(), true);
});

test('A52: the tap saves, asks the new version once, and reopens once with the case kept', async () => {
  const p = await open();
  p.tap('#startCycle', '[data-drug=adrenaline]').endSession();
  const kept = p.stored();
  assert.deepEqual(p.sw.posted, [], 'nothing updates by itself');
  p.update();
  assert.deepEqual(p.sw.posted, ['update-now']);
  assert.equal(p.button().disabled, true);
  p.update();
  assert.deepEqual(p.sw.posted, ['update-now'], 'a double tap asks once');
  assert.equal(p.page.reloads, 0, 'waits for the new version to take over');
  p.takeOver();
  p.sw.container.emit('controllerchange');
  assert.equal(p.page.reloads, 1);
  assert.equal(p.stored(), kept);
  const again = await open({ sw: pretendWorker({ waiting: false }), saved: kept });
  assert.equal(JSON.parse(again.stored()).events.length, JSON.parse(kept).events.length);
  assert.equal(again.doc.querySelector('#startCycle').dataset.action, 'export', 'the ended case is on screen');
});

test('A52: if nothing happens in 10 seconds the button works again', async () => {
  const p = await open();
  p.update();
  const retry = p.timers.filter((t) => t.ms === 10000);
  assert.equal(retry.length, 1);
  retry[0].fn();
  assert.equal(p.button().disabled, false);
  p.update();
  assert.deepEqual(p.sw.posted, ['update-now', 'update-now']);
  assert.equal(p.page.reloads, 0);
});

test('A52: an open page that did not ask does not reopen; one that started a case meanwhile does not either', async () => {
  const other = await open();
  other.takeOver();
  assert.equal(other.page.reloads, 0);
  assert.equal(other.shown(), false);
  const busy = await open();
  busy.update().tap('#startCycle').takeOver();
  assert.equal(busy.page.reloads, 0);
});

test('A52: the case is checked again on the tap itself', async () => {
  const p = await open();
  p.tap('#startCycle');
  p.update(); // the hidden button, tapped anyway
  assert.deepEqual(p.sw.posted, []);
  assert.equal(p.page.reloads, 0);
});

test('A52: with saving unavailable nothing is offered, so reopening cannot lose a case', async () => {
  const p = await open({ before: (w) => { w.Storage.prototype.setItem = () => { throw new Error('full'); }; } });
  assert.equal(p.doc.getElementById('storageError').hidden, false);
  assert.equal(p.shown(), false);
  p.update();
  assert.deepEqual(p.sw.posted, []);
});

test('A52: looks for a new version on return to view, only with no case in progress', async () => {
  const p = await open({ sw: pretendWorker({ waiting: false }) });
  await p.visible();
  assert.equal(p.sw.registration.updates, 1);
  p.tap('#startCycle');
  await p.visible();
  assert.equal(p.sw.registration.updates, 1);
});

test('A52: no service worker, or one that fails, never affects the app', async () => {
  const fails = pretendWorker(), refuses = pretendWorker(), offline = pretendWorker({ waiting: false });
  fails.container.register = () => Promise.reject(new Error('refused'));
  refuses.container.register = () => { throw new Error('blocked'); };
  offline.registration.update = () => Promise.reject(new Error('offline'));
  for (const sw of [null, fails, refuses, offline]) {
    const p = await open({ sw });
    await p.visible();
    assert.equal(p.shown(), false);
    p.tap('#startCycle', '[data-drug=adrenaline]');
    assert.deepEqual(JSON.parse(p.stored()).events.map((e) => e.type), ['start', 'adrenaline']);
  }
});

test('A52: sw.js takes over only for the exact message', () => {
  const handlers = {};
  let skips = 0;
  const self = { location: new URL('https://example.test/'), addEventListener: (type, fn) => (handlers[type] = fn), skipWaiting: () => skips++, clients: {} };
  vm.runInNewContext(readFileSync(ROOT + '/sw.js', 'utf8'), { self, URL });
  for (const data of [undefined, null, '', 'update', 'UPDATE-NOW', 'update-now ', 'skipWaiting', { type: 'update-now' }, ['update-now']]) handlers.message({ data });
  assert.equal(skips, 0);
  handlers.message({ data: 'update-now' });
  assert.equal(skips, 1);
});
