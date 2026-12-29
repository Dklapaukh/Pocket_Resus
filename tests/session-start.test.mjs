// The start-of-chat script (tools/session-start.mjs) must never touch half-finished work or another branch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planBranch } from '../tools/session-start.mjs';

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
