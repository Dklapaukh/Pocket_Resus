/* New patient, the idle reset and "Reopen last case". The case before this one is kept until the next is cleared. */
import { LAST_CASE_KEY, LAST_TAP_KEY, R, T } from './base.js';
import { save } from './session.js';
import { closeSheet } from './sheets.js';
import { render } from './views.js';
import { toast } from './format.js';
import { hasContent, lastCase, st } from './state.js';

const IDLE_MS = R.RULES.settings.idleResetMs;
let lastTap = Date.now();

/* Keep this case as the last case. True if it was saved (or there was nothing to keep). */
function keepCase() {
  if (!hasContent()) return true;
  try {
    localStorage.setItem(LAST_CASE_KEY, JSON.stringify(st.s));
    return true;
  } catch {
    return false;
  }
}

function show(session) {
  st.s = session;
  st.tab = 'live';
  st.logScope = 'all';
  st.checklistDisplay = 'items';
  save();
  closeSheet();
  render();
}

function blank() {
  const s = R.fresh();
  s.largeText = st.s.largeText;
  return s;
}

export function startNewPatient() {
  keepCase();
  show(blank());
}

/* Swap: the last case comes back, and anything entered since becomes the last case. */
export function reopenLastCase() {
  const last = lastCase();
  if (!last || R.started(st.s)) return;
  if (!hasContent()) localStorage.removeItem(LAST_CASE_KEY);
  else if (!keepCase()) return;
  show(last);
}

export function noteTap() {
  lastTap = Date.now();
  try {
    localStorage.setItem(LAST_TAP_KEY, String(lastTap));
  } catch {}
}

/* Two hours without a tap (settings.idleResetMs), with the app open or closed: start a new case. Never if the old one
   could not be kept. The saved time also counts taps in another tab. */
export function resetIfIdle() {
  if (Date.now() - lastTap < IDLE_MS || !hasContent()) return;
  let saved = 0;
  try {
    saved = Number(localStorage.getItem(LAST_TAP_KEY)) || 0;
  } catch {}
  if (Date.now() - saved < IDLE_MS || !keepCase()) return;
  noteTap();
  show(blank());
  toast(T('toasts.idleReset'));
}

/* At start-up: carry on from the last tap before the app was closed. No saved time (an older version): count from now. */
export function readLastTap() {
  let saved = 0;
  try {
    saved = Number(localStorage.getItem(LAST_TAP_KEY)) || 0;
  } catch {}
  if (saved) lastTap = saved;
  else noteTap();
  resetIfIdle();
}

/* A tap that wakes an idle app must not record into the old case. True if the case was reset by it. */
export function tapAfterIdle() {
  const before = st.s;
  resetIfIdle();
  noteTap();
  return st.s !== before;
}
