// Writes the two recording files from played cases. Shared by record.mjs and compare-versions.mjs, so both make
// exactly the same files.
import { readFileSync, writeFileSync } from 'node:fs';
import { writeRecording } from './format.mjs';
import { GENERATOR_VERSION, SEED_BASE, THEMES } from './cases.mjs';
import { SCREEN_SURFACES, SAVED_SURFACES } from './driver.mjs';
import { ROOT, SCREENS_FILE, SAVED_FILE } from './reference-app.mjs';

/* done: the encoded cases (any order); commit: the full hash of the app they were played on; fast: size of the fast set.
   Returns the number of steps written. */
export function writeRecordings({ commit, done, fast }) {
  done.sort((a, b) => a.id - b.id);
  const steps = done.reduce((sum, c) => sum + c.n, 0);
  const jsdom = JSON.parse(readFileSync(new URL('../../../node_modules/jsdom/package.json', import.meta.url), 'utf8')).version;
  const header = (what, surfaces) => ({
    what,
    rule: 'Never edit or re-record to make a test pass. Re-record only for an owner-approved A-table change (tests/reference/README.md).',
    madeFromCommit: commit,
    generatorVersion: GENERATOR_VERSION,
    seedBase: SEED_BASE,
    themes: THEMES,
    cases: done.length,
    fastCases: fast,
    steps,
    surfaces,
    node: process.version,
    jsdom,
  });
  writeFileSync(SCREENS_FILE, writeRecording(header('What the person sees after every step: header, main screen, pop-up, toast, page frame (tabs, text size, app errors), exported text.', SCREEN_SURFACES), done, 'screens'));
  writeFileSync(SAVED_FILE, writeRecording(header('What the app saved on the phone after every step, and any complete JSON record downloaded. Kept apart from the screens on purpose.', SAVED_SURFACES), done, 'saved'));
  console.log(`Wrote ${SCREENS_FILE.replace(ROOT + '/', '')} and ${SAVED_FILE.replace(ROOT + '/', '')}: ${done.length} cases, ${steps} steps.`);
  return steps;
}
