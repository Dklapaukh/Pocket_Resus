// Reference recordings (stage 0): MAKE the recordings. Run on purpose only, never by `npm test`.
//
//   node tests/reference/record.mjs --commit <reference commit>
// (--cases and --fast exist for experiments only; the defaults in lib/cases.mjs make the committed files)
//
// The app is taken from the named commit (git archive into a temporary folder), not from the working
// copy, so the files always describe that commit. Same commit + same generator = identical files.
// RULE: never re-record to make a test pass. Re-record only for an
// owner-approved A-table change, from the commit that contains it (see README.md here).
import { playMany } from './lib/run.mjs';
import { writeRecordings } from './lib/write-recordings.mjs';
import { RECORDED_CASES, FAST_CASES } from './lib/cases.mjs';
import { appAtCommit } from './lib/reference-app.mjs';

process.env.TZ = 'UTC';
const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt; };
const ref = arg('--commit', null);
if (!ref) { console.error('Say which commit is the reference: --commit <hash>'); process.exit(2); }
const total = +arg('--cases', RECORDED_CASES), fast = +arg('--fast', FAST_CASES); // defaults = the committed files
const { commit, dir, cleanup } = appAtCommit(ref);
console.log(`Recording ${total} cases from commit ${commit} (app copied to ${dir})`);

const t0 = Date.now();
let n = 0;
const done = await playMany(dir, Array.from({ length: total }, (_, i) => i), {
  onResult: () => { if (++n % 200 === 0) console.log(`  ${n}/${total} cases, ${((Date.now() - t0) / 1000).toFixed(0)} s`); return false; },
});
cleanup(); // the temporary copy of the reference app is removed again
writeRecordings({ commit, done, fast });
console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(0)} s.`);
