// The preview copy (tools/build-preview.mjs) must never touch the live app's saved cases or offline files, must say it
// is a preview, and must otherwise be the same app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPreview } from '../tools/build-preview.mjs';
import { computeName, listedFiles } from '../tools/cache-name.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'pocket-resus-preview-'));
const name = buildPreview(out);
test.after(() => rmSync(out, { recursive: true, force: true }));
const read = (path) => readFileSync(join(out, path), 'utf8');

test('the preview has its own names for saved cases and for its offline store', () => {
  const quoted = [...(read('src/app/base.js') + read('sw.js')).matchAll(/'([\w-]*resus-pocket[\w-]*)'/g)].map((m) => m[1]);
  assert.equal(quoted.length, 8, 'six saved names, the store name and the clean-up rule');
  for (const found of quoted) assert.ok(found.startsWith('preview-resus-pocket-'), found);
});

test('no other shipped file names the storage, so nothing is missed by the renaming', () => {
  for (const path of listedFiles(read('sw.js')).filter((p) => /\.(js|mjs|html|yaml)$/.test(p) && p !== 'src/app/base.js'))
    assert.ok(!readFileSync(join(ROOT, path), 'utf8').includes('resus-pocket-'), path);
});

test('the app saves on the phone only under those six names, so the preview never shares one with the live app', () => {
  const uses = listedFiles(read('sw.js')).filter((p) => /\.(js|mjs|html)$/.test(p) && !p.includes('vendor/'))
    .flatMap((path) => [...readFileSync(join(ROOT, path), 'utf8').matchAll(/(sessionStorage|indexedDB|localStorage(?:\.\w+\(([^,)]*))?)/g)]);
  assert.ok(uses.length >= 4);
  for (const use of uses) assert.ok(['KEY', 'LAST_CASE_KEY', 'LAST_TAP_KEY', 'BACKUP_KEY', 'REPAIRED_BACKUP_KEY', 'SOUND_KEY'].includes(use[2]), use[0]);
});

test('the preview says it is a preview, on screen and on the home screen', () => {
  assert.match(read('index.html'), /<body><p id="previewStrip"[^>]*>PREVIEW: not for patient care<\/p>/);
  assert.doesNotMatch(read('index.html').match(/<p id="previewStrip"[^>]*>/)[0], /hidden|display:|opacity|height:0/);
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.deepEqual([manifest.name, manifest.short_name], ['PREVIEW Resus Pocket', 'Resus PREVIEW']);
});

test('its offline store name matches its files, so the phone accepts the download', () => {
  assert.equal(name, 'preview-' + computeName(out, 'x').replace('-x-', `-${name.split('-').at(-2)}-`));
  assert.ok(read('sw.js').includes(`const CACHE='${name}'`));
});

test('every other file is an exact copy of the app', () => {
  const changed = ['./', 'index.html', 'manifest.webmanifest', 'src/app/base.js'];
  for (const path of listedFiles(read('sw.js')).filter((p) => !changed.includes(p)))
    assert.ok(readFileSync(join(out, path)).equals(readFileSync(join(ROOT, path))), path);
});
