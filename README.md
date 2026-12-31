# Pocket Resus: developer starting point

Pocket Resus is a static, phone-oriented cardiac arrest support app. The live
page is `index.html`; it loads `src/app/main.js`. No build is needed to serve
the app. Serve the repository over localhost (rather than opening the HTML as
a file) to exercise modules and offline features. Do not use real patient data
while developing or testing.

Where things are:
- [DECISIONS.md](DECISIONS.md): the guiding principle, every owner decision and
  ruling, the current state, the build queue, what waits for the owner and the
  A-table of approved changes. Read its sections 4 to 7 first in any new chat.
- [GUIDELINE-TRACE.md](GUIDELINE-TRACE.md): the trace from every clinical value
  on screen to its guideline and page, with the deviations list.
- This README: tests, the code map and saved-session recovery.
- [CLAUDE.md](CLAUDE.md): the working rules. The step-by-step build and release method is in
  `.claude/skills/build-step/`.
- [CARDS-DESIGN.md](CARDS-DESIGN.md): the format of the clinical file.
- Clinical numbers and wording live only in the card file, `src/cards/nz-eas-cards.yaml`.

Old references in code and commit messages: "doc 06", "doc 07" and "doc 18" are
now DECISIONS.md; "doc 11" is GUIDELINE-TRACE.md; "doc 10", "doc 17" and
"doc 19" are this README, whose build method is now the `build-step` skill.

## Tests

Install the dependencies from `package-lock.json` with `npm ci`, then run
`node --test --test-concurrency=2 --test-reporter=dot 'tests/*.test.mjs'`.
These packages are for development and testing; the app does not
need a build step. Use a checkout that preserves LF line endings: several
baseline tests intentionally compare source text and file hashes. On Windows,
for a fresh clone use `git -c core.autocrlf=false clone <repository URL>`.

The automated suite includes behaviour and regression checks, but does not
replace clinical review or real-device checks of layout, offline operation,
installation, clipboard, wake lock and background timing. Do not update a
reference recording or weaken a test merely to make a change pass.

`tests/reference/` holds the wider safety net (recorded screens and saved
sessions for thousands of generated cases; read `tests/reference/README.md`).
`npm run test:release` replays the first part (before patient use, not in `npm test`); `npm run test:deep` replays all of it
(about 9 minutes). Never edit a recording or re-record to make a test pass.

For an additional local desktop-browser check, run
`node tools/check-offline-browser.cjs` with Playwright available to Node and
Chrome installed. It starts a temporary localhost server, uses test data and
an accelerated clock, then checks offline reload and session recovery. This
is not a substitute for testing an installed app on a phone.

## GitHub checks and the preview

`.github/workflows/checks.yml` runs `npm test` on every push of code (pushes of only `.md` files are skipped). When the
tests pass it publishes the website: `main` as the live app, `rules-editor` as the preview at
https://dklapaukh.github.io/Pocket_Resus/preview/. It relies on Settings > Pages > Source being "GitHub Actions", and on
the same file being on `main`, because GitHub publishes only from there.

`tools/build-preview.mjs` makes the preview copy. It has its own saved cases and offline files, and a red strip,
"PREVIEW: not for patient care"; the app's own files are not changed. `tests/preview-copy.test.mjs` guards this.

## Code map
This map describes the current implementation, not clinical authorisation. NZ EAS source
documents and recorded clinical decisions remain authoritative; verify sources and applicability
before changing any clinical rule.

### Follow a user action
1. `index.html` loads `src/app/main.js`. The main module imports `events.js`,
   draws the screen, starts the display tick and starts `update.js` (registers the service worker, "Update now" bar).
2. `src/app/events.js` receives taps and form submissions. `sheets.js` builds
   and manages dialogs. `session.js` coordinates many actions and saves.
3. `state.js` holds `st.s`, the saved patient session, separate in-memory
   screen state, and selectors for the active session. `session.js` saves
   `st.s` to browser storage. A visible card or reference is not itself a
   recorded administration.
4. `src/cards/engine.js` decides which cards show, with what dose, and whether a dose can be recorded now
   (`recordState`). `src/app/cards.js` turns a card into words and markup for the screens and pop-ups.
   `src/engine/core.js` holds the session record, weight and age checks, clocks and undo;
   `src/engine/rhythm-care.js` the two-step rhythm check; `log-view.js` derives log entries.
5. `views.js` renders screens and updates clocks. `format.js` provides display formatting; `data.js` holds the
   tutorial slides. The three data files are read at start-up by `src/rules/load.js` and `parse.js`.

The app uses shared state. Read the call sites
before moving a function: a display function can also update screen-only state,
and recording has persistence and redraw side effects.

The main app module dependencies now run in one direction: event and session
actions call views and sheets; views call sheets; views and sheets read state,
formatting and fixed data. Clinical decisions live in the card file and its engine (`src/cards/`); state.js holds screen memory so views
do not need to import session actions just to render. `events.js` connects the
modules to browser events. Shared state and side effects still matter: this
graph is a tracing aid, not a claim that every function is pure.

`sw.js` explicitly lists the modules to cache for offline use. Adding or
renaming a module also requires a deliberate offline-cache and update review;
changing imports alone can leave an installed offline app incomplete. The card checker, the guideline text and the file
writer are not in the list: the phone never loads them.

### Where to trace important behaviour
| Question | Start here | Notes |
| --- | --- | --- |
| CPR cycle | `core.js`: `CYCLE`, `timing`, `begin`; `views.js`: `tick` | Deadlines derive from recorded times. Check background and reload behaviour on real devices. |
| Which medicine card shows, its dose, clock and lock | the card in `nz-eas-cards.yaml`; `cards/engine.js`: `cardsNow`; `views.js`: `medicineCard`, `tickMedicine` | Suggested values and actually recorded interventions are different. |
| The phone's Back | `back.js`; pop-ups under a pop-up: `sheetBack` in `sheets.js` | Each tap adds a spare history step; Back uses one and goes one step back in the app |
| Spoken warnings | `sound.js`, `sounds/` | Queued on the phone's sound clock at the start of each cycle; off is remembered per phone |
| Start of the case and both clocks | `core.js`: `started`, `startClocks`, `setStartDial`; `start-dial.js` | Clocks wait for Start CPR or the first record; a weight, previous shock or special situation tick does not start them |
| New patient, idle reset, reopen | `new-case.js`; `settings.idleResetMs` | Last case kept under `resus-pocket-v1-last-case`; last tap under `resus-pocket-v1-last-tap` |
| Whether a dose can be recorded now | `cards/engine.js`: `recordState`; `app/cards.js`: `recordButton`; `session.js`: `recordMedicine` | One check draws the button and guards the recording. Manual entry ("Different dose") follows a separate path. |
| Shock energy, weight, age | `views.js`: `weightHeader`; `core.js`: `validWeightEntry`, `estimate`, `ageBands`; `cards/engine.js`: `patientNow` | New entries are whole kg and whole years; an older saved decimal weight still works. |
| Rhythm and shock recording | `rhythm-care.js`: `startOutcome`, `completeOutcome`; `session.js`: `saveRhythm` | A previous shock can lack an actual time; do not invent one. Corrected and voided events affect derived state. |
| Recovery and storage | `core.js`: `restoreSaved`; `state.js`, `events.js` (other tab), `session.js`: `save`, `main.js` | Incomplete saves are filled in and comma weights converted (raw copy under the repaired-backup key). Only one unreadable raw backup is kept. The warning does not provide an in-app restore tool. |
| Log and export | `src/engine/log-view.js`, `sheets.js`: `logRows`, `exportText`, `events.js`: `downloadCompleteRecord` | Text uses log filters; complete JSON retains events and audit but leaves out undo snapshots. A display filter is not a clinical event. |

The source references above identify where to investigate; they are not an
exhaustive source-to-rule audit or evidence of independent clinical validation.
`GUIDELINE-TRACE.md` traces each clinical value to its guideline page;
DECISIONS.md holds the guiding principle and owner decisions.

### Engine and data files
| File | What it holds |
|---|---|
| `src/cards/nz-eas-cards.yaml` | Every clinical number and sentence, with its guideline and page |
| `src/text/app-text.yaml`, `equipment.yaml` | The app's own words and settings; devices, sizes and form choices that can be recorded. Not clinical |
| `src/rules/load.js`, `parse.js`, `write.js` | Loader, strict YAML reader, writer (for the editor; not shipped to phones) |
| `src/cards/engine.js` | Which cards show now and everything on them; holds no clinical value |
| `src/cards/check.js`, `guideline-text.json` | Card checker and the packaged PDFs' text, page by page (`node tools/extract-guideline-text.mjs`; re-run when a PDF changes). Tests only |
| `src/engine/core.js`, `rhythm-care.js`, `log-view.js`, `index.js` | Session record, clocks, undo (10 steps), saved-session repair; rhythm checks; log filters; the combined `R` object |

How correctness is proven: the card checker and `cards-rule-file` (every sentence and table value against the PDF text);
the engine tests (`cards-engine`, one file per A-row); `screens-cards`, which also compares every medicine card drawn with
an independent statement of the approved behaviour (`tests/helpers/approved-model.mjs`); `tests/reference/` (thousands of
recorded cases, read its README) and its planted faults; `app-text` (no clinical value or sentence typed into code).
`tests/fixtures/original-checklists.js` is the first version's checklist list, frozen: a tick saved then must still mark
the same item.

### Session storage and recovery
`st.s` is the in-memory session; `save` writes it as JSON under
`resus-pocket-v1`. A `commit` snapshots the session, performs the change,
attempts to save, redraws and may show a message. A failed storage write shows
the storage warning; `commit` does not roll the in-memory change back.

Start-up and updates from another tab use one check, `restoreSaved` in `src/engine/core.js`:
- A version 1 save with an event list and a start time is loaded. Any missing part is filled with
  the new-session default; recorded events and audit history are never changed.
- A valid comma weight ("15,5") is converted to a decimal point. Undo copies get the same
  treatment; an unusable undo copy is dropped.
- When a repair was made, the raw save is kept under `resus-pocket-v1-repaired-backup`. No message
  is shown. A complete, normal save is loaded untouched.
- A save that fails the check is copied to `resus-pocket-v1-unreadable-backup` (A6: one copy only,
  with a short message, no restore screen) and a new case starts.

Test: `tests/step2-saved-session-repair.test.mjs`. The app has a JSON export but no import.

Before changing recovery: work from real historical save formats (fictional or de-identified
data), keep the original record, make recovery visible rather than silently replacing a session,
and test start-up, cross-tab and undo together, including storage-write failures.

### Example traces
- **Suggested versus recorded medicine:** `cardsNow` returns the adrenaline card with its dose for this patient;
  `medicineCard` in `views.js` draws it. A tap reaches `recordMedicine` in `session.js`, which asks `recordState` again
  before `commit` adds an event. Manual entry instead uses `openDrug` and `submitDrug`; `manualMedicineType` maps
  recognised names to event types used by the counts and clocks. Opening a reference or form records nothing.
- **Rhythm and the lower cards:** `startOutcome` records the outcome before the rhythm is chosen (`recordOutcome` in
  `events.js`); `selectRhythm` and `saveRhythm` complete it; the cards' `latest_rhythm` conditions then decide what shows.
- **Correction and audit:** `editEvent` builds the form, and
  `submitCorrection` validates it, retains the earlier event in audit,
  updates fields and synchronizes rhythm inside `commit`. The separate
  `toggleEventVoid` changes void status. Both use `auditBeforeChange` to
  retain the earlier event without nesting its existing audit history.
- **Elapsed cycle:** `R.timing` derives remaining time from the stored
  timestamps; `tick`, `tickCycle` and `tickMedicine` update the display.
  A timer reaching zero does not call an event-recording function.
- **Startup and offline:** `state.js` loads or replaces the saved session;
  `main.js` starts rendering and registers `sw.js`. The worker's explicit
  asset list enables offline caching after installation. The list and a
  simulated offline install/fetch path are tested; they cannot establish
  device behavior. A storage event from another tab is handled in
  `events.js`, which replaces the active in-memory session and redraws.
  Undo restores a snapshot through `R.undo` and then saves it (see "Session storage and recovery").

### Safe refactoring
- Engine changes must keep the reference recordings (`tests/reference/`), the A-row tests
  and `tests/screens-cards.test.mjs` passing.
- Keep the handling of `pause`, `resume` and `cause` events. Versions up to 28 October 2026 had a Pause button and saved
  under the same storage key, so a case saved then can still be open on a phone. No version in the git history offered a
  way to mark a cause as treated; versions before it (v1 to v6) may have.
- Run the full suite before and after a coherent change. Read failing tests;
  do not re-record reference outputs to hide differences.
- Keep event occurrence, displayed suggestions, clinical actions actually
  recorded, corrections and undo distinct. Preserve offline and storage paths.
- A rule set for another service needs its own packaged guideline, citations, checks and
  scenario tests (DECISIONS.md section 9).
