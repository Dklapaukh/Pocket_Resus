// THE APPROVED DIFFERENCES OF THE CURRENT BUILD, used by compare-versions.mjs. Rewritten for each build, one or more
// rules for each approved row of the A-table (DECISIONS.md section 7). Keep each rule as narrow as the row's own words: a
// rule that is too wide hides a fault.
// accepts(hunk, ctx): hunk = { removed, added } (lines of the screen or of the saved session);
// ctx = { surface, label (the tap just made), session, oldSession (as saved now), memory (empty at the start of each case) }.

export const build = 'A53, A47, A48, A49, A55';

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
  const before = new Map((ctx.oldSession?.events ?? []).map((event) => [event.id, event]));
  for (const event of ctx.session?.events ?? []) {
    if (ids.has(event.id) || event.energy !== '200' || before.get(event.id)?.energy !== '') continue;
    const justTapped = /data-record-rhythm=|data-confirm-torsades=/.test(ctx.label);
    if (event.type !== 'shock' || event.preApp || !justTapped || !adultOrNoWeight(ctx.session)) return false;
    ids.add(event.id);
  }
  return ids.size > 0;
}
const energyWords = (line) => line.replace(/ · energy not recorded/g, ' · 200 J');

export const rules = [
  { row: 'A53', surfaces: ['main', 'label'], accepts: (h) => oneLine(h, newWords) },

  // The box on "Record shock delivered" starts at 200.
  { row: 'A47', surfaces: ['sheet', 'label'], accepts: (h, ctx) => adultOrNoWeight(ctx.session) && (
    oneLine(h, (line) => line.replace(/(<input id="shockEnergy"[^>]*) value=""/, '$1 value="200"'))
    || oneLine(h, (line) => line.replace(/^\|values=shockEnergy=$/, '|values=shockEnergy=200'))
    || oneLine(h, (line) => line.replace(/^(fill input\[id=shockEnergy value=) type/, '$1200 type'))
    || oneLine(h, (line) => (line.startsWith('fill textarea[name=details]') ? energyWords(line) : line))) },
  // The 200 is saved when the rhythm is tapped; the saved shock, the Log, the exports and "Correct event" then show it.
  { row: 'A47', surfaces: ['stored', 'jsonExport'], accepts: (h, ctx) => startingEnergySaved(ctx) && (
    oneLine(h, (line) => line.replace(/^(\s*"energy": )""/, '$1"200"')) || oneLine(h, energyWords)) },
  { row: 'A47', surfaces: ['main', 'export', 'sheet'], accepts: (h, ctx) => ctx.memory.a47?.size > 0 && (
    oneLine(h, energyWords)
    || oneLine(h, (line) => line.replace(/(<input name="energy"[^>]*) value=""/, '$1 value="200"'))
    || oneLine(h, (line) => (line.startsWith('|values=') ? energyWords(line).replace(/;energy=$/, ';energy=200') : line))) },
];
