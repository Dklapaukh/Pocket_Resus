/* Spoken warnings (A50): a tone, then the words on screen, when 30 and then 15 seconds of a CPR cycle are left, with a
   vibration where the phone allows it. The recordings are in sounds/ (offline too). tick() calls syncWarnings four times
   a second: it queues both warnings on the phone's own sound clock as soon as a cycle starts, so a late tick does not
   delay them, and cancels them when that cycle is over (rhythm check, ROSC, Undo, the end) or sound is off.
   A warning more than LATE_MS late is skipped. Nothing here records an event. */
import { R, SOUND_KEY } from './base.js';
import { st } from './state.js';

const LATE_MS = 2000, DRIFT_S = 0.25;
const { warningAtMs, prepareAtMs } = R.RULES.settings.timing;
const WARNINGS = [{ leftMs: warningAtMs, file: 'sounds/30-seconds.mp3' }, { leftMs: prepareAtMs, file: 'sounds/prepare.mp3' }];

let on = true;
try {
  on = localStorage.getItem(SOUND_KEY) !== 'off';
} catch {}
let audio = null, recordings = null, loading = null;
let cycleEnd = null; // the deadline the queue below belongs to
let queue = []; // per warning: undefined (not queued), 'skipped', or { source, startAt }
let shaken = []; // per warning: vibrated already in this cycle

export const soundOn = () => on;

/* True when sound is wanted during a cycle but the phone has not allowed it yet (the app was reopened: any tap allows it). */
export const soundBlocked = () => on && st.s.phase === 'Active' && !(audio?.state === 'running' && recordings);

/* Phones allow sound only after a tap. Called on every tap; does nothing once sound is running. */
export async function allowSound() {
  if (!on) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const resumed = audio.state === 'running' ? null : audio.resume(); // must be asked for during the tap itself
    loading ??= Promise.all(WARNINGS.map(async ({ file }) => audio.decodeAudioData(await (await window.fetch(file)).arrayBuffer())));
    recordings = await loading;
    await resumed;
  } catch {
    if (!recordings) loading = null; // try again at the next tap
  }
}

function play(i, startAt) {
  const source = audio.createBufferSource();
  source.buffer = recordings[i];
  source.connect(audio.destination);
  source.start(startAt);
  return { source, startAt };
}

function stopQueue() {
  for (const item of queue) if (item?.source) try { item.source.stop(); } catch {}
  queue = [];
}

export function setSound(value) {
  on = value;
  try {
    localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
  } catch {}
  if (on) allowSound();
  else stopQueue();
}

export function syncWarnings(now = Date.now()) {
  const end = on && st.s.phase === 'Active' ? st.s.deadline : null;
  if (end !== cycleEnd) {
    stopQueue();
    shaken = [];
    cycleEnd = end;
  }
  if (end === null) return;
  const canPlay = audio?.state === 'running' && recordings;
  if (!canPlay) stopQueue();
  WARNINGS.forEach(({ leftMs }, i) => {
    const late = now - (end - leftMs);
    if (late >= 0 && !shaken[i]) {
      shaken[i] = true;
      if (late <= LATE_MS) navigator.vibrate?.([250, 120, 250]);
    }
    if (!canPlay) return;
    const startAt = audio.currentTime + Math.max(0, -late) / 1000, item = queue[i];
    if (!item) queue[i] = late > LATE_MS ? 'skipped' : play(i, startAt);
    // The sound clock stops while the phone sleeps or takes a call: queue it again at the right time.
    else if (item.source && item.startAt > audio.currentTime && Math.abs(item.startAt - startAt) > DRIFT_S) {
      item.source.stop();
      queue[i] = late > LATE_MS ? 'skipped' : play(i, startAt);
    }
  });
}

/* "Test sound": both warnings, one after the other. False if the phone would not play them. */
export async function testSound() {
  await allowSound();
  if (audio?.state !== 'running' || !recordings) return false;
  const first = play(0, audio.currentTime);
  play(1, first.startAt + recordings[0].duration + 0.4);
  navigator.vibrate?.([250, 120, 250]);
  return true;
}
