/* Saving, recording events, drug doses, rhythm choices, screen wake lock.
   The rebuild preserved the original behaviour first; later approved changes are marked below.
   Shared screen and session state lives in st (see state.js). */
import { $, KEY, R, T } from './base.js';
import { render } from './views.js';
import { linesMarkup, liveCards, liveMedicine } from './cards.js';
import { closeSheet, error, fluidsExtract, magnesiumExtract, openDrug, openSettings, sheet } from './sheets.js';
import { finished, startTapPause, st } from './state.js';
import { toast } from './format.js';
import { recordState } from '../cards/engine.js';

/* Save the session to the phone. If storage is blocked or full, show the warning banner. An earlier short message is
   cleared (A51), so "Last action undone" never stays up over something recorded after it. */
export function save() {
  $('toast').classList.remove('show');
  try {
    localStorage.setItem(KEY, JSON.stringify(st.s));
    st.storageOK = true;
  } catch {
    st.storageOK = false;
  }
  $('storageError').hidden = st.storageOK;
}

/* Commit a change with an undo point, save, redraw and optional message.
   Some workflows (including starting a rhythm outcome) use their own engine
   snapshot and persistence path; do not assume every event goes through here. */
export function commit(fn, message) {
  R.snapshot(st.s);
  fn();
  save();
  render();
  if (message) toast(message);
}

/* Recording is blocked after the session has ended (the user must undo the end first). */
export function canRecord() {
  if (finished()) {
    toast(T('toasts.sessionEndedUndo'));
    return false;
  }
  return true;
}

/* Settings toggle: hold or release the screen wake lock (keeps the screen on). */
export async function keepAwake() {
  try {
    if (!('wakeLock' in navigator))
      return toast(T('toasts.wakeLockUnavailable'));
    if (st.wakeLock) {
      await st.wakeLock.release();
      st.wakeLock = null;
    } else {
      st.wakeLock = await navigator.wakeLock.request('screen');
      st.wakeLock.addEventListener('release', () => {
        st.wakeLock = null;
      });
    }
    openSettings();
  } catch {
    toast(T('toasts.keepAwakeFailed'));
  }
}

/* Set the current rhythm to the rhythm on the latest non-voided event. */
export function syncRhythm() {
  const last = R.active(st.s)
    .filter((e) => e.rhythm)
    .sort((a, b) => a.at - b.at)
    .at(-1);
  st.s.rhythm = last?.rhythm || 'Not recorded';
}

/* Re-request the wake lock when the app returns to view, without messages if it fails. */
export async function requestWakeSilently() {
  try {
    if ('wakeLock' in navigator && !st.wakeLock)
      st.wakeLock = await navigator.wakeLock.request('screen');
  } catch {}
}

/* A medicine card's record button was tapped. recordState (src/cards/engine.js) is the same check that draws the
   button, asked again at the moment of recording. Fluids open the form (the volume is typed); a repeat dose is
   confirmed first when the card has confirm lines (magnesium); anything else records the dose on the card. */
export function recordMedicine(drug, confirmed = false) {
  if (!canRecord()) return;
  const card = liveMedicine(drug);
  if (!card || recordState(card, st.s) !== 'ready') return;
  const { amount, value, unit } = card.record;
  if (amount === 'typed') return openDrug(drug);
  if (card.doses.confirm.length && !confirmed) {
    sheet(
      T('magnesiumRepeatSheet.title'),
      `${linesMarkup(card.doses.confirm)}` +
      `<button class="primary" data-confirm-magnesium>${T('magnesiumRepeatSheet.recordButton', { dose: value })}</button>` +
      `<button class="primary" data-close>${T('magnesiumRepeatSheet.backButton')}</button>`,
      { kind: 'repeat-magnesium' },
    );
    return;
  }
  const dose = T('medicines.childDose', { dose: value, unit });
  commit(() =>
    R.add(st.s, drug, card.title, dose, Date.now(), {
      dose: value,
      unit,
      route: 'IV',
      weightBasis: R.doseBasis(st.s),
      weight: st.s.weight,
      group: st.s.group,
    }),
  );
  closeSheet();
}

/* Finish a shock / no-shock / ROSC record with the chosen rhythm and energy. ROSC moves to the
   post-ROSC checklist. True means the engine accepted it; save() separately reports storage failure. */
export function saveRhythm(
  outcome,
  rhythm,
  energy,
  at = Date.now(),
  eventId = st.sheetContext?.eventId,
) {
  if (!canRecord()) return false;
  // Shock/no-shock outcomes already have a pending event. Unexpected ROSC
  // has no pending event, so the engine records it in one step instead.
  const accepted = eventId
    ? R.completeOutcome(st.s, eventId, rhythm, energy)
    : outcome === 'rosc' && R.check(st.s, outcome, rhythm, energy, at);
  if (!accepted) {
    error(T('errors.energy'));
    return false;
  }
  const rosc = outcome === 'rosc';
  save();
  closeSheet();
  if (rosc) {
    st.tab = 'checks';
    st.checklist = 'postrosc';
    st.checkReturn = 'live';
  }
  render();
  return true;
}

/* A rhythm button was tapped in the rhythm pop-up. Torsades after a shock asks for confirmation
   first; a card marked pop_up_on_show in the card file (fluids, after PEA: A20) opens its lines after saving. */
export function selectRhythm(rhythm) {
  const ctx = st.sheetContext;
  if (ctx?.kind !== 'rhythm') return;
  const energy = $('shockEnergy')?.value || '',
    outcome = ctx.outcome;
  if (rhythm === 'Torsades' && outcome === 'shock') {
    if (R.invalidEnergy(energy)) {
      error(T('errors.energy'));
      return;
    }
    sheet(
      T('torsadesConfirmSheet.title'),
      `${magnesiumExtract()}<p>${T('torsadesConfirmSheet.text')}</p>` +
      `<button class="primary" data-confirm-torsades>${T('torsadesConfirmSheet.confirmButton')}</button>` +
      `<button class="primary" data-back-rhythms>${T('torsadesConfirmSheet.backButton')}</button>`,
      {
        kind: 'torsades-confirm',
        outcome,
        energy,
        at: Date.now(),
        session: st.s.id,
        eventId: ctx.eventId,
        back: ctx.back, // A48: "‹ Back" stays after "Back to rhythms"
      },
    );
    startTapPause(); // A56: "Confirm Torsades" opens under the finger
    return;
  }
  if (!saveRhythm(outcome, rhythm, energy) || outcome === 'rosc') return; // A8: never after ROSC
  const card = liveCards().find((shown) => shown.pop_up_on_show);
  if (card) sheet(card.title, `${fluidsExtract()}<button class="primary" data-close>${T('fluidGuidanceSheet.continueButton')}</button>`);
}
