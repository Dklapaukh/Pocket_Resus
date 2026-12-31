// Owner requests of 1 Jan 2027: spoken warnings (A50); Rhythm check always there; the phone's Back stays in the app;
// a previous shock needs no time, and a time is corrected with two wheels; iGel sizes from the maker. App mechanics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers/dom-app.mjs';
import { ROOT } from './helpers/engines.mjs';

const SEC = 1000, MIN = 60000;
const settle = () => new Promise((resolve) => setImmediate(resolve)).then(() => new Promise((resolve) => setImmediate(resolve)));

function open() {
  const a = openApp({ appDir: ROOT }), w = a.window, doc = w.document, played = [];
  w.scrollTo = () => {};
  const zero = a.now;
  // A stand-in for the phone's sound: it notes what is queued, for when, and what is stopped.
  w.AudioContext = class {
    state = 'suspended';
    destination = {};
    get currentTime() { return (a.now - zero) / 1000; }
    async resume() { this.state = 'running'; w.audio = this; }
    async decodeAudioData(file) { return { file, duration: 2 }; }
    createBufferSource() {
      const item = { stopped: false };
      return { set buffer(b) { item.file = b.file; }, connect() {}, start(at) { item.at = zero + at * 1000; played.push(item); }, stop() { if (item.at > a.now) item.stopped = true; } };
    }
  };
  w.fetch = async (file) => ({ arrayBuffer: async () => file });
  const p = {
    a, w, $: (s) => doc.querySelector(s),
    async tap(...selectors) { for (const s of selectors) { a.click(s); await settle(); a.tick(); } return p; },
    wait(ms) { a.advance(ms); return p; },
    back() { w.dispatchEvent(new w.PopStateEvent('popstate', { state: { step: (w.history.state?.step ?? 0) - 1 } })); w.history.replaceState({ step: w.history.state.step - 1 }, ''); return p; },
    wheel(name, by) { const wheel = p.$(`[data-dial=${name}] .dial-wheel`); wheel.scrollTop += by * 44; wheel.dispatchEvent(new w.Event('scroll')); return p; },
    due: () => played.filter((i) => !i.stopped).map((i) => [i.file.replace(/^sounds\/|\.mp3$/g, ''), i.at]),
    saved: () => JSON.parse(w.localStorage.getItem('resus-pocket-v1')),
    title: () => (p.$('#sheet').open ? p.$('#sheetTitle').textContent : null),
  };
  return p;
}

test('A50: both warnings are queued at Start CPR, each once, at 30 and 15 seconds left', async () => {
  const p = await open().tap('#startCycle'), t = p.a.now;
  assert.deepEqual(p.due(), [['30-seconds', t + 90 * SEC], ['prepare', t + 105 * SEC]]);
  for (let i = 0; i < 130; i++) p.wait(SEC);
  assert.equal(p.due().length, 2);
});

test('A50: cancelled by ROSC, Undo, the end and by turning the sound off; a rhythm check queues the next cycle', async () => {
  for (const stop of [['#unexpectedRosc', '#sheet [data-record-rhythm="Sinus rhythm"]'], ['[data-action=settings]', '#undo'],
    ['[data-action=settings]', '[data-action=end]', '[data-action=confirm-end]'], ['#soundButton']]) {
    const p = (await open().tap('#startCycle')).wait(20 * SEC);
    await p.tap(...stop);
    assert.deepEqual(p.due(), [], stop.join());
  }
  const p = (await open().tap('#startCycle')).wait(95 * SEC);
  await p.tap('#rhythmCheck', '#sheet [data-outcome=shock]');
  assert.deepEqual(p.due().slice(1), [['30-seconds', p.a.now + 90 * SEC], ['prepare', p.a.now + 105 * SEC]]);
});

test('A50: a warning over two seconds late is skipped; off is remembered; the speaker shows it', async () => {
  const p = await open().tap('#startCycle');
  p.w.audio.state = 'suspended';
  p.wait(SEC).wait(99 * SEC);
  assert.ok(p.$('#soundButton').classList.contains('silent'));
  assert.deepEqual(p.due(), []);
  p.w.audio.state = 'running';
  p.wait(SEC);
  assert.deepEqual(p.due().map(([name]) => name), ['prepare']);
  await p.tap('#soundButton');
  assert.equal(p.w.localStorage.getItem('resus-pocket-v1-sound'), 'off');
  assert.ok(p.$('#soundButton').classList.contains('silent'));
});

test('Rhythm check works part way through a cycle and before Start CPR; the next cycle starts from it', async () => {
  const p = (await open().tap('#startCycle')).wait(40 * SEC);
  await p.tap('#rhythmCheck', '#sheet [data-outcome=noshock]', '#sheet [data-record-rhythm=Asystole]');
  assert.deepEqual([p.$('#cycleClock').textContent, p.saved().cycle], ['02:00', 2]);
  const q = await open().tap('#rhythmCheck', '#sheet [data-outcome=shock]', '#sheet [data-record-rhythm=VF]');
  assert.deepEqual([q.saved().phase, q.saved().cycle, q.saved().events.at(-1).type], ['Active', 1, 'shock']);
  q.wait(MIN);
  assert.equal(q.$('#appClock').textContent, '01:00');
  const r = await open().tap('#rhythmCheck', '#sheet [data-outcome=shock]', '[data-back-outcome]', '[data-close]');
  assert.deepEqual([r.saved().phase, r.saved().events.length], ['Ready', 0]);
});

test('Back goes one step at a time and stops at Live', async () => {
  const p = await open().tap('#startCycle', '.bottom-nav [data-tab=guidance]', '[data-open-check=rsi]');
  p.back();
  assert.ok(p.$('.guidance-grid'));
  p.back();
  assert.ok(p.$('#timerPanel'));
  p.back();
  assert.ok(p.$('#timerPanel'));
  await p.tap('.bottom-nav [data-tab=log]', '.bottom-nav [data-tab=checks]');
  p.back();
  assert.ok(p.$('.log-filters'));
});

test('Back in pop-ups: to the pop-up it was opened from, then closed; the rhythm check keeps its own way back', async () => {
  const p = await open().tap('#startCycle', '[data-action=airway]', '[data-equipment=igel]');
  assert.equal(p.title(), 'iGel');
  p.$('#sheet').dispatchEvent(new p.w.Event('cancel', { cancelable: true }));
  assert.equal(p.title(), 'Airway');
  p.back();
  assert.equal(p.title(), null);
  await p.tap('#rhythmCheck', '#sheet [data-outcome=shock]');
  p.back();
  assert.deepEqual([p.title(), p.saved().events.filter((e) => e.type === 'shock').length], ['Rhythm check', 0]);
});

test('a previous shock is corrected without a time; with one, two wheels set it', async () => {
  const p = await open().tap('[data-action=previous-shock]', '#startCycle', '.bottom-nav [data-tab=log]', '.review-shock');
  p.a.select('#editForm [name=rhythm]', 'VF');
  p.a.submit('#editForm');
  let shock = p.saved().events.find((e) => e.preApp);
  assert.deepEqual([shock.rhythm, shock.timeUnknown, shock.needsReview, shock.at], ['VF', true, false, p.saved().appStart - 1]);
  await p.tap(`[data-edit="${shock.id}"]`);
  const fold = p.$('.optional-time-dial');
  fold.open = true;
  fold.dispatchEvent(new p.w.Event('toggle'));
  p.wheel('minute', -5);
  p.a.submit('#editForm');
  shock = p.saved().events.find((e) => e.preApp);
  assert.equal(shock.timeUnknown, undefined);
  assert.equal(new Date(shock.at).toISOString().slice(11, 16), new Date(p.a.T0 - 5 * MIN).toISOString().slice(11, 16));
});

test('correcting any other event: the wheels start at its time and change it; a start or ROSC time cannot change', async () => {
  const p = (await open().tap('#startCycle', '[data-drug=adrenaline]')).wait(10 * MIN);
  const dose = p.saved().events.at(-1);
  await p.tap('.bottom-nav [data-tab=log]', `[data-edit="${dose.id}"]`);
  p.wheel('minute', 2);
  p.a.submit('#editForm');
  assert.equal(new Date(p.saved().events.at(-1).at).getUTCMinutes(), (new Date(dose.at).getUTCMinutes() + 2) % 60);
  await p.tap(`[data-edit="${p.saved().events[0].id}"]`);
  assert.equal(p.$('#sheet .dial-wheel'), null);
});

test('− and + turn the start dial', async () => {
  const p = await open().tap('[data-dial-step="1"]', '[data-dial-step="1"]', '[data-dial-step="-1"]');
  assert.equal(p.$('#resusClock').textContent, '01:00');
});

test('iGel: the maker\'s ranges, every size that covers the weight in green', async () => {
  for (const [kg, sizes] of [['4', ['1']], ['11', ['1.5', '2']], ['28', ['2.5']], ['32', ['2.5', '3']], ['70', ['4']], ['120', ['5']]]) {
    const p = await open().tap('[data-action=weight]', ...[...kg].map((k) => `[data-key="${k}"]`), '[data-action=save-weight]', '.bottom-nav [data-tab=guidance]', '[data-reference=tubes]');
    assert.deepEqual([...p.w.document.querySelectorAll('.igel-table .this-patient td:first-child')].map((td) => td.textContent), sizes, kg);
  }
});

test('adult magnesium: the dilution is in Administration', async () => {
  const p = await open().tap('#rhythmCheck', '#sheet [data-outcome=shock]', '#sheet [data-record-rhythm=Torsades]');
  assert.doesNotMatch(p.$('#sheet').textContent, /Dilute/);
  await p.tap('[data-confirm-torsades]', '[data-drug-info=magnesium]');
  assert.match(p.$('#sheet').textContent, /Adult dilutionDilute to a total of 10 ml using 0\.9% sodium chloride and administer over 1-2 minutes\./);
});
