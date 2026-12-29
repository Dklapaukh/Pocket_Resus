// THE APPROVED BEHAVIOUR, STATED A SECOND TIME. What the Live screen's medicine cards and the shock energy must show for a
// saved session, typed here from the A-table (DECISIONS.md section 7) and the EAS 7.2 tables, NOT read from the app or its
// card file. Tests compare the drawn screen with it, so a slip in the card file, the engine or the screens shows up as a
// disagreement. Change it only with an approved A-row.

// EAS 7.2 p5-16: band kg, adrenaline mg, amiodarone mg, magnesium mmol (null: "-"), shock energy J, 0.9% sodium chloride mL.
const BANDS = [
  [5, 0.05, 25, null, '20-25 J', 100], [10, 0.1, 50, null, '40-50 J', 200], [20, 0.2, 100, 4, '80-100 J', 400],
  [30, 0.3, 150, 6, '120-150 J', 600], [40, 0.4, 200, 8, '160-200 J', 800],
];
const SEEK = 'Seek clinical advice';
const MIN = 60000;

function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), two = (n) => String(n).padStart(2, '0');
  return (h ? two(h) + ':' : '') + two(Math.floor((s % 3600) / 60)) + ':' + two(s % 60);
}

// No weight or over 40 kg: adult (decision 2, D11). Otherwise the weight rounded up to its band.
function patient(s) {
  const text = String(s.weight).trim(), kg = Number(text);
  if (!text) return { adult: true, blank: true };
  if (!(kg > 0 && kg <= 500)) return { invalid: true };
  const band = BANDS.find(([max]) => kg <= max);
  if (!band) return { adult: true };
  const [, adrenaline, amiodarone, magnesium, energy, fluids] = band;
  return { adrenaline, amiodarone, magnesium, energy, fluids };
}

/* The shock energy under the weight (A22; nothing until a weight is entered, decision 26). */
export function approvedEnergy(s) {
  const p = patient(s);
  return p.blank ? '' : p.adult ? 'Maximum joule setting for an adult.' : p.invalid ? 'Enter weight' : p.energy;
}

/* The cards as [title, dose, (guideline line), clock, status, button, greyed out], in order. */
export function approvedCards(s, now) {
  const events = s.events.filter((e) => !e.voided), p = patient(s);
  const inTime = (list) => list.map((e, i) => [e, i]).sort(([a, i], [b, j]) => a.at - b.at || i - j).map(([e]) => e);
  const given = (drug) => inTime(events.filter((e) => e.type === drug));
  const checks = inTime(events.filter((e) => ['shock', 'noshock', 'rhythm'].includes(e.type)));
  const latest = checks.filter((e) => e.rhythm && !['Unknown', 'Not recorded'].includes(e.rhythm)).at(-1)?.rhythm; // A8, A20
  const torsades = checks.some((e) => e.rhythm === 'Torsades');
  const shocks = s.priorShocks + events.filter((e) => e.type === 'shock').length;
  const over = { ROSC: 'ROSC recorded', Ended: 'Session ended' }[s.phase] ?? (s.special ? 'Manual review' : null); // decision 29
  const live = s.phase === 'Active' && !s.special;
  const recorded = (n) => (n === 1 ? '1 dose recorded' : n + ' doses recorded');
  const since = (drug) => { const last = given(drug).at(-1); return last ? clock(now - last.at) : '—'; };
  const status = (text) => (live ? text : 'Review inactive');
  const cards = [];

  const dose = p.adult ? 1 : p.adrenaline, last = given('adrenaline').at(-1), left = last ? last.at + 4 * MIN - now : null;
  const locked = last && now >= last.at && now - last.at < 3.5 * MIN; // A5
  cards.push(['Adrenaline', p.invalid ? 'Enter weight' : p.adult ? '1 mg IV for an adult.' : dose + ' mg IV',
    left === null ? '—' : left < 0 ? '+' + clock(-left) : clock(Math.ceil(left / 1000) * 1000),
    status(left === null ? 'No dose recorded' : left < 0 ? '4 min elapsed · review' : 'Until 4 min review'),
    over ?? (p.invalid ? 'Weight needed' : `Record ${dose} mg IV`), !!(over || p.invalid || locked)]);

  // A44, amiodarone only: a shock with no recorded rhythm counts as VF, and so does an earlier shock count (first of all).
  const recordedAs = (e) => (e.rhythm && !['Unknown', 'Not recorded'].includes(e.rhythm) ? e.rhythm : e.type === 'shock' ? 'VF' : null);
  const amio = checks.map(recordedAs).filter(Boolean).at(-1) ?? (s.priorShocks > 0 ? 'VF' : null);
  if (!['PEA', 'Asystole'].includes(amio) && !torsades) { // A43: on screen from the start
    const vf = ['VF', 'VT'].includes(amio);
    const doses = s.priorAmio + given('amiodarone').length, second = doses >= 1, complete = doses >= 2; // A46: the next dose at once
    const mg = p.adult ? (second ? 150 : 300) : second ? null : p.amiodarone; // A10: a child's second dose has no number
    const needed = second ? 6 : 3; // A43, A46: grey until then
    const waiting = vf && shocks >= needed ? null : `If in VF or VT after ${needed === 3 ? 'three' : 'six'} shocks`;
    cards.push(['Amiodarone', p.invalid ? 'Enter weight' : p.adult ? mg + ' mg IV for an adult.' : mg === null ? SEEK : mg + ' mg IV', since('amiodarone'), status(doses ? recorded(doses) : ''),
      over ?? (complete ? recorded(doses) : waiting ?? (p.invalid ? 'Weight needed' : mg === null ? SEEK : `Record ${mg} mg IV`)), !!(over || complete || waiting || p.invalid || mg === null)]);
  }
  if (torsades) { // A27, A9
    const doses = given('magnesium').length, mmol = p.adult ? 10 : p.magnesium;
    cards.push(['Magnesium', p.invalid ? 'Enter weight' : p.adult ? '10 mmol (2.5 g) over 1-2 minutes for an adult.' : mmol === null ? SEEK : mmol + ' mmol IV', 'Withhold amiodarone.', since('magnesium'), status(doses ? recorded(doses) : ''),
      over ?? (doses >= 2 ? recorded(doses) : p.invalid ? 'Weight needed' : mmol === null ? SEEK : doses ? 'Record repeat…' : `Record ${mmol} mmol IV`), !!(over || doses >= 2 || p.invalid || mmol === null)]);
  }
  if (latest === 'PEA') { // A20, A36, A19
    const doses = given('fluids'), total = doses.filter((e) => e.unit === 'mL').reduce((sum, e) => sum + (Number(e.dose) || 0), 0);
    cards.push(['Fluids · NaCl 0.9%', p.invalid ? 'Enter weight' : p.adult ? '1-2 litres IV for an adult.' : p.fluids + ' mL IV', 'Correct immediately reversible causes.', since('fluids'),
      status(total ? total + ' mL recorded · review total' : doses.length ? recorded(doses.length) : ''), over ?? 'Record fluid…', !!over]);
  }
  return cards;
}

/* The same list read from the drawn screen. */
export function drawnCards(document) {
  return [...document.querySelectorAll('.drug-grid .drug')].map((card) => {
    const text = (selector) => card.querySelector(selector)?.textContent;
    const line = text('.guideline-line');
    return [text('h3'), text('.drug-dose'), ...(line === undefined ? [] : [line]), text('.drug-clock'), text('.caption'), text('.record'), card.querySelector('.record').disabled];
  });
}
