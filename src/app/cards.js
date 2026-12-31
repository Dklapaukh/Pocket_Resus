/* CARDS ON SCREEN: asks the card engine (src/cards/engine.js) which cards show and turns what it returns into text
   and markup. Used by the Live screen, the pop-ups and the recording code, so all three read the same card.
   It holds no clinical rule: every dose and sentence comes from src/cards/nz-eas-cards.yaml. */
import { R, T } from './base.js';
import { esc } from './format.js';
import { st } from './state.js';
import { cardById, cardsNow, recordState } from '../cards/engine.js';

const FILE = R.RULES.cards;
const options = { maxWeightKg: R.RULES.settings.maxWeightKg, anyPhase: true }; // anyPhase: owner decision 29

/* The cards on the Live screen now, in file order. */
export const liveCards = () => cardsNow(FILE, st.s, Date.now(), options);

/* The medicine card on screen for one drug, or undefined when no such card shows. */
export const liveMedicine = (drug) => liveCards().find((card) => card.record?.drug === drug);

/* Any card by its id, whether or not it is on screen (pop-ups and cards opened on request). session can be a copy with
   another weight (the Tube sizes pop-up reads a weight from the age). */
export const namedCard = (id, session = st.s) => cardById(FILE, session, Date.now(), id, options);

/* ---------- Words of a card ---------- */

/* One dose line as text: the guideline sentence as printed, a table value ("0.2 mg IV", "80-100 J") or
   "Seek clinical advice" where the table prints no dose. */
function doseText(line, unit) {
  if (line.kind === 'cell') {
    if (Array.isArray(line.value)) return T('weightHeader.energyRange', { low: line.value[0], high: line.value[1] });
    return T('medicines.childDose', { dose: line.value, unit });
  }
  return line.kind === 'seek_advice' ? T('medicines.seekAdvice') : line.text;
}

/* The dose lines of a card for this patient; "Enter weight" when the saved weight is not valid. */
export function doseTexts(card) {
  return card.dose.lines.length ? card.dose.lines.map((line) => doseText(line, card.record?.unit)) : [T('medicines.enterWeight')];
}

/* Card lines as paragraphs, exactly as written in the card file (data-as-written: the display helper that restyles
   guideline names leaves them alone). The app's own words get their own class so they never pass as guideline text. */
export function linesMarkup(lines) {
  return lines.map((line) => `<p class="${line.kind === 'app' ? 'app-line' : 'guideline-line'}" data-as-written>${esc(line.text)}</p>`).join('');
}

/* The volume holding a dose, from the ampoule strength in the card file (dose x ml / amount), as a plain number. */
export const ampoule = (name) => FILE.ampoules[name];
export const volumeMl = (dose, { amount, ml }) => Number(((dose * ml) / amount).toFixed(2));

/* A list of lines in the guideline's own style: a coloured band and round bullets. A line ending in a colon has the
   lines after it as sub-points, up to the first that does not end in ", or". tone: "stop" (red), "give" (blue) or
   "green". */
export function sectionMarkup(title, lines, tone) {
  if (!lines.length) return '';
  let sub = false;
  const items = lines.map((line) => {
    const item = `<li${sub ? ' class="sub"' : ''}${line.kind === 'app' ? '' : ' data-as-written'}>${esc(line.text)}</li>`;
    sub = /:$/.test(line.text) || (sub && /, or$/.test(line.text));
    return item;
  }).join('');
  return `<section class="ref-section ${tone}"><h3>${esc(title)}</h3><ul>${items}</ul></section>`;
}

/* "1 dose recorded" / "2 doses recorded" (a count of the record, not guidance). */
export const dosesRecorded = (count) => T(count === 1 ? 'medicines.oneDoseRecorded' : 'medicines.dosesRecorded', { count });

/* The record button of a medicine card: its words and whether it is greyed out. The state comes from recordState, the
   same check the recording code uses. Only the adrenaline card (place "top") is greyed out during its double-tap
   lock; the short locks of the others ignore a second tap without greying (A5). */
export function recordButton(card) {
  const state = recordState(card, st.s);
  const { amount, value, unit } = card.record;
  const words = {
    rosc: () => T('medicines.roscRecorded'),
    ended: () => T('medicines.sessionEnded'),
    manual: () => T('medicines.manualReview'),
    complete: () => dosesRecorded(card.doses.count),
    waiting: () => esc(card.waiting.text),
    needs_weight: () => T('medicines.weightNeeded'),
    seek_advice: () => T('medicines.seekAdvice'),
  }[state];
  let text;
  if (words) text = words();
  else if (amount === 'typed') text = T('medicines.recordFluid');
  else if (card.doses.confirm.length) text = T('medicines.recordRepeat');
  else text = T('medicines.recordDose', { dose: value, unit });
  return { text, disabled: !!words || (state === 'locked' && card.place === 'top') };
}

/* ---------- Checklists ---------- */

/* The checklists of the card file as the screens and the log use them. rows: every line to draw, headings included;
   items: the lines that are ticked, in order. A tick is saved as "<checklist id>:<number in items>", the same numbers
   as before the headings had their own lines, so saved cases keep their ticks. */
export const CHECKLISTS = FILE.checklists.map((list) => {
  const drawn = list.items.filter((item) => !item.trace_only);
  const items = drawn.filter((item) => item.tick !== false).map((item) => item.text);
  let next = 0;
  const [, code, page] = /^EAS (\S+) p(\d+)/.exec(list.items[0].source);
  return {
    id: list.id,
    label: list.title,
    code,
    pdf: FILE.guidelines[code].pdf + (page === '1' ? '' : '#page=' + page),
    items,
    rows: drawn.map((item) => ({ text: item.text, index: item.tick === false ? null : next++ })),
  };
});
