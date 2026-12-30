/* CORE ENGINE: the session record, weight and age checks, timers, undo and rhythm checks. Which card shows and what
   dose it gives is decided by the card engine (src/cards/engine.js), never here.

   Clinical numbers come from the card file (src/cards/nz-eas-cards.yaml), not from this file.
   Times are epoch milliseconds. Nothing here records a clinical event just because time passed. */
import { RULES } from '../rules/load.js';
import { BAND_TABLE, patientNow } from '../cards/engine.js';
export { RULES }; // the active rule set, so the app reads limits and wording from the same place

const SETTINGS = RULES.settings;
export const CYCLE = SETTINGS.timing.cprCycleMs;

/* The app's own words, from src/text/app-text.yaml, with {name} gaps filled from the values given:
   wording('medicines.recordDose', { dose: 1, unit: 'mg' }). */
export function wording(key, values = {}) {
  const entry = key.split('.').reduce((node, part) => node[part], RULES.wording);
  return entry.replace(/\{(\w+)\}/g, (gap, name) => String(values[name]));
}

/* ---------- Session ---------- */

/* A new, empty session. The key order matters: saved sessions and tests compare it exactly. */
export function fresh(now = Date.now()) {
  return {
    version: 1,
    id: 'resus-' + now,
    appStart: now,
    resusStart: now,
    end: null,
    phase: 'Ready', // Ready -> Active -> ROSC / Ended
    deadline: null, // when the current CPR cycle ends (null when no cycle is running)
    remaining: CYCLE, // time left in the cycle while it is not running
    cycle: 0,
    rhythm: 'Not recorded',
    priorShocks: 0, // counts entered for care before the app was opened
    priorNoShock: 0,
    priorStreak: 0,
    priorAmio: 0,
    special: false,
    weight: '',
    group: 'Adult',
    weightSource: wording('weightSources.entered'),
    age: '',
    events: [],
    undo: [],
    largeText: false,
  };
}

/* A saved session as read back from the phone, checked before use (README "Session storage and
   recovery"). Returns null when it cannot be used at all (wrong version, no
   event list or no start time). Otherwise returns { session, repaired }:
   - any part missing from an older or damaged save is filled with the new-session default
     (events and their audit history are never touched);
   - a valid weight saved with a decimal comma ("15,5") is stored as normal entry would ("15.5");
   - the same is done for each undo copy; an undo copy that cannot be used is dropped.
   repaired = true when anything was changed. */
function usable(saved) {
  return saved !== null && typeof saved === 'object' && saved.version === 1 && Array.isArray(saved.events) && Number.isFinite(saved.appStart);
}

function repairOne(saved) {
  let repaired = false;
  const defaults = fresh(saved.appStart);
  for (const [key, value] of Object.entries(defaults)) {
    if (key === 'undo' || saved[key] !== undefined) continue;
    saved[key] = value;
    repaired = true;
  }
  if (String(saved.weight).includes(',') && validWeight(saved.weight)) {
    saved.weight = String(weightNumber(saved.weight));
    repaired = true;
  }
  return repaired;
}

export function restoreSaved(saved) {
  if (!usable(saved)) return null;
  let repaired = repairOne(saved);
  if (!Array.isArray(saved.undo)) {
    saved.undo = [];
    repaired = true;
  }
  const undoCopies = saved.undo.filter(usable);
  if (undoCopies.length !== saved.undo.length) repaired = true;
  for (const copy of undoCopies) if (repairOne(copy)) repaired = true;
  saved.undo = undoCopies;
  return { session: saved, repaired };
}

/* ---------- Weight ---------- */

/* Weight as a number. A decimal comma is accepted ("15,5" -> 15.5); only the first comma is changed. */
function weightNumber(weight) {
  return Number(String(weight).replace(',', '.'));
}

function isBlank(weight) {
  return String(weight).trim() === '';
}

/* Valid = digits with at most one decimal place, above 0 and up to the maximum weight. */
export function validWeight(weight) {
  const looksLikeAWeight = /^\d+(\.\d)?$/.test(String(weight).trim().replace(',', '.'));
  return looksLikeAWeight && weightNumber(weight) > 0 && weightNumber(weight) <= SETTINGS.maxWeightKg;
}

/* A weight that may be ENTERED: valid, and whole kg only (A25). A weight saved with a decimal by an older version
   stays as saved and is still valid above. */
export function validWeightEntry(weight) {
  return /^\d+$/.test(String(weight).trim()) && validWeight(weight);
}

// The EAS 7.2 weight bands, from the card file's table: 5, 10, 20, 30 and 40 kg.
const BANDS = RULES.cards.tables[BAND_TABLE];
const bandKg = (row) => row[BANDS.key];

// The last child band: any weight above it is an adult (owner decision 2).
export const ADULT_ABOVE_KG = bandKg(BANDS.rows.at(-1));

/* A child = a valid weight at or below the last band. */
export function isPaediatric(session) {
  return validWeight(session.weight) && weightNumber(session.weight) <= ADULT_ABOVE_KG;
}

/* The label naming the band a dose came from; also saved with a recorded dose. null when the weight is not valid. */
export function doseBasis(session) {
  const patient = patientNow(RULES.cards, session, { maxWeightKg: SETTINGS.maxWeightKg });
  if (patient.who === null) return null;
  return patient.who === 'child' ? wording('medicines.childDoseBasis', { band: patient.bandKg }) : wording('medicines.adultDoseBasis', { adultAboveKg: ADULT_ABOVE_KG });
}

/* ---------- Age (whole years only, 0 = under 1 year; A25) ---------- */

// The age as a whole number, or null when it is blank, not whole or above the limit.
export function wholeAge(age) {
  const text = String(age).trim();
  return /^\d+$/.test(text) && Number(text) <= SETTINGS.maxAgeYears ? Number(text) : null;
}

// The card file's set weight for the age after the last table heading (A41): { ageYears: [first, last], kg }.
const OLDER_AGES = RULES.cards.cards.find((card) => card.id === 'weight-from-age').older_ages;

// Every age that fills a weight, youngest first: the table headings, then the older age.
const AGE_ROWS = [...BANDS.rows.map((row) => ({ ageYears: row.ageYears, kg: bandKg(row) })), OLDER_AGES];

/* Weight from age: the EAS 7.2 table headings ("20 kg / 2-5 years"; A16), then 14 years (A41). null when neither
   covers the age. */
export function estimate(age) {
  const years = wholeAge(age);
  if (years === null) return null;
  const row = AGE_ROWS.find(({ ageYears: [first, last] }) => years >= first && years <= last);
  return row ? row.kg : null;
}

/* True for an age that is adult (14 and over), whether or not a weight is filled for it. */
export function adultAge(age) {
  const years = wholeAge(age);
  return years !== null && years >= SETTINGS.adultAgeYears;
}

// An age in words: "under 1 year", "1 year", "7 years".
export function ageInWords(years) {
  return years === 0 ? wording('ages.underOne') : years === 1 ? wording('ages.one') : wording('ages.many', { age: years });
}

/* The age rows, youngest first, for the age buttons on the weight pop-up (A42) and the list on Tube sizes. "from" is
   the first age; "label" starts a button or sentence ("Under 1 year"); "words" sits inside one ("under 1 year"). */
export function ageBands() {
  return AGE_ROWS.map(({ ageYears: [from, to], kg }) => {
    const words = from === to ? ageInWords(from) : wording('ages.range', { from, to });
    return { from, kg, words, label: to === 0 ? wording('ages.underOneStart') : words };
  });
}

/* The ages and weights as one line: "Under 1 year: 5 kg. 1 year: 10 kg. 2–5 years: 20 kg. ... 14 years: 50 kg." */
export function ageBandList() {
  return ageBands().map(({ label, kg }) => wording('ages.bandWeight', { ages: label, kg })).join(' ');
}

/* ---------- Case start ---------- */

/* Both clocks wait for the case to start: "Start CPR" or the first thing recorded. A weight, a previous shock, the
   resus time and the special situation tick can be entered on the way, so they do not start it. Until then:
   resusStart = appStart: start time not set; resusStart before appStart: already running since then;
   resusStart after appStart: expected arrival (shown as a countdown only). */
const BEFORE_START = ['weight', 'resus-time', 'context'];
const startsCase = (type, extra = {}) => !extra.preApp && !BEFORE_START.includes(type);

export function started(session) {
  return session.phase !== 'Ready' || session.events.some((event) => startsCase(event.type, event));
}

/* The case starts at this time. An "already running" time is kept; an expected arrival is replaced by the real start. */
function startClocks(session, at) {
  if (started(session)) return;
  session.resusStart = session.resusStart < session.appStart ? Math.min(session.resusStart, at) : at;
  session.appStart = at;
  // A previous shock without a time stays just before the app start (see addPreAppShock).
  for (const event of session.events) if (event.preApp && event.timeUnknown) event.at = at - 1;
}

/* The dial on the start screen: minutes already running (+), or until arrival (-); 0 = not set. */
export function setStartDial(session, minutes, now = Date.now()) {
  if (started(session)) return;
  session.appStart = now;
  session.resusStart = now - minutes * 60000;
}

export function startDial(session, now = Date.now()) {
  if (session.resusStart < session.appStart) return Math.floor((now - session.resusStart) / 60000);
  if (session.resusStart > session.appStart && session.resusStart > now) return -Math.ceil((session.resusStart - now) / 60000);
  return 0;
}

/* ---------- Events ---------- */

/* Events that have not been voided. */
export function active(session) {
  return session.events.filter((event) => !event.voided);
}

/* Shocks so far, counting those entered for care before the app opened. */
export function shocks(session) {
  return session.priorShocks + active(session).filter((event) => event.type === 'shock').length;
}

/* Event ids are random; tests replace crypto.randomUUID to make them repeatable. */
function newEventId(now) {
  return globalThis.crypto?.randomUUID?.() || 'e-' + now + '-' + Math.random();
}

/* Record an event. `now` is when it happened; createdAt is when it was entered. */
export function add(session, type, title, details = '', now = Date.now(), extra = {}) {
  if (startsCase(type, extra)) startClocks(session, now);
  const event = { id: newEventId(now), type, title, details, at: now, createdAt: Date.now(), ...extra };
  session.events.push(event);
  return event;
}

/* ---------- Timers ---------- */

/* All clock values in ms:
   left  = time left in the CPR cycle      app   = since the case started in the app
   resus = resuscitation duration so far   late  = how far past the end of the cycle
   arrival = time to the expected arrival (0 = none)
   (the medicine clocks belong to the cards: src/cards/engine.js) */
export function timing(session, now = Date.now()) {
  const left = session.deadline === null ? session.remaining : Math.max(0, session.deadline - now);
  const waiting = !started(session);
  const notSet = waiting && session.resusStart >= session.appStart;
  return {
    left,
    app: waiting ? 0 : Math.max(0, now - session.appStart),
    resus: notSet ? 0 : Math.max(0, (session.end ?? now) - session.resusStart),
    arrival: notSet && session.resusStart > session.appStart ? Math.max(0, session.resusStart - now) : 0,
    late: session.deadline !== null && now > session.deadline ? now - session.deadline : 0,
  };
}

/* A rhythm check is offered only when a cycle is running and its time is up. */
export function canRhythmCheck(session, now = Date.now()) {
  return session.phase === 'Active' && timing(session, now).left === 0;
}

/* Start a new 2-minute CPR cycle. */
export function begin(session, now) {
  startClocks(session, now);
  session.phase = 'Active';
  session.end = null;
  session.deadline = now + CYCLE;
  session.remaining = CYCLE;
  session.cycle++;
}

/* ---------- Undo ---------- */

/* Save a copy of the session (without its own undo list) so the next change can be undone. Only the newest
   settings.undoSteps copies are kept: they are most of the size of every save (A39). */
export function snapshot(session) {
  const copy = JSON.parse(JSON.stringify(session));
  delete copy.undo;
  session.undo.push(copy);
  session.undo = session.undo.slice(-SETTINGS.undoSteps);
}

/* Return the session as it was before the last saved change (or unchanged if there is none). */
export function undo(session) {
  const previous = session.undo.pop();
  if (!previous) return session;
  return { ...previous, undo: session.undo };
}

/* ---------- Rhythm checks ---------- */

/* A recorded energy is optional; if given it must be a number above 0 and no more than the maximum. */
export function invalidEnergy(energy) {
  return energy !== '' && (!Number.isFinite(+energy) || +energy <= 0 || +energy > SETTINGS.maxRecordableJ);
}

/* Event text, e.g. "VF · 200 J" or "VF · energy not recorded"; no-shock events show the rhythm only. */
export function rhythmDetails(type, rhythm, energy) {
  if (type !== 'shock') return rhythm;
  return energy ? wording('eventDetails.shockWithEnergy', { rhythm, energy }) : wording('eventDetails.shockNoEnergy', { rhythm });
}

/* Record a complete rhythm check (outcome and rhythm together). Returns false if refused:
   a rhythm not allowed for that outcome, after ROSC or the end, or an invalid energy.
   ROSC stops the cycle clock; any other outcome starts the next cycle. */
export function check(session, outcome, rhythm, energy = '', now = Date.now()) {
  const allowed = RULES.cards.settings.rhythms[outcome] ?? [];
  if (!allowed.includes(rhythm) || session.phase === 'ROSC' || session.phase === 'Ended' || invalidEnergy(energy)) return false;
  snapshot(session);
  session.rhythm = rhythm;
  add(session, outcome, wording('rhythmCheckTitles.' + outcome), rhythmDetails(outcome, rhythm, energy), now, { rhythm, energy });
  if (outcome === 'rosc') {
    session.remaining = timing(session, now).left;
    session.deadline = null;
    session.phase = 'ROSC';
    session.end = now;
  } else {
    begin(session, now);
  }
  return true;
}
