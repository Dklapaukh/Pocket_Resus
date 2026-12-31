/* The phone's Back (button or edge swipe) goes one step back inside the app and never leaves it: a pop-up opened from
   another returns to that one, a pop-up closes, a checklist returns to where it was opened, References and the Log
   return to Live. On Live with nothing open it does nothing.
   How: phones leave an app when there is no earlier page. Each tap adds one spare "page" (up to SPARE), which Back uses
   up. They are added on a tap because browsers skip pages added without one. */
import { $ } from './base.js';
import { inRhythmFlow, sheetBack } from './sheets.js';
import { st } from './state.js';

const SPARE = 10;
let step = window.history.state?.step ?? 0;

/* In the rhythm check, Back does what the on-screen way back does; without one, a choice is needed. */
export function popUpBack() {
  if (inRhythmFlow()) $('sheet').querySelector('[data-back-outcome],[data-back-rhythms],[data-close]')?.click();
  else sheetBack();
}

export function listenToBack(selectTab) {
  document.addEventListener('click', () => {
    if (step < SPARE) window.history.pushState({ step: ++step }, '');
  });
  window.addEventListener('popstate', (e) => {
    const to = e.state?.step ?? 0, back = to < step;
    step = to;
    if (!back) return;
    if ($('sheet').open) popUpBack();
    else if (st.tab !== 'live') selectTab(st.tab === 'checks' ? st.checkReturn : 'live');
  });
}
