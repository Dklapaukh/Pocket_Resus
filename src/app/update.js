/* A52: offline support and the "Update now" bar. sw.js downloads a new version in the background and waits; the bar
   offers it only while no case is in progress, and nothing changes until it is tapped. Every failure here is silent. */
import { $, T } from './base.js';
import { st } from './state.js';

const MESSAGE = 'update-now'; // sw.js takes over only on exactly this
const RETRY_MS = 10000;
let registration = null,
  asked = false; // true once this page's button was tapped

/* No case in progress: the session has ended, or nothing at all has been recorded or entered. */
function noCase() {
  const s = st.s;
  return s.phase === 'Ended' ||
    (s.phase === 'Ready' && !s.events.length && !s.weight && !s.priorShocks && !s.priorNoShock && !s.priorStreak && !s.priorAmio);
}

/* A new version is completely downloaded and an older one runs this page (so never on the first install). */
const downloaded = () => !!(registration?.waiting && navigator.serviceWorker.controller);

/* Show or hide the bar. Hidden too while saving is unavailable: reopening would lose the case. */
export function showUpdate() {
  try {
    $('updateBanner').hidden = !(downloaded() && noCase() && st.storageOK);
  } catch {
    $('updateBanner').hidden = true;
  }
}

/* The "Update now" tap: check again, save, then ask the waiting version to take over. */
export function applyUpdate(save) {
  const button = $('updateButton');
  if (button.disabled || !downloaded() || !noCase()) return showUpdate();
  save();
  if (!st.storageOK) return showUpdate();
  try {
    registration.waiting.postMessage(MESSAGE);
    asked = true;
    button.disabled = true;
    setTimeout(() => (button.disabled = false), RETRY_MS);
  } catch {}
}

/* Register sw.js (its cache name must change whenever files change) and follow any new version it downloads. */
export async function watchUpdates() {
  $('updateText').textContent = T('updateBanner.ready');
  $('updateButton').textContent = T('updateBanner.button');
  try {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Reopen only if this page asked and still has no case; any other open page carries on as it is.
      if (asked && noCase()) location.reload();
      asked = false;
      showUpdate();
    });
    // Back in view with no case in progress: quietly look for a new version.
    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState !== 'visible' || !noCase()) return;
      try {
        await registration?.update();
      } catch {}
      showUpdate();
    });
    registration = await navigator.serviceWorker.register('sw.js');
    const follow = (worker) => worker?.addEventListener('statechange', showUpdate);
    registration.addEventListener('updatefound', () => follow(registration.installing));
    follow(registration.installing);
    showUpdate();
  } catch {}
}
