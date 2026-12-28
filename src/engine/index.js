/* Combined engine: the session record (core.js), rhythm checks and totals (rhythm-care.js) and the log filters
   (log-view.js), as the one object the app calls R. The medicine cards are in src/cards/engine.js. */
import * as core from './core.js';
import * as rhythm from './rhythm-care.js';
import * as logView from './log-view.js';
export const Resus = { ...core, ...rhythm, ...logView };
