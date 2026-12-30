// APP TEXT AND SETTINGS (src/text/app-text.yaml, equipment.yaml) and the lock-in: clinical numbers, guideline sentences
// and links live only in the card file (src/cards/nz-eas-cards.yaml); the app's own words live only in app-text.yaml.
// These tests fail if any of them reappears in code, or if a word or {gap} is missing, unused or left unfilled.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { tokenizer } from 'acorn';
import { Resus as R } from '../src/engine/index.js';

const { RULES } = R;
const files = [...['src/app', 'src/engine', 'src/rules'].flatMap((dir) => readdirSync(new URL(`../${dir}/`, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `${dir}/${f}`)), 'src/cards/engine.js'];
const source = Object.fromEntries(files.map((file) => [file, readFileSync(new URL('../' + file, import.meta.url), 'utf8')]));
// Every piece of text typed in the code (comments ignored).
const code = files.flatMap((file) => [...tokenizer(source[file], { ecmaVersion: 'latest', sourceType: 'module', locations: true })]
  .filter((t) => ['string', 'template'].includes(t.type.label)).map((t) => ({ text: String(t.value), where: `${file}:${t.loc.start.line}` })));
const found = (list) => list.map((c) => `${c.where}: ${JSON.stringify(c.text.slice(0, 80))}`);

// Every wording entry as [path, text].
const entries = (node, path = '') => (typeof node === 'string' ? [[path, node]] : Object.entries(node).flatMap(([key, value]) => entries(value, path ? path + '.' + key : key)));
const WORDING = entries(RULES.wording);

test('no clinical number with its unit is typed into the code', () => {
  const NUMBER = /\d(?:[\d.]*)\s*(?:–\s*\d[\d.]*\s*)?(?:mg|mcg|mmol|mL|ml|L|g|J|kg|mm|cm|mmHg|cmH2O|min|minutes?|shocks?|years?)\b|\d+\.\d+\s*%/;
  assert.deepEqual(found(code.filter((c) => NUMBER.test(c.text))), []);
});

test('no guideline link, PDF or EAS guideline number is typed into the code', () => {
  assert.deepEqual(found(code.filter((c) => /https?:\/\/|\.pdf\b|\bEAS(?: guideline)? \d/.test(c.text))), []);
});

test('no sentence of the card file is typed into the code or into the app text', () => {
  const sentences = [];
  (function collect(node, key) {
    if (['note', 'about', 'source', 'web', 'pdf'].includes(key)) return;
    if (typeof node === 'string') { if (/ /.test(node) && node.length >= 12) sentences.push(node); } else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) collect(v, k);
  })(RULES.cards);
  assert.ok(sentences.length > 150);
  const allowed = new Set(['Seek clinical advice', 'Organised rhythm', 'Sinus rhythm', 'arrest_running']); // the app's own phrase for a "-" cell; names, not sentences
  for (const sentence of sentences) {
    if (allowed.has(sentence)) continue;
    assert.deepEqual(found(code.filter((c) => c.text.includes(sentence))), [], sentence);
    assert.deepEqual(WORDING.filter(([, text]) => text.includes(sentence)), [], sentence);
  }
});

test('the app text holds no dose: the only numbers in it are names, versions of a guideline and input limits', () => {
  const withNumbers = WORDING.filter(([, text]) => /\d/.test(text)).map(([path]) => path).sort();
  assert.deepEqual(withNumbers, ['ages.one', 'ages.underOne', 'ages.underOneStart', 'errors.age', 'errors.earlierCounts', 'medicines.oneDoseRecorded',
    'referenceSheets.ageLabel', 'weightSources.estimated'].sort());
});

test('no word of the app text is also typed into the code', () => {
  const NAMES = new Set(['ROSC', 'Ended', 'Entered', 'started', 'finished', 'shock', 'shocks', 'medicine', 'resus-', 'Not recorded', 'VF', 'VT', 'Torsades', ...Object.values(RULES.settings.correctionRhythms).flat(), ...RULES.settings.medicineUnits]);
  const pieces = new Set(WORDING.flatMap(([, text]) => text.split(/\{\w+\}/)).map((p) => p.replace(/<[^>]*>/g, '').trim()).filter((p) => p.length >= 4 && !NAMES.has(p)));
  const clash = [];
  for (const piece of pieces) for (const c of code) {
    if (c.where.startsWith('src/app/data.js') || /^[a-z]\w*(\.\w*)+$/.test(c.text.trim())) continue; // tutorial slides; wording names
    if (/\s/.test(piece) && piece.length >= 8 ? c.text.includes(piece) : c.text.trim() === piece) clash.push(`${c.where}: ${piece}`);
  }
  assert.deepEqual(clash, []);
});

test('every wording name used in the code exists, and every wording entry is used', () => {
  const names = new Set(WORDING.map(([path]) => path));
  const all = Object.values(source).join('\n');
  const used = [...all.matchAll(/'([a-z]\w*(?:\.\w+)+)'/g)].map((m) => m[1]).filter((name) => name.split('.')[0] in RULES.wording);
  assert.deepEqual(used.filter((name) => !names.has(name)), []);
  // Names built in code: T('rhythmSheet.titles.' + outcome), and the two button lists read as a whole.
  const built = ['rhythmSheet.titles.', 'rhythmCheckTitles.', 'checklistSummary.', 'shockRhythmButtons.', 'otherRhythmButtons.'];
  assert.deepEqual([...names].filter((name) => !used.includes(name) && !built.some((start) => name.startsWith(start))), []);
});

test('every {gap} is given a value wherever the code uses that entry', () => {
  const all = Object.values(source).join('\n');
  for (const [path, text] of WORDING) {
    for (const [, gap] of text.matchAll(/\{(\w+)\}/g)) {
      const calls = [...all.matchAll(new RegExp(`'${path.replaceAll('.', '\\.')}'(.{0,220})`, 'gs'))].map((m) => m[1]);
      if (!calls.length || path.startsWith('referenceSheets.dose')) continue; // a name built or passed on in code: covered by the screen tests
      assert.ok(calls.some((after) => new RegExp(`\\b${gap}\\b`).test(after)), `${path}: {${gap}}`);
    }
  }
});

test('settings: the two-minute cycle equals the guideline sentence; thresholds, limits and lists are sensible', () => {
  const s = RULES.settings;
  assert.match(JSON.stringify(RULES.cards.cards.find((c) => c.id === 'cpr-clock')), /two-minute cycles/);
  assert.deepEqual(s.timing, { cprCycleMs: 120000, checklistPromptMinLeftMs: 90000, overdueShownAfterMs: 1000, prepareAtMs: 15000, warningAtMs: 30000, adrenalineHighlightMs: 30000 });
  assert.deepEqual([s.undoSteps, s.maxWeightKg, s.adultAgeYears, s.maxAgeYears, s.maxRecordableJ, s.maxEarlierCount, s.maxEarlierAmiodarone], [10, 500, 14, 120, 1000, 100, 2]);
  assert.equal(s.maxEarlierAmiodarone, Math.max(...RULES.cards.cards.filter((c) => c.group === 'amiodarone').map((c) => c.repeat.max)));
  assert.equal(s.tapPauseMs, 1000); // A54, A56
  assert.deepEqual(s.correctionRhythms.noshock, ['PEA', 'Asystole', 'Unknown']);
  for (const [kind, rhythms] of Object.entries(RULES.cards.settings.rhythms)) for (const rhythm of rhythms) assert.ok(s.correctionRhythms[kind].includes(rhythm), kind + ' ' + rhythm);
  assert.ok(s.medicineUnits.includes('mg') && s.medicineUnits.includes('mmol') && s.medicineUnits.includes('mL'));
});

test('timer thresholds are not typed into the code', () => {
  for (const file of files) for (const ms of ['15000', '30000', '90000', '120000', '210000', '240000']) assert.ok(!new RegExp(`\\b${ms}\\b`).test(source[file].replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')), file + ': ' + ms);
});
