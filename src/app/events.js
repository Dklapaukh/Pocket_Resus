/* Tap, typing and form listeners. Later owner-approved changes are marked near
   the relevant paths. Shared screen and session state lives in st (see state.js). */
import {
  administration,
  closeSheet,
  copyLog,
  dateValue,
  download,
  editEvent,
  equipmentFeedback,
  error,
  exportSheet,
  exportText,
  inRhythmFlow,
  openDrug,
  openEquipment,
  openExplainMe,
  openGuidance,
  openInterventions,
  openNote,
  openResusTime,
  openRhythm,
  openRhythmCheck,
  openSettings,
  openWeight,
  sheet,
  sheetBack,
  toggleField,
  weightChanged,
  changeCorrectionOutcome,
} from './sheets.js';
import {
  canRecord,
  commit,
  recordMedicine,
  requestWakeSilently,
  save,
  saveRhythm,
  selectRhythm,
  syncRhythm,
} from './session.js';
import { openCycleLog, referenceSheet, render, tick } from './views.js';
import { $, KEY, R, T } from './base.js';
import { fitNote, fitNotes, local, normalizeGuidelineReferences, toast } from './format.js';
import { chosenMinutes, listenToDials } from './start-dial.js';
import { listenToBack, popUpBack } from './back.js';
import { allowSound, setSound, soundBlocked, soundOn, testSound } from './sound.js';
import { reopenLastCase, startNewPatient, tapAfterIdle } from './new-case.js';
import { CHECKLISTS } from './cards.js';
import { applyUpdate } from './update.js';
import { finished, st } from './state.js';

/* One short pause (settings.tapPauseMs) after a tap changes the screen: a pop-up opens, changes or closes, another
   tab or checklist shows, or CPR starts or stops. A fast second tap then does nothing, whatever lies under the finger.
   The tabs at the bottom and the weight keypad always work: neither records anything. These listeners run first
   (capture phase); their partners at the end of this file run last. A keyboard press of a button arrives as a click too. */
let pauseStart = -Infinity, screenBefore = [];
const screenNow = () => [st.tab, st.checklist, st.s.phase, st.sheetContext];
const noteScreen = () => (screenBefore = screenNow());
const pauseIfChanged = () => {
  if (screenNow().some((part, i) => part !== screenBefore[i])) pauseStart = performance.now();
};
document.addEventListener('click', (e) => {
  allowSound();
  if (tapAfterIdle()) {
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  noteScreen();
  if (performance.now() - pauseStart >= R.RULES.settings.tapPauseMs || e.target.closest('.bottom-nav,[data-key]')) return;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);
document.addEventListener('submit', noteScreen, true);

listenToDials(save);
listenToBack(selectTab);

/* Listeners are registered here, in original order. */
/* Weight and start time forms validate before committing. */
/* Saves a weight with where it came from and its age ('' for none), logs it and closes the pop-up. */
function commitWeight(weight, source, age) {
  commit(() => {
    Object.assign(st.s, {
      weight: String(weight),
      group: weight <= R.ADULT_ABOVE_KG ? 'Child' : 'Adult',
      weightSource: source,
      age,
    });
    delete st.s.adultConfirmed;
    R.add(st.s, 'weight', T('eventTitles.weightUpdated'), T('eventDetails.weightUpdated', { weight, source }));
  }); // A55: no message (it covered the tabs); the weight at the top and the Log show it
  closeSheet();
}

/* "Use weight". A typed weight clears the age (A42); an untouched age estimate keeps its source and age. */
function saveWeight() {
  const w = $('weightInput').value;
  if (!R.validWeightEntry(w)) return error(T('errors.weight', { maxKg: R.RULES.settings.maxWeightKg }));
  const source = st.sheetContext.source;
  commitWeight(+w, source, source === T('weightSources.entered') ? '' : st.s.age);
}

/* One tap on an age button saves that age's weight (A42). The source line names the age, so no age is kept. */
function saveAgeBand(from) {
  const band = R.ageBands().find((row) => row.from === from);
  commitWeight(band.kg, T('weightSources.estimated', { age: band.words }), '');
}

function saveResusTime() {
  const { until, minutes, least } = st.sheetContext, chosen = chosenMinutes();
  if (chosen === minutes) return closeSheet(); // unchanged: the seconds stay too
  const at = chosen === least ? st.s.appStart : Math.min(st.s.appStart, until - chosen * 60000);
  commit(() => {
    const prev = st.s.resusStart;
    st.s.resusStart = at;
    R.add(
      st.s,
      'resus-time',
      T('eventTitles.resusStartCorrected'),
      T('eventDetails.resusStartCorrected', { before: new Date(prev).toISOString(), after: new Date(at).toISOString() }),
    );
  }, T('toasts.resusDurationUpdated'));
  closeSheet();
}

/* Session changes keep their validation, persistence and redraw together. */
function startCycle() {
  if (!canRecord()) return;
  commit(() => {
    const now = Date.now();
    R.begin(st.s, now);
    R.add(st.s, 'start', T('eventTitles.cycleStarted'), T('eventDetails.cycleNumber', { number: st.s.cycle }), now);
  });
  requestWakeSilently();
}

function recordRearrest() {
  if (st.s.phase !== 'ROSC') return;
  commit(() => {
    R.begin(st.s, Date.now());
    R.add(st.s, 'rearrest', T('eventTitles.rearrest'));
  });
}

function endSession() {
  commit(() => {
    const now = Date.now();
    st.s.remaining = R.timing(st.s, now).left;
    st.s.phase = 'Ended';
    st.s.deadline = null;
    st.s.end = now;
    R.add(st.s, 'end', T('eventTitles.sessionEnded'), '', now);
  }, T('toasts.sessionEnded'));
  closeSheet();
}

/* The complete export retains events and audit history, but omits the undo
   stack. The text export is built separately and follows the log filters. */
function downloadCompleteRecord() {
  const data = {
    ...st.s,
    undo: undefined,
    exportedAt: new Date().toISOString(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
  download(JSON.stringify(data, null, 2), 'application/json', 'json');
}

/* Use the browser's install prompt if available; otherwise show instructions. */
async function offerInstallation() {
  if (st.installPrompt) {
    await st.installPrompt.prompt();
    st.installPrompt = null;
  } else
    sheet(
      T('installSheet.title'),
      `<p>${T('installSheet.android')}</p>` +
      `<p>${T('installSheet.iphone')}</p>` +
      `<p class="caption">${T('installSheet.note')}</p>`,
    );
}

/* Named actions share the same order as the original click handler. */
async function handleAction(action) {
  if (action === 'rhythm-check') openRhythmCheck();
  if (action === 'start') return startCycle();
  if (action === 'rearrest') return recordRearrest();
  if (action === 'postrosc') {
    closeSheet();
    st.tab = 'checks';
    st.checklist = 'postrosc';
    st.checkReturn = 'live';
    render();
  }
  if (action === 'previous-shock' && canRecord())
    commit(() => R.addPreAppShock(st.s));
  if (action === 'sound') {
    if (!soundBlocked()) setSound(!soundOn()); // blocked: this tap has just allowed it
    render();
  }
  if (action === 'test-sound' && !(await testSound())) toast(T('toasts.soundFailed'));
  if (action === 'explain-me') openExplainMe();
  if (action === 'weight') openWeight();
  if (action === 'cycle-log') openCycleLog();
  if (action === 'resus-time') return R.started(st.s) ? openResusTime() : selectTab('live'); // before a case: the dial there
  if (action === 'settings') openSettings();
  if (action === 'large') {
    st.s.largeText = !st.s.largeText;
    save();
    render();
    openSettings();
  }
  if (action === 'guidance') openGuidance();
  if (action === 'interventions') openInterventions();
  if (action === 'airway' || action === 'access') openInterventions(action);
  if (action === 'note') {
    if (canRecord()) openNote();
  }
  if (action === 'save-weight') return saveWeight();
  if (action === 'save-resus-time') return saveResusTime();
  if (action === 'export') exportSheet();
  if (action === 'download-text') download(exportText(), 'text/plain', 'txt');
  if (action === 'download-json') downloadCompleteRecord();
  if (action === 'copy') await copyLog();
  if (action === 'end')
    sheet(
      T('endSheet.title'),
      `<p>${T('endSheet.text')}</p><button class="primary danger" data-action="confirm-end">${T('endSheet.confirmButton')}</button><button class="primary" data-close>${T('endSheet.keepButton')}</button>`,
    );
  if (action === 'confirm-end') return endSession();
  if (action === 'reopen-last') return reopenLastCase();
  if (action === 'new' && finished()) return startNewPatient(); // ended: one tap, as the case can be reopened
  if (action === 'new')
    sheet(
      T('newPatientSheet.title'),
      `<p>${T('newPatientSheet.text')}</p>` +
      `<button class="primary" data-action="export">${T('newPatientSheet.exportButton')}</button>` +
      `<button class="primary danger" data-action="confirm-new">${T('newPatientSheet.clearButton')}</button>`,
    );
  if (action === 'confirm-new') return startNewPatient();
  if (action === 'install') await offerInstallation();
  if (action === 'update-app') applyUpdate(save);
}

/* Selected tap paths keep validation and recording together. */
function undoLastAction() {
  st.s = R.undo(st.s);
  save();
  closeSheet();
  render();
  toast(T('toasts.undone'));
}

function selectTab(tab) {
  if (tab === 'checks') {
    st.checklist = 'arrest';
    st.checkReturn = st.tab === 'checks' ? 'live' : st.tab;
  }
  st.tab = tab;
  render();
  window.scrollTo(0, 0);
}

function recordOutcome(b) {
  if (!canRecord()) return;
  const outcome = b.dataset.outcome;
  if (outcome === 'rosc') openRhythm(outcome, { fromCheck: !!b.closest('#sheet') }); // nothing is recorded yet
  else if (R.startOutcome(st.s, outcome)) {
    requestWakeSilently();
    save();
    render();
    openRhythm(outcome, { after: JSON.stringify(st.s) });
  }
}

/* "‹ Back" on the rhythm pop-up (A48): take the shock or no-shock entry back, with the clock and cycle number as they
   were, and show the three choices again. ROSC has nothing to take back yet: it returns to where it was opened. Refused if the case has changed since that tap; the pop-up then loses Back. */
function backToOutcomes() {
  const ctx = st.sheetContext;
  if (ctx?.kind !== 'rhythm' || !ctx.back) return;
  if (ctx.outcome === 'rosc') return ctx.back.fromCheck ? openRhythmCheck() : closeSheet();
  const before = R.takeBackOutcome(st.s, ctx.eventId, ctx.back.after);
  if (before) {
    st.s = before;
    save();
    render();
    openRhythmCheck();
  } else if (st.s.pendingRhythm) openRhythm(st.s.pendingRhythm.outcome);
  else closeSheet();
}

/* Retain the event before a correction or void. Exclude its existing audit
   from the copy so the audit trail does not recursively contain itself. */
function auditBeforeChange(event) {
  event.audit = [
    ...(event.audit || []),
    { at: Date.now(), before: JSON.parse(JSON.stringify({ ...event, audit: undefined })) },
  ];
}

function toggleEventVoid(b) {
  commit(() => {
    const ev = st.s.events.find((x) => x.id === b.dataset.void);
    auditBeforeChange(ev);
    ev.voided = !ev.voided;
    ev.correctedAt = Date.now();
    syncRhythm();
  }, T('toasts.eventUpdated'));
  closeSheet();
  return;
}

function useWeightKey(b) {
  const input = $('weightInput'),
    k = b.dataset.key;
  if (st.sheetContext.replaceWeight && k !== '⌫') input.value = '';
  st.sheetContext.replaceWeight = false;
  input.value =
    k === '⌫' ? input.value.slice(0, -1) : (input.value === '0' ? '' : input.value) + k;
  weightChanged();
  return;
}

/* MAIN TAP HANDLER: every button on the screen is handled here, mostly by its data-action. */
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button,a[data-action]');
  if (!b) return;
  if (b.dataset.action) e.preventDefault();
  if (b.dataset.close !== undefined) {
    closeSheet();
    return;
  }
  if (b.id === 'undo') {
    undoLastAction();
    return;
  }
  if (b.dataset.tab) {
    selectTab(b.dataset.tab);
    return;
  }
  if (b.dataset.outcome) {
    recordOutcome(b);
    return;
  }
  if (b.dataset.recordRhythm) {
    selectRhythm(b.dataset.recordRhythm);
    return;
  }
  if (b.hasAttribute('data-confirm-torsades')) {
    const ctx = st.sheetContext;
    if (ctx?.kind === 'torsades-confirm' && ctx.session === st.s.id)
      saveRhythm(ctx.outcome, 'Torsades', ctx.energy, ctx.at, ctx.eventId);
    return;
  }
  if (b.hasAttribute('data-back-outcome')) {
    backToOutcomes();
    return;
  }
  if (b.hasAttribute('data-back-rhythms')) {
    const { energy, back } = st.sheetContext || {};
    openRhythm('shock', back);
    if ($('shockEnergy')) $('shockEnergy').value = energy || '';
    return;
  }
  if (b.hasAttribute('data-confirm-magnesium')) {
    if (st.sheetContext?.kind === 'repeat-magnesium') recordMedicine('magnesium', true);
    return;
  }

  if (b.dataset.drug || b.dataset.support) {
    recordMedicine(b.dataset.drug || b.dataset.support);
    return;
  }
  if (b.dataset.customDrug) {
    if (canRecord()) openDrug(b.dataset.customDrug);
    return;
  }
  if (b.dataset.drugInfo) {
    administration(b.dataset.drugInfo);
    return;
  }
  if (b.dataset.checklist) {
    st.checklist = b.dataset.checklist;
    render();
    return;
  }
  if (b.dataset.equipment) {
    if (canRecord()) openEquipment(b.dataset.equipment);
    return;
  }
  if (b.dataset.reviewChecklist) {
    st.checklist = b.dataset.reviewChecklist;
    st.checkReturn = 'log';
    st.tab = 'checks';
    render();
    return;
  }
  if (b.dataset.edit) {
    editEvent(b.dataset.edit);
    return;
  }
  if (b.dataset.void) {
    toggleEventVoid(b);
    return;
  }
  if (b.dataset.key) {
    useWeightKey(b);
    return;
  }
  const action = b.dataset.action;
  if (!action) return;
  await handleAction(action);
});

/* Typing: weight box, equipment size slider and similar inputs. */
document.addEventListener('input', (e) => {
  if (e.target.id === 'weightInput') weightChanged();
  if (e.target.dataset.size) {
    const type = e.target.dataset.size,
      unit = document.querySelector('[name=sizeUnit]:checked')?.value || 'mm',
      sizes = R.RULES.equipment.devices[type].sizes.filter((v) => type !== 'npa' || v.endsWith(unit)),
      value = sizes[+e.target.value];
    document.querySelector('#equipmentForm [name=size]').value = value;
    $('sizeRead').textContent = value + (type === 'iv' ? 'G' : '');
    equipmentFeedback(e);
  }
});

/* Log filters, checklist display choice and similar changes. */
document.addEventListener('change', (e) => {
  if (e.target.name === 'outcome' && e.target.closest('#editForm')) {
    changeCorrectionOutcome(e.target.value);
    return;
  }
  if (e.target.id === 'logScope') {
    st.logScope = e.target.value;
    render();
    return;
  }
  if (e.target.id === 'checklistDisplay') {
    st.checklistDisplay = e.target.value;
    render();
    return;
  }
  if (e.target.dataset.check) {
    const key = e.target.dataset.check,
      checked = e.target.checked,
      [id, i] = key.split(':'),
      list = CHECKLISTS.find((c) => c.id === id);
    commit(() => {
      R.add(
        st.s,
        'checklist',
        list.label,
        T(checked ? 'eventDetails.checklistChecked' : 'eventDetails.checklistUnmarked', { item: list.items[+i] }),
        Date.now(),
        { key, checked },
      );
    });
  }
  if (e.target.id === 'soundInput') {
    setSound(e.target.checked);
    render();
  }
  if (e.target.id === 'specialInput') {
    commit(() => {
      st.s.special = e.target.checked;
      R.add(
        st.s,
        'context',
        T('eventTitles.specialSituation'),
        T(st.s.special ? 'eventDetails.promptsDisabled' : 'eventDetails.promptsEnabled'),
      );
    });
  }
  if (e.target.name === 'sizeUnit') {
    const sizes = R.RULES.equipment.devices.npa.sizes.filter((v) => v.endsWith(e.target.value)),
      range = document.querySelector('[data-size=npa]');
    range.max = sizes.length - 1;
    range.value = 0;
    document.querySelector('#equipmentForm [name=size]').value = '';
    $('sizeRead').textContent = 'Not recorded';
    $('sizeRange').textContent = sizes[0] + ' – ' + sizes.at(-1);
  }
});

/* Manual entries use these event types so they join the corresponding counts
   and clocks. Other names remain general medicine events. */
function manualMedicineType(name) {
  switch (name.toLowerCase()) {
    case 'adrenaline': return 'adrenaline';
    case 'amiodarone': return 'amiodarone';
    case 'magnesium': return 'magnesium';
    default: return name.toLowerCase() === R.RULES.settings.fluidName.toLowerCase() ? 'fluids' : 'medicine';
  }
}

/* Form recording paths: validation, commit and dialog changes stay together. */
function submitDrug(form, at) {
  if (!canRecord()) return;
  const name = form.get('name').trim(),
    dose = +form.get('dose'),
    unit = form.get('unit'),
    route = form.get('route');
  if (!name || !Number.isFinite(dose) || dose <= 0 || !route)
    return error(T('errors.medicineIncomplete'));
  const type = manualMedicineType(name);
  commit(() =>
    R.add(
      st.s,
      type,
      name,
      T(form.get('notes') ? 'eventDetails.doseUnitRouteNotes' : 'eventDetails.doseUnitRoute', { dose, unit, route, notes: form.get('notes') }),
      at,
      { dose, unit, route, notes: form.get('notes') },
    ),
  );
  closeSheet();
}

function submitEquipment(form, at, submitEvent) {
  if (!canRecord()) return;
  const type = st.sheetContext.type,
    data = Object.fromEntries(form);
  if (data.side && data.site) data.site = data.side + ' ' + data.site;
  const confirmed = form.getAll('confirmation');
  if (
    type === 'intubation' &&
    data.size &&
    (!Number.isFinite(+data.size) || +data.size <= 0 || +data.size > R.RULES.equipment.maxTubeSizeMm)
  )
    return error(T('errors.tubeSize'));
  const parts = Object.entries(data)
    .filter(([k, v]) => !['at', 'confirmation', 'sizeUnit', 'side'].includes(k) && v)
    .map(([k, v]) => T('eventDetails.equipmentField', { key: k, value: v }));
  if (!data.size) parts.unshift(T('eventDetails.sizeNotRecorded'));
  if (type === 'intubation')
    parts.push(
      confirmed.length ? T('eventDetails.confirmedWith', { methods: confirmed.join(', ') }) : T('eventDetails.confirmationNotRecorded'),
    );
  commit(() =>
    R.add(st.s, 'equipment', R.RULES.equipment.devices[type].name, parts.join(' · '), at, {
      procedure: type,
      equipment: { ...data, confirmation: confirmed },
    }),
  );
  closeSheet();
  if (type === 'laryngoscopy' && submitEvent.submitter?.value === 'intubation') openEquipment('intubation');
}

function submitNote(form, at) {
  if (!canRecord()) return;
  const text = form.get('text').trim();
  if (!text) return error(T('errors.eventEmpty'));
  commit(() => R.add(st.s, 'note', T('eventTitles.note'), text, at, {}));
  closeSheet();
}

function submitCorrection(form, at) {
  const event = st.s.events.find((x) => x.id === st.sheetContext.id);
  if (event.preApp && at >= st.s.appStart) return error(T('errors.timeBeforeApp'));
  // pause and resume: only in cases saved by versions up to 28 October 2026 (they had a Pause button).
  if (
    ['start', 'pause', 'resume', 'rearrest', 'end', 'rosc'].includes(event.type) &&
    local(at) !== local(event.at)
  )
    return error(T('errors.stateChangeTime'));
  const dose = form.has('dose') ? +form.get('dose') : null;
  if (form.has('dose') && (!Number.isFinite(dose) || dose <= 0))
    return error(T('errors.doseNotPositive'));
  if (form.has('energy') && R.invalidEnergy(form.get('energy'))) return error(T('errors.energy'));
  commit(() => {
    auditBeforeChange(event);
    event.at = at;
    if (form.has('details')) event.details = form.get('details');
    if (event.type === 'equipment') delete event.equipment;
    event.correctedAt = Date.now();
    if (event.preApp) {
      event.needsReview = false;
      if (form.get('at')) delete event.timeUnknown;
    }
    // A48: a shock turned into a no-shock cycle or back. The time, the CPR clock and the cycle number stay.
    if (form.has('outcome') && form.get('outcome') !== event.type) {
      event.type = form.get('outcome');
      event.title = T('rhythmCheckTitles.' + event.type);
      event.energy = '';
      if (st.s.pendingRhythm?.id === event.id) st.s.pendingRhythm.outcome = event.type;
    }
    if (form.has('rhythm')) event.rhythm = form.get('rhythm');
    if (form.has('dose')) {
      event.dose = dose;
      event.unit = form.get('unit');
      event.route = form.get('route');
      event.details = T(event.notes ? 'eventDetails.doseUnitRouteNotes' : 'eventDetails.doseUnitRoute', { dose, unit: event.unit, route: event.route, notes: event.notes });
    }
    if (form.has('energy')) event.energy = form.get('energy');
    if (['shock', 'noshock', 'rosc', 'rhythm'].includes(event.type))
      event.details = R.rhythmDetails(event.type, event.rhythm, event.energy);
    syncRhythm();
  }, T('toasts.eventCorrected'));
  closeSheet();
}

/* Each recognized form validates its time before its specific recording path. */
document.addEventListener('submit', (submitEvent) => {
  const formId = submitEvent.target.id;
  if (!['drugForm', 'equipmentForm', 'noteForm', 'editForm'].includes(formId)) return;
  submitEvent.preventDefault();
  const form = new FormData(submitEvent.target),
    at = dateValue(form);
  if (at === null) return;
  if (formId === 'drugForm') return submitDrug(form, at);
  if (formId === 'equipmentForm') return submitEquipment(form, at, submitEvent);
  if (formId === 'noteForm') return submitNote(form, at);
  if (formId === 'editForm') return submitCorrection(form, at);
});

/* App returns to the foreground: refresh clocks and wake lock. */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    tick();
    if (st.s.phase === 'Active') requestWakeSilently();
  }
});

/* Keep the browser's install offer so Settings can trigger it. */
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  st.installPrompt = e;
});

/* Another tab changed the saved session: load it here too. */
window.addEventListener('storage', (e) => {
  if (e.key !== KEY || !e.newValue) return;
  try {
    // Same check as at start-up (missing parts filled, comma weight converted); unusable data is ignored.
    const restored = R.restoreSaved(JSON.parse(e.newValue));
    if (restored) {
      st.s = restored.session;
      closeSheet();
      render();
      toast(T('toasts.otherTab'));
    }
  } catch {}
});

/* The phone's Back gesture / Escape while a pop-up is open: one step back (back.js has the rest of the app). */
$('sheet').addEventListener('cancel', (e) => {
  e.preventDefault();
  popUpBack();
});
/* Some phones close it on a second Back gesture whatever the app says: show the rhythm step again, or take the step back. */
$('sheet').addEventListener('close', () => {
  if (!st.sheetContext || $('sheet').open) return; // closed by the app itself
  if (inRhythmFlow()) $('sheet').showModal();
  else sheetBack();
});

/* First digit typed replaces the old weight instead of adding to it. */
document.addEventListener('beforeinput', (e) => {
  if (e.target.id !== 'weightInput' || st.sheetContext?.kind !== 'weight') return;
  if (st.sheetContext.replaceWeight && e.inputType?.startsWith('insert')) {
    e.target.value = '';
    e.target.setSelectionRange(0, 0);
  }
  st.sheetContext.replaceWeight = false;
});

/* Tap outside the equipment / interventions pop-up closes it. */
$('sheet').addEventListener('click', (e) => {
  if (e.target !== $('sheet') || !['equipment', 'interventions'].includes(st.sheetContext?.kind))
    return;
  const r = $('sheet').getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    closeSheet();
});

/* Grow note boxes as they are typed in. */
document.addEventListener('input', (e) => {
  if (e.target.matches('#sheet textarea')) fitNote(e.target);
});

/* Opening an optional-entry section resizes its note boxes. */
document.addEventListener(
  'toggle',
  (e) => {
    if (e.target.matches('details.optional-entry') && e.target.open) fitNotes();
  },
  true,
);

/* References-screen taps: open a checklist or reference sheet, save an age, cannula gauge. */
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.openCheck) {
    st.checklist = b.dataset.openCheck;
    st.checkReturn = 'guidance';
    st.tab = 'checks';
    render();
    window.scrollTo(0, 0);
  }
  if (b.dataset.reference) referenceSheet(b.dataset.reference);
  if (b.hasAttribute('data-age-band')) return saveAgeBand(Number(b.dataset.ageBand));
  if (b.hasAttribute('data-save-age')) {
    const typed = $('referenceAge').value.trim();
    // A17: an empty box, a non-number or a negative age saves nothing; the pop-up shows what applies without it
    if (typed === '' || !(Number(typed) >= 0)) return referenceSheet('tubes');
    const age = R.wholeAge(typed); // A25: whole years only
    if (age === null) return error(T('errors.age'));
    commit(() => (st.s.age = String(age)));
    referenceSheet('tubes');
  }
  if (b.dataset.gauge) {
    const slider = document.querySelector('[data-size=iv]');
    slider.value = b.dataset.gauge;
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  }
});

/* Switching laryngoscopy between video and direct changes the blade size choices. */
document.addEventListener('change', (e) => {
  if (e.target.name === 'method' && st.sheetContext?.type === 'laryngoscopy') {
    const blades = R.RULES.equipment.blades,
      methods = R.RULES.equipment.forms.laryngoscopy.methods,
      sizes = blades[e.target.value === methods[0] ? methods[0] : methods[1]];
    $('bladeChoices').innerHTML = toggleField('size', R.RULES.equipment.forms.laryngoscopy.bladeQuestion, sizes);
    const row = $('bladeChoices').firstElementChild;
    row.classList.add('entry-row');
    row.insertAdjacentHTML('beforeend', '<span class="row-confirm" aria-hidden="true">✓</span>');
  }
});

/* Last: start the short pause if this tap or form changed the screen (see the top of this file). */
document.addEventListener('click', pauseIfChanged);
document.addEventListener('submit', pauseIfChanged);
