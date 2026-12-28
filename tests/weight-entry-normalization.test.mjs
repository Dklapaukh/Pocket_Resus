import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers/dom-app.mjs';
import { ROOT } from './helpers/engines.mjs';

test('a weight typed with leading zeros or spaces is saved as a plain number of kg, and records no medicine', () => {
  const app = openApp({ appDir: ROOT });
  app.click('[data-action=weight]');
  app.type('#weightInput', ' 015');
  app.click('[data-action=save-weight]');
  const session = JSON.parse(app.surfaces().stored);
  assert.equal(session.weight, '15');
  assert.equal(session.events.filter(event => event.type === 'weight').length, 1);
  assert.equal(session.events.length, 1);
});
