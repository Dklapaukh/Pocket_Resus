/* The wheels, like a phone's timer: minutes the resus has already been running (start screen), the "Resus duration"
   pop-up during a case, and the hour and minute of an event being corrected. */
import { $, R, T } from './base.js';
import { st } from './state.js';

const MAX = R.RULES.settings.startDial.maxMin;
let placed = null; // the minute the start screen's wheel was last moved to, by the app or by a finger

/* One wheel: every whole number from min to max, the chosen one in the middle. */
function wheelMarkup(min, max, value, aria, unit = '', digits = 1) {
  const rows = Array.from({ length: max - min + 1 }, (_, i) => `<i${min + i === value ? ' class="on"' : ''}>${String(min + i).padStart(digits, '0')}</i>`).join('');
  return `<div class="dial-window"><div class="dial-wheel" tabindex="0" role="spinbutton" aria-label="${aria}" ` +
    `aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${value}">${rows}</div>` +
    (unit ? `<span class="dial-unit" aria-hidden="true">${unit}</span>` : '') + '</div>';
}

/* The minutes dial, with − and + beside the wheel so it is plain at 0 that it moves. */
export function dialMarkup(name, min, max, value) {
  const step = (by, sign, aria) => `<button type="button" class="dial-step" data-dial-step="${by}" aria-label="${aria}">${sign}</button>`;
  return `<div class="start-dial" data-dial="${name}" data-min="${min}" data-max="${max}" data-value="${value}">` +
    (name === 'start' ? `<div class="dial-title"><b>${T('startDial.title')}</b><span>${T('startDial.hint')}</span></div>` : '') +
    `<div class="dial-row">${step(-1, '−', T('startDial.less'))}${wheelMarkup(min, max, value, T('startDial.aria'), T('startDial.unit'))}${step(1, '+', T('startDial.more'))}</div></div>`;
}

/* A time of day ("HH:MM") as two wheels. The form reads it from the hidden box; set = false leaves that box empty
   until the wheels are opened (see the toggle listener below). */
export function timeDialMarkup(clockTime, set = true) {
  const [hour, minute] = clockTime.split(':').map(Number);
  const part = (name, max, value, aria) => `<div class="start-dial" data-dial="${name}" data-min="0" data-max="${max}" data-value="${value}">` +
    `${wheelMarkup(0, max, value, aria, '', 2)}</div>`;
  return `<div class="time-dial"><input type="hidden" name="at" value="${set ? clockTime : ''}">` +
    `${part('hour', 23, hour, T('startDial.hour'))}<b aria-hidden="true">:</b>${part('minute', 59, minute, T('startDial.minute'))}</div>`;
}

const shownTime = (dials) => [...dials.querySelectorAll('[data-dial]')].map((dial) => dial.dataset.value.padStart(2, '0')).join(':');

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

/* A new value from a finger, a key or − and +. save is called only for the start dial; the pop-up has its own Save. */
function change(dial, minutes, save) {
  const value = Math.max(Number(dial.dataset.min), Math.min(Number(dial.dataset.max), minutes));
  if (value === Number(dial.dataset.value)) return;
  mark(dial, value);
  const time = dial.closest('.time-dial');
  if (time) time.querySelector('[name=at]').value = shownTime(time);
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
  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-dial-step]'), dial = button?.closest('[data-dial]');
    if (!dial) return;
    change(dial, Number(dial.dataset.value) + Number(button.dataset.dialStep), save);
    placeDial(dial);
  });
  document.addEventListener('toggle', (e) => { // "Add a time": opened = the time shown counts; closed = no time
    const time = e.target.matches?.('.optional-time-dial') && e.target.querySelector('.time-dial');
    if (!time) return;
    time.querySelector('[name=at]').value = e.target.open ? shownTime(time) : '';
    if (e.target.open) time.querySelectorAll('[data-dial]').forEach(placeDial);
  }, true);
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
