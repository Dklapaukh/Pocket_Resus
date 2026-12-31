/* The minute dial: a wheel of whole minutes, like a phone's timer. Used on the start screen (minutes the resus has
   already been running) and in the "Resus duration" pop-up during a case. */
import { $, R, T } from './base.js';
import { st } from './state.js';

const MAX = R.RULES.settings.startDial.maxMin;
let placed = null; // the minute the start screen's wheel was last moved to, by the app or by a finger

export function dialMarkup(name, min, max, value) {
  const rows = Array.from({ length: max - min + 1 }, (_, i) => `<i${min + i === value ? ' class="on"' : ''}>${min + i}</i>`).join('');
  return `<div class="start-dial" data-dial="${name}" data-min="${min}" data-max="${max}" data-value="${value}">` +
    `<div class="dial-title" aria-hidden="true">${T('startDial.title')}</div>` +
    `<div class="dial-window"><div class="dial-wheel" tabindex="0" role="spinbutton" aria-label="${T('startDial.aria')}" ` +
    `aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${value}">${rows}</div>` +
    `<span class="dial-unit" aria-hidden="true">${T('startDial.unit')}</span></div></div>`;
}

const startValue = () => Math.min(MAX, R.startDial(st.s));
export const startDialView = () => dialMarkup('start', 0, MAX, startValue());

const wheelOf = (dial) => dial.querySelector('.dial-wheel');
const rowHeight = (wheel) => wheel.firstElementChild.offsetHeight || 44; // set in cards.css; smaller on short phones

/* Show a value as chosen: the big number and what a screen reader says. */
function mark(dial, value) {
  const wheel = wheelOf(dial);
  dial.dataset.value = value;
  wheel.setAttribute('aria-valuenow', value);
  wheel.querySelector('.on')?.classList.remove('on');
  wheel.children[value - Number(dial.dataset.min)].classList.add('on');
}

/* Turn the wheel of a dial to its value. */
export function placeDial(dial) {
  if (!dial) return;
  const value = Number(dial.dataset.value), wheel = wheelOf(dial);
  if (dial.dataset.dial === 'start') placed = value;
  wheel.scrollTop = (value - Number(dial.dataset.min)) * rowHeight(wheel);
}

/* While waiting, the start dial follows the clock: one minute more each minute. */
export function followClock() {
  const dial = document.querySelector('[data-dial=start]');
  const value = startValue();
  if (!dial || value === placed) return;
  mark(dial, value);
  placeDial(dial);
}

/* A new value from a finger or a key. save is called only for the start dial; the pop-up has its own Save. */
function change(dial, minutes, save) {
  const value = Math.max(Number(dial.dataset.min), Math.min(Number(dial.dataset.max), minutes));
  if (value === Number(dial.dataset.value)) return;
  mark(dial, value);
  if (dial.dataset.dial !== 'start') return;
  placed = value;
  R.setStartDial(st.s, value);
  save();
}

export function listenToDials(save) {
  document.addEventListener('scroll', (e) => {
    const dial = e.target.classList?.contains('dial-wheel') && e.target.closest('[data-dial]');
    if (dial) change(dial, Number(dial.dataset.min) + Math.round(e.target.scrollTop / rowHeight(e.target)), save);
  }, true); // scroll events do not bubble
  document.addEventListener('keydown', (e) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    const dial = step && e.target.classList?.contains('dial-wheel') && e.target.closest('[data-dial]');
    if (!dial) return;
    e.preventDefault();
    change(dial, Number(dial.dataset.value) + step, save);
    placeDial(dial);
  });
}

/* Minutes chosen in the open pop-up. */
export const chosenMinutes = () => Number($('sheet').querySelector('[data-dial]').dataset.value);
