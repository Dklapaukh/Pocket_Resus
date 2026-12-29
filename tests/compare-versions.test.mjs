// The old-versus-new comparison tool (tests/reference/compare-versions.mjs) must let approved differences through and
// report everything else. These tests give it small made-up cases with known differences.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hunks, compareSteps } from './reference/lib/approved.mjs';

/* One made-up step: what is on the main screen, and what is saved. */
const step = (main, session, label = 'tap') => ({
  label,
  screens: { header: '', main, sheet: '', toast: '', frame: '', export: '' },
  saved: { stored: JSON.stringify(session), jsonExport: '' },
});
const swap = { row: 'X1', surfaces: ['main'], accepts: (h) => h.removed.join() === '<b>old</b>' && h.added.join() === '<b>new</b>' };

test('changed lines are found exactly, whatever surrounds them', () => {
  const a = 'a b c d e f g'.split(' ');
  assert.deepEqual(hunks(a, a), []);
  assert.deepEqual(hunks(a, 'a b X d e f g'.split(' ')), [{ removed: ['c'], added: ['X'] }]);
  assert.deepEqual(hunks(a, 'a c d e NEW f g'.split(' ')), [{ removed: ['b'], added: [] }, { removed: [], added: ['NEW'] }]);
  assert.deepEqual(hunks([], ['x']), [{ removed: [], added: ['x'] }]);
  // Any two lists: putting the changes back into the first must give the second.
  let seed = 7;
  const next = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 500; i++) {
    const p = Array.from({ length: next(12) }, () => 'xyz'[next(3)]), q = Array.from({ length: next(12) }, () => 'xyz'[next(3)]);
    const found = hunks(p, q);
    assert.equal(p.length - found.flatMap((h) => h.removed).length, q.length - found.flatMap((h) => h.added).length, `${p} -> ${q}`);
  }
});

test('an approved difference passes and is counted; the same change on another screen part, or a wider one, is reported', () => {
  const same = { events: [] };
  const ok = compareSteps([step('<b>old</b><i>1</i>', same)], [step('<b>new</b><i>1</i>', same)], [swap]);
  assert.deepEqual([ok.counts, ok.unexplained], [{ X1: 1 }, []]);
  assert.equal(compareSteps([step('<b>old</b><i>1</i>', same)], [step('<b>new</b><i>2</i>', same)], [swap]).unexplained.length, 1);
  const elsewhere = [step('', same), step('', same)];
  elsewhere[0].screens.sheet = '<b>old</b>'; elsewhere[1].screens.sheet = '<b>new</b>';
  assert.equal(compareSteps([elsewhere[0]], [elsewhere[1]], [swap]).unexplained[0].surface, 'sheet');
});

test('two approved changes on neighbouring lines are judged one by one', () => {
  const other = { row: 'X2', accepts: (h) => h.removed.join() === '<i>1</i>' && h.added.join() === '<i>2</i>' };
  const found = compareSteps([step('<b>old</b><i>1</i>', {})], [step('<b>new</b><i>2</i>', {})], [swap, other]);
  assert.deepEqual([found.counts, found.unexplained], [{ X1: 1, X2: 1 }, []]);
});

test('a new line beside a changed line is split between the rules, and one bad line spoils the whole change', () => {
  const extra = { row: 'X3', accepts: (h) => !h.removed.length && h.added.join() === '<p>back</p>' };
  const run = (after) => compareSteps([step('<b>old</b>', {})], [step(after, {})], [swap, extra]);
  assert.deepEqual(run('<p>back</p><b>new</b>').counts, { X3: 1, X1: 1 });
  assert.equal(run('<p>back</p><b>wrong</b>').unexplained.length, 1);
});

test('a different saved value, tap, undo copy or number of steps is reported', () => {
  const report = (a, b) => compareSteps(a, b, []).unexplained.map((u) => u.surface);
  assert.deepEqual(report([step('', { dose: 1 })], [step('', { dose: 2 })]), ['stored']);
  assert.deepEqual(report([step('', { dose: 1, undo: [{ dose: 0 }] })], [step('', { dose: 1, undo: [{ dose: 9 }] })]), ['stored']);
  assert.deepEqual(report([step('', { undo: [] })], [step('', { undo: [{}] })]), ['stored']);
  assert.deepEqual(report([step('', {}, 'tap A')], [step('', {}, 'tap B')]), ['label']);
  assert.deepEqual(report([step('', {})], [step('', {}), step('', {})]), ['steps']);
});
