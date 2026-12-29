/* RHYTHM CHECKS AND RECORD TOTALS: the two-step rhythm check, "+ Previous shock", totals for one medicine and the
   checklist reminder. Everything is worked out from the recorded events, so corrections, voids and undo always win. */
import { RULES } from '../rules/load.js';
import * as R from './core.js';

/* For one medicine type: how many active doses, the latest one, and the total mL recorded. */
export function supportStats(session, type) {
  const events = R.active(session).filter((event) => event.type === type);
  const last = events.slice().sort((a, b) => a.at - b.at).at(-1);
  const total = events.reduce((sum, event) => sum + (event.unit === 'mL' && Number.isFinite(+event.dose) ? +event.dose : 0), 0);
  return { count: events.length, last, total };
}

/* Step 1 of a two-step rhythm check: record shock / no shock now (rhythm still unknown) and start
   the next cycle. Returns the new event id, or null if a rhythm check is not due. */
export function startOutcome(session, outcome, now = Date.now()) {
  if (!['shock', 'noshock'].includes(outcome) || !R.canRhythmCheck(session, now)) return null;
  R.snapshot(session);
  const title = R.wording('rhythmCheckTitles.' + outcome);
  const event = R.add(session, outcome, title, R.wording('eventDetails.rhythmNotRecorded'), now, { rhythm: 'Unknown', energy: '' });
  session.rhythm = 'Unknown';
  R.begin(session, now);
  session.pendingRhythm = { id: event.id, outcome, at: now };
  return event.id;
}

/* "‹ Back" straight after step 1 (A48): the session exactly as it was before that tap (the undo copy step 1 made, so no
   undo step is left over). after is the session as text just after step 1. Returns null, changing nothing, if that
   entry is no longer the pending one or anything has changed since. */
export function takeBackOutcome(session, id, after) {
  if (!id || session.pendingRhythm?.id !== id || JSON.stringify(session) !== after) return null;
  return R.undo(session);
}

/* Step 2: add the rhythm (and energy) to the event from step 1. Returns false if refused:
   not the pending event, a rhythm not allowed for its outcome, or an invalid energy. */
export function completeOutcome(session, id, rhythm, energy = '') {
  const event = session.events.find((candidate) => candidate.id === id && !candidate.voided);
  const allowed = event?.type === 'shock' ? RULES.cards.settings.rhythms.shock : RULES.cards.settings.rhythms.noshock;
  const refused = !event
    || !['shock', 'noshock'].includes(event.type)
    || session.pendingRhythm?.id !== id
    || !allowed.includes(rhythm)
    || R.invalidEnergy(energy);
  if (refused) return false;
  R.snapshot(session);
  event.rhythm = rhythm;
  event.energy = energy;
  event.details = R.rhythmDetails(event.type, rhythm, energy);
  session.rhythm = rhythm;
  delete session.pendingRhythm;
  return true;
}

/* "+ Previous shock": a shock given before the app was opened. Time and details are unknown,
   so it is placed just before app start and flagged for review. */
export function addPreAppShock(session, now = Date.now()) {
  return R.add(session, 'shock', R.wording('rhythmCheckTitles.shock'), R.wording('eventDetails.beforeAppOpened'), session.appStart - 1, {
    rhythm: 'Unknown',
    energy: '',
    preApp: true,
    timeUnknown: true,
    needsReview: true,
    recordedAt: now,
  });
}

/* Offer the checklist during a running cycle with enough time left, once adrenaline has been given. */
export function checklistPrompt(session, now = Date.now()) {
  return session.phase === 'Active'
    && session.deadline !== null
    && R.timing(session, now).left >= RULES.settings.timing.checklistPromptMinLeftMs
    && R.active(session).some((event) => event.type === 'adrenaline');
}
