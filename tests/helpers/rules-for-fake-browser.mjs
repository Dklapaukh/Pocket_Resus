// The fake browser (jsdom) runs the app as one bundled script, and such a script cannot "await" the data files the
// way a phone does. So when the app is bundled for the fake browser, the loader (src/rules/load.js) is left out of
// the bundle, and the fake browser hands the app the rule set instead: built from the three data files of the app
// folder being run, with the SAME reader the phone uses (src/rules/parse.js). A temporary copy with one planted edit
// therefore gets its own edited rules. The real loader (fetch, offline, error message) is tested by
// tests/rules-loader.test.mjs.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { FILES, parseRules } from '../../src/rules/parse.js';

// Add to the esbuild options for every fake-browser bundle.
export const rulesBundleOptions = { external: ['*/rules/load.js'] };

// Reads the text of the three data files of an app folder: { cards, text, equipment }.
export const readDataFiles = (appDir) => Object.fromEntries(Object.entries(FILES).map(([kind, { path: file }]) => [kind, readFileSync(path.join(appDir, file), 'utf8')]));

// Called by openApp just before the app script runs.
export function giveRulesToWindow(window, appDir) {
  const RULES = parseRules(readDataFiles(appDir));
  window.require = () => ({ RULES });
}
