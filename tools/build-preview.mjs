/* Makes the preview copy of the app: node tools/build-preview.mjs <empty output folder>
   The preview sits beside the live app at the same web address, so a phone would otherwise mix the two up.
   Only the copy is changed, never the app's own files:
   - it saves cases under its own names, so it never sees or changes a case in the live app;
   - its offline store has its own name (the live app deletes every store starting "resus-pocket-");
   - it shows a strip "PREVIEW: not for patient care" and has its own name on the home screen.
   Used by .github/workflows/checks.yml. It stops if a text it must replace is not where it expects. */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeName, listedFiles } from './cache-name.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const STRIP =
  '<p id="previewStrip" style="margin:0;flex-shrink:0;background:#b3261e;color:#fff;text-align:center;' +
  'font:700 12px/18px Arial,sans-serif">PREVIEW: not for patient care</p>';

/* file, text to find, how many times it must be there, replacement */
const CHANGES = [
  ['src/app/base.js', "'resus-pocket-v1", 6, "'preview-resus-pocket-v1"],
  ['sw.js', "'resus-pocket-", 2, "'preview-resus-pocket-"],
  ['index.html', '<body>', 1, `<body>${STRIP}`],
  ['index.html', '<title>Resus Pocket</title>', 1, '<title>PREVIEW Resus Pocket</title>'],
  ['index.html', 'content="Resus Pocket"', 1, 'content="Resus PREVIEW"'],
  ['manifest.webmanifest', '"name": "Resus Pocket"', 1, '"name": "PREVIEW Resus Pocket"'],
  ['manifest.webmanifest', '"short_name": "Resus Pocket"', 1, '"short_name": "Resus PREVIEW"'],
];

/* Copies every file the app ships (the list in sw.js) and makes the changes above. */
export function buildPreview(out) {
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty`);
  const files = [...listedFiles(readFileSync(join(ROOT, 'sw.js'), 'utf8')).filter((path) => path !== './'), 'sw.js'];
  for (const path of files) {
    mkdirSync(dirname(join(out, path)), { recursive: true });
    cpSync(join(ROOT, path), join(out, path));
  }
  for (const [path, find, times, replacement] of CHANGES) {
    const parts = readFileSync(join(out, path), 'utf8').split(find);
    if (parts.length - 1 !== times) throw new Error(`${path}: expected ${times} × ${find}, found ${parts.length - 1}`);
    writeFileSync(join(out, path), parts.join(replacement));
  }
  // The phone checks the files against the fingerprint in this name, so it is worked out again last.
  const sw = readFileSync(join(out, 'sw.js'), 'utf8');
  const label = sw.match(/const CACHE='preview-resus-pocket-([^'-]+)/)[1];
  const name = 'preview-' + computeName(out, label, sw);
  writeFileSync(join(out, 'sw.js'), sw.replace(/const CACHE='[^']*'/, `const CACHE='${name}'`));
  return name;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error('Give an empty output folder');
  console.log('Preview built, offline store ' + buildPreview(resolve(process.argv[2])));
}
