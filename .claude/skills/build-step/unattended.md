# Running unattended (paused: read only if the owner turns it back on)
When it is on, the scheduled task "Pocket Resus build" starts a fresh Opus chat every 3 hours with the prompt
below. To change it, update the task and this file together. An unattended chat never pushes to
`main` and never makes a clinical or design choice. It may re-record the reference recordings
(owner decision 19) only when the what-changed report shows that every difference belongs to an
approved A-row or cards step and the reviewer has no blocking findings: commit the change, then
`node tests/reference/record.mjs --commit <it>`, check the recordings differ only where the report
said, run `npm test` and the deep run, and commit the recordings.

```
Continue the Pocket Resus build (github.com/Dklapaukh/Pocket_Resus). This is an UNATTENDED run started by a schedule: the owner is not watching and cannot answer questions now.

1. Attach the repo with push access (owner Dklapaukh, repo Pocket_Resus), clone it, fetch and check out branch `rules-editor`, run `npm ci`.
2. FIRST run `node tools/session-start.mjs`. If it prints BUSY, another chat is already working: stop immediately, do nothing else, and say so in one line.
3. Read `CLAUDE.md`, then `DECISIONS.md` sections 4 to 8, then the `build-step` skill (`.claude/skills/build-step/SKILL.md`) and its `unattended.md`. Read `GUIDELINE-TRACE.md` and DECISIONS.md sections 1 to 3 and 9 only where the step card says so.
4. If DECISIONS.md shows that every remaining step is waiting for the owner, stop at once and say so in one line.
5. Otherwise act as the orchestrator in the `build-step` skill and follow "The loop for one step" exactly, for ONE step: the first step in the progress table in DECISIONS.md section 5 that is not done and not waiting for the owner (or the saved unfinished work, if the check in step 2 reported any). Use the worker and reviewer models and effort levels in the skill.
6. Limits: never push to `main`; never make a clinical or design decision (write it under "Waiting for the owner" in DECISIONS.md with the full text of every option and one recommendation); re-record the reference recordings only as `unattended.md` allows; never loosen a test. If a test fails and you cannot explain and fix it within the rules, stop and write a plain-English explanation at the top of the progress table in DECISIONS.md. If a model reports a usage limit, do not retry in a loop and do not swap models: note it in DECISIONS.md and stop.
7. Update DECISIONS.md (and GUIDELINE-TRACE.md if anything clinical on screen changed), commit and push to `rules-editor`, then run `sh tools/build-progress.sh save "IDLE: <what is next>"`.
8. Finish with a short plain-English summary for the owner (a clinician, not a programmer): what was done, what was proved, what is next, and at most one question.
```
