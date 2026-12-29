---
name: build-step
description: The full build method for Pocket Resus (worker, independent reviewer, full and deep tests). Use for the next step in the build queue, any approved A-table row, and any change touching doses, clinical wording, timing, triggers, recording, saved cases, the engine or the card file. Not for small or non-clinical changes (CLAUDE.md "Which route").
---

# How the build is run

Other files here, read only when needed: `release.md` (the owner has said "release"), `unattended.md` (paused).

## Roles and models
| Role | Model · effort | Notes |
|---|---|---|
| Orchestrator (you) | Opus · high | Finds the files and lines, briefs agents, reads the finished changes, runs the tests, updates docs. Writes no step code |
| Worker, routine step | Sonnet · high | Steps with an exact specification: A-rows, data moves, tools, wrappers. Reads the code |
| Worker, hard step | Opus · high (xhigh where the card says) | New designs: editor screens, rule tables, card builder, checker grammar |
| Reviewer, every step | Opus · high, fresh agent | Has not seen the worker's reasoning; works by a different method (planted faults, real browser) |

**One build** is one hard step (short design note reviewed before any code), or several related approved A-rows sharing
one comparison, one review, one re-recording and one long test. Each row still gets its own commit and its own test.

## The loop for one build
1. `node tools/session-start.mjs` if it has not run in this chat. BUSY: stop at once. Saved unfinished work: `restore`,
   run the full tests on it before believing its note, and carry on from there. **Long test:** PASSED: carry on. RUNNING:
   wait for it (`gh run watch`, in the background). FAILED or MISSING: stop and tell the owner; nothing is built on it.
2. If it says `main` has commits this branch lacks (the owner sometimes edits on GitHub), merge them first, keeping the
   branch's version of a doc where they clash and telling the owner what was on `main`.
3. Take the first step in DECISIONS.md section 5, or the rows the owner named, that are not done and not waiting for the
   owner. If none is free, stop and say so in one line.
4. `sh tools/build-progress.sh save "starting <step>"`. Before building a row that adds or moves a button, measure in real
   Chromium what a fast second tap would hit, and whether new words fit; a hazard goes to the owner first.
5. Brief the worker in a few lines: the row or card to read in DECISIONS.md (never copied), "Rules for every agent"
   below, the files and lines you found, what is expected to fail. It commits each row alone, without pushing.
   Agents run in the background; wait for the report.
6. **Compare old with new:** write each row's rules in `tests/reference/approved-differences.mjs`, as narrow as the row's
   words and from the row, not from the app. Try `compare-versions.mjs --new working --cases 249`, then
   `--new <last code commit> --record` (about 25 minutes, in the background): every recorded case, every step. Anything
   without a rule is a fault or a question; it writes the new recordings only when it passes. Read the finished changes
   (`git diff`) while it runs, commit the recordings, then `npm test` once.
7. Start the reviewer on the whole build with your results (it does not repeat those runs), the commits and the rows to
   check. It must: read every changed test for loosening and every approved-difference rule for being too wide; trace
   edited text from the rule set to the screen; plant at least 8 new faults in a scratch copy (never in the repo) and
   confirm each is caught; run a real-browser check (start, a short case, offline, slow and damaged rules file) when the
   loader, `sw.js`, screen markup or the file format changed.
8. Blocking findings go back to the same worker, then to the **same** reviewer by message. One review round; non-blocking
   findings go on the "Carried forward" list (DECISIONS.md section 8). A fix that changes a screen needs step 6 again.
9. Update DECISIONS.md (progress table, A-table, waiting list) and GUIDELINE-TRACE.md if anything clinical on screen
   changed. Put the proof in the commit message. Push (see "Git"), check that GitHub's `checks` run passed, then
   `save "IDLE: <what is next>"`. The long test (`deep`) runs on GitHub after the push: do not wait for it. Then stop.

## Rules for every agent (each brief points here)
- **The guiding principle (DECISIONS.md section 1) governs every change:** the app shows NZ EAS CPG content, as
  written, and calculates only what a guideline says. Anything clinical on screen has a row in GUIDELINE-TRACE.md.
- Branch `rules-editor` only. Never touch `main`.
- Run the relevant tests while building; the orchestrator runs the full ones. **If any test fails, stop
  and explain in plain English.** Never edit the reference recordings, never loosen or delete a test to make it pass.
- **No clinical change** unless it is an approved row in the A-table (DECISIONS.md section 7). Every other step must
  leave every screen identical to the reference (recorded screens and random-case comparisons).
- Clinical numbers and wording live only in `src/cards/nz-eas-cards.yaml` (plain data, ends with `...`); the app's own
  words only in `src/text/app-text.yaml`. `app-text.test.mjs` must keep passing.
- Ask the owner before: deleting files, installing packages, anything outside the current step.
- The app is plain static files with no build step, offline, portrait phone. Keep it that way.
- After changing any file the app ships (the `sw.js` list, or `sw.js`), run
  `node tools/set-cache-name.mjs` or the tests fail.
- Comments in plain English; the owner is a clinician. Name blocks generally (DECISIONS.md section 9, editor decision 24).
- Reports under 300 words; never paste file contents. Read only the files and line ranges named.

## Stop conditions
A failing test you cannot explain as a defect of the step and fix within the rules; any clinical
question; any design choice not settled in DECISIONS.md; an owner phone check; a release. In an
attended chat, ask the owner (plain English, full text of every option, the recommended one
first; clinical decisions one at a time). In an unattended chat, write the question
under "Waiting for the owner" in DECISIONS.md in the same form and move to a step that is not blocked, or stop.

## Saving tokens
- Long jobs run in the background with one finish signal. Never check on them in between.
- Show passes, failures and the reason for a failure, never full test output:
  `npm test 2>&1 | grep -E "^(not ok|# (pass|fail))"`, then only the failing test.
- Short briefs that point to the approved row; reports under 300 words; no agent reads docs it was not pointed to.
- Sonnet builds routine steps; the independent review stays on Opus. If Opus reports a limit: note the reset time in
  DECISIONS.md and stop. Never use a weaker reviewer to keep going.

## Git
- `git pull --rebase` fails on this branch (it replays old `main` commits). Before a push:
  `git fetch origin rules-editor`, then `git merge-base --is-ancestor origin/rules-editor HEAD`;
  if the remote has new commits, `git pull --no-rebase`, re-run the tests, then push.
- Half-finished work never goes on `rules-editor`: snapshots go to the scratch branch
  `rules-editor-wip` through `tools/build-progress.sh save`. A worker's save also marks the build
  busy, so another chat that starts meanwhile stops by itself.
- A stop hook asks for uncommitted work to be committed: commit only a tested tree.

## Orchestrator notes (keep short; replace, do not append)
- The safety net is `tests/reference/` (its README has the rule for re-recording). Run nothing heavy beside a full comparison.
- When a medicine card changes on purpose, change `tests/helpers/approved-model.mjs` too, from the A-row, not from the app.
- The fake-browser tests bypass `src/rules/load.js`: only a real browser proves the loader. The
  pre-installed Playwright Chromium and `tools/check-offline-browser.cjs` are available.
- When code moves, re-point the search texts in `tests/reference-planted-changes.test.mjs` (same kind of fault).
- When a file format changes, ask what kinds of damage the new format tolerates that the old one
  did not, and serve a damaged file to a real browser.
- Agents cannot be resumed from another chat: never end a chat mid-review. If a chat does stop
  there, the next chat fixes the noted findings and starts a fresh reviewer on the whole step.
- Typical times: worker 10 to 25 minutes, comparison with recording 25, reviewer 10 to 15, fixes 10 to 20.
