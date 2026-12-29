// Proof: the new safety net CATCHES behaviour changes of the kinds later stages could
// make by accident. For each planted change below: copy the app to a temporary folder, make that ONE
// small edit, and require that the recorded cases find a difference. Then the next change, on a fresh copy.
// To keep `npm test` quick, each change names a HINT: a fast-set case known to catch it. That case is
// replayed first; only if it no longer catches the change are all fast-set cases replayed (and the output
// says so, with the new case to use as the hint). Set PLANTED_FULL_SCAN=1 to ignore every hint.
// The test also fails if a planted change's search text is no longer in the source exactly once, so
// this proof cannot silently stop testing anything when the code moves (update the search text to
// the new code, keeping the same kind of change, if that happens).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadRecordings, replay, versionNote } from './reference/lib/compare.mjs';
import { ROOT } from './reference/lib/reference-app.mjs';
import { Pool } from './reference/lib/run.mjs';

const CARDS = 'src/cards/nz-eas-cards.yaml', TEXT = 'src/text/app-text.yaml', ENGINE = 'src/cards/engine.js', ONSCREEN = 'src/app/cards.js';
const VIEWS = 'src/app/views.js', SESSION = 'src/app/session.js', EVENTS = 'src/app/events.js', FORMAT = 'src/app/format.js', SHEETS = 'src/app/sheets.js';
const CORE = 'src/engine/core.js', CARE = 'src/engine/rhythm-care.js', LOG = 'src/engine/log-view.js';

/* kind: what sort of change; change: the edit in plain English; file, find (exactly once), replace;
   hint: a fast-set case that catches it (filled in from a full scan; see above). */
const PLANTED = [
  { kind: 'dose number', change: 'adult adrenaline card 1 mg becomes 2 mg', file: CARDS, find: '      adult: {text: "1 mg IV for an adult.", source: EAS 3.14 p1}\n', replace: '      adult: {text: "2 mg IV for an adult.", source: EAS 3.14 p1}\n', hint: 0 },
  { kind: 'dose number', change: 'adult second amiodarone 150 mg becomes 100 mg', file: CARDS, find: '      adult: {text: "150 mg IV for an adult."', replace: '      adult: {text: "100 mg IV for an adult."', hint: 28 },
  { kind: 'table row', change: '20 kg band adrenaline 0.2 mg becomes 0.3 mg', file: CARDS, find: 'adrenalineMg: 0.2,', replace: 'adrenalineMg: 0.3,', hint: 0 },
  { kind: 'table row', change: '30 kg band magnesium 6 mmol becomes 7 mmol', file: CARDS, find: 'magnesiumMmol: 6,', replace: 'magnesiumMmol: 7,', hint: 3 },
  { kind: 'table row', change: '20 kg band fluids 400 mL becomes 300 mL', file: CARDS, find: 'fluidsTableMl: 400,', replace: 'fluidsTableMl: 300,', hint: 4 },
  { kind: 'shock energy', change: '20 kg band 80-100 J becomes 90-100 J', file: CARDS, find: 'shockRangeJ: [80, 100]', replace: 'shockRangeJ: [90, 100]', hint: 0 },
  { kind: 'drug interval', change: 'adrenaline every 4 min becomes every 3 min', file: CARDS, find: 'every_min: 4,', replace: 'every_min: 3,', hint: 6 },
  { kind: 'dose due at a count', change: 'second amiodarone after 5 shocks instead of 6', file: CARDS, find: '{shocks_at_least: 6}', replace: '{shocks_at_least: 5}', hint: 24 },
  { kind: 'dose due at a count', change: 'first amiodarone after 2 shocks instead of 3', file: CARDS, find: '{shocks_at_least: 3}', replace: '{shocks_at_least: 2}', hint: 2 },
  { kind: 'dose limit', change: 'magnesium allowed 3 doses instead of 2', file: CARDS, find: '    repeat:\n      max: 2\n', replace: '    repeat:\n      max: 3\n', hint: 11 },
  { kind: 'torsades rule', change: 'the first amiodarone card is no longer withheld after torsades', file: CARDS, find: '{latest_rhythm_not: [PEA, Asystole]}, {never_recorded: Torsades}]', replace: '{latest_rhythm_not: [PEA, Asystole]}]', hint: 11 },
  { kind: 'which card shows', change: 'A20 undone: fluids after Asystole too', file: CARDS, find: '{latest_rhythm: [PEA]}', replace: '{latest_rhythm: [PEA, Asystole]}', hint: 10 },
  { kind: 'which card shows', change: 'A23 undone: amiodarone after VF only, not VT', file: CARDS, find: 'wait: {until: [{latest_rhythm: [VF, VT]}, {shocks_at_least: 3}]', replace: 'wait: {until: [{latest_rhythm: [VF]}, {shocks_at_least: 3}]', hint: 6 },
  { kind: 'which card shows', change: 'A8 undone: a ROSC rhythm decides the cards', file: ENGINE, find: "const RHYTHM_CHECK_EVENTS = ['shock', 'noshock', 'rhythm'];", replace: "const RHYTHM_CHECK_EVENTS = ['shock', 'noshock', 'rhythm', 'rosc'];", hint: 54 },
  { kind: 'which card shows', change: 'decision 29 undone: the cards vanish outside a running arrest', file: ONSCREEN, find: 'anyPhase: true', replace: 'anyPhase: false', hint: 0 },
  { kind: 'pop-up trigger', change: 'the fluids pop-up no longer opens after PEA', file: CARDS, find: '    pop_up_on_show: true\n', replace: '', hint: 4 },
  { kind: 'pop-up trigger', change: 'the fluids pop-up opens after ROSC as well', file: SESSION, find: " || outcome === 'rosc') return;", replace: ') return;', hint: 104 },
  { kind: 'pop-up trigger', change: 'the "Confirm Torsades" pop-up is skipped after a shock', file: SESSION, find: "if (rhythm === 'Torsades' && outcome === 'shock') {", replace: "if (rhythm === 'Torsades' && outcome === 'rosc') {", hint: 3 },
  { kind: 'pop-up trigger', change: '"Repeat magnesium?" is never asked', file: SESSION, find: 'if (card.doses.confirm.length && !confirmed) {', replace: 'if (false) {', hint: 7 },
  { kind: 'pop-up trigger', change: 'the rhythm pop-up is not cleared after the rhythm is saved (reopens on reload)', file: CARE, find: '  delete session.pendingRhythm;', replace: '', hint: 1 },
  { kind: 'child second dose', change: '"Seek clinical advice" on the second amiodarone card reworded', file: CARDS, find: 'app_text: "Seek clinical advice"', replace: 'app_text: "Seek senior advice"', hint: 14 },
  { kind: 'double-tap lock', change: 'adrenaline lock 3 min 30 s becomes 3 min', file: CARDS, find: '    lock_s: 210\n', replace: '    lock_s: 180\n', hint: 7 },
  { kind: 'double-tap lock', change: 'the lock no longer stops a second tap', file: ENGINE, find: "if (card.lock && card.lock.leftMs > 0) return 'locked';", replace: '', hint: 7 },
  { kind: 'double-tap lock', change: 'second amiodarone lock 5 s becomes 0 (A40 undone)', file: CARDS, find: '    repeat: {max: 2}\n    lock_s: 5\n', replace: '    repeat: {max: 2}\n    lock_s: 0\n', hint: 7 },
  { kind: 'status line wording', change: '"No dose recorded" becomes "No dose given"', file: TEXT, find: 'noDoseRecorded: No dose recorded\n', replace: 'noDoseRecorded: No dose given\n', hint: 1 },
  { kind: 'status line wording', change: '"1 dose recorded" shown as "1 doses recorded"', file: ONSCREEN, find: "count === 1 ? 'medicines.oneDoseRecorded' : 'medicines.dosesRecorded'", replace: "'medicines.dosesRecorded'", hint: 7 },
  { kind: 'button label', change: 'record buttons say "Give" instead of "Record"', file: TEXT, find: 'recordDose: Record {dose} {unit} IV\n', replace: 'recordDose: Give {dose} {unit} IV\n', hint: 0 },
  { kind: 'header wording', change: 'special situation flag reworded', file: TEXT, find: 'specialFlag: Special situation · manual review\n', replace: 'specialFlag: Special situation · review\n', hint: 15 },
  { kind: 'timer threshold', change: '"30 seconds remaining" shown from 31 s (the message names the seconds from the setting)', file: TEXT, find: 'warningAtMs: 30000\n', replace: 'warningAtMs: 31000\n', hint: 7 },
  { kind: 'timer threshold', change: 'yellow "prepare" panel from 10 s instead of 15 s', file: TEXT, find: 'prepareAtMs: 15000\n', replace: 'prepareAtMs: 10000\n', hint: 7 },
  { kind: 'timer threshold', change: '"30 seconds remaining" shown from 31 s while the words still say 30', file: VIEWS, find: 'if (running && t.left <= timing.warningAtMs) return', replace: 'if (running && t.left <= 31000) return', hint: 7 },
  { kind: 'timer threshold', change: 'yellow "prepare" panel alone turns on at 10 s instead of 15 s', file: VIEWS, find: 't.left > 0 && t.left <= R.RULES.settings.timing.prepareAtMs);', replace: 't.left > 0 && t.left <= 10000);', hint: 7 },
  { kind: 'attention highlight', change: 'adrenaline card highlighted from 60 s before review instead of 30 s', file: TEXT, find: 'adrenalineHighlightMs: 30000\n', replace: 'adrenalineHighlightMs: 60000\n', hint: 7 },
  { kind: 'reminder condition', change: 'arrest-checklist reminder needs 60 s left instead of 90 s', file: TEXT, find: 'checklistPromptMinLeftMs: 90000\n', replace: 'checklistPromptMinLeftMs: 60000\n', hint: 7 },
  { kind: 'special situation', change: 'special situation no longer stops recording from the cards', file: ENGINE, find: "  if (card.manual_review) return 'manual';\n", replace: '', hint: 15 },
  { kind: 'after-ROSC card state', change: 'the cards can still be recorded after ROSC', file: ENGINE, find: "  if (session.phase === 'ROSC') return 'rosc';\n", replace: '', hint: 9 },
  { kind: 're-arrest', change: 're-arrest no longer restarts the resus clock (end time kept)', file: CORE, find: '  session.end = null;', replace: '', hint: 15 },
  { kind: 're-count after void', change: 'voided shocks still counted on the dial', file: CORE, find: "session.priorShocks + active(session).filter", replace: 'session.priorShocks + session.events.filter', hint: 50 },
  { kind: 'manual-entry name matching', change: 'typed medicine names matched only with exact capitals', file: EVENTS, find: '  switch (name.toLowerCase()) {', replace: '  switch (name) {', hint: 6 },
  { kind: 'weight band edge', change: 'a weight exactly on a band edge (5, 10, 20 … kg) goes to the next band', file: ENGINE, find: 'bands.rows.find((row) => kg <= row[bands.key])', replace: 'bands.rows.find((row) => kg < row[bands.key])', hint: 1 },
  { kind: 'fluid total', change: 'fluid total adds doses in any unit, not only mL', file: CARE, find: "event.unit === 'mL' && Number.isFinite(+event.dose)", replace: 'Number.isFinite(+event.dose)', hint: 82 },
  { kind: 'form default', change: 'the shock energy box is pre-filled again', file: SHEETS, find: `'" value="' + startingShockEnergy() + '" placeholder="'`, replace: `'" value="200" placeholder="'`, hint: 1 },
  { kind: 'undo depth', change: 'undo keeps 9 steps instead of 10', file: TEXT, find: 'undoSteps: 10\n', replace: 'undoSteps: 9\n', hint: 0 },
  { kind: 'choice list', change: '"When did resus start?" 20 min choice becomes 30 min', file: TEXT, find: 'resusStartChoicesMin:\n    - 5\n    - 10\n    - 15\n    - 20\n', replace: 'resusStartChoicesMin:\n    - 5\n    - 10\n    - 15\n    - 30\n', hint: 6 },
  { kind: 'correction form', change: 'shock correction form loses the "Unknown" rhythm', file: TEXT, find: 'correctionRhythms:\n    shock:\n      - Unknown\n      - VF\n', replace: 'correctionRhythms:\n    shock:\n      - VF\n', hint: 13 },
  { kind: 'log filter', change: '"Interventions only" no longer lists recorded actions (notes)', file: TEXT, find: '    - equipment\n    - note\n', replace: '    - equipment\n', hint: 6 },
  { kind: 'weight from age', change: 'age 6 falls in the 20 kg row', file: CARDS, find: 'ageYears: [2, 5]', replace: 'ageYears: [2, 6]', hint: 0 },
  { kind: 'weight from age', change: 'a part-year age is accepted again', file: CORE, find: "return /^\\d+$/.test(text) && Number(text)", replace: 'return text !== "" && Number(text)', hint: 0 },
  { kind: 'whole kg', change: 'a decimal weight can be entered again', file: EVENTS, find: 'if (!R.validWeightEntry(w))', replace: 'if (!R.validWeight(w))', hint: 27 },
  { kind: 'tube size', change: 'length at lips for the 10 kg band 12 cm becomes 13 cm', file: CARDS, find: 'ettLengthCm: 12,', replace: 'ettLengthCm: 13,', hint: 26 },
  { kind: 'tube size', change: 'the saved age wins over the saved weight', file: VIEWS, find: "namedCard('tubes-lma', R.validWeight(st.s.weight) ? st.s", replace: "namedCard('tubes-lma', R.validWeight(st.s.weight) && fromAge === null ? st.s", hint: 0 },
  { kind: 'RSI column', change: '80 kg column blocker 150 mg becomes 160 mg', file: CARDS, find: 'reducedKetamineMg: 80, blockerMg: 150}', replace: 'reducedKetamineMg: 80, blockerMg: 160}', hint: 1 },
  { kind: 'checklist', change: 'RSI checklist: the first two items swap places', file: CARDS, find: '      - {text: "Team leader.", source: EAS 9.4 p1}\n      - {text: "Airway.", source: EAS 9.4 p1}\n', replace: '      - {text: "Airway.", source: EAS 9.4 p1}\n      - {text: "Team leader.", source: EAS 9.4 p1}\n', hint: 5 },
  { kind: 'clock display', change: 'times just after midnight shown as 24:05 instead of 00:05', file: FORMAT, find: '    hour12: false,', replace: "    hourCycle: 'h24',", hint: 6 },
];

/* The change a later stage makes on purpose: one extra field in the saved session. It must show in the
   saved-session recording ONLY, never in the screen recording (so it can be re-recorded on its own). */
const SAVED_ONLY = { kind: 'saved session field', change: 'one extra field written to the saved session', file: SESSION, find: 'localStorage.setItem(KEY, JSON.stringify(st.s));', replace: 'localStorage.setItem(KEY, JSON.stringify({ ...st.s, extraFieldForTest: true }));' };

const rec = loadRecordings();
const FAST = Array.from({ length: rec.header.fastCases }, (_, i) => i);
const count = (text, part) => text.split(part).length - 1;
// Two lanes of one worker thread each: two planted changes are checked at the same time.
const lanes = [new Pool(1), new Pool(1)];
after(() => lanes.forEach((p) => p.close()));
// Cases for the two control checks: the midnight sweep and five themed cases.
const CONTROL = [6, 7, 8, 9, 10, 11];

function plantedCopy(m) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'pocket-resus-planted-'));
  cpSync(path.join(ROOT, 'index.html'), path.join(dir, 'index.html'));
  cpSync(path.join(ROOT, 'src'), path.join(dir, 'src'), { recursive: true });
  if (m) {
    const file = path.join(dir, m.file), text = readFileSync(file, 'utf8');
    writeFileSync(file, text.replace(m.find, m.replace));
  }
  return dir;
}

test('planted changes: at least 10 different kinds, and every search text is still in the source exactly once', () => {
  assert.ok(new Set(PLANTED.map((m) => m.kind)).size >= 10);
  const stale = [...PLANTED, SAVED_ONLY].filter((m) => count(readFileSync(path.join(ROOT, m.file), 'utf8'), m.find) !== 1)
    .map((m) => `${m.kind} (${m.change}): "${m.find}" is not found exactly once in ${m.file}`);
  assert.deepEqual(stale, [], 'update these planted changes to the current code (same kind of change)');
});

/* First the UNCHANGED copy replays the control cases and every hint case; then each change's hint case
   is replayed on its changed copy, two changes at a time. A change only counts as caught on a case
   where the unchanged copy matches exactly (otherwise a change that does nothing could "pass"). */
const fullScan = !!process.env.PLANTED_FULL_SCAN;
const usable = (m) => !fullScan && Number.isInteger(m.hint) && FAST.includes(m.hint);
const baseIds = [...new Set([...CONTROL, ...PLANTED.filter(usable).map((m) => m.hint)])].sort((a, b) => a - b);
const hinted = new Map();
let base = null;
const baseMatches = new Set();
before(async () => {
  const dir = plantedCopy(null);
  try { base = await replay(dir, baseIds, rec); } finally { rmSync(dir, { recursive: true, force: true }); }
  const differing = new Set(base.found.map((d) => d.id));
  for (const id of baseIds) if (!differing.has(id)) baseMatches.add(id);
  const queue = PLANTED.filter((m) => usable(m) && baseMatches.has(m.hint));
  await Promise.all(lanes.map(async (pool) => {
    while (queue.length) {
      const m = queue.shift(), dir = plantedCopy(m);
      try { hinted.set(m, await replay(dir, [m.hint], rec, { pool })); } finally { rmSync(dir, { recursive: true, force: true }); }
    }
  }));
});

test('planted changes: an UNCHANGED copy of the app matches the recordings on every control and hint case', () => {
  assert.equal(base.played, baseIds.length);
  assert.deepEqual(base.found, [], versionNote(rec.header) + 'an unchanged copy must match exactly, or the planted-change proof means nothing');
});

/* For a catch found by a full scan: the unchanged copy must match on that case too. */
async function baseMatchesOn(id) {
  if (baseMatches.has(id)) return true;
  const dir = plantedCopy(null);
  try { const r = await replay(dir, [id], rec); if (!r.found.length) baseMatches.add(id); return !r.found.length; } finally { rmSync(dir, { recursive: true, force: true }); }
}

for (const m of PLANTED) {
  test(`planted change caught: ${m.kind}: ${m.change}`, async (t) => {
    let run = hinted.get(m), how = run?.found.length ? `hint case ${m.hint}` : '';
    if (usable(m)) assert.ok(baseMatches.has(m.hint), `the unchanged app already differs on hint case ${m.hint}, so this proof is void (see the unchanged-copy test)`);
    if (!how) {
      if (run) t.diagnostic(`HINT NO LONGER CATCHES IT: case ${m.hint} shows no difference; replaying the whole fast set`);
      else if (!fullScan) t.diagnostic('no usable hint (a fast-set case number) for this change; replaying the whole fast set');
      const dir = plantedCopy(m);
      try { run = await replay(dir, FAST, rec, { failFast: true }); } finally { rmSync(dir, { recursive: true, force: true }); }
      assert.ok(run.found.length > 0, versionNote(rec.header) + `NOT CAUGHT after replaying all ${FAST.length} fast-set cases: the safety net misses this kind of change`);
      assert.ok(await baseMatchesOn(run.found[0].id), `case ${run.found[0].id} differs even without the change, so this catch proves nothing`);
      how = `full scan (use hint: ${run.found[0].id})`;
    }
    const d = run.found[0];
    t.diagnostic(`caught by case ${d.id} (${d.theme}), step ${d.step}, ${d.part}: ${d.surfaces.join(', ') || d.text} [${how}]`);
  });
}

test(`planted change caught in the saved session only: ${SAVED_ONLY.change}`, async (t) => {
  const dir = plantedCopy(SAVED_ONLY);
  try {
    const run = await replay(dir, CONTROL, rec);
    assert.ok(run.found.some((d) => d.part === 'saved'), 'the saved-session recording must catch it');
    assert.deepEqual(run.found.filter((d) => d.part !== 'saved'), [], 'the screen recording must not change');
    t.diagnostic(`saved-session differences in ${run.found.length} of ${CONTROL.length} cases; screens identical in all ${CONTROL.length}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
