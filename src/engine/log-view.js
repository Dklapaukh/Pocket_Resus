/* LOG VIEW: which events the log screen and text export show. Both use the same filters. */
import { RULES } from '../rules/load.js';
import * as R from './core.js';

/* Event types shown under the "Interventions only" filter (the list is in src/text/app-text.yaml). */
const interventionTypes = () => new Set(RULES.settings.interventionEventTypes);

/* Summary rows for the "times" checklist display: when each checklist was started, reopened
   and finished. Checklist events have a key like "<list id>:<item number>". */
export function checklistTimes(events, lists) {
  const rows = [];
  for (const list of lists) {
    const checkedItems = new Map();
    let started = false;
    let complete = false;
    const listEvents = events.filter((event) => event.type === 'checklist' && event.key?.startsWith(list.id + ':'));
    for (const event of listEvents) {
      const index = Number(event.key.split(':')[1]);
      if (!Number.isInteger(index) || index < 0 || index >= list.items.length) continue; // not a real item
      const addRow = (kind, details) => rows.push({
        id: event.id + ':' + kind,
        type: 'checklist-summary',
        title: R.wording('checklistSummary.title', { label: list.label, kind: R.wording('checklistSummary.' + kind) }),
        details,
        at: event.at,
        synthetic: true,
        checklistId: list.id,
      });
      if (!started && event.checked) {
        addRow('started', R.wording('checklistSummary.firstItemChecked'));
        started = true;
      }
      if (complete && !event.checked) {
        addRow('started', R.wording('checklistSummary.reopened'));
        complete = false;
      }
      checkedItems.set(index, !!event.checked);
      if (started && !complete && list.items.every((_, i) => checkedItems.get(i))) {
        addRow('finished', R.wording('checklistSummary.allItemsChecked', { count: list.items.length }));
        complete = true;
      }
    }
  }
  return rows;
}

/* Log rows in time order.
   scope 'interventions' = treatment events only, plus causes marked treated (versions up to early November 2026
   could record a cause; a case saved then can still be open on a phone);
   checklists 'times' = replace individual checklist ticks with start/finish summary rows;
   includeVoided = also show voided events. */
export function logEntries(session, lists, { scope = 'all', checklists = 'items', includeVoided = true } = {}) {
  const activeEvents = R.active(session).slice().sort((a, b) => a.at - b.at);
  const events = includeVoided ? session.events : activeEvents;
  if (scope === 'interventions') {
    const interventions = interventionTypes();
    return events
      .filter((event) => interventions.has(event.type) || (event.type === 'cause' && event.status === 'treated'))
      .slice()
      .sort((a, b) => a.at - b.at);
  }
  const rows = checklists === 'times'
    ? [...events.filter((event) => event.type !== 'checklist'), ...checklistTimes(activeEvents, lists)]
    : events.slice();
  return rows.sort((a, b) => a.at - b.at);
}
