// CARD CHECKER (cards plan step C1, CARDS-DESIGN.md section 2): the checker accepts a good card file and refuses
// deliberately bad ones, each with its own plain-English message. The good file is tests/fixtures/cards/good.yaml
// (the CARDS-DESIGN.md section 3 examples); every bad file is that file with one planted fault.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readCardFile, checkCardFile, readSource, sameWords } from '../src/cards/check.js';

const ROOT = new URL('..', import.meta.url);
const GOOD_TEXT = readFileSync(new URL('tests/fixtures/cards/good.yaml', ROOT), 'utf8');
const GUIDELINE_TEXT = JSON.parse(readFileSync(new URL('src/cards/guideline-text.json', ROOT), 'utf8'));

const good = () => readCardFile(GOOD_TEXT);
const card = (file, id) => file.cards.find((c) => c.id === id);
const check = (file) => checkCardFile(file, GUIDELINE_TEXT);

test('the good card file passes with no problems', () => {
  assert.deepEqual(check(good()), []);
});

// Each bad file: [what is planted, change to make, a pattern the problem list must contain].
const BAD = [
  // Fields and their kinds
  ['a card with no title', (f) => { delete card(f, 'adrenaline').title; }, /\(adrenaline\): is missing the field "title"/],
  ['a card with no lines', (f) => { delete card(f, 'fluids').lines; }, /\(fluids\): is missing the field "lines"/],
  ['an unknown card field', (f) => { card(f, 'adrenaline').formula = 'shocks > 3'; }, /\(adrenaline\)\.formula: is not a card field/],
  ['two cards with the same id', (f) => { card(f, 'fluids').id = 'adrenaline'; }, /another card already has this id/],
  ['an id with capitals', (f) => { card(f, 'fluids').id = 'Fluids'; }, /\.id: must be small letters/],
  ['an unknown place', (f) => { card(f, 'fluids').place = 'middle'; }, /\.place: must be one of top, lower, header, guidance/],
  ['an empty lines list', (f) => { card(f, 'fluids').lines = []; }, /\(fluids\)\.lines: must be a list of at least one line/],
  ['a group of one card', (f) => { card(f, 'amiodarone-2').group = 'amio-two'; }, /group "amio-two" has only one card/],
  ['a group across two places', (f) => { card(f, 'amiodarone-1').place = 'top'; }, /cards of group "amiodarone" must all have the same place/],
  // Step C3: group order (the engine shows only the first matching card of a group)
  ['amiodarone-1 placed before amiodarone-2 (the second-dose card could never show)', (f) => {
    const first = f.cards.findIndex((c) => c.id === 'amiodarone-1');
    const [moved] = f.cards.splice(first, 1);
    f.cards.splice(f.cards.findIndex((c) => c.id === 'amiodarone-2'), 0, moved);
  }, /\(amiodarone-2\): can never show: the earlier card "amiodarone-1" of group "amiodarone" matches whenever this one does/],
  // Conditions
  ['an unknown condition word', (f) => { card(f, 'fluids').show_when.push('patient_moving'); }, /"patient_moving" is not a condition/],
  ['an unknown condition with a value', (f) => { card(f, 'fluids').show_when.push({ minutes_at_least: 10 }); }, /"minutes_at_least" is not a condition that takes a value/],
  ['an "or" between conditions', (f) => { card(f, 'fluids').show_when.push({ latest_rhythm: ['PEA'], or: true }); }, /no "or", no formulas/],
  ['a formula as a condition', (f) => { card(f, 'fluids').show_when.push('shocks >= 3 and latest_rhythm == PEA'); }, /is not a condition/],
  ['no arrest_running or on_request', (f) => { card(f, 'fluids').show_when.shift(); }, /needs exactly one of arrest_running .* or on_request/],
  ['both arrest_running and on_request', (f) => { card(f, 'fluids').show_when.push('on_request'); }, /needs exactly one of arrest_running/],
  ['on_request with another condition', (f) => { card(f, 'reversible-causes').show_when.push({ latest_rhythm: ['PEA'] }); }, /an on_request card is opened by hand/],
  ['a rhythm that is not a choice', (f) => { card(f, 'fluids').show_when[1] = { latest_rhythm: ['Other'] }; }, /latest_rhythm needs a list of rhythms from settings.rhythms/],
  ['a ROSC rhythm in a condition', (f) => { card(f, 'magnesium').show_when[1] = { ever_recorded: 'Sinus rhythm' }; }, /ever_recorded needs one rhythm/],
  ['shocks_at_least of zero', (f) => { card(f, 'amiodarone-1').show_when[3] = { shocks_at_least: 0 }; }, /shocks_at_least must be a whole number from 1 to 100 \(found 0\)/],
  ['shocks_at_least as text', (f) => { card(f, 'amiodarone-1').show_when[3] = { shocks_at_least: 'three' }; }, /shocks_at_least must be a whole number/],
  ['the same condition twice', (f) => { card(f, 'amiodarone-1').show_when.push({ shocks_at_least: 6 }); }, /shocks_at_least is used twice/],
  ['ever and never the same rhythm', (f) => { card(f, 'magnesium').show_when.push({ never_recorded: 'Torsades' }); }, /cannot be both ever_recorded and never_recorded/],
  ['latest rhythm that was never recorded', (f) => { card(f, 'amiodarone-1').show_when[1] = { latest_rhythm: ['Torsades'] }; }, /latest rhythm cannot be "Torsades" if it was never recorded/],
  ['doses_at_least at the dose limit', (f) => { card(f, 'amiodarone-2').show_when[4] = { doses_at_least: 2 }; }, /could never be used/],
  ['doses_at_least on a card that records nothing', (f) => { card(f, 'reversible-causes').show_when = ['arrest_running', { doses_at_least: 1 }]; }, /doses_at_least counts this card's drug, so the card needs "record"/],
  // Sources and word-for-word text
  ['a guideline line with no source', (f) => { delete card(f, 'adrenaline').lines[0].source; }, /a line is \{text, source\} or \{app_text\}/],
  ['a source with no page', (f) => { card(f, 'adrenaline').lines[0].source = 'EAS 3.14'; }, /has a part that is not "EAS <number> p<page>"/],
  ['a page past the end of the PDF', (f) => { card(f, 'adrenaline').lines[0].source = 'EAS 3.14 p40'; }, /has 19 pages; there is no page 40/],
  ['a guideline that is not listed', (f) => { card(f, 'adrenaline').lines[0].source = 'EAS 3.99 p1'; }, /EAS 3.99 is not in the guidelines part/],
  ['a one-word change to a sentence', (f) => { card(f, 'adrenaline').lines[0].text = 'Administer adrenaline IV every three minutes:'; }, /not found word for word on EAS 3.14 p1/],
  ['a changed dose number', (f) => { card(f, 'adrenaline').dose.adult.text = '2 mg IV for an adult.'; }, /\.dose\.adult: not found word for word/],
  ['the right sentence on the wrong page', (f) => { card(f, 'magnesium').lines[1].source = 'EAS 3.14 p1'; }, /\(magnesium\)\.lines\[1\]: not found word for word on EAS 3.14 p1/],
  // Fragments: a sentence must start and end where a guideline sentence or line does (reviewer's planted faults)
  ['a dose cut from inside a larger dose', (f) => { card(f, 'amiodarone-2').dose.adult.text = '50 mg IV for an adult.'; }, /\.dose\.adult: not found word for word/],
  ['a sentence starting inside a word', (f) => { card(f, 'adrenaline').lines[0].text = 'renaline IV every four minutes:'; }, /not found word for word/],
  ['a sentence with its "Do not" cut off', (f) => { card(f, 'fluids').details.push({ text: 'administer amiodarone because it can be associated with severe worsening of shock', source: 'EAS 3.14 p1-19' }); }, /not found word for word/],
  ['the first words of a sentence only', (f) => { card(f, 'fluids').details.push({ text: 'Resuscitation should start', source: 'EAS 3.14 p1-19' }); }, /not found word for word/],
  ['a number cut short', (f) => { card(f, 'fluids').details.push({ text: 'Administer 1 mg/kg of ketamine IV, up to a maximum of 15', source: 'EAS 3.14 p2' }); }, /not found word for word/],
  ['the export header as guideline text', (f) => { card(f, 'fluids').details.push({ text: 'Uncontrolled document exported 24.09.2026', source: 'EAS 3.14 p1' }); }, /not found word for word/],
  ['the page footer as guideline text', (f) => { card(f, 'fluids').details.push({ text: 'Page 1 of 19', source: 'EAS 3.14 p1' }); }, /not found word for word/],
  ['single-mark italics in the text', (f) => { card(f, 'fluids').details[0] = { app_text: 'Give *fluids* now' }; }, /has \* or _/],
  ['a sentence citing an online-only guideline', (f) => { card(f, 'magnesium').details.push({ text: 'Dilute to 10 ml.', source: 'EAS 14.27 p1' }); }, /EAS 14.27 has no packaged PDF/],
  ['a guideline sentence cited only to an owner ruling', (f) => { card(f, 'fluids').lines[1].source = 'Owner ruling D1'; }, /must name the guideline and page/],
  ['a {gap} left in the text', (f) => { card(f, 'fluids').details[0] = { app_text: 'Give {fluid} mL' }; }, /has \{ or \}/],
  ['bold marks in the text', (f) => { card(f, 'fluids').details[0] = { app_text: '**Give fluids**' }; }, /bold or italic marks/],
  ['an adult dose in app words with no ruling', (f) => { card(f, 'adrenaline').dose.adult = { app_text: '1 mg' }; }, /a dose in the app's own words needs a source that cites an owner ruling/],
  ['a child dose in app words citing only the guideline', (f) => { card(f, 'amiodarone-2').dose.child = { app_text: 'Seek clinical advice', source: 'EAS 3.14 p1' }; }, /cites an owner ruling/],
  // Doses, tables and recording
  ['a table that does not exist', (f) => { card(f, 'adrenaline').dose.child.table = 'eas73'; }, /there is no table "eas73"/],
  ['a column that does not exist', (f) => { card(f, 'adrenaline').dose.child.column = 'adrenalineMcg'; }, /table "eas72" has no column "adrenalineMcg"/],
  ['a table cell with no source', (f) => { delete card(f, 'adrenaline').dose.child.source; }, /a table cell is exactly \{ table, column, source \}/],
  ['a table cell in the card lines', (f) => { card(f, 'adrenaline').lines.push({ table: 'eas72', column: 'adrenalineMg', source: 'EAS 7.2 p5' }); }, /found the fields column,source,table/],
  ['a dose with no child part', (f) => { delete card(f, 'adrenaline').dose.child; }, /\.dose: must be \{ adult: \.\.\., child: \.\.\. \}/],
  ['recording the dose shown with no dose', (f) => { delete card(f, 'magnesium').dose; }, /records the dose shown, but the card has no dose/],
  ['an unknown amount kind', (f) => { card(f, 'fluids').record.amount = 'calculated'; }, /must be dose .* or typed/],
  ['a timer with no record', (f) => { card(f, 'reversible-causes').timer = { every_min: 4, from: 'last_dose' }; }, /a timer counts from a recorded dose/],
  ['a timer of zero minutes', (f) => { card(f, 'adrenaline').timer.every_min = 0; }, /timer\.every_min: must be a whole number of minutes from 1 to 60/],
  ['a timer from an unknown event', (f) => { card(f, 'adrenaline').timer.from = 'last_shock'; }, /timer\.from: must be last_dose/],
  ['a dose limit of zero', (f) => { card(f, 'magnesium').repeat.max = 0; }, /repeat\.max: must be a whole number of doses from 1 to 20/],
  ['confirm lines with no repeat', (f) => { card(f, 'amiodarone-1').repeat.confirm = [{ app_text: 'Again?' }]; }, /max is 1 so there is no repeat/],
  ['a lock of an hour', (f) => { card(f, 'adrenaline').lock_s = 3600; }, /lock_s: must be a whole number of seconds from 0 to 600/],
  ['a pop-up on show with no details', (f) => { card(f, 'fluids').details = []; }, /opens the details pop-up, so the card needs at least one details line/],
  // Other parts
  ['a guideline PDF that is not packaged', (f) => { f.guidelines['3.14'].pdf = 'cpg-missing.pdf'; }, /guidelines\.3\.14\.pdf: must be a packaged PDF/],
  ['a guideline web link that is not https', (f) => { f.guidelines['3.14'].web = 'http://cpg.stjohn.org.nz'; }, /\.web: must start with https:\/\//],
  ['a rhythm in both lists', (f) => { f.settings.rhythms.noshock.push('VF'); }, /"VF" is in both the shock and no-shock lists/],
  ['table rows out of order', (f) => { f.tables.eas72.rows.reverse(); }, /"maxKg" column must be numbers in increasing order/],
  ['a table row with a missing column', (f) => { delete f.tables.eas72.rows[1].fluidsTableMl; }, /rows\[1\]: must have the same columns/],
  ['a checklist item with a changed word', (f) => { f.checklists[0].items[0].text = 'Team leader chosen.'; }, /checklists\[0\]\.items\[0\]: not found word for word/],
  // Step C2 extensions: adult table cells (A12 RSI), child-only details lines (A34), checklist lines not ticked (A31)
  ['an adult table cell naming a missing column', (f) => { card(f, 'adrenaline').dose.adult = { table: 'eas72', column: 'adultMg', source: 'EAS 7.2 p5' }; }, /dose\.adult\.column: table "eas72" has no column "adultMg"/],
  ['an empty adult dose list', (f) => { card(f, 'adrenaline').dose.adult = []; }, /dose\.adult: needs at least one line or table cell/],
  ['a details line only for an unknown patient', (f) => { card(f, 'fluids').details[0].only = 'baby'; }, /details\[0\]\.only: must be adult or child \(found "baby"\)/],
  ['"only" on a card line', (f) => { card(f, 'fluids').lines[0].only = 'child'; }, /lines\[0\]\.only: "only" \(adult or child\) is allowed in details lines only/],
  ['"only" on a dose line', (f) => { card(f, 'adrenaline').dose.adult.only = 'adult'; }, /dose\.adult\.only: "only" .* is allowed in details lines only/],
  ['tick: true on a checklist item', (f) => { f.checklists[0].items[0].tick = true; }, /items\[0\]\.tick: must be false/],
  ['tick on a card line', (f) => { card(f, 'fluids').lines[0].tick = false; }, /lines\[0\]\.tick: "tick: false" is allowed in checklist items only/],
  // Step C4 (owner decisions 22 and 23): trace-only lines, "always", header cards with no lines, new places
  ['trace_only set to false', (f) => { card(f, 'fluids').lines[0].trace_only = false; }, /lines\[0\]\.trace_only: must be true/],
  ['trace_only on app text', (f) => { card(f, 'magnesium').repeat.confirm[0].trace_only = true; }, /repeat\.confirm\[0\]\.trace_only: only a guideline sentence \{text, source\} can be trace_only/],
  ['trace_only on a table cell', (f) => { card(f, 'adrenaline').dose.child.trace_only = true; }, /dose\.child\.trace_only: only a guideline sentence/],
  ['a trace-only sentence with a changed word (still compared with the PDF)', (f) => { Object.assign(card(f, 'fluids').lines[0], { text: 'If the patient is in VF', trace_only: true }); }, /\(fluids\)\.lines\[0\]: not found word for word/],
  ['every adult dose line trace-only', (f) => { card(f, 'fluids').dose.adult.trace_only = true; }, /\(fluids\)\.dose\.adult: every dose line is trace_only/],
  ['every child dose line trace-only', (f) => { card(f, 'amiodarone-2').dose.child = { text: 'See the paediatric drug dose tables for a child.', source: 'EAS 3.14 p1', trace_only: true }; }, /\(amiodarone-2\)\.dose\.child: every dose line is trace_only/],
  ['a card with every line trace-only and no dose', (f) => { card(f, 'reversible-causes').lines[0].trace_only = true; }, /\(reversible-causes\)\.lines: every line is trace_only and the card has no dose/],
  ['a pop-up on show whose details are all trace-only', (f) => { card(f, 'fluids').details[0].trace_only = true; }, /needs at least one details line that is drawn/],
  ['repeat confirm lines all trace-only', (f) => { card(f, 'magnesium').repeat.confirm = [{ text: 'Repeat once if torsades de pointes recurs or persists.', source: 'EAS 3.14 p2', trace_only: true }]; }, /repeat\.confirm: every line is trace_only/],
  ['a checklist with every item trace-only', (f) => { for (const item of f.checklists[0].items) item.trace_only = true; }, /checklists\[0\]\.items: every line is trace_only/],
  ['no lines on a card that is not a header card', (f) => { card(f, 'reversible-causes').lines = []; }, /\(reversible-causes\)\.lines: must be a list of at least one line/],
  ['always with another condition', (f) => { card(f, 'adrenaline').show_when = ['always', { shocks_at_least: 3 }]; }, /an always card shows at all times, so it takes no other condition/],
  ['always and arrest_running together', (f) => { card(f, 'adrenaline').show_when = ['always', 'arrest_running']; }, /needs exactly one of arrest_running .*, always .* or on_request/],
  // DECISIONS.md section 8, before C4: a card that records the dose shown needs a number and unit at the start of the adult line
  ['an adult dose line with no number, on a card that records the dose shown', (f) => { card(f, 'adrenaline').dose.adult = { text: 'See the paediatric drug dose tables for a child.', source: 'EAS 3.14 p1' }; }, /\(adrenaline\)\.dose\.adult: the card records the dose shown .* must start with the number and unit it records \("<number> mg"\)/],
  ['an adult dose line in another unit than the one recorded', (f) => { card(f, 'magnesium').record.unit = 'g'; }, /\(magnesium\)\.dose\.adult: the card records the dose shown/],
  ['an adult dose in app words with no number', (f) => { card(f, 'amiodarone-1').dose.adult = { app_text: 'Three hundred milligrams', source: 'Owner ruling X · EAS 3.14 p1' }; }, /\(amiodarone-1\)\.dose\.adult: the card records the dose shown/],
  ['a first drawn adult line with no number after a trace-only line', (f) => { card(f, 'adrenaline').dose.adult = [{ text: '1 mg IV for an adult.', source: 'EAS 3.14 p1', trace_only: true }, { text: 'See the paediatric drug dose tables for a child.', source: 'EAS 3.14 p1' }]; }, /\(adrenaline\)\.dose\.adult: the card records the dose shown/],
];

// A43: "wait" greys a card's record button until more conditions are met; latest_rhythm_not.
const waits = (file, change) => {
  const amiodarone = card(file, 'amiodarone-1');
  amiodarone.show_when = ['arrest_running', { latest_rhythm_not: ['PEA', 'Asystole'] }, { never_recorded: 'Torsades' }];
  amiodarone.wait = { until: [{ latest_rhythm: ['VF', 'VT'] }, { shocks_at_least: 3 }], app_text: 'If in VF or VT after three shocks', source: 'EAS 3.14 p1' };
  change(amiodarone);
};
BAD.push(...[
  ['latest_rhythm_not with a rhythm that is not a choice', (a) => { a.show_when[1] = { latest_rhythm_not: ['Other'] }; }, /latest_rhythm_not needs a list of rhythms/],
  ['latest_rhythm_not with an empty list', (a) => { a.show_when[1] = { latest_rhythm_not: [] }; }, /latest_rhythm_not needs a list of rhythms/],
  ['latest_rhythm_not with a rhythm twice', (a) => { a.show_when[1] = { latest_rhythm_not: ['PEA', 'PEA'] }; }, /latest_rhythm_not lists a rhythm twice/],
  ['a wait on a card that records nothing', (a) => { delete a.record; delete a.repeat; delete a.lock_s; }, /\.wait: greys the record button, so the card needs "record"/],
  ['a wait with no condition', (a) => { a.wait.until = []; }, /wait\.until: must be a list of at least one condition/],
  ['a wait with no words', (a) => { a.wait.app_text = ' '; }, /wait\.app_text: must be text that is not empty/],
  ['a wait with a {gap} in its words', (a) => { a.wait.app_text = 'After {n} shocks'; }, /wait\.app_text: has \{ or \}/],
  ['a wait with no source', (a) => { delete a.wait.source; }, /\.wait: must be \{ until/],
  ['a wait citing only an owner ruling', (a) => { a.wait.source = 'Owner ruling A43'; }, /wait\.source: must name the guideline and page/],
  ['a wait for a timing word', (a) => { a.wait.until.push('arrest_running'); }, /arrest_running says when a card shows/],
  ['a wait for an unknown condition', (a) => { a.wait.until.push({ minutes_at_least: 3 }); }, /wait\.until\[2\]: "minutes_at_least" is not a condition/],
  ['a wait for a rhythm that is not a choice', (a) => { a.wait.until[0] = { latest_rhythm: ['Other'] }; }, /wait\.until\[0\]: latest_rhythm needs a list/],
  ['a wait with the same condition twice', (a) => { a.wait.until.push({ shocks_at_least: 6 }); }, /shocks_at_least is used twice/],
  ['a wait for a rhythm that hides the card', (a) => { a.wait.until[0] = { latest_rhythm: ['PEA'] }; }, /both latest_rhythm and latest_rhythm_not/],
  ['a wait for a rhythm that was never recorded', (a) => { a.wait.until[0] = { latest_rhythm: ['Torsades'] }; }, /cannot be "Torsades" if it was never recorded/],
  ['a wait for more doses than the card allows', (a) => { a.wait.until.push({ doses_at_least: 1 }); }, /could never be used/],
].map(([name, change, pattern]) => [name, (f) => waits(f, change), pattern]));

test('A43: a wait with latest_rhythm_not is accepted', () => {
  const file = good();
  waits(file, () => {});
  assert.deepEqual(check(file), []);
});

test('A43: group order understands latest_rhythm_not', () => {
  // amiodarone-1 is moved in front of amiodarone-2: refused only when it is sure to match whenever amiodarone-2 does.
  const hidden = (earlier, later) => {
    const f = good();
    const first = f.cards.findIndex((c) => c.id === 'amiodarone-1');
    const [moved] = f.cards.splice(first, 1);
    f.cards.splice(f.cards.findIndex((c) => c.id === 'amiodarone-2'), 0, moved);
    card(f, 'amiodarone-1').show_when = ['arrest_running', ...earlier];
    card(f, 'amiodarone-2').show_when = ['arrest_running', ...later, { doses_at_least: 1 }];
    return check(f).some((p) => /can never show/.test(p));
  };
  const not = (...rhythms) => ({ latest_rhythm_not: rhythms });
  assert.equal(hidden([not('PEA')], [not('PEA', 'Asystole')]), true, 'the later card rules out more');
  assert.equal(hidden([not('PEA', 'Asystole')], [not('PEA')]), false, 'the earlier card rules out more');
  assert.equal(hidden([not('PEA')], [{ latest_rhythm: ['VF'] }]), true, 'latest VF is not PEA');
  assert.equal(hidden([not('PEA')], [{ latest_rhythm: ['PEA', 'VF'] }]), false);
  assert.equal(hidden([not('Torsades')], [{ never_recorded: 'Torsades' }]), true);
  assert.equal(hidden([{ latest_rhythm: ['VF', 'VT'] }], [not('PEA', 'Asystole')]), false, 'no rhythm yet is not VF');
});

// A44: what a shock with no recorded rhythm counts as, on one card.
BAD.push(
  ['shock_without_rhythm that is not a shock rhythm', (f) => { card(f, 'amiodarone-1').shock_without_rhythm = 'PEA'; }, /\.shock_without_rhythm: must be one rhythm from settings\.rhythms\.shock \(found "PEA"\)/],
  ['shock_without_rhythm as a list', (f) => { card(f, 'amiodarone-1').shock_without_rhythm = ['VF']; }, /\.shock_without_rhythm: must be one rhythm/],
  ['shock_without_rhythm on a card with no rhythm condition', (f) => { card(f, 'adrenaline').shock_without_rhythm = 'VF'; }, /\.shock_without_rhythm: only changes latest_rhythm/],
);

test('A44: shock_without_rhythm is accepted, and group order does not treat it like a recorded rhythm', () => {
  const file = good();
  for (const id of ['amiodarone-2', 'amiodarone-1']) card(file, id).shock_without_rhythm = 'VF';
  assert.deepEqual(check(file), []);
  // amiodarone-1 is moved in front of amiodarone-2: is amiodarone-2 then refused as never able to show?
  const hidden = (change) => {
    const f = good();
    const first = f.cards.findIndex((c) => c.id === 'amiodarone-1');
    const [moved] = f.cards.splice(first, 1);
    f.cards.splice(f.cards.findIndex((c) => c.id === 'amiodarone-2'), 0, moved);
    change(card(f, 'amiodarone-1'), card(f, 'amiodarone-2'));
    return check(f).some((p) => /can never show/.test(p));
  };
  assert.equal(hidden((a, b) => { a.shock_without_rhythm = 'VF'; b.shock_without_rhythm = 'VF'; }), true, 'both count alike');
  assert.equal(hidden((a, b) => { b.shock_without_rhythm = 'VF'; }), false, 'only the later card counts an unrecorded shock');
  assert.equal(hidden((a, b) => {
    for (const c of [a, b]) c.shock_without_rhythm = 'VF';
    a.show_when[2] = { ever_recorded: 'VF' }; b.show_when[1] = { latest_rhythm: ['VF'] };
  }), false, 'latest VF no longer means VF was recorded');
});

for (const [name, plant, pattern] of BAD) {
  test('refused: ' + name, () => {
    const file = good();
    plant(file);
    const problems = check(file);
    assert.ok(problems.some((p) => pattern.test(p)), 'expected a problem matching ' + pattern + '; got:\n' + problems.join('\n'));
  });
}

// A41: "older_ages" on the card weight-from-age, checked on the real card file.
const REAL_TEXT = readFileSync(new URL('src/cards/nz-eas-cards.yaml', ROOT), 'utf8');
const olderAges = (file) => card(file, 'weight-from-age').older_ages;
const BAD_OLDER_AGES = [
  ['the field left out', (f) => { delete card(f, 'weight-from-age').older_ages; }, /must be \{ ageYears/],
  ['an unknown field inside it', (f) => { olderAges(f).note = 'x'; }, /must be \{ ageYears/],
  ['no source', (f) => { delete olderAges(f).source; }, /must be \{ ageYears/],
  ['an empty source', (f) => { olderAges(f).source = ''; }, /older_ages\.source: needs a source/],
  ['a gap after the table', (f) => { olderAges(f).ageYears = [15, 15]; }, /must start at 14/],
  ['an overlap with the table', (f) => { olderAges(f).ageYears = [13, 14]; }, /must start at 14/],
  ['a part year', (f) => { olderAges(f).ageYears = [14, 14.5]; }, /must be two whole ages/],
  ['ages the wrong way round', (f) => { olderAges(f).ageYears = [14, 13]; }, /must be two whole ages/],
  ['a part kg', (f) => { olderAges(f).kg = 50.5; }, /older_ages\.kg: must be a whole number of kg above 40/],
  ['a weight not above the table', (f) => { olderAges(f).kg = 40; }, /older_ages\.kg: must be a whole number of kg above 40/],
  ['the field on another card', (f) => { card(f, 'adrenaline').older_ages = { ...olderAges(f) }; }, /\(adrenaline\)\.older_ages: only the card weight-from-age/],
];

test('A41: the real card file passes with its older_ages', () => assert.deepEqual(check(readCardFile(REAL_TEXT)), []));

for (const [name, plant, pattern] of BAD_OLDER_AGES) {
  test('A41 older_ages refused: ' + name, () => {
    const file = readCardFile(REAL_TEXT);
    plant(file);
    assert.match(check(file).join('\n'), pattern);
  });
}

test('at least 30 deliberately bad card files are refused', () => {
  assert.ok(BAD.length >= 30);
});

test('the reader refuses parts in the wrong order, comments, anchors and a file cut short', () => {
  const reordered = GOOD_TEXT.replace(/^about: .*\n/, '').replace(/^\.\.\.\n$/m, '') + 'about: moved\n...\n';
  assert.throws(() => readCardFile(reordered), /must hold exactly these parts, in this order/);
  assert.throws(() => readCardFile(GOOD_TEXT.replace('place: top', 'place: top # main card')), /# comment/);
  assert.throws(() => readCardFile(GOOD_TEXT.replace('lock_s: 210', 'lock_s: &lock 210')), /anchor/);
  assert.throws(() => readCardFile(GOOD_TEXT.replace(/\.\.\.\n$/, '')), /incomplete/);
});

test('a sentence that runs across a page break is found when both pages are cited, and not otherwise', () => {
  const sentence = 'If there is any doubt, a paediatric dose should be administered.'; // EAS 7.2, pages 1 to 2
  const withLine = (source) => { const f = good(); card(f, 'adrenaline').details.push({ text: sentence, source }); return check(f); };
  assert.deepEqual(withLine('EAS 7.2 p1-2'), []);
  assert.deepEqual(withLine('EAS 7.2 p1, p2'), []);
  assert.ok(withLine('EAS 7.2 p1').some((p) => /not found word for word/.test(p)));
});

test('a whole sentence or line is found; a heading line without a full stop counts as a line', () => {
  const f = good();
  card(f, 'fluids').details.push(
    { text: 'Administer 1 mg/kg of ketamine IV, up to a maximum of 150 mg.', source: 'EAS 3.14 p2' },
    { text: 'If patient movement is interfering with resuscitation', source: 'EAS 3.14 p2' },
    { text: 'If in VF or VT after six shocks, including shocks delivered prior to ambulance arrival, administer a second dose of amiodarone:', source: 'EAS 3.14 p1' });
  assert.deepEqual(check(f), []);
});

test('word-for-word ignores only spacing, quote style and dash style', () => {
  assert.equal(sameWords('child’s  weight –\n 20‐40'), "child's weight - 20-40");
  assert.notEqual(sameWords('1 mg IV'), sameWords('1mg IV'));
  assert.notEqual(sameWords('Administer'), sameWords('administer'));
});

test('sources are read into guideline parts and owner-ruling parts', () => {
  assert.deepEqual(readSource('Owner ruling A10 · EAS 3.14 p1'), { eas: [{ code: '3.14', pages: [1] }], rulings: ['Owner ruling A10'], problem: null });
  assert.deepEqual(readSource('EAS 7.2 p5, p8-9').eas, [{ code: '7.2', pages: [5, 8, 9] }]);
  assert.match(readSource('EAS 7.2 p9-8').problem, /runs backwards/);
  assert.match(readSource('').problem, /needs a source/);
  assert.match(readSource('see EAS 3.14').problem, /not "EAS <number> p<page>"/);
});

test('step C2 marks are accepted where allowed: an adult table cell, a child-only details line, a checklist heading', () => {
  const f = good();
  card(f, 'adrenaline').dose.adult = [{ table: 'eas72', column: 'adrenalineMg', source: 'EAS 7.2 p5' }, { text: '1 mg IV for an adult.', source: 'EAS 3.14 p1' }];
  card(f, 'magnesium').details.push({ app_text: 'Administration time: see EAS 7.2, dilution 13', source: 'Owner ruling A34 · EAS 7.2 p4-5', only: 'child' });
  f.checklists[0].items.unshift({ text: 'Cardiac arrest checklist', source: 'EAS 3.14 p2', tick: false });
  assert.deepEqual(check(f), []);
});

test('step C3 group order: a later card is refused only when an earlier card of its group is sure to match whenever it does', () => {
  // amiodarone-1 moved first; a = amiodarone-1 (earlier), b = amiodarone-2 (later).
  const swapped = (change) => {
    const f = good();
    const first = f.cards.findIndex((c) => c.id === 'amiodarone-1');
    const [moved] = f.cards.splice(first, 1);
    f.cards.splice(f.cards.findIndex((c) => c.id === 'amiodarone-2'), 0, moved);
    change(card(f, 'amiodarone-1'), card(f, 'amiodarone-2'));
    return check(f).some((p) => /can never show/.test(p));
  };
  assert.equal(swapped(() => {}), true, 'as planted above');
  assert.equal(swapped((a) => { a.show_when[1] = { latest_rhythm: ['VF'] }; }), false, 'the earlier card needs a narrower rhythm list');
  assert.equal(swapped((a) => { a.show_when[3] = { shocks_at_least: 7 }; }), false, 'the earlier card needs more shocks');
  assert.equal(swapped((a) => { a.show_when.splice(2, 1); }), true, 'fewer conditions on the earlier card still match');
  assert.equal(swapped((a) => { a.show_when.push({ doses_at_least: 1 }); a.repeat.max = 2; }), true, 'same drug, same dose count');
  assert.equal(swapped((a) => { a.show_when.push({ doses_at_least: 1 }); a.repeat.max = 2; a.record.drug = 'other-drug'; }), false, 'doses of another drug');
  assert.equal(swapped((a) => { a.show_when[2] = { ever_recorded: 'VF' }; a.show_when[1] = { latest_rhythm: ['VF', 'VT'] }; }), false, 'latest VF or VT does not mean VF was recorded');
  assert.equal(swapped((a, b) => { a.show_when[2] = { ever_recorded: 'VF' }; b.show_when[1] = { latest_rhythm: ['VF'] }; }), true, 'latest VF means VF was recorded');
});

test('step C4 marks are accepted where allowed: trace-only lines everywhere, an always header card with no lines, the new places', () => {
  const f = good();
  card(f, 'adrenaline').lines[0].trace_only = true; // the dose is still drawn
  card(f, 'fluids').lines[0].trace_only = true;
  card(f, 'fluids').dose.child[1].trace_only = true; // the table cell is still drawn
  card(f, 'magnesium').repeat.confirm[1].trace_only = true; // the app-text line is still drawn
  card(f, 'adrenaline').dose.adult = [{ text: 'Administer adrenaline IV every four minutes:', source: 'EAS 3.14 p1', trace_only: true }, { text: '1 mg IV for an adult.', source: 'EAS 3.14 p1' }];
  f.checklists[0].items[0].trace_only = true;
  f.cards.push({ id: 'shock-energy', title: 'Shock energy', place: 'header', show_when: ['always'], lines: [],
    dose: { adult: { text: 'Maximum joule setting for an adult.', source: 'EAS 3.14 p1' }, child: { table: 'eas72', column: 'adrenalineMg', source: 'EAS 7.2 p5' } } });
  card(f, 'reversible-causes').place = 'settings';
  assert.deepEqual(check(f), []);
  card(f, 'reversible-causes').place = 'weight-sheet';
  assert.deepEqual(check(f), []);
});

test('the checker changes nothing it is given', () => {
  const file = good();
  const before = JSON.stringify(file);
  check(file);
  assert.equal(JSON.stringify(file), before);
});
