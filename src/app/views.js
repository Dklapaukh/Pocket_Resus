/* Builds the screens (Live, Guidance, checklists, Log) and the 250 ms tick. The medicine cards, the shock energy and
   every guideline sentence come from the card engine through cards.js. Screen and session state lives in st (state.js). */
import { followClock, placeDial, startDialView } from './start-dial.js';
import { $, R, T } from './base.js';
import {
  clock,
  countdown,
  esc,
  normalizeGuidelineReferences,
  time,
} from './format.js';
import { CHECKLISTS, doseTexts, dosesRecorded, linesMarkup, liveCards, namedCard, recordButton } from './cards.js';
import { logRows, sheet } from './sheets.js';
import { finished, st } from './state.js';
import { showUpdate } from './update.js';

/* One medicine card on the Live screen, whatever the drug: dose, its guideline lines, clock, record button and links. */
function medicineCard(card) {
  const { drug } = card.record;
  const button = recordButton(card);
  const tap = card.record.unit === 'mg' ? 'drug' : 'support'; // both record through recordMedicine (session.js); the recorded test cases tap these names
  const doseClass = card.dose.lines[0]?.kind === 'cell' ? 'child' : 'words';
  return `<section class="drug ${drug}" id="${drug}Card"><h3>${card.title}</h3>` +
    `<div class="drug-dose ${doseClass}" data-as-written>${doseTexts(card).map(esc).join('<br>')}</div>` +
    linesMarkup(card.lines) +
    `<strong class="drug-clock" id="${drug}Clock">${T('medicines.emptyClock')}</strong>` +
    `<p class="caption" id="${drug}Status"></p>` +
    `<button class="record" data-${tap}="${drug}" ${button.disabled ? 'disabled' : ''}>${button.text}</button>` +
    '<div class="drug-links">' +
    `<button class="administration-link" data-drug-info="${drug}" aria-label="${T('medicines.administrationAria', { name: card.title })}">${T('medicines.administrationLink')}</button>` +
    `<button class="alternate" data-custom-drug="${drug}" aria-label="${T('medicines.otherAria', { name: card.title.toLowerCase() })}">${T('medicines.otherLink')}</button>` +
    '</div></section>';
}

/* Header "Pt weight (kg)" button, with the shock energy under it once a weight is entered (owner decision 26). */
export function weightHeader() {
  const weight = st.s.weight;
  const weightLabel = weight ? T('weightHeader.buttonAriaWithValue', { weight: esc(weight) }) : T('weightHeader.buttonAria');
  const displayedWeight = weight ? T('weightHeader.weightKg', { weight: esc(weight) }) : T('weightHeader.enterKg');
  const energy = weight ? doseTexts(namedCard('shock-energy')).map(esc).join(' ') : '';
  return [
    '<div class="weight-row">',
    `<button data-action="weight" class="weight-button" aria-label="${weightLabel}">`,
    `<span>${T('weightHeader.buttonLabel')}</span><strong>${displayedWeight}</strong>`,
    energy ? `<small class="header-energy" data-as-written>${energy}</small>` : '',
    '</button>',
    st.s.special ? '<span class="special-flag">' + T('weightHeader.specialFlag') + '</span>' : '',
    '</div>',
  ].join('');
}

/* Start, shock, no-shock and re-arrest events (voided ones left out), oldest first. */
export function cycleRecords() {
  return R.active(st.s)
    .filter((e) => ['start', 'shock', 'noshock', 'rearrest'].includes(e.type))
    .sort((a, b) => a.at - b.at);
}

/* "Cycle log" pop-up: each recorded cycle with its time, plus a note about earlier cycles entered as counts only. */
export function openCycleLog() {
  const rows = cycleRecords();
  const prior = st.s.priorShocks + st.s.priorNoShock;
  const priorNote = prior
    ? `<p class="caption">${T('cycleLog.earlierCounts', { count: prior })}</p>`
    : '';
  const cycleRows = rows.length
    ? rows.map((event, index) => {
        const label = event.preApp
          ? T('cycleLog.beforeApp')
          : T('cycleLog.cycleNumber', { number: prior + rows.slice(0, index + 1).filter((row) => !row.preApp).length });
        const eventTime = event.timeUnknown ? T('cycleLog.timeNotSet') : time(event.at);
        let action;
        if (event.type === 'shock') {
          action = '<svg class="shock-bolt" viewBox="0 0 24 32" aria-hidden="true"><path d="M14 1 1 19h9l-1 12 14-20h-9z"/></svg> ' + T('cycleLog.shockDelivered');
        } else if (event.type === 'noshock') action = T('cycleLog.noShock');
        else if (event.type === 'rearrest') action = T('cycleLog.rearrest');
        else action = T('cycleLog.cycleStarted');
        const details = event.details ? ' · ' + esc(event.details) : '';
        return `<article class="cycle-log-row"><b>${label}</b><time>${eventTime}</time><p>${action}${details}</p></article>`;
      }).join('')
    : '<p>' + T('cycleLog.none') + '</p>';
  sheet(
    T('cycleLog.title'),
    priorNote + cycleRows,
  );
}

/* The Live tab screen. */
export function liveView() {
  const shocks = R.shocks(st.s);
  const medicines = liveCards().filter((card) => ['top', 'lower'].includes(card.place));
  const stopped = ['ROSC', 'Ended'].includes(st.s.phase);
  const startAction = stopped ? (st.s.phase === 'ROSC' ? 'rearrest' : 'export') : 'start';
  const startLabel = T(stopped ? (st.s.phase === 'ROSC' ? 'liveScreen.rearrestButton' : 'liveScreen.exportButton') : 'liveScreen.startButton');
  const timer = `<div class="live-dashboard">

<section class="timer-panel" id="timerPanel">` +
    `<div class="cycle-dial" id="cycleTrack">` +
    `<svg class="cycle-ring" width="100%" height="100%" aria-hidden="true">` +
    `<rect class="ring-track"/>` +
    `<rect class="ring-fill" id="progress" pathLength="120"/>` +
    `</svg>` +
    `<div class="dial-face">` +
    `<div class="dial-history">` +
    `<button class="cycle-heading" data-action="cycle-log" aria-label="${T('liveScreen.cycleLogAria')}">` +
    `<span id="cycleTitle">${st.s.cycle ? T('liveScreen.cycleTitle', { number: st.s.cycle }) : T('liveScreen.readyForCpr')}</span>` +
    `<span class="dial-shocks">` +
    `<svg class="shock-bolt" viewBox="0 0 24 32" aria-hidden="true">` +
    `<path d="M14 1 1 19h9l-1 12 14-20h-9z"/>` +
    `</svg>` +
    `<strong>${shocks}</strong>` +
    `<span>${T(shocks === 1 ? 'liveScreen.shockOne' : 'liveScreen.shockMany')}</span>` +
    `</span>` +
    `</button>` +
    `<button class="previous-shock" data-action="previous-shock" aria-label="${T('liveScreen.previousShockAria')}"><span class="ps-plus" aria-hidden="true">+</span><span class="ps-words">${T('liveScreen.previousShock')}</span></button>` +
    `</div>` +
    `<div class="dial-timing">${st.s.phase === 'Ready' && !R.started(st.s) ? startDialView() : ''}` +
    `<div class="countdown" id="cycleClock" role="timer" aria-label="${T('liveScreen.timerAria')}">${countdown(R.CYCLE)}</div>` +
    `<div class="cycle-caption" id="cycleCaption">${T('liveScreen.captionReady')}</div>` +
    `</div>` +
    `<div class="dial-actions">` +
    `<button class="unexpected-rosc" data-outcome="rosc" id="unexpectedRosc" aria-label="${T('liveScreen.unexpectedRoscAria')}" ${!['Ready', 'Active'].includes(st.s.phase) ? 'hidden' : ''}>${T('liveScreen.unexpectedRosc')}</button>` +
    (st.s.phase === 'ROSC' ? `<button class="end-button" data-action="end">${T('liveScreen.endButton')}</button>` : '') +
    (finished() ? `<button class="end-button" data-action="new">${T('liveScreen.newPatientButton')}</button>` : '') +
    `<button class="start-button" data-action="${startAction}" id="startCycle" ${st.s.phase === 'Active' ? 'hidden' : ''}>${startLabel}</button>` +
    `<button class="rhythm-check-button" data-action="rhythm-check" id="rhythmCheck" hidden>${T('liveScreen.rhythmCheckButton')}</button>` +
    `</div>` +
    `</div>` +
    `</div>` +
    `<span class="sr-only" id="cycleAlert" role="status" aria-live="polite">` +
    `</span>` +
    `</section>
`;
  const accessCards = `<div class="access-cards">` +
    `<button data-action="airway">` +
    `<svg class="equipment-icon" viewBox="0 0 32 32" aria-hidden="true">` +
    `<path d="M16 3v12m0-5-4 4m4-4 4 4M12 9C7 9 3 17 3 24c0 4 3 4 6 2l4-3V11M20 9c5 0 9 8 9 15 0 4-3 4-6 2l-4-3V11"/>` +
    `</svg>` +
    `<span>${T('liveScreen.airwayCard')}</span>` +
    `<span class="card-chevron" aria-hidden="true">›</span>` +
    `</button>` +
    `<button data-action="access">` +
    `<svg class="equipment-icon" viewBox="0 0 32 32" aria-hidden="true">` +
    `<path d="M10 3h12v17a6 6 0 0 1-12 0V3ZM8 7h16M10 13h12M13 1v4m6-4v4m-3 21v5"/>` +
    `<path d="M16 17v4"/>` +
    `</svg>` +
    `<span>${T('liveScreen.accessCard')}</span>` +
    `<span class="card-chevron" aria-hidden="true">›</span>` +
    `</button>` +
    `</div>`;
  return timer + accessCards +
    `<div class="drug-grid">${medicines.map(medicineCard).join('')}</div>
${st.s.phase === 'ROSC' ? '<button class="postrosc-main" data-action="postrosc">' + T('liveScreen.postRoscButton') + '</button>' : ''}
<div class="tools-row">` +
    `<button data-action="interventions" ${finished() ? 'disabled' : ''}>` +
    `<span aria-hidden="true">＋</span> ${T('liveScreen.airwayAccessButton')}</button>` +
    `<button data-action="note" ${finished() ? 'disabled' : ''}>${T('liveScreen.eventButton')}</button>` +
    `</div>` +
    `</div>`;
}

/* The latest checklist event (ticked or unticked) for one checklist item. */
function checkStatus(key) {
  return R.active(st.s)
    .filter((e) => e.type === 'checklist' && e.key === key)
    .at(-1);
}

/* The checklist screen. A row with no tick box is a printed section heading. */
export function checksView() {
  const list = CHECKLISTS.find((c) => c.id === st.checklist);
  const done = list.items.filter((_, i) => checkStatus(list.id + ':' + i)?.checked).length;
  const rows = list.rows.map(({ text, index }) => {
    if (index === null) return `<h3 class="check-heading" data-as-written>${esc(text)}</h3>`;
    const key = list.id + ':' + index;
    const event = checkStatus(key);
    const timestamp = event?.checked ? `<time>${time(event.at)}</time>` : '';
    return `<label class="check-item">` +
      `<input type="checkbox" aria-label="${esc(text)}" data-check="${key}" ${event?.checked ? 'checked' : ''} ${finished() ? 'disabled' : ''}>` +
      `<span>${esc(text)}${timestamp}</span></label>`;
  }).join('');
  const source = T('references.guidelineCode', { code: list.code });
  return `<button class="check-back" data-tab="${st.checkReturn}">${T('checks.back')}</button>` +
    `<div class="row"><h2>${list.label}</h2><span class="muted">${done}/${list.items.length}</span></div>` +
    `<p class="caption">${source} · ${T('checks.eachTick')}</p>` +
    `<div class="panel" style="padding:0">${rows}</div>` +
    `<a href="${list.pdf}" target="_blank" rel="noopener">${T('checks.originalLink', { source })}</a>` +
    `<p class="caption">${T('checks.disclaimer')}</p>`;
}

// Render one event; synthetic checklist summaries open their checklist instead of an edit form.
function logEntryMarkup(e) {
  const eventType = e.type === 'equipment' && ['iv', 'io'].includes(e.procedure) ? 'access' : e.type;
  const displayedTime = e.timeUnknown ? T('log.beforeApp') : time(e.at);
  const relativeTime = !R.started(st.s) && !e.timeUnknown
    ? ''
    : e.timeUnknown
    ? '<small>' + T('log.timeNotSet') + '</small>'
    : `<small>${T('log.sinceResusStart', { sign: e.at < st.s.resusStart ? '−' : '+', clock: clock(Math.abs(e.at - st.s.resusStart)) })}</small>`;
  const shockIcon = e.type === 'shock'
    ? '<svg class="shock-bolt" viewBox="0 0 24 32" aria-hidden="true"><path d="M14 1 1 19h9l-1 12 14-20h-9z"/></svg>'
    : '';
  const reviewShock = e.needsReview && !e.voided
    ? `<button class="review-shock" data-edit="${esc(e.id)}">${T('log.addTimeButton')}</button>`
    : '';
  const correction = e.correctedAt ? '<small class="caption">' + T('log.corrected') + '</small>' : '';
  const voidNotice = e.voided ? '<small class="caption">' + T('log.voided') + '</small>' : '';
  const editButton = e.synthetic
    ? `<button data-review-checklist="${esc(e.checklistId)}" aria-label="${T('log.reviewAria', { title: esc(e.title) })}">↗</button>`
    : `<button data-edit="${esc(e.id)}" aria-label="${T('log.editAria', { title: esc(e.title), time: e.timeUnknown ? T('log.timeNotSetAria') : time(e.at) })}">✎</button>`;
  return `<article data-event-type="${eventType}" class="log-entry ${e.voided ? 'void' : ''}">` +
    `<time>${displayedTime}${relativeTime}</time><div>${shockIcon}<b>${esc(e.title)}</b>` +
    `<p>${esc(e.details)}</p>${reviewShock}${correction}${voidNotice}</div>${editButton}</article>`;
}

/* The Log tab. */
export function logView() {
  const rows = logRows();
  const interventionsOnly = st.logScope === 'interventions';
  const filterHelp = interventionsOnly
    ? T('log.helpInterventions')
    : st.checklistDisplay === 'times'
      ? T('log.helpTimes')
      : T('log.helpAll');
  const entries = rows.length
    ? rows.slice().reverse().map(logEntryMarkup).join('')
    : '<p class="empty">' + T('log.noEvents') + '</p>';
  const startNote = st.s.resusStart < st.s.appStart ? T('log.beforeAppOpenedNote') : '';
  return `<div class="row"><h2>${T('log.heading')}</h2><button data-action="copy" aria-label="${T('log.exportAria')}">${T('log.exportButton')}</button></div>` +
    `<div class="log-filters"><label>${T('log.showLabel')}<select id="logScope">` +
    `<option value="all" ${st.logScope === 'all' ? 'selected' : ''}>${T('log.allEvents')}</option>` +
    `<option value="interventions" ${interventionsOnly ? 'selected' : ''}>${T('log.interventionsOnly')}</option></select></label>` +
    `<label>${T('log.checklistsLabel')}<select id="checklistDisplay" ${interventionsOnly ? 'disabled' : ''}>` +
    `<option value="items" ${st.checklistDisplay === 'items' ? 'selected' : ''}>${T('log.eachItem')}</option>` +
    `<option value="times" ${st.checklistDisplay === 'times' ? 'selected' : ''}>${T('log.startAndFinish')}</option></select></label></div>` +
    `<p class="caption log-filter-help">${filterHelp} ${T('log.exportNote')}</p>` +
    `<p class="caption">${new Date(st.s.appStart).toLocaleDateString('en-NZ')} · ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}<br>` +
    `${R.started(st.s) ? T('log.resusStartLine', { time: time(st.s.resusStart), note: startNote, phase: st.s.phase }) : T('log.notStarted')}</p>` +
    `<button class="primary" data-action="note" ${finished() ? 'disabled' : ''}>${T('log.addEventButton')}</button>${entries}`;
}

/* Redraw the whole screen for the current tab, then update clocks. Called after every change. */
export function render() {
  document.body.classList.toggle('large', st.s.largeText);
  document.body.classList.toggle('live-mode', st.tab === 'live');
  document.body.classList.toggle('guidance-mode', st.tab === 'guidance');
  document.body.classList.toggle('checklist-mode', st.tab === 'checks');
  $('headerWeight').innerHTML = weightHeader();
  $('main').innerHTML =
    st.tab === 'live'
      ? liveView()
      : st.tab === 'guidance'
        ? guidanceGrid()
        : st.tab === 'checks'
          ? checksView()
          : logView();
  document.querySelectorAll('[data-tab]').forEach((b) => {
    if (b.dataset.tab === st.tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if ($('undo')) $('undo').disabled = !st.s.undo.length;
  normalizeGuidelineReferences($('main'));
  normalizeGuidelineReferences($('headerWeight'));
  showUpdate();
  placeDial(document.querySelector('[data-dial=start]'));
  tick();
}

/* Caption is derived from the cycle; it never creates an event. */
function cycleCaption(t, on, running, due, stopped) {
  const timing = R.RULES.settings.timing;
  if (stopped) return T('liveScreen.captionRecordedAt', { time: time(st.s.end) });
  if (due) return t.late > timing.overdueShownAfterMs ? T('liveScreen.captionDueLate', { late: clock(t.late) }) : T('liveScreen.captionDue');
  if (on && !running) return T('liveScreen.captionPaused');
  if (running && t.left <= timing.prepareAtMs) return T('liveScreen.captionPrepare');
  if (running && t.left <= timing.warningAtMs) return T('liveScreen.captionWarning', { warningSeconds: timing.warningAtMs / 1000 });
  return T(running ? 'liveScreen.captionRunning' : 'liveScreen.captionReady');
}

/* Update the visible CPR cycle; the timer itself records no treatment. */
function tickCycle(t, on, running, due, stopped) {
  let clockText;
  let title;
  if (stopped) {
    const hasRosc = st.s.phase === 'ROSC';
    clockText = T(hasRosc ? 'liveScreen.clockRosc' : 'liveScreen.clockEnded');
    title = T(hasRosc ? 'liveScreen.titleRosc' : 'liveScreen.titleEnded');
  } else {
    clockText = countdown(t.left);
    title = st.s.cycle ? T('liveScreen.cycleTitle', { number: st.s.cycle }) : T('liveScreen.readyForCpr');
  }
  $('cycleClock').textContent = clockText;
  $('cycleTitle').textContent = title;
  $('cycleCaption').textContent = cycleCaption(t, on, running, due, stopped);
  const alertText = due ? T('liveScreen.cycleCompleteAlert') : '';
  if ($('cycleAlert').textContent !== alertText) $('cycleAlert').textContent = alertText;
  $('timerPanel').classList.toggle('due', due);
  $('timerPanel').classList.toggle('prepare', running && t.left > 0 && t.left <= R.RULES.settings.timing.prepareAtMs);
  $('timerPanel').classList.toggle('stopped', stopped);
  $('timerPanel').classList.toggle('ready', st.s.phase === 'Ready');
  $('progress').style.strokeDashoffset = String(
    120 * (1 - Math.max(0, Math.min(1, t.left / R.CYCLE))),
  );
  $('unexpectedRosc').hidden = !['Ready', 'Active'].includes(st.s.phase);
  $('rhythmCheck').hidden = !due;
  $('cycleTrack').hidden = false;
  $('startCycle').hidden = on;
}

/* The clock, status line and highlight of one medicine card. Status text describes the record; it never records.
   A card with a timer (adrenaline) counts down to its next dose; the others count up from the last dose. */
function tickMedicine(card, running) {
  const { drug } = card.record;
  const enabled = running && !st.s.special;
  const button = recordButton(card);
  const record = $(drug + 'Card').querySelector('.record');
  if (record.disabled !== button.disabled) record.disabled = button.disabled; // the double-tap lock has ended
  let clockText, status, attention;
  if (card.timer) {
    const { leftMs: left, every_min: minutes } = card.timer;
    clockText = left === null ? T('medicines.emptyClock') : left < 0 ? T('medicines.overdueClock', { time: clock(-left) }) : countdown(left);
    status = left === null ? T('medicines.noDoseRecorded') : T(left < 0 ? 'medicines.overdue' : 'medicines.untilReview', { minutes });
    attention = enabled && left !== null && left <= R.RULES.settings.timing.adrenalineHighlightMs;
  } else {
    const { last, total } = R.supportStats(st.s, drug);
    clockText = last ? clock(Date.now() - last.at) : T('medicines.emptyClock');
    status = total && card.record.unit === 'mL' ? T('medicines.fluidTotal', { total }) : card.doses.count ? dosesRecorded(card.doses.count) : '';
    attention = enabled && card.group === 'amiodarone' && !card.doses.complete && !card.waiting; // a dose is due
  }
  $(drug + 'Clock').textContent = clockText;
  $(drug + 'Status').textContent = enabled ? status : T('medicines.reviewInactive');
  $(drug + 'Card').classList.toggle('attention', attention);
}

/* Runs four times a second: updates clocks, cycle countdown, ring, drug timers and prompts. */
export function tick() {
  const t = R.timing(st.s);
  $('appClock').textContent = clock(t.app);
  $('resusClock').textContent = t.arrival ? '−' + countdown(t.arrival) : clock(t.resus);
  document
    .querySelector('.bottom-nav [data-checklist=arrest]')
    .classList.toggle('checklist-attention', R.checklistPrompt(st.s));
  $('appClock').classList.toggle('long-clock', t.app >= 3600000);
  $('resusClock').classList.toggle('long-clock', t.resus >= 3600000);
  if (st.tab !== 'live') return;
  if (!R.started(st.s)) followClock();
  const on = st.s.phase === 'Active',
    running = on && st.s.deadline !== null,
    due = on && t.left === 0,
    stopped = ['ROSC', 'Ended'].includes(st.s.phase);
  tickCycle(t, on, running, due, stopped);
  for (const card of liveCards()) if (card.record) tickMedicine(card, on);
}

/* The References tab (data-tab "guidance"): the checklists, the two reference pop-ups and the reversible causes. */
export function guidanceGrid() {
  const checklistButtons = CHECKLISTS
    .map((c) => `<button data-open-check="${c.id}">${T('guidance.checklistButton', { label: c.label })}</button>`).join('');
  const weight = st.s.weight ? T('weightHeader.weightKg', { weight: esc(st.s.weight) }) : T('medicines.enterWeight');
  const years = R.wholeAge(st.s.age);
  const age = years === null ? T('guidance.ageCriteria') : R.ageInWords(years);
  const causes = namedCard('reversible-causes');
  return `<h2>${T('guidance.heading')}</h2><div class="guidance-grid">${checklistButtons}` +
    `<button data-reference="rsi">${T('guidance.rsiButton')}<br><small>${weight}</small></button>` +
    `<button data-reference="tubes">${T('guidance.tubesButton')}<br><small>${age}</small></button></div>` +
    `<section class="causes-board"><h3>${causes.title}</h3><div class="card-lines">${linesMarkup(causes.lines)}</div></section>` +
    `<button class="sources-button" data-action="guidance">${T('guidance.sourcesButton')}</button>`;
}

/* The value of one table column on a card opened on request: the number, or null where the table prints none. */
const cellValue = (card, column) => card.dose.lines.find((line) => line.column === column)?.value ?? null;

/* Reference pop-ups opened from Guidance (RSI doses, tube sizes), looked up from weight or age. Opening one records
   nothing. */
export function referenceSheet(type) {
  if (type === 'rsi') return rsiSheet();
  // Tube sizes: a saved weight wins; without one, the weight is read from the age (A18).
  const fromAge = R.estimate(st.s.age);
  const known = R.validWeight(st.s.weight) || fromAge !== null || R.adultAge(st.s.age);
  const card = namedCard('tubes-lma', R.validWeight(st.s.weight) ? st.s : { ...st.s, weight: fromAge === null ? '' : String(fromAge) });
  const fromAgeCard = namedCard('weight-from-age');
  let sizes;
  if (!known) sizes = `<p>${T('referenceSheets.tubeNoAge')}</p>`;
  else if (card.dose.who === 'adult') sizes = linesMarkup(card.dose.lines);
  else {
    const [first, second] = cellValue(card, 'ettSizesMm');
    const tube = T('referenceSheets.tubeSizes', { sizes: second === undefined ? first : T('referenceSheets.tubeSizeOr', { first, second }) });
    sizes = `<p><b>${T('referenceSheets.cuffedEtt')}</b> ${tube}</p>` +
      `<p><b>${T('referenceSheets.lengthAtLips')}</b> ${T('referenceSheets.tubeLength', { cm: cellValue(card, 'ettLengthCm') })}</p>` +
      `<p>${T('referenceSheets.lma', { size: cellValue(card, 'lmaSize'), cuffMl: cellValue(card, 'lmaCuffMl') })}</p>`;
  }
  sheet(
    card.title,
    `<label>${T('referenceSheets.ageLabel')}<input id="referenceAge" type="number" inputmode="numeric" min="0" max="${R.RULES.settings.maxAgeYears}" step="1" value="${esc(st.s.age)}"></label>` +
    `<button data-save-age>${T('referenceSheets.useAgeButton')}</button>${sizes}` +
    linesMarkup(card.lines) +
    `<h3>${fromAgeCard.title}</h3><p>${R.ageBandList()}</p>${linesMarkup(fromAgeCard.lines)}`,
  );
}

/* RSI doses: the EAS 9.3 table column for this weight, then the guideline's conditions. */
function rsiSheet() {
  const card = namedCard('rsi');
  const doses = [
    ['referenceSheets.fentanylName', 'fentanylMcg', 'referenceSheets.doseMcgIv'],
    ['referenceSheets.ketamineUsualName', 'ketamineMg', 'referenceSheets.doseMgIv'],
    ['referenceSheets.ketamineReducedName', 'reducedKetamineMg', 'referenceSheets.doseMgIv'],
    ['referenceSheets.blockerName', 'blockerMg', 'referenceSheets.doseMgIv'],
  ].map(([name, column, phrase]) => {
    const dose = cellValue(card, column);
    return `<dt>${T(name)}</dt><dd>${dose === null ? T('medicines.seekAdvice') : T(phrase, { dose })}</dd>`;
  }).join('');
  const doseList = R.validWeight(st.s.weight)
    ? `<p><b>${T('weightHeader.weightKg', { weight: esc(st.s.weight) })}</b> · ${T('referenceSheets.rsiNotRecorded')}</p><dl>${doses}</dl>` +
      linesMarkup(card.dose.lines.filter((line) => line.kind === 'app')) // A26: "weight rounded up to the next column"
    : '<button class="primary" data-action="weight">' + T('referenceSheets.enterWeightButton') + '</button>';
  sheet(card.title, `${doseList}<div class="card-lines">${linesMarkup(card.lines)}</div>`);
}
