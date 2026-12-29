/* Gets a new Claude chat ready to work: node tools/session-start.mjs
   1. fetches `rules-editor` and `main` with their full history,
   2. switches to `rules-editor` and brings it up to date (only when nothing is half-changed),
   3. installs the test packages when package-lock.json has changed (npm ci),
   4. runs the build-progress check (is another chat working?),
   5. says whether GitHub's long test passed on this version (tools/deep-result.mjs).
   The SessionStart hook in .claude/settings.json runs it only when the repo is already there as the chat
   starts; after a fresh clone Claude runs it by hand (CLAUDE.md). It never discards work, and always exits 0
   so that a failure never blocks a chat: read the "Session start:" lines. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deepResult } from './deep-result.mjs';

const WORK_BRANCH = 'rules-editor';
const LIVE_BRANCH = 'main';
// Written after each install; it holds the fingerprint of the lock file that was installed.
const INSTALLED_MARK = 'node_modules/.installed-lock-hash';

/* Decides what to do with the branch. Pure, so it is tested. */
export function planBranch({ branch, clean, stranded = false }) {
  if (!clean) return { update: false, note: `Uncommitted changes on ${branch}: left as they are, nothing updated.` };
  if (stranded) return { update: false, note: 'There are commits here that are on no branch: left as they are. Put them on a branch first.' };
  if (![WORK_BRANCH, LIVE_BRANCH, 'HEAD'].includes(branch))
    return { update: false, note: `On branch ${branch}: left as it is. Work belongs on ${WORK_BRANCH}.` };
  return { update: true, note: '' };
}

const run = (command, ...args) => execFileSync(command, args, { encoding: 'utf8', stdio: 'pipe' }).trim();
const git = (...args) => run('git', ...args);

/* Fetches both branches into origin/*, whatever kind of clone this is. */
function fetchBranches() {
  const refs = [WORK_BRANCH, LIVE_BRANCH].map((name) => `+refs/heads/${name}:refs/remotes/origin/${name}`);
  const full = git('rev-parse', '--is-shallow-repository') === 'true' ? ['--unshallow'] : [];
  git('fetch', '--quiet', ...full, 'origin', ...refs);
}

/* Switches to the work branch and moves it forward to GitHub's copy; returns what happened. */
function updateBranch(branch) {
  if (branch !== WORK_BRANCH) {
    const exists = git('branch', '--list', WORK_BRANCH) !== '';
    git('checkout', '--quiet', ...(exists ? [WORK_BRANCH] : ['-b', WORK_BRANCH, `origin/${WORK_BRANCH}`]));
  }
  try {
    git('merge', '--ff-only', '--quiet', `origin/${WORK_BRANCH}`);
  } catch {
    return [`${WORK_BRANCH} here and on GitHub have both moved on: merge origin/${WORK_BRANCH} by hand.`];
  }
  const unpushed = Number(git('rev-list', '--count', `origin/${WORK_BRANCH}..HEAD`));
  const lines = [`On ${WORK_BRANCH}, up to date${unpushed ? `, with ${unpushed} commit(s) not yet pushed` : ''}.`];
  const missing = Number(git('rev-list', '--count', `HEAD..origin/${LIVE_BRANCH}`));
  if (missing) lines.push(`${LIVE_BRANCH} has ${missing} commit(s) this branch lacks: merge them before building (build-step skill).`);
  return lines;
}

/* Runs npm ci when the installed packages do not match the lock file. */
function installPackages() {
  const wanted = createHash('sha256').update(readFileSync('package-lock.json')).digest('hex');
  if (existsSync(INSTALLED_MARK) && readFileSync(INSTALLED_MARK, 'utf8') === wanted) return 'Packages already installed.';
  execFileSync('npm', ['ci', '--silent'], { stdio: 'pipe', shell: process.platform === 'win32' });
  writeFileSync(INSTALLED_MARK, wanted);
  return 'Packages installed.';
}

/* Runs one step; a failure is reported and the next step still runs. */
function attempt(name, step) {
  try {
    return [step()].flat();
  } catch (error) {
    return [`${name} FAILED, do it by hand: ${error.message.split('\n')[0]}`];
  }
}

function main() {
  process.chdir(dirname(dirname(fileURLToPath(import.meta.url)))); // the repo root
  const lines = [
    ...attempt('Updating the branch', () => {
      const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
      fetchBranches();
      const stranded = branch === 'HEAD' && git('for-each-ref', '--count=1', '--contains', 'HEAD') === '';
      const plan = planBranch({ branch, clean: git('status', '--porcelain') === '', stranded });
      return plan.update ? updateBranch(branch) : plan.note;
    }),
    ...attempt('Installing packages', installPackages),
    ...attempt('The build-progress check', () => run('sh', 'tools/build-progress.sh', 'check').split('\n')),
    ...attempt('Reading the long test result', () => deepResult().line),
  ];
  console.log(lines.map((line) => `Session start: ${line}`).join('\n'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
