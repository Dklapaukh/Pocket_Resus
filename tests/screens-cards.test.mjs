// THE SCREENS, ROW BY ROW: each approved A-row checked on the drawn app in the fake browser (the a20 to a37 tests check the
// same rows on the card engine). Every step of every case here also compares the medicine cards and the shock energy with
// the independent statement of the approved behaviour in helpers/approved-model.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openApp } from './helpers/dom-app.mjs';
import { LISTS, ROOT } from './helpers/engines.mjs';
import { CARDS } from './helpers/card-sessions.mjs';
import { approvedCards, approvedEnergy, drawnCards } from './helpers/approved-model.mjs';
import { estimate } from '../src/engine/core.js';

const SEC = 1000, MIN = 60000;

/* The app with short names for what a person does. check() compares the cards with the approved behaviour. */
function person({ savedState = null, weight = '', start = true } = {}) {
  const app = openApp({ appDir: ROOT, savedState });
  app.window.scrollTo = () => {};
  const doc = app.window.document;
  const p = {
    app, doc,
    saved: () => JSON.parse(app.window.localStorage.getItem('resus-pocket-v1')),
    check() {
      if (!doc.body.classList.contains('live-mode')) return p;
      assert.deepEqual(drawnCards(doc), approvedCards(p.saved(), app.now));
      assert.equal(doc.querySelector('.header-energy')?.textContent ?? '', approvedEnergy(p.saved()));
      return p;
    },
    tap(selector) { app.click(selector); return p.check(); },
    wait(ms) { app.advance(ms); return p.check(); },
    close() { return p.tap('#sheet [data-close]'); },
    weight(kg) { p.tap('[data-action=weight]'); for (const key of kg) p.tap(`[data-key="${key}"]`); return p.tap('[data-action=save-weight]'); },
    rhythm(outcome, rhythm) { p.wait(2 * MIN).tap('#rhythmCheck').tap(`#sheet [data-outcome=${outcome}]`); return p.tap(`#sheet [data-record-rhythm="${rhythm}"]`); },
    shock(rhythm = 'VF') { p.rhythm('shock', rhythm); return rhythm === 'Torsades' ? p.wait(SEC).tap('[data-confirm-torsades]').wait(SEC) : p; }, // A56 pause
    noShock(rhythm) { p.rhythm('noshock', rhythm); return rhythm === 'PEA' ? p.close() : p; },
    rosc(rhythm = 'Sinus rhythm') { return p.tap('#unexpectedRosc').tap(`#sheet [data-record-rhythm="${rhythm}"]`).tap('.check-back'); },
    give(drug, dose) { p.tap(`[data-custom-drug=${drug}]`); app.type('#drugForm [name=dose]', dose); app.check('#drugForm [name=route][value=IV]'); app.submit('#drugForm'); return p.check(); },
    text: (selector) => doc.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim(),
    lines: (selector) => [...doc.querySelectorAll(selector)].map((el) => el.textContent.replace(/\s+/g, ' ').trim()),
    titles: () => drawnCards(doc).map(([title]) => title),
    card: (title) => drawnCards(doc).find(([name]) => name === title),
  };
  p.check();
  if (weight) p.weight(weight);
  if (start) p.tap('#startCycle');
  return p;
}
const popUp = (p) => p.lines('#sheet .sheet-content p:not(#sheetError):not([hidden]), #sheet .sheet-content h3');

test('A20: no-shock choices are PEA and Asystole; fluids card and pop-up after PEA only; torsades then PEA shows both', () => {
  const p = person({ weight: '20' });
  p.wait(2 * MIN).tap('#rhythmCheck').tap('#sheet [data-outcome=noshock]');
  assert.deepEqual(p.lines('#sheet [data-record-rhythm]'), ['PEA', 'Asystole']);
  p.tap('#sheet [data-record-rhythm=PEA]');
  assert.equal(p.text('#sheetTitle'), 'Fluids · NaCl 0.9%');
  assert.deepEqual(popUp(p), ['Correct immediately reversible causes.', '1-2 litres IV for an adult.', '20-40 ml/kg IV for a child.']);
  p.close();
  assert.equal(p.card('Fluids · NaCl 0.9%')[1], '400 mL IV');
  p.noShock('Asystole');
  assert.equal(p.doc.querySelector('#sheet').hasAttribute('open'), false, 'no pop-up after Asystole');
  assert.deepEqual(p.titles(), ['Adrenaline']);
  p.shock('Torsades').noShock('PEA');
  assert.deepEqual(p.titles(), ['Adrenaline', 'Magnesium', 'Fluids · NaCl 0.9%']);
  p.noShock('Asystole');
  assert.deepEqual(p.titles(), ['Adrenaline', 'Magnesium']);
});

test('A20: an older case with "Other" at a no-shock check: not PEA, and correcting its time keeps "Other"', () => {
  const first = person({ weight: '20' }).noShock('PEA');
  const old = first.saved();
  old.events.at(-1).rhythm = 'Other'; old.events.at(-1).details = 'Other'; old.rhythm = 'Other';
  const p = person({ savedState: JSON.stringify(old), start: false });
  assert.deepEqual(p.titles(), ['Adrenaline', 'Amiodarone'], 'no fluids; amiodarone is hidden only after PEA or asystole (A43)');
  assert.deepEqual(p.card('Amiodarone').slice(4), ['If in VF or VT after three shocks', true]);
  p.tap('.bottom-nav [data-tab=log]').tap(`[data-edit="${old.events.at(-1).id}"]`);
  assert.equal(p.doc.querySelector('#editForm [name=rhythm]').value, 'Other');
  p.app.submit('#editForm');
  assert.equal(p.saved().events.at(-1).rhythm, 'Other');
});

test('A21, A22: no pads prompt; energy as printed; a child\'s energy box is empty and only a typed energy is saved', () => {
  for (const [kg, energy] of [['3', '20-25 J'], ['10', '40-50 J'], ['15', '80-100 J'], ['25', '120-150 J'], ['40', '160-200 J'], ['41', 'Maximum joule setting for an adult.'], ['500', 'Maximum joule setting for an adult.']]) {
    const p = person({ weight: kg });
    assert.equal(p.text('.header-energy'), energy, kg);
    assert.doesNotMatch(p.doc.body.textContent, /paediatric pads/i);
  }
  const p = person({ weight: '15' });
  p.wait(2 * MIN).tap('#rhythmCheck').tap('#sheet [data-outcome=shock]');
  assert.equal(p.doc.querySelector('#shockEnergy').value, '');
  p.tap('#sheet [data-record-rhythm=VF]');
  assert.equal(p.saved().events.at(-1).details, 'VF · energy not recorded');
  p.wait(2 * MIN).tap('#rhythmCheck').tap('#sheet [data-outcome=shock]');
  p.app.type('#shockEnergy', '100');
  p.tap('#sheet [data-record-rhythm=VF]');
  assert.equal(p.saved().events.at(-1).details, 'VF · 100 J');
});

test('decision 26: no weight entered, no shock energy in the header', () => {
  assert.equal(person().doc.querySelector('.header-energy'), null);
});

test('A23, A10: amiodarone only in VF or VT from 3 shocks; second dose at 6; a child\'s second dose says "Seek clinical advice"', () => {
  const adult = person({ weight: '80' });
  for (let i = 0; i < 3; i++) adult.tap('[data-action=previous-shock]');
  assert.deepEqual(adult.card('Amiodarone').slice(4), ['Record 300 mg IV', false], '3 shocks with no rhythm recorded count as VF (A44)');
  adult.shock('VT');
  assert.equal(adult.card('Amiodarone')[1], '300 mg IV for an adult.');
  adult.tap('[data-drug=amiodarone]').tap('[data-drug=amiodarone]');
  assert.equal(adult.saved().events.filter((e) => e.type === 'amiodarone').length, 1, 'a second tap records nothing');
  // A46: the next dose shows at once, grey until 6 shocks.
  assert.deepEqual(adult.card('Amiodarone').slice(1, 2).concat(adult.card('Amiodarone').slice(3)), ['150 mg IV for an adult.', '1 dose recorded', 'If in VF or VT after six shocks', true]);
  adult.noShock('Asystole');
  assert.deepEqual(adult.titles(), ['Adrenaline']);
  adult.shock().shock();
  assert.equal(adult.card('Amiodarone')[1], '150 mg IV for an adult.');
  adult.tap('[data-drug=amiodarone]');
  assert.equal(adult.card('Amiodarone')[4], '2 doses recorded');

  const child = person({ weight: '15' }).shock().shock().shock();
  child.tap('[data-drug=amiodarone]');
  assert.equal(child.saved().events.at(-1).dose, 100);
  child.shock().shock().shock();
  assert.deepEqual(child.card('Amiodarone').slice(1, 2).concat(child.card('Amiodarone').slice(4)), ['Seek clinical advice', 'Seek clinical advice', true]);
  child.give('amiodarone', '50');
  assert.equal(child.card('Amiodarone')[4], '2 doses recorded');
});

test('A24: the EAS 3.14 causes as text in the Guidance tab; no ANZCOR text and no 4 Hs anywhere', () => {
  const p = person().tap('.bottom-nav [data-tab=guidance]');
  assert.deepEqual(p.lines('.causes-board p'), ['Hypoxia.', 'Hypothermia.', 'Hypovolaemia (including anaphylaxis).', 'Hyper/hypokalaemia (and other metabolic abnormalities).',
    'Tension pneumothorax.', 'Tamponade (cardiac).', 'Toxins (poisoning).', 'Thrombosis (pulmonary and coronary).']);
  assert.equal(p.text('.causes-board h3'), 'Reversible causes');
  assert.doesNotMatch(p.doc.body.textContent, /ANZCOR|4 Hs/);
});

test('A25: weight in whole kg only: no decimal key, a decimal is refused, nothing is saved', () => {
  const p = person({ start: false }).tap('[data-action=weight]');
  assert.equal(p.doc.querySelector('[data-key="."]'), null);
  for (const bad of ['15.5', '15,5', '0', '501', 'abc', '']) {
    p.app.type('#weightInput', bad);
    p.tap('[data-action=save-weight]');
    assert.equal(p.text('#sheetError'), 'Enter a whole number of kg above zero and no more than 500 kg.', bad);
  }
  assert.equal(p.saved().events.length, 0);
});

test('A25: a weight saved with a decimal by an older version is kept and still finds its band', () => {
  const old = person({ weight: '15' }).saved();
  old.weight = '15.5';
  assert.equal(person({ savedState: JSON.stringify(old), start: false }).card('Adrenaline')[1], '0.2 mg IV');
});

test('A16, A25, A41, A42: weight from age by whole year, 0 for under 1 year; 14 is 50 kg; part years give none', () => {
  const expected = { 0: 5, 1: 10, 2: 20, 5: 20, 6: 30, 10: 30, 11: 40, 13: 40, 14: 50 };
  for (const [age, kg] of Object.entries(expected)) assert.equal(estimate(age), kg, 'age ' + age);
  for (const age of ['5.5', '15', '']) assert.equal(estimate(age), null, 'age "' + age + '"');
  // Each age button saves its band's weight in one tap.
  for (const [from, kg] of [[0, 5], [1, 10], [2, 20], [6, 30], [11, 40], [14, 50]]) {
    const p = person({ start: false }).tap('[data-action=weight]').tap(`[data-age-band="${from}"]`);
    assert.equal(p.saved().weight, String(kg), 'age ' + from);
    assert.match(p.saved().weightSource, from === 0 ? /^Estimated from age under 1 year · / : /^Estimated from age [\d–]+ years? · /);
  }
});

test('A12, A26, A30: RSI doses by column; "weight rounded up to the next column" for an adult only; the EAS 9.3 lines', () => {
  const rsi = (kg) => { const p = person({ weight: kg }).tap('.bottom-nav [data-tab=guidance]').tap('[data-reference=rsi]'); return { doses: p.lines(kg === '3' ? '#sheet dd' : '#sheet dd b'), lines: popUp(p), bullets: p.lines('#sheet .green li'), volumes: p.lines('#sheet .rsi-row span') }; };
  assert.deepEqual(rsi('3').doses, Array(3).fill('Seek clinical advice'));
  assert.deepEqual(rsi('15').doses, ['40 mcg IV', '40 mg IV', '40 mg IV']);
  assert.ok(!rsi('15').lines.includes('weight rounded up to the next column'));
  assert.deepEqual(rsi('45').doses, ['100 mcg IV', '100 mg IV', '100 mg IV']);
  assert.ok(rsi('45').lines.includes('weight rounded up to the next column'));
  assert.deepEqual(rsi('130').doses, ['200 mcg IV', '200 mg IV', '200 mg IV']);
  assert.ok(rsi('45').bullets.includes('Hypertension (SBP > 150 mmHg in an adult).'));
  assert.deepEqual(rsi('80').volumes, ['16 ml diluted', '16 ml diluted', '15 ml undiluted']);
  assert.deepEqual(rsi('15').volumes, ['4 ml diluted', '4 ml diluted', '4 ml undiluted']);
  const words = person({ weight: '80' }).tap('.bottom-nav [data-tab=guidance]').tap('[data-reference=rsi]').doc.querySelector('#sheet').textContent;
  assert.doesNotMatch(words, /suxa/i);
  assert.match(words, /contains 10 mcg\/ml.*contains 10 mg\/ml/s);
  const none = person().tap('.bottom-nav [data-tab=guidance]').tap('[data-reference=rsi]');
  assert.equal(none.lines('#sheet dd').length, 0);
  assert.ok(none.doc.querySelector('#sheet [data-action=weight]'));
});

test('A27, A34, A35, A9: magnesium card, pop-up, repeat and limit', () => {
  const p = person({ weight: '20' }).shock('Torsades').tap('[data-drug-info=magnesium]');
  assert.equal(p.text('#sheetTitle'), 'Magnesium');
  assert.deepEqual(popUp(p), ['4 mmol IV', '4 ml (1 mmol/ml)', 'Child · 20 kg CPG band (rounded up)', 'Administration', '13. Magnesium IV 1 mmol/ml', 'Reference values do not record administration.']); // A49
  assert.deepEqual(p.lines('#sheet .give li'), ['Withhold amiodarone.', 'Repeat once if torsades de pointes recurs or persists.']);
  p.close().tap('[data-support=magnesium]').wait(6 * SEC).tap('[data-support=magnesium]');
  assert.deepEqual(popUp(p), ['One dose is already recorded.', 'Repeat once if torsades de pointes recurs or persists.']);
  p.tap('[data-confirm-magnesium]').wait(6 * SEC);
  assert.equal(p.card('Magnesium')[5], '2 doses recorded');
  p.tap('[data-support=magnesium]');
  assert.equal(p.saved().events.filter((e) => e.type === 'magnesium').length, 2);
  const infant = person({ weight: '7' }).shock('Torsades');
  assert.equal(infant.card('Magnesium')[1], 'Seek clinical advice');
  infant.tap('[data-support=magnesium]');
  assert.equal(infant.saved().events.filter((e) => e.type === 'magnesium').length, 0);
});

test('a dose typed in mL by "Other…" is counted as a dose on the amiodarone and magnesium cards; only fluids add up mL', () => {
  const amiodarone = person({ weight: '80' }).shock().shock().shock();
  amiodarone.tap('[data-custom-drug=amiodarone]');
  amiodarone.app.select('#drugForm [name=unit]', 'mL');
  amiodarone.app.type('#drugForm [name=dose]', '6');
  amiodarone.app.check('#drugForm [name=route][value=IV]');
  amiodarone.app.submit('#drugForm');
  assert.equal(amiodarone.check().card('Amiodarone')[3], '1 dose recorded');
  const fluids = person().noShock('PEA').give('fluids', '250').wait(6 * SEC).give('fluids', '500');
  assert.equal(fluids.card('Fluids · NaCl 0.9%')[4], '750 mL recorded · review total');
});

test('A28, A37: adrenaline and amiodarone pop-ups: dose, today\'s dose label (D11), how to give it, contraindications', () => {
  const p = person({ weight: '80' }).tap('[data-drug-info=adrenaline]');
  assert.deepEqual(popUp(p).slice(0, 3), ['1 mg IV for an adult.', '1 ml (undiluted)', 'Adult dose reference · CPG weight band above 40 kg']);
  assert.match(p.lines('#sheet .give li')[0], /^Adults and children whose weight has been rounded to 50 kg or more/);
  p.close().shock().shock().shock().tap('[data-drug-info=amiodarone]');
  assert.deepEqual(p.lines('#sheet h3'), ['Contraindications', 'Administration']);
  assert.equal(p.text('#sheet .ref-volume'), '6 ml (undiluted)');
  assert.equal(p.lines('#sheet .stop li').filter((l) => /allergy|antidepressant|torsades/.test(l)).length, 4);
});

test('A31: checklists: PDF titles, RSI headings once each, and a saved tick still marks the same item as before', () => {
  for (const list of LISTS) { // the original app's lists, frozen: a tick is saved as "<list>:<number>"
    const p = person({ start: false }).tap('.bottom-nav [data-tab=guidance]').tap(`[data-open-check="${list.id}"]`);
    const labels = p.lines('.check-item span');
    assert.equal(labels.length, list.items.length, list.id);
    const plain = (text) => text.replace(/^.* — /, '').replace('–', '-');
    assert.deepEqual(labels.map(plain), list.items.map(plain), list.id);
  }
  const p = person({ start: false }).tap('.bottom-nav [data-tab=guidance]').tap('[data-open-check=rsi]');
  assert.deepEqual(p.lines('.check-heading'), ['Roles assigned:', 'Patient prepared:', 'Monitoring attached and visible:', 'Equipment checked and ready:', 'Medicines drawn up, labelled and doses confirmed:', 'Team briefing:']);
  p.app.check('[data-check="rsi:4"]');
  assert.equal(p.saved().events.at(-1).details, 'Checked: Check oxygen supply and pre-oxygenate.');
});

test('A15, A18, A31: tube sizes from the weight, or from the age; adults not shown', () => {
  const tubes = (weight, age) => {
    const p = person({ weight, start: false }).tap('.bottom-nav [data-tab=guidance]').tap('[data-reference=tubes]');
    if (age !== undefined) { p.app.type('#referenceAge', age); p.tap('[data-save-age]'); }
    const row = p.lines('#sheet .tube-table:not(.igel-table) .this-patient > *');
    return row.length ? row : popUp(p);
  };
  assert.deepEqual(tubes('15'), ['20 kg 2-5 years', '4 or 5', '15']);
  assert.equal(tubes('', '0')[1], '3');
  assert.equal(tubes('30')[1], '5 or 6');
  assert.equal(tubes('60')[0], 'Tube sizes are not shown for adults (over 40 kg or 14 years).');
  assert.equal(tubes('', '14')[0], 'Tube sizes are not shown for adults (over 40 kg or 14 years).');
  assert.equal(tubes('')[0], 'Enter weight or age to mark this patient in green.');
});

test('A38, A32: References opens "Guidance & sources" with the opening text, twelve guideline links (PDFs when offline) and the caption', () => {
  const p = person({ start: false }).tap('.bottom-nav [data-tab=guidance]').tap('[data-action=guidance]');
  assert.equal(p.text('#sheetTitle'), 'Guidance & sources');
  assert.match(popUp(p)[0], /^Standard non-traumatic cardiac arrest\./);
  assert.equal(popUp(p).at(-1), 'Packaged NZCPG exports: 24 September 2026. Local protocol takes precedence. This extracted app requires clinical validation before patient-care use.');
  const links = () => [...p.doc.querySelectorAll('#sheet a')].map((a) => a.getAttribute('href'));
  assert.equal(links().length, 12);
  assert.ok(links().every((href) => href.startsWith('https://cpg.stjohn.org.nz/')));
  Object.defineProperty(p.app.window.navigator, 'onLine', { value: false, configurable: true });
  p.close().tap('.bottom-nav [data-tab=guidance]').tap('[data-action=guidance]');
  assert.equal(links().filter((href) => href.endsWith('.pdf')).length, 8, 'EAS 14.13, 14.23, 14.27, and 14.40 are not packaged');
});

test('A36: no weight entered: the fluids card shows the adult line', () => {
  assert.equal(person().noShock('PEA').card('Fluids · NaCl 0.9%')[1], '1-2 litres IV for an adult.');
});

test('A37: no trimmed guideline line and no source line is drawn on any screen or pop-up', () => {
  const lines = CARDS.cards.flatMap((c) => [c.lines, c.dose ? [c.dose.adult, c.dose.child] : [], c.details, c.repeat?.confirm].flat(2)).filter(Boolean);
  const drawn = new Set(lines.filter((l) => !l.trace_only).map((l) => l.text));
  const trimmed = [...new Set([...lines, ...CARDS.checklists.flatMap((l) => l.items)].filter((l) => l.trace_only && !drawn.has(l.text)).map((l) => l.text))];
  assert.ok(trimmed.length >= 14);
  const seen = [];
  const look = (p) => { seen.push(...p.lines('body p, body h3, body span, body small, body b, body div:not(:has(*)), body a')); return p; };
  for (const weight of ['', '7', '20', '80']) {
    const p = person({ weight });
    look(p.tap('[data-drug-info=adrenaline]')).close();
    p.shock().shock(); look(p.shock().tap('[data-drug-info=amiodarone]')).close();
    p.noShock('PEA'); look(p.tap('[data-drug-info=fluids]')).close();
    look(p.shock('Torsades').tap('[data-drug-info=magnesium]')).close();
    look(p.tap('[data-action=settings]')).close();
    look(p.tap('.bottom-nav [data-tab=guidance]')); look(p.tap('[data-action=guidance]')).close();
    for (const id of ['rsi', 'tubes']) look(p.tap(`[data-reference=${id}]`)).close();
    look(p.tap('[data-open-check=preparation]'));
  }
  for (const text of trimmed) assert.ok(!seen.includes(text), 'drawn: ' + text);
  const pageRef = seen.find((screen) => /EAS(?: guideline)? \d+\.\d+ p\d/.test(screen));
  assert.equal(pageRef, undefined, 'no "EAS n p1" source line');
});

test('A39: undo goes back 10 steps, and no more than 10 copies are saved', () => {
  const p = person();
  for (let i = 0; i < 15; i++) p.tap('[data-action=previous-shock]');
  assert.equal(p.saved().undo.length, 10);
  for (let i = 0; i < 12; i++) { p.tap('[data-action=settings]'); if (!p.doc.querySelector('#undo').disabled) p.tap('#undo'); else p.close(); }
  assert.equal(p.saved().events.filter((e) => e.type === 'shock').length, 5);
});

test('A39: a case saved by an older version with 30 undo copies loads whole and is trimmed at the next change', () => {
  const old = person().saved();
  const copy = { ...old }; delete copy.undo;
  old.undo = Array.from({ length: 30 }, () => structuredClone(copy));
  const p = person({ savedState: JSON.stringify(old), start: false });
  assert.equal(p.saved().undo.length, 30);
  p.tap('[data-action=previous-shock]');
  assert.equal(p.saved().undo.length, 10);
});

test('decision 29: adrenaline can be recorded before Start CPR; after ROSC and the end the cards stay, greyed out; re-arrest frees them', () => {
  const p = person({ weight: '80', start: false }).tap('[data-drug=adrenaline]');
  assert.equal(p.saved().events.filter((e) => e.type === 'adrenaline').length, 1);
  p.tap('#startCycle').noShock('PEA').rosc();
  assert.deepEqual(p.titles(), ['Adrenaline', 'Fluids · NaCl 0.9%']);
  p.tap('[data-support=fluids]');
  assert.equal(p.doc.querySelector('#drugForm'), null, 'nothing can be recorded from a greyed-out card');
  p.wait(5 * MIN).tap('[data-action=rearrest]');
  assert.equal(p.card('Adrenaline').at(-1), false);
  p.tap('[data-action=settings]').tap('[data-action=end]').tap('[data-action=confirm-end]');
  assert.equal(p.card('Adrenaline')[4], 'Session ended');
});

test('one check for drawing and recording: a tap on a greyed-out or locked button never records (every card, every state)', () => {
  const doses = (p) => p.saved().events.filter((e) => ['adrenaline', 'amiodarone', 'magnesium', 'fluids'].includes(e.type)).length;
  const special = (p) => { p.tap('[data-action=settings]'); p.app.check('#specialInput'); return p.close(); };
  for (const weight of ['', '7', '20', '80']) {
    for (const change of [(p) => p, special, (p) => p.rosc()]) {
      const p = change(person({ weight }).shock().shock().shock('Torsades').noShock('PEA'));
      for (const button of p.doc.querySelectorAll('.drug-grid .record')) {
        if (!button.disabled) continue;
        const before = doses(p);
        button.disabled = false; // as if the greying had failed: the recording check must still refuse
        p.app.window.document.querySelector(`#${button.closest('.drug').id} .record`).dispatchEvent(new p.app.window.MouseEvent('click', { bubbles: true }));
        assert.equal(doses(p), before);
      }
    }
  }
});

test('cases saved by versions up to October 2026: pause and resume events stay locked, a treated cause stays in the log', () => {
  const old = person().saved();
  const event = (id, type, extra = {}) => ({ id, type, title: type, details: '', at: old.appStart + 1000, createdAt: old.appStart, ...extra });
  old.events.push(event('p1', 'pause'), event('r1', 'resume'), event('c1', 'cause', { status: 'treated', title: 'Hypoxia treated' }));
  const p = person({ savedState: JSON.stringify(old), start: false }).tap('.bottom-nav [data-tab=log]');
  p.app.select('#logScope', 'interventions');
  assert.ok(p.lines('.log-entry b').includes('Hypoxia treated'));
  p.app.select('#logScope', 'all');
  p.tap('[data-edit=p1]');
  assert.equal(p.doc.querySelector('[data-void]'), null, 'a pause cannot be voided');
});

test('a damaged save: a weight above 500 kg shows no dose, and characters in it are shown as text, never run as page code', () => {
  const old = person({ weight: '80' }).saved();
  const heavy = person({ savedState: JSON.stringify({ ...old, weight: '600' }), start: false });
  assert.deepEqual([heavy.card('Adrenaline')[1], heavy.card('Adrenaline')[4]], ['Enter weight', 'Weight needed']);
  const p = person({ savedState: JSON.stringify({ ...old, weight: '<img id=bad>' }), start: false });
  assert.equal(p.doc.querySelector('#bad'), null);
  assert.equal(p.text('.weight-button strong'), '<img id=bad> kg');
});

test('card text is escaped: every sentence holding < > & or quotes is drawn as the same text', () => {
  const p = person({ weight: '80' }).tap('.bottom-nav [data-tab=guidance]').tap('[data-reference=rsi]');
  const line = [...p.doc.querySelectorAll('#sheet li')].find((el) => el.textContent.includes('SBP'));
  assert.match(line.innerHTML, /SBP &gt; 150/);
  const code = readFileSync(new URL('../src/app/cards.js', import.meta.url), 'utf8');
  assert.match(code, /data-as-written>\$\{esc\(line\.text\)\}<\/p>/, 'linesMarkup escapes the line itself (a browser would also tolerate a bare >)');
});
