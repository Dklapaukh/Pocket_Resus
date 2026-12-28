// The rules loader (src/rules/load.js). The real loader is run the way a phone runs it (a page with a document, and
// fetch reading the three data files), using a temporary copy of src/ so a broken file can be tried. When any file
// cannot be loaded it must show ONE plain message and the engine (so the app) must not start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FILES, readYamlStrict } from '../src/rules/parse.js';
import { rulesFileText } from '../src/rules/write.js';

const SRC = fileURLToPath(new URL('../src', import.meta.url));

// Run the engine's module graph in a copy of src/ as a phone would. fetchBehaviour(url, realText) returns the response.
async function onAPhone(editText, fetchBehaviour, kind = 'text') {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'pocket-resus-loader-'));
  cpSync(SRC, path.join(dir, 'src'), { recursive: true });
  const rulesFile = path.join(dir, FILES[kind].path);
  const real = readFileSync(rulesFile, 'utf8');
  if (editText) writeFileSync(rulesFile, editText(real));
  const page = { children: [] };
  const element = () => ({ style: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, textContent: '' });
  const fetched = [], realFetch = globalThis.fetch;
  globalThis.document = { createElement: element, body: { replaceChildren(...nodes) { page.children = nodes; } } };
  globalThis.fetch = async (url) => { fetched.push(String(url)); return fetchBehaviour(url, readFileSync(fileURLToPath(url), 'utf8')); };
  try {
    let outcome;
    try { outcome = { engine: await import(pathToFileURL(path.join(dir, 'src/engine/index.js')).href) }; } catch (error) { outcome = { error }; }
    return { ...outcome, page, fetched };
  } finally {
    delete globalThis.document; globalThis.fetch = realFetch;
    rmSync(dir, { recursive: true, force: true });
  }
}
const ok = (url, text) => ({ ok: true, status: 200, text: async () => text });

const onDisk = (kind) => readYamlStrict(readFileSync(path.join(SRC, '..', FILES[kind].path), 'utf8'));
test('on a phone: the three files are fetched and give exactly the values in them', async () => {
  const r = await onAPhone(null, ok);
  assert.equal(r.error, undefined);
  assert.deepEqual(r.fetched.map((url) => url.slice(url.indexOf('/src/') + 1)).sort(), Object.values(FILES).map((file) => file.path).sort());
  const text = onDisk('text');
  assert.deepEqual(r.engine.Resus.RULES, { cards: onDisk('cards'), settings: text.settings, wording: text.wording, equipment: onDisk('equipment').equipment });
  assert.equal(r.page.children.length, 0, 'no message when all is well');
});

const FAILURES = [
  ['the file is not found (offline and not saved, or deleted)', null, () => ({ ok: false, status: 404, text: async () => 'Not found' }), /status 404/],
  ['the network fails', null, () => { throw new TypeError('Failed to fetch'); }, /Failed to fetch/],
  // The original test from the JSON days: the file loses its last 40 characters (a transfer that stopped early).
  ['the file is cut short (its last 40 characters are missing)', (t) => t.slice(0, t.length - 40), ok, /incomplete: its last line, \.\.\., is missing/],
  ['the file is cut short after line 300 (inside the wording)', (t) => t.split('\n').slice(0, 300).join('\n') + '\n', ok, /incomplete: its last line/],
  ['the file is cut short inside the last part, notes', (t) => t.slice(0, t.lastIndexOf('\n...\n') - 20), ok, /incomplete: its last line/],
  ['the file is cut short at the very last character (the end mark loses its line break)', (t) => t.slice(0, -1), ok, /incomplete: its last line/],
  ['the file is not valid YAML', (t) => t.replace(/\.\.\.\n$/, 'broken: [unclosed\n...\n'), ok, /not valid YAML/],
  ['the file is empty', () => '', ok, /incomplete: its last line/],
  ['the file is only the end mark', () => '...\n', ok, /not valid YAML/],
  ['a name is used twice in the file', (t) => t.replace(/\.\.\.\n$/, 'settings:\n  timing: 1\n...\n'), ok, /not valid YAML: duplicated mapping key/],
  ['the file holds two documents', (t) => t.replace(/\.\.\.\n$/, '---\na: 1\n...\n'), ok, /not valid YAML: it must hold exactly one document/],
  ['the file uses an anchor', (t) => t.replace('\nsettings:\n', '\nsettings: &n\n'), ok, /uses a YAML anchor/],
  ['the file uses an alias', (t) => t.replace('cprCycleMs: 120000', 'cprCycleMs: *n'), ok, /uses a YAML alias/],
  ['the file uses a tag', (t) => t.replace('\nsettings:\n', '\nsettings: !!map\n'), ok, /uses a YAML tag/],
  ['the file holds a number written as 1e3', (t) => t.replace('cprCycleMs: 120000', 'cprCycleMs: 1e3'), ok, /looks like a number or date/],
  ['the file has a value left empty', (t) => t.replace('cprCycleMs: 120000', 'cprCycleMs:'), ok, /left empty/],
  ['the file has a # comment', (t) => t.replace('cprCycleMs: 120000', 'cprCycleMs: 120000 # two minutes'), ok, /# comment/],
  ['the file holds a list, not the rules', () => '[]\n...\n', ok, /wrong shape/],
  ['a part is missing from the file (cut out of the middle)', (t) => t.replace(/^wording:\n(?:[ \n].*\n)*/m, ''), ok, /must hold exactly these parts/],
  ['the parts are in another order', (t) => { const { settings, ...rest } = readYamlStrict(t); return rulesFileText({ ...rest, settings }); }, ok, /must hold exactly these parts/],
  ['the file has an extra part', (t) => rulesFileText({ ...readYamlStrict(t), extra: 1 }), ok, /must hold exactly these parts/],
  ['a part is empty', (t) => { const f = readYamlStrict(t); f.settings = null; return rulesFileText(f); }, ok, /has an empty part: settings/],
];
for (const [what, edit, behaviour, reason] of FAILURES) {
  test('when ' + what + ': one plain message is shown and the app does not start', async () => {
    const r = await onAPhone(edit, behaviour);
    assert.ok(r.error, 'the module graph must not load');
    assert.equal(r.engine, undefined);
    assert.equal(r.page.children.length, 1, 'exactly one message replaces the page');
    const box = r.page.children[0];
    assert.equal(box.attrs.role, 'alert');
    assert.match(box.textContent, /^The clinical rules could not be loaded, so the app has not started and no doses or timers are shown\./);
    assert.match(box.textContent, reason);
    assert.match(box.textContent, /open it again while you are online/);
  });
}

// The same for the other two files: cut short, and a part missing.
for (const kind of ['cards', 'equipment']) {
  for (const [what, edit, reason] of [
    ['is cut short', (t) => t.slice(0, t.length - 40), /incomplete: its last line/],
    ['has lost its first part', (t) => t.slice(t.indexOf('\n') + 1), /must hold exactly these parts/],
  ]) {
    test('when ' + FILES[kind].path + ' ' + what + ': one plain message is shown and the app does not start', async () => {
      const r = await onAPhone(edit, ok, kind);
      assert.ok(r.error);
      assert.match(r.page.children[0].textContent, reason);
    });
  }
}
