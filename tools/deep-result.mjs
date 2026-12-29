/* Did GitHub's long test (.github/workflows/deep.yml) pass on this exact version?
     node tools/deep-result.mjs [commit]        (the commit checked out, unless one is named)
   A commit that changes only notes (.md) does not start the test: it counts as the same version as the one before it.
   Prints one line: PASSED, FAILED, RUNNING or MISSING (never started). Exit code 0 only for PASSED. */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = 'Dklapaukh/Pocket_Resus';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

/* Turns GitHub's list of runs for one commit into an answer. Pure, so it is tested. The newest run counts. */
export function verdict(runs) {
  const newest = [...runs].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!newest) return 'MISSING';
  if (newest.status !== 'completed') return 'RUNNING';
  return newest.conclusion === 'success' ? 'PASSED' : 'FAILED';
}

/* The commits holding the same version of the app and tests as `ref`: ref itself and, while a commit changed only notes,
   the one before it. The last in the list is the commit that made this version. */
export function sameVersion(ref = 'HEAD') {
  const commits = [git('rev-parse', '--verify', ref + '^{commit}')];
  const onlyNotes = (commit) => git('diff', '--name-only', commit + '^1', commit).split('\n').every((file) => !file || file.endsWith('.md'));
  while (onlyNotes(commits.at(-1))) commits.push(git('rev-parse', commits.at(-1) + '^1'));
  return commits;
}

/* The result and one line saying it. GitHub tests the newest commit of a push, so any commit of the same version counts. */
export function deepResult(ref) {
  const commits = sameVersion(ref);
  // Asked by commit, not by workflow file: GitHub only finds a workflow by name once it is on main.
  const runs = commits.flatMap((commit) => JSON.parse(execFileSync('gh', ['run', 'list', '--repo', REPO, '--commit', commit,
    '--json', 'workflowName,status,conclusion,createdAt'], { encoding: 'utf8', stdio: 'pipe' })))
    .filter((run) => run.workflowName === 'deep');
  const result = verdict(runs);
  return { result, line: `Long test on GitHub for ${commits[0].slice(0, 7)}: ${result}` };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const { result, line } = deepResult(process.argv[2]);
    console.log(line);
    process.exitCode = result === 'PASSED' ? 0 : 1;
  } catch (error) {
    console.log('Long test on GitHub: CANNOT TELL (' + String(error.stderr || error.message).trim().split('\n')[0] + ')');
    process.exitCode = 1;
  }
}
