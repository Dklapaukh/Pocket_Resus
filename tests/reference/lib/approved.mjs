// Compares two versions of the app step by step and sorts every difference into "approved" (a rule in
// tests/reference/approved-differences.mjs accepts it) or "unexplained". Used by compare-versions.mjs.
import { pathToFileURL } from 'node:url';
import { playFull } from './run.mjs';
import { encodeCase } from './format.mjs';
import { SCREEN_SURFACES, SAVED_SURFACES } from './driver.mjs';
import { lines } from './textdiff.mjs';

const MAX_EDITS = 600; // more changed lines than this in one surface: reported as one unexplained block

/* The changed places between two lists of lines (Myers' method: the fewest removed and added lines).
   Returns [{ removed: [...], added: [...] }]: each entry is one unbroken run of changed lines. */
export function hunks(a, b) {
  let start = 0, endA = a.length, endB = b.length;
  while (start < endA && start < endB && a[start] === b[start]) start++;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  const x0 = a.slice(start, endA), y0 = b.slice(start, endB), n = x0.length, m = y0.length;
  if (!n && !m) return [];
  if (!n || !m) return [{ removed: x0, added: y0 }];
  const best = new Map([[1, 0]]), trace = [];
  let edits = -1;
  for (let d = 0; d <= Math.min(n + m, MAX_EDITS) && edits < 0; d++) {
    trace.push(new Map(best));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && best.get(k - 1) < best.get(k + 1)) ? best.get(k + 1) : best.get(k - 1) + 1, y = x - k;
      while (x < n && y < m && x0[x] === y0[y]) { x++; y++; }
      best.set(k, x);
      if (x >= n && y >= m) { edits = d; break; }
    }
  }
  if (edits < 0) return [{ removed: x0, added: y0 }];
  const keptPairs = []; // the lines both versions share, last first
  for (let d = edits, x = n, y = m; d >= 0; d--) {
    const was = trace[d], k = x - y;
    const from = k === -d || (k !== d && was.get(k - 1) < was.get(k + 1)) ? k + 1 : k - 1;
    const px = d ? was.get(from) : 0, py = d ? px - from : 0;
    while (x > px && y > py) { x--; y--; keptPairs.push([x, y]); }
    x = px; y = py;
  }
  const out = [];
  let i = 0, j = 0;
  for (const [x, y] of [...keptPairs.reverse(), [n, m]]) {
    if (x > i || y > j) out.push({ removed: x0.slice(i, x), added: y0.slice(j, y) });
    i = x + 1; j = y + 1;
  }
  return out;
}

/* Which rules accept this change? Tried whole first. If no rule takes it whole, it is cut into consecutive pieces that
   must each be accepted (two approved changes can touch neighbouring lines). Returns the rows used, or null. */
function acceptedBy(hunk, rules, ctx) {
  const { removed, added } = hunk;
  const one = (piece) => rules.find((rule) => (!rule.surfaces || rule.surfaces.includes(ctx.surface)) && rule.accepts(piece, ctx))?.row;
  const whole = one(hunk);
  if (whole) return [whole];
  if (removed.length * added.length > 900 || removed.length + added.length > 60) return null;
  const tried = new Map();
  const from = (i, j) => {
    if (i === removed.length && j === added.length) return [];
    const key = i + ',' + j;
    if (tried.has(key)) return tried.get(key);
    tried.set(key, null);
    for (let x = i; x <= removed.length; x++) for (let y = j; y <= added.length; y++) {
      if (x === i && y === j) continue;
      const row = one({ removed: removed.slice(i, x), added: added.slice(j, y) });
      const rest = row && from(x, y);
      if (rest) { tried.set(key, [row, ...rest]); return tried.get(key); }
    }
    return null;
  };
  return from(0, 0);
}

/* The saved session split up for comparing: the session itself, and each older copy kept for Undo. The copies repeat
   what was already compared at an earlier step, so equal pairs are looked up instead of compared again. */
function savedParts(text) {
  try {
    const { undo = [], ...session } = JSON.parse(text);
    return { session, parts: [session, ...undo].map((part) => JSON.stringify(part)) };
  } catch { return { session: null, parts: [text ?? ''] }; }
}

/* Compare the steps of one case. rules: the approved differences, each { row, surfaces?, accepts(hunk, ctx) }.
   ctx = { surface, before and after (its whole text), label (the tap), session and oldSession (the saved session now),
   memory (an empty object per case) }.
   eachStep(ctx), if given, runs first at every step, so rules can remember what was tapped before.
   Returns { counts: { row: times used }, unexplained: [{ step, label, surface, removed, added }] }. */
export function compareSteps(oldSteps, newSteps, rules, eachStep = () => {}) {
  const counts = {}, unexplained = [], memory = {}, known = new Set();
  const compare = (before, after, ctx, step) => {
    if (before === after) return;
    // A closed pop-up keeps its last content, unseen: once judged while open, it is not judged again when it closes.
    const isOpen = (text) => /\|open=true/.test(text), plain = (text) => (ctx.surface === 'sheet' ? text.replace(/\|open=(true|false)/, '') : text);
    const key = ctx.surface + '\u0000' + plain(before) + '\u0000' + plain(after);
    if (known.has(key) && isOpen(before) === isOpen(after)) return;
    let clean = true;
    for (const hunk of hunks(lines(before), lines(after))) {
      const rows = acceptedBy(hunk, rules, { ...ctx, before, after });
      if (rows) for (const row of rows) counts[row] = (counts[row] || 0) + 1;
      else { clean = false; unexplained.push({ step, label: ctx.label, surface: ctx.surface, ...hunk }); }
    }
    if (clean) known.add(key);
  };
  let saved = null, last = [];
  for (let i = 0; i < Math.min(oldSteps.length, newSteps.length); i++) {
    const was = oldSteps[i], now = newSteps[i];
    if (!saved || last[0] !== was.saved.stored || last[1] !== now.saved.stored) {
      last = [was.saved.stored, now.saved.stored];
      saved = { old: savedParts(last[0]), now: savedParts(last[1]) };
    }
    const about = { label: now.label, session: saved.now.session, oldSession: saved.old.session, memory };
    eachStep(about);
    if (last[0] !== last[1]) {
      const [a, b] = [saved.old.parts, saved.now.parts];
      if (a.length !== b.length) unexplained.push({ step: i + 1, label: now.label, surface: 'stored', removed: [`${a.length - 1} undo copies`], added: [`${b.length - 1} undo copies`] });
      // oldest copy first: a change is then judged at the point where it first happened
      for (let k = Math.min(a.length, b.length) - 1; k >= 0; k--) compare(a[k], b[k], { ...about, surface: 'stored' }, i + 1);
    }
    compare(was.label, now.label, { ...about, surface: 'label' }, i + 1);
    for (const surface of SCREEN_SURFACES) compare(was.screens[surface], now.screens[surface], { ...about, surface }, i + 1);
    compare(was.saved.jsonExport, now.saved.jsonExport, { ...about, surface: 'jsonExport' }, i + 1);
  }
  if (oldSteps.length !== newSteps.length)
    unexplained.push({ step: Math.min(oldSteps.length, newSteps.length), label: 'end of the case', surface: 'steps', removed: [`${oldSteps.length} steps`], added: [`${newSteps.length} steps`] });
  return { counts, unexplained };
}

/* Worker job: play one case on both versions, compare, and return the new version's case encoded for the recording. */
export async function compareCase(newDir, { oldDir, approvedFile }, id) {
  const { rules, eachStep } = await import(pathToFileURL(approvedFile).href);
  const was = await playFull(oldDir, id), now = await playFull(newDir, id);
  const encode = (played) => encodeCase(played.info, played.steps, SCREEN_SURFACES, SAVED_SURFACES);
  const { counts, unexplained } = compareSteps(was.steps, now.steps, rules, eachStep);
  return { ...encode(now), old: encode(was), counts, unexplainedCount: unexplained.length, unexplained: unexplained.slice(0, 20) };
}
