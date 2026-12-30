# Pocket Resus: rules for Claude (prototype mode)

No users, not in testing. The owner is a clinician, not a programmer: explain simply, keep replies short.

**How to work**
- Build what the owner asks, on `rules-editor`. Run `node tools/set-cache-name.mjs`, then `npm test`, then push; a pass on
  GitHub updates the preview, https://dklapaukh.github.io/Pocket_Resus/preview/.
- No worker or review agents, version comparisons, re-recording or approval rows.
- Make sensible non-clinical choices and say so afterwards. If a test fails for a reason you cannot explain, say so.
- `README.md` is the code map; `DECISIONS.md` holds the plans and rulings. Never read `tests/reference/*.json` whole.

**Clinical content**
- Doses and clinical wording come from the guidelines (`src/cards/nz-eas-cards.yaml`, sources in `GUIDELINE-TRACE.md`) and
  change only when the owner says so.

**Before use on real patients**
- Update the recordings (`tests/reference/README.md`) and style fingerprints, run `npm run test:release` and the long test
  (GitHub > Actions > deep > Run workflow), and do one independent review. The `build-step` skill is for this stage only.
- Push nothing to `main` (the live app) until the owner says "release".
