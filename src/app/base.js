/* Shared engine and DOM shortcuts, plus keys for the current session and its
   unreadable-data backup. Shared session state lives in st (see state.js). */
import { Resus } from '../engine/index.js';

/* The app's own words (src/text/app-text.yaml) with {gaps} filled, e.g. T('medicines.recordDose', { dose: 1, unit: 'mg' }). */
export const T = Resus.wording;

export const R = Resus,
  $ = (id) => document.getElementById(id),
  KEY = 'resus-pocket-v1',
  LAST_CASE_KEY = 'resus-pocket-v1-last-case', // the case before this one, until the next new patient
  LAST_TAP_KEY = 'resus-pocket-v1-last-tap', // time of the last tap, for the idle reset
  SOUND_KEY = 'resus-pocket-v1-sound', // 'off' when the spoken warnings are turned off on this phone
  BACKUP_KEY = 'resus-pocket-v1-unreadable-backup', // A6: raw copy of a saved session the app could not read
  REPAIRED_BACKUP_KEY = 'resus-pocket-v1-repaired-backup'; // raw copy of a saved session that was repaired on loading
