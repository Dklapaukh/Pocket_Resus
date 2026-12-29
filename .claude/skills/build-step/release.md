# Release (only when the owner says "release", in an attended chat: owner decision 10)
1. Everything for the release is done and reviewed; the "before the next release" items in DECISIONS.md section 8 are done.
2. Guideline currency: compare each guideline's online version with the packaged export; record
   the result in GUIDELINE-TRACE.md section 7. A changed guideline stops the release and goes to the owner.
3. Merge `main` in; `node tools/set-cache-name.mjs v25` (the next label); `npm test`.
4. Push `rules-editor`. **Never release unless `node tools/deep-result.mjs` says PASSED for this exact commit** (wait for it).
5. `git push origin HEAD:main` (fast-forward only, never force). GitHub runs
   `npm test` again and publishes only if it passes: check that the `checks` run on `main` passed.
6. Tell the owner and ask for the phone checks: installs and opens in airplane mode; Start works;
   a shock and a drug record; leave the app in the background past one cycle and return (the clock
   catches up, nothing was recorded by time passing); reload keeps the case; then each line in
   the A-table (DECISIONS.md section 7) "Phone check" column. On both an Android phone and an iPhone if possible.
7. Be ready to put the previous version back with one commit.
