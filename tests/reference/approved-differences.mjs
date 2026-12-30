// THE APPROVED DIFFERENCES OF THE CURRENT BUILD, used by compare-versions.mjs. Rewritten for each build, one or more
// rules for each approved row of the A-table (DECISIONS.md section 7). Keep each rule as narrow as the row's own words: a
// rule that is too wide hides a fault.
// eachStep(ctx) runs first at every step. accepts(hunk, ctx): hunk = { removed, added } (lines of the screen or of the saved session);
// ctx = { surface, before, after (the whole text of that part of the screen), label (the tap just made), session, oldSession (as saved now), memory (empty at the start of each case) }.

export const build = 'A53, A47, A48, A49, A55, A56 (the pause shows no difference: the cases wait it out)';

/* True when exactly one line changed and it is `before` turned into `after` by the given function. */
const oneLine = (hunk, change) => hunk.removed.length === 1 && hunk.added.length === 1 && hunk.removed[0] !== hunk.added[0] && change(hunk.removed[0]) === hunk.added[0];
/* A47: 200 J starts in the box only for an adult weight (above 40 kg) or when no weight is entered. */
const adultOrNoWeight = (session) => !session?.weight || +session.weight > 40;

const WORDS = { 'In VF or VT after 3 shocks': 'If in VF or VT after three shocks', 'In VF or VT after 6 shocks': 'If in VF or VT after six shocks' };
const newWords = (line) => Object.entries(WORDS).reduce((text, [before, after]) => text.replace(before, after), line);

/* A47, saved session: "" became "200" on a shock whose rhythm has just been tapped, for an adult or with no weight.
   The event is remembered, because its line is compared again at every later step. */
function startingEnergySaved(ctx) {
  const ids = (ctx.memory.a47 ??= new Set());
  for (const [i, event] of (ctx.session?.events ?? []).entries()) {
    const id = i + ':' + event.id + ':' + event.createdAt; // the fake browser starts its ids again after a reload
    if (ids.has(id) || event.energy !== '200' || ctx.oldSession.events[i]?.energy !== '') continue;
    const justTapped = /data-record-rhythm=|data-confirm-torsades=/.test(ctx.label);
    const sameId = ctx.session.events.filter((other) => other.id === event.id).length > 1;
    if (event.type !== 'shock' || (event.preApp && !sameId) || !justTapped || !adultOrNoWeight(ctx.session)) return false;
    ids.add(id);
  }
  return ids.size > 0;
}
const energyWords = (line) => line.replace(/ · energy not recorded/g, ' · 200 J');

/* The values typed in "Correct event": the energy box starts at the saved 200, unless the person has just emptied it. */
const savedEnergyValues = (line, label) => (/^fill input\[name=energy .*with ""$/.test(label) ? energyWords(line) : energyWords(line).replace(/;energy=$/, ';energy=200'));
/* Runs at every step. A48: "‹ Back" may appear with the tap that opens the pop-up, and stays while the person types,
   waits or gets an error in it. */
export function eachStep({ label, memory }) {
  if (/^tap .*(data-outcome=(shock|noshock)|data-back-rhythms)/.test(label)) memory.a48 = true;
  else if (!/^(fill|wait|phone away)|nothing happens|data-record-rhythm=/.test(label)) memory.a48 = false;
}
const isChild = (session) => +session?.weight > 0 && +session.weight <= 40;
/* The added lines are exactly these, in this order (text, or a pattern). */
const same = (added, wanted) => added.length === wanted.length && added.every((line, i) => (wanted[i] instanceof RegExp ? wanted[i].test(line) : wanted[i] === line));
const POINTER = '<p class="app-line" data-as-written="">Administration time: see EAS 7.2, dilution 13</p>';
/* EAS 7.2 p4-5, dilution 13, copied from the PDF. */
const PANEL = [
  /^<div class="guideline-panel"/, /^<div class="panel-band"/, '<b>Paediatric Equipment and Drug Doses</b>', '<span>CPG EAS 7.2</span>', '</div>',
  '<h3>13. Magnesium IV 1 mmol/ml</h3>', '<ul>', '<li>Draw up 5 ml of magnesium from a 10 mmol/5 ml ampoule.</li>',
  '<li>Dilute to a total volume of 10 ml using 0.9% sodium chloride.</li>',
  '<li>Discard unrequired drug and administer the volume from the tables IV over approximately 15 minutes, preferably into a running line.</li>',
  '</ul>', '</div>'];

export const rules = [
  { row: 'A53', surfaces: ['main', 'label'], accepts: (h) => oneLine(h, newWords) },

  // The box on "Record shock delivered" starts at 200.
  { row: 'A47', surfaces: ['sheet', 'label'], accepts: (h, ctx) => adultOrNoWeight(ctx.session) && (
    oneLine(h, (line) => line.replace(/(<input id="shockEnergy"[^>]*) value=""/, '$1 value="200"'))
    || oneLine(h, (line) => line.replace(/^\|values=shockEnergy=$/, '|values=shockEnergy=200'))
    || oneLine(h, (line) => line.replace(/^(fill input\[id=shockEnergy value=) type/, '$1200 type'))) },
  // The 200 is saved when the rhythm is tapped; the saved shock, the Log, the exports and "Correct event" then show it.
  { row: 'A47', surfaces: ['stored', 'jsonExport'], accepts: (h, ctx) => startingEnergySaved(ctx) && (
    oneLine(h, (line) => line.replace(/^(\s*"energy": )""/, '$1"200"')) || oneLine(h, energyWords)) },
  { row: 'A47', surfaces: ['label'], accepts: (h, ctx) => ctx.memory.a47?.size > 0 && (
    oneLine(h, (line) => (line.startsWith('fill textarea[name=details]') ? energyWords(line) : line))
    || oneLine(h, (line) => line.replace(/^(fill input\[name=energy value=) type/, '$1200 type'))) },
  { row: 'A47', surfaces: ['main', 'export', 'sheet'], accepts: (h, ctx) => ctx.memory.a47?.size > 0 && (
    oneLine(h, energyWords)
    || oneLine(h, (line) => line.replace(/(<input name="energy"[^>]*) value=""/, '$1 value="200"'))
    || oneLine(h, (line) => (line.startsWith('|values=') ? savedEnergyValues(line, ctx.label) : line))) },

  // A48: "‹ Back" on the pop-up straight after "Shock" or "No shock" (or back from the Torsades confirmation), nowhere else.
  { row: 'A48', surfaces: ['sheet'], accepts: (h, ctx) => !h.removed.length && ctx.memory.a48
    && same(h.added, ['<div class="rhythm-back">', /^<button data-back-outcome(="")?>‹ Back<\/button>$/, '</div>']) },
  // A48: "Outcome" on "Correct event" of a shock or no-shock entry, starting at what was recorded.
  { row: 'A48', surfaces: ['sheet'], accepts: (h) => !h.removed.length && same(h.added, ['<label>Outcome<select name="outcome">',
    /^<option value="shock"( selected="")?>Shock delivered<\/option>$/, /^<option value="noshock"( selected="")?>No shock · rhythm check<\/option>$/, '</select>', '</label>']) },
  // (the same line also shows an energy A47 has saved)
  { row: 'A48', surfaces: ['sheet'], accepts: (h, ctx) => h.removed.length === 1 && h.added.length === 1 && /^\|values=at=.*;outcome=(shock|noshock);/.test(h.added[0])
    && [h.removed[0], ctx.memory.a47?.size > 0 ? savedEnergyValues(h.removed[0], ctx.label) : null].includes(h.added[0].replace(/;outcome=(shock|noshock);/, ';')) },

  // A49: child magnesium. The pointer line goes from both pop-ups; the volume and the panel come to "Administration" only.
  { row: 'A49', surfaces: ['sheet'], accepts: (h, ctx) => {
    if (!isChild(ctx.session)) return false;
    const removed = h.removed.filter((line) => line !== POINTER), administration = /data-drug-info=magnesium/.test(ctx.label);
    if (removed.length < h.removed.length && !removed.length && !h.added.length) return true;
    if (!administration || +ctx.session.weight <= 10) return false;
    const mmol = Math.ceil(+ctx.session.weight / 10) * 2;
    if (oneLine({ removed, added: h.added }, (line) => line.replace(`<b>${mmol} mmol IV</b>`, `<b>${mmol} mmol IV · ${mmol} ml (1 mmol/ml)</b>`))) return true;
    return !removed.length && [PANEL, ['</div>', ...PANEL.slice(0, -1)]].some((wanted) => same(h.added, wanted));
  } },

  // A55: no message after a weight is saved.
  // Where the old app said "Weight reference updated", nothing is shown (the hidden strip still holds an older text).
  { row: 'A55', surfaces: ['toast'], accepts: (h, ctx) => ctx.before.startsWith('Weight reference updated|') && !/\|.*show/.test(ctx.after) },
];
