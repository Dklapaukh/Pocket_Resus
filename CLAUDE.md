# Pocket Resus: start here

`main` is the live app. Do not work here, and do not follow older notes on this branch. All work happens on `rules-editor`.
Before anything else, run:

```
git fetch origin +refs/heads/rules-editor:refs/remotes/origin/rules-editor
git checkout -b rules-editor origin/rules-editor
node tools/session-start.mjs
```

If it says BUSY, stop and tell the owner. Otherwise read CLAUDE.md again, because the `rules-editor` version has the rules.
Never change a dose, energy, timing, clinical wording or clinical behaviour without the owner's approval of that exact
change. Never push to `main` without the owner's yes.
