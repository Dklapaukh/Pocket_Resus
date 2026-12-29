# Pocket Resus: rules for Claude

**Start:** `node tools/session-start.mjs`, unless "Session start:" lines are already in this chat. If it says BUSY, CANNOT
TELL or UNFINISHED WORK, or the long test FAILED, stop and tell the owner (the `build-step` skill picks unfinished work up). Work only on `rules-editor`; push tested work there without asking. When you start changing files run
`sh tools/build-progress.sh save "<what>"`; after your last push, `save "IDLE: <what is next>"`.

**Protected principles**
- Clinical numbers and wording live only in the card file, `src/cards/nz-eas-cards.yaml`.
- The app shows only what the NZ EAS CPGs say and calculates only what a guideline says to calculate. A specific
  guideline beats a general one; a printed dose beats a calculated one (`DECISIONS.md` section 1).
- Every clinical item has a row in `GUIDELINE-TRACE.md` (guideline number and page), with deviations listed.
- Never change a dose, energy, timing, wording or clinical behaviour unless the owner approved that exact change as a row
  in the A-table (`DECISIONS.md` section 7). One change at a time, each with its own test.
- Never edit a reference recording or loosen a test to make it pass. A failure you cannot explain: stop, say so plainly.

**Which route**
- **Full** (`build-step` skill): anything touching doses, clinical wording, timing, triggers, recording, saved cases, the
  engine, the card file, or how the app loads or works offline (`sw.js`, `src/rules/`). If unsure, it is full.
- **Middle:** a bigger non-clinical change (a new screen, tutorial, tools). Build it without a worker agent, then one
  independent review by a fresh agent before pushing.
- **Quick:** a small non-clinical edit (colour, spacing, a label). No worker or reviewer agents. Several go in one push.
- Quick or middle change that alters a recorded screen: re-record only as `tests/reference/README.md` "The rule" allows.

**Tests**
- While building, run only the relevant ones (`node --test tests/<name>.test.mjs`); `npm test` once before pushing.
- The long test (`test:deep`, every recorded case) runs on GitHub after each code push; do not wait for it. A release, and the next
  build, need `node tools/deep-result.mjs` to say PASSED for that exact version.
- Notes-only changes (`.md`) skip tests, unless a test reads that file (none does today).
- After changing a shipped file run `node tools/set-cache-name.mjs`. GitHub runs `npm test` on every code push; a pass on
  `rules-editor` updates the preview, https://dklapaukh.github.io/Pocket_Resus/preview/.

**Going live:** `main` is the live app. Push nothing to it until the owner says "release" (then the skill's `release.md`).

**With the owner** (a clinician, not a programmer)
- Explain simply, keep replies short. Show the full text of every option, the recommended one first.
- Ask related questions together in one message, but clinical decisions one at a time.
- A new look: show 2 or 3 pictures first and build the one chosen.
- Ask before deleting files, installing packages or going outside the task. Otherwise carry on without checkpoints.
- End each chat with anything the owner must do, in exact steps. When the topic changes, suggest a new chat with a
  ready-to-paste prompt naming only the files it needs.

**Reading and writing**
- Read only what the task needs: `DECISIONS.md` sections 4 to 7 for state, queue and approvals; `README.md` for the code map.
  Never read `tests/reference/*.json` whole (use `node tests/reference/show.mjs <case>`).
- Notes hold what is true now: rewrite a line, add no history. Comment what each function does; keep values likely to
  change in the YAML files (cards; app text and settings in `src/text/`).
