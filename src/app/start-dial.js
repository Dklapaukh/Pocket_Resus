/* The minute dial: a ruler that slides under a fixed pointer, with - and + for one minute. Used on the start screen
   (minutes already running, or until arrival) and in the "Resus duration" pop-up during a case. */
import { $, R, T } from './base.js';
import { st } from './state.js';

const STEP_PX = 14; // width of one minute, the same as .dial-strip i in cards.css
const LIMITS = R.RULES.settings.startDial;
let placed = null; // the minute the start screen's ruler was last moved to, by the app or by a finger

/* What the start dial means, in words. */
export function startWords(minutes) {
  if (minutes === 0) return T('startDial.now');
  return T(minutes > 0 ? 'startDial.running' : 'startDial.arriving', { minutes: Math.abs(minutes) });
}

export function dialMarkup(name, min, max, value, words) {
  const marks = Array.from({ length: max - min + 1 }, (_, i) => {
    const minute = min + i;
    return `<i${minute % 5 ? '' : ' class="five"'}>${minute % 5 ? '' : `<b>${minute < 0 ? '−' + -minute : minute}</b>`}</i>`;
  }).join('');
  return `<div class="start-dial" data-dial="${name}" data-min="${min}" data-max="${max}" data-value="${value}">` +
    `<div class="dial-words" aria-live="polite">${words}</div>` +
    `<div class="dial-row"><button type="button" data-dial-step="-1" aria-label="${T('startDial.lessAria')}">−</button>` +
    `<div class="dial-window"><div class="dial-strip" tabindex="-1" aria-hidden="true">${marks}</div></div>` +
    `<button type="button" data-dial-step="1" aria-label="${T('startDial.moreAria')}">+</button></div></div>`;
}

/* The dial on the start screen, with its two directions named. */
export function startDialView() {
  const value = Math.min(LIMITS.maxMin, R.startDial(st.s));
  return dialMarkup('start', LIMITS.minMin, LIMITS.maxMin, value, startWords(value)) +
    `<div class="dial-hints"><span>${T('startDial.hintArriving')}</span><span>${T('startDial.hintRunning')}</span></div>`;
}

/* Move the ruler of a dial to its value. */
export function placeDial(dial) {
  if (!dial) return;
  const value = Number(dial.dataset.value);
  if (dial.dataset.dial === 'start') placed = value;
  dial.querySelector('.dial-strip').scrollLeft = (value - Number(dial.dataset.min)) * STEP_PX;
}

/* While waiting, the start dial follows the clock: one minute more running, or one minute nearer. */
export function followClock() {
  const dial = document.querySelector('[data-dial=start]');
  const value = Math.min(LIMITS.maxMin, R.startDial(st.s));
  if (!dial || value === placed) return;
  dial.dataset.value = value;
  dial.querySelector('.dial-words').textContent = startWords(value);
  placeDial(dial);
}

/* A new value from a finger or a button. save is called only for the start dial; the pop-up has its own Save. */
function change(dial, minutes, save) {
  const value = Math.max(Number(dial.dataset.min), Math.min(Number(dial.dataset.max), minutes));
  if (value === Number(dial.dataset.value)) return;
  dial.dataset.value = value;
  if (dial.dataset.dial === 'start') {
    placed = value;
    R.setStartDial(st.s, value);
    dial.querySelector('.dial-words').textContent = startWords(value);
    save();
  } else dial.querySelector('.dial-words').textContent = T('resusTime.running', { minutes: value });
}

export function listenToDials(save) {
  document.addEventListener('scroll', (e) => {
    const dial = e.target.classList?.contains('dial-strip') && e.target.closest('[data-dial]');
    if (dial) change(dial, Number(dial.dataset.min) + Math.round(e.target.scrollLeft / STEP_PX), save);
  }, true); // scroll events do not bubble
  document.addEventListener('click', (e) => {
    const step = e.target.closest('[data-dial-step]');
    if (!step) return;
    const dial = step.closest('[data-dial]');
    change(dial, Number(dial.dataset.value) + Number(step.dataset.dialStep), save);
    placeDial(dial);
  });
}

/* Minutes chosen in the open pop-up. */
export const chosenMinutes = () => Number($('sheet').querySelector('[data-dial]').dataset.value);
