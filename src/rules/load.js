/* RULES LOADER: gives the engine and the app the rule set (RULES) read from the three data files (see parse.js).

   On a phone the files are fetched next to the app (and come from the offline copy when there is no signal: see
   sw.js). The tests read them from disk. Either way the same reader (parse.js) builds the rule set. If any file
   cannot be read, one plain message is shown on the page and the app does not start. This file holds no clinical
   numbers or wording. */
import { FILES, parseRules, rulesProblemMessage } from './parse.js';

const urlOf = (kind) => new URL('../../' + FILES[kind].path, import.meta.url);

async function readText(kind) {
  if (typeof document === 'undefined' && globalThis.process?.versions?.node) { // the Node tests
    const moduleName = 'node:fs/promises'; // held in a variable so no phone-side bundle tries to include it
    return (await import(moduleName)).readFile(urlOf(kind), 'utf8');
  }
  const response = await fetch(urlOf(kind));
  if (!response.ok) throw new Error('the file ' + FILES[kind].path + ' could not be fetched (status ' + response.status + ').');
  return response.text();
}

function showRulesProblem(error) {
  if (typeof document === 'undefined') return;
  const box = document.createElement('div');
  box.id = 'rulesProblem';
  box.setAttribute('role', 'alert');
  box.style.cssText = 'padding:24px 16px;font:18px/1.4 system-ui,sans-serif;color:#7a1010;background:#fff;';
  box.textContent = rulesProblemMessage(error);
  document.body.replaceChildren(box);
}

let loaded;
try {
  const [cards, text, equipment] = await Promise.all(['cards', 'text', 'equipment'].map(readText));
  loaded = parseRules({ cards, text, equipment });
} catch (error) {
  showRulesProblem(error);
  throw error; // stops every module that needs the rules, so the app does not start
}
export const RULES = loaded;
