// The start-of-chat script (tools/session-start.mjs) must never touch half-finished work or another branch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planBranch } from '../tools/session-start.mjs';
import { verdict } from '../tools/deep-result.mjs';

test('a clean checkout of main or rules-editor is brought up to date', () => {
  for (const branch of ['main', 'rules-editor', 'HEAD']) assert.equal(planBranch({ branch, clean: true }).update, true);
});
test('uncommitted changes, or another branch, are left alone and reported', () => {
  for (const state of [{ branch: 'rules-editor', clean: false }, { branch: 'something-else', clean: true },
    { branch: 'HEAD', clean: true, stranded: true }]) {
    const plan = planBranch(state);
    assert.equal(plan.update, false);
    assert.ok(plan.note);
  }
});
test('the long test counts as passed only when its newest run on this version finished and passed', () => {
  const run = (createdAt, status, conclusion = '') => ({ createdAt, status, conclusion });
  assert.equal(verdict([]), 'MISSING');
  assert.equal(verdict([run('2026-12-30T01:00:00Z', 'in_progress')]), 'RUNNING');
  assert.equal(verdict([run('2026-12-30T01:00:00Z', 'completed', 'cancelled')]), 'FAILED');
  const failedFirst = [run('2026-12-30T01:00:00Z', 'completed', 'failure'), run('2026-12-30T02:00:00Z', 'completed', 'success')];
  assert.equal(verdict(failedFirst), 'PASSED');
  assert.equal(verdict([run('2026-12-30T03:00:00Z', 'completed', 'failure'), ...failedFirst]), 'FAILED');
});
