// A34 (D10, child magnesium time pointer) is reversed by A49 (approved 29 Dec 2026): the pointer line
// "Administration time: see EAS 7.2, dilution 13" is gone, and the child's Administration pop-up shows dilution 13 as
// printed instead (checked by a49-child-magnesium-preparation.test.mjs). EAS 7.2 p4-5.
import test from 'node:test';
import assert from 'node:assert/strict';
import { arrest, texts, fileLines } from './helpers/card-sessions.mjs';

const POINTER = 'Administration time: see EAS 7.2, dilution 13';

test('A49 reverses A34: no patient gets the pointer line, and the card file no longer holds it', () => {
  for (const weight of ['20', '70', '']) {
    assert.ok(!texts(arrest({ weight }).shock('Torsades').card('magnesium').details).includes(POINTER), weight || 'no weight');
  }
  assert.ok(!fileLines('magnesium', 'details').some((line) => line.startsWith(POINTER)));
});
