// A42 (approved 29 Dec 2026): "Patient weight" on one screen. The weight box beside "Use weight", the keypad, then
// "Weight not known? Tap the age" and one button per age band: one tap saves that weight and closes. A typed weight
// replaces it and clears the age. The EAS 7.2 p1 "guide only" sentence stays; the age box is gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers/dom-app.mjs';
import { ROOT } from './helpers/engines.mjs';

// Button, weight, group, the age words in the source line.
const BANDS = [
  ['Under 1 year 5 kg', '5', 'Child', 'under 1 year'],
  ['1 year 10 kg', '10', 'Child', '1 year'],
  ['2–5 years 20 kg', '20', 'Child', '2–5 years'],
  ['6–10 years 30 kg', '30', 'Child', '6–10 years'],
  ['11–13 years 40 kg', '40', 'Child', '11–13 years'],
  ['14 years 50 kg', '50', 'Adult', '14 years'],
];
const GUIDE_ONLY = 'If the weight is not known, it can be estimated from the child’s age using formulae, noting that the formulae are a guide only and tend to underestimate true weight.';
const WEIGHT_ERROR = 'Enter a whole number of kg above zero and no more than 500 kg.';

/* The real drawn app in the fake browser, with no case saved unless one is given. */
function newApp(savedState = null) {
  const app = openApp({ appDir: ROOT, savedState });
  app.window.scrollTo = () => {}; // jsdom does not implement window scrolling.
  const doc = app.window.document;
  const p = {
    app, doc,
    tap(selector) { app.click(selector); return p; },
    saved: () => JSON.parse(app.window.localStorage.getItem('resus-pocket-v1')),
    text: (selector) => doc.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim(),
    lines: (selector) => [...doc.querySelectorAll(selector)].map((el) => el.textContent.replace(/\s+/g, ' ').trim()),
    open: () => doc.querySelector('#sheet').hasAttribute('open'),
    weight: () => p.tap('[data-action=weight]'),
    // Tap the age button with these words, then let the pause after it pass (A54).
    age(words) { p.tap([...doc.querySelectorAll('#sheet .age-bands button')].find((b) => b.textContent.replace(/\s+/g, ' ') === words)); app.advance(1000); return p; },
    keys(kg) { for (const key of kg) p.tap(`[data-key="${key}"]`); return p.tap('[data-action=save-weight]'); },
    undo: () => p.tap('[data-action=settings]').tap('#undo'),
    // An age saved in the Tube sizes pop-up (Guidance).
    tubesAge(age) {
      p.tap('.bottom-nav [data-tab=guidance]').tap('[data-reference=tubes]');
      app.type('#referenceAge', age);
      return p.tap('[data-save-age]').tap('#sheet [data-close]');
    },
  };
  return p;
}

test('A42: one screen, in order, with the six age buttons and the guide-only sentence; no age box', () => {
  const p = newApp().weight();
  assert.equal(p.text('#sheetTitle'), 'Patient weight');
  assert.deepEqual(p.lines('#sheet .age-bands button'), BANDS.map(([words]) => words));
  assert.deepEqual([...p.doc.querySelector('#sheet .sheet-content').children].map((el) => el.id || el.className || el.tagName),
    ['weight-entry', 'sheetError', 'weightBasis', 'number-pad', 'H3', 'age-bands', 'guideline-line']);
  assert.deepEqual([...p.doc.querySelector('#sheet .weight-entry').children].map((el) => el.tagName), ['LABEL', 'BUTTON']);
  assert.equal(p.text('#sheet .weight-entry [data-action=save-weight]'), 'Use weight');
  assert.equal(p.text('#sheet h3'), 'Weight not known? Tap the age');
  assert.equal(p.text('#sheet .age-bands + p'), GUIDE_ONLY);
  assert.equal(p.doc.querySelector('#ageInput, [data-action=estimate], #sheet details'), null);
  assert.doesNotMatch(p.text('#sheet'), /Use age estimate|Estimate weight from age|Age in whole years/);
});

BANDS.forEach(([words, kg, group, ages]) => {
  test(`A42: one tap on "${words}" saves it, says so, closes and logs once; undo takes it back`, () => {
    const source = `Estimated from age ${ages} · CPG 7.2`;
    const p = newApp().weight().age(words);
    const s = p.saved();
    assert.deepEqual([s.weight, s.group, s.weightSource, s.age], [kg, group, source, '']);
    assert.deepEqual(s.events.map((e) => [e.type, e.title, e.details]), [['weight', 'Patient weight updated', `${kg} kg · ${source}`]]);
    assert.equal(p.open(), false);
    assert.equal(p.text('#toast'), 'Weight reference updated');
    assert.ok(p.doc.querySelector('#toast').classList.contains('show'));
    // The screen writes "CPG 7.2" out as "EAS guideline 7.2"; the saved case keeps "CPG 7.2".
    assert.equal(p.weight().text('#weightBasis'), `Estimated from age ${ages} · EAS guideline 7.2`);
    assert.equal(p.doc.querySelector('#weightInput').value, kg);
    p.tap('#sheet [data-close]').undo();
    const undone = p.saved();
    assert.deepEqual([undone.weight, undone.weightSource, undone.age, undone.events.length], ['', 'Entered', '', 0]);
  });
});

test('A42: an age button during a case changes the doses at once; a typed weight then replaces it', () => {
  const p = newApp().tap('#startCycle').weight().age('6–10 years 30 kg');
  assert.equal(p.text('#adrenalineCard .drug-dose'), '0.3 mg IV');
  p.weight().keys('70');
  const s = p.saved();
  assert.deepEqual([s.weight, s.group, s.weightSource, s.age], ['70', 'Adult', 'Entered', '']);
  assert.equal(p.text('#adrenalineCard .drug-dose'), '1 mg IV for an adult.');
  assert.deepEqual(s.events.filter((e) => e.type === 'weight').map((e) => e.details),
    ['30 kg · Estimated from age 6–10 years · CPG 7.2', '70 kg · Entered']);
});

test('A42: a typed weight or an age button clears an age saved earlier in Tube sizes', () => {
  for (const use of [(p) => p.keys('25'), (p) => p.age('1 year 10 kg')]) {
    const p = newApp().tubesAge('7');
    assert.equal(p.saved().age, '7');
    use(p.weight());
    assert.equal(p.saved().age, '');
  }
});

test('A42: a case saved by an older version opens, keeps its age while untouched, and a typed weight clears it', () => {
  const old = newApp().weight().age('6–10 years 30 kg').saved();
  Object.assign(old, { age: '7', weightSource: 'Estimated from age 7 years · CPG 7.2', undo: [] });
  const p = newApp(JSON.stringify(old));
  assert.equal(p.text('#headerWeight strong'), '30 kg');
  assert.equal(p.weight().text('#weightBasis'), 'Estimated from age 7 years · EAS guideline 7.2');
  p.tap('[data-action=save-weight]');
  assert.deepEqual([p.saved().weight, p.saved().age, p.saved().weightSource], ['30', '7', 'Estimated from age 7 years · CPG 7.2']);
  p.weight().keys('30');
  assert.deepEqual([p.saved().weight, p.saved().age, p.saved().weightSource], ['30', '', 'Entered']);
});

test('A42: a weight error shows directly under the box; a valid weight is then accepted and no message stays', () => {
  const p = newApp().weight().tap('[data-action=save-weight]');
  assert.equal(p.text('#sheetError'), WEIGHT_ERROR);
  assert.equal(p.doc.querySelector('#sheetError').hidden, false);
  assert.ok(p.doc.querySelector('#sheetError').previousElementSibling.matches('.weight-entry'));
  assert.equal(p.saved()?.events.length ?? 0, 0);
  assert.equal(p.open(), true);
  p.keys('20');
  assert.deepEqual([p.saved().weight, p.open()], ['20', false]);
  assert.equal(p.weight().doc.querySelector('#sheetError').hidden, true);
});

test('A42: an age message in Tube sizes goes once a later age is accepted', () => {
  const p = newApp().tap('.bottom-nav [data-tab=guidance]').tap('[data-reference=tubes]');
  p.app.type('#referenceAge', '121');
  p.tap('[data-save-age]');
  assert.equal(p.text('#sheetError'), 'Enter a whole number of years, or 0 for under 1 year.');
  p.app.type('#referenceAge', '3');
  p.tap('[data-save-age]');
  assert.equal(p.doc.querySelector('#sheetError').hidden, true);
});
