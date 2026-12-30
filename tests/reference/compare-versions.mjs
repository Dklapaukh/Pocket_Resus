// OLD-VERSUS-NEW COMPARISON: plays every recorded case on two versions of the app and proves that every difference is
// an approved one. Run on purpose, once per build (about 20 minutes on 2 cores):
//
//   node tests/reference/compare-versions.mjs --new <commit> [--record]
//   node tests/reference/compare-versions.mjs --new working --cases 249      (a quick look while building; --ids 829,1441 for named cases)
//
// Old version: --old <commit>, or the commit the recordings were made from. New: a commit, or "working" (the files as they
// are now). The approved differences are the rules in approved-differences.mjs, rewritten for each build.
// It fails if any difference has no rule, if a rule is never used, or if the old version no longer matches the recordings.
// --new-generator: needed when lib/cases.mjs has changed (GENERATOR_VERSION went up): both versions play the new cases, so
// the old version cannot also be checked against the recordings of the old cases.
// --record: when it passes, writes the new recordings from this same run (README "The rule"), so nothing is played twice.
import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { playMany } from './lib/run.mjs';
import { loadRecordings, recordingProblems, differences } from './lib/compare.mjs';
import { FAST_CASES, GENERATOR_VERSION } from './lib/cases.mjs';
import { appAtCommit, ROOT } from './lib/reference-app.mjs';
import { writeRecordings } from './lib/write-recordings.mjs';

process.env.TZ = 'UTC';
const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt; };
const record = process.argv.includes('--record');
const approvedFile = path.resolve(arg('--approved', fileURLToPath(new URL('./approved-differences.mjs', import.meta.url))));
const { build, rules } = await import('file://' + approvedFile);

const rec = loadRecordings(), newRef = arg('--new', 'working'), total = +arg('--cases', rec.header.cases);
if (record && (newRef === 'working' || total !== rec.header.cases)) { console.error('--record needs --new <commit> and every case.'); process.exit(2); }
if (process.argv.includes('--new-generator') && process.argv.includes('--old')) { console.error('--new-generator always compares with the commit the recordings were made from: leave out --old.'); process.exit(2); }
const ids = arg('--ids', '') ? arg('--ids').split(',').map(Number) : Array.from({ length: total }, (_, i) => i);
if (record && ids.length !== total) { console.error('--record needs every case.'); process.exit(2); }
const old = appAtCommit(arg('--old', rec.header.madeFromCommit));
const now = newRef === 'working' ? { dir: ROOT, commit: 'working copy', cleanup() {} } : appAtCommit(newRef);
console.log(`Build ${build}: ${ids.length} cases, old ${old.commit.slice(0, 7)}, new ${now.commit.slice(0, 7)}`);

const newGenerator = process.argv.includes('--new-generator') && rec.header.generatorVersion !== GENERATOR_VERSION;
if (newGenerator) console.log(`The cases changed (generator version ${rec.header.generatorVersion} to ${GENERATOR_VERSION}): the old version is not checked against the recordings.`);
const t0 = Date.now(), problems = newGenerator ? [] : recordingProblems(rec), counts = {}, shapes = new Map(), notReference = [];
let steps = 0, unexplainedTotal = 0;
const shapeOf = (list) => list.map((l) => l.replace(/\d+/g, '#')).join('\n');
const done = await playMany(now.dir, ids, {
  mode: 'compare',
  extra: { oldDir: old.dir, approvedFile },
  onResult: (c) => {
    steps += c.n;
    unexplainedTotal += c.unexplainedCount;
    if (!newGenerator && differences(c.old, rec).length) notReference.push(c.id);
    for (const [row, n] of Object.entries(c.counts)) { counts[row] ??= { changes: 0, cases: 0 }; counts[row].changes += n; counts[row].cases++; }
    for (const u of c.unexplained) {
      const key = [u.surface, shapeOf(u.removed), shapeOf(u.added)].join('\u0000');
      if (!shapes.has(key)) shapes.set(key, { case: c.id, ...u, times: 0 });
      shapes.get(key).times++;
    }
    return false;
  },
});
old.cleanup(); now.cleanup();

console.log(`${steps} steps compared in ${((Date.now() - t0) / 60000).toFixed(1)} min.`);
for (const row of new Set(rules.map((r) => r.row))) {
  const used = counts[row];
  console.log(`  ${row}: ${used ? `${used.changes} changes in ${used.cases} cases` : 'NEVER SEEN'}`);
  if (!used) problems.push(`the approved differences for ${row} were never seen`);
}
if (notReference.length) problems.push(`the old version does not match the recordings in ${notReference.length} case(s), first: ${notReference.slice(0, 5).join(', ')}`);
if (unexplainedTotal) {
  problems.push(`${unexplainedTotal} difference(s) without an approved rule, of ${shapes.size} kind(s)`);
  const file = path.join(mkdtempSync(path.join(os.tmpdir(), 'pocket-resus-compare-')), 'unexplained.json');
  const list = [...shapes.values()].sort((a, b) => b.times - a.times);
  writeFileSync(file, JSON.stringify(list, null, 1));
  const cut = (ls, sign) => ls.slice(0, 4).map((l) => `      ${sign} ${l.slice(0, 220)}`);
  for (const u of list.slice(0, 8)) console.log([`  UNEXPLAINED x${u.times}: case ${u.case} step ${u.step}, ${u.surface}, after ${u.label.slice(0, 100)}`, ...cut(u.removed, '-'), ...cut(u.added, '+')].join('\n'));
  console.log(`  All kinds: ${file}`);
}
if (problems.length) { console.log('COMPARISON FAILED: ' + problems.join('; ')); process.exit(1); }
if (record) writeRecordings({ commit: now.commit, done, fast: FAST_CASES });
console.log('COMPARISON PASSED: every difference is an approved one.');
