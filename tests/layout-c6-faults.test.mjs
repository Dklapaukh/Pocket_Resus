// Layout faults from the C6 phone check (29 Dec 2026). The fake browser cannot measure pixels, so this file holds the
// rules in place; the real-browser proof is in the commit message.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOT } from './helpers/engines.mjs';

const css = readFileSync(`${ROOT}/cards.css`, 'utf8');
const page = readFileSync(`${ROOT}/index.html`, 'utf8');

test('A24: the Guidance tab scrolls, so the last reversible cause can always be reached', () => {
  assert.match(css, /\.guidance-mode #main\{overflow-y:auto/);
});

test('cards.css is loaded last, so its rules win over the older style files', () => {
  assert.equal([...page.matchAll(/href="([\w-]+\.css)"/g)].at(-1)[1], 'cards.css');
});

test('three medicine cards: the clock keeps clear of the "Rhythm check" button', () => {
  assert.match(css, /:has\(\.drug:nth-child\(3\)\) #timerPanel:is\(\.ready,\.due,\.stopped\) \.dial-timing\{bottom:56px\}/);
});

test('Live screen: space above the tabs, and messages sit over the tabs, not the medicine buttons', () => {
  assert.match(css, /\.live-mode #main\{padding-bottom:16px\}/);
  assert.match(css, /\.live-mode #toast\{bottom:calc\(12px \+ env\(safe-area-inset-bottom\)\)\}/);
});
