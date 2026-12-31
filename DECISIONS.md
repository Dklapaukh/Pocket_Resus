# Pocket Resus: principle, owner decisions, state and build queue

This file holds what is true **now**. When a decision changes, its row is rewritten, not added to;
git keeps the history. Read sections 4 to 7 first in any new chat.

"Decision N" in code means an owner decision (section 3) unless it says editor decision (section 9). Both lists are
numbered separately: never renumber either. Old references in code and commit messages: "doc 06", "doc 07" and "doc 18" =
this file; "doc 11" = `GUIDELINE-TRACE.md`; "doc 10", "doc 17" and "doc 19" = `README.md`
(its build method is now the `build-step` skill, `.claude/skills/build-step/`).

## 1. Guiding principle (owner, 15 Nov 2026)
1. **The app shows what the NZ EAS CPGs say, as the guideline says it, at the moment it applies.**
   It makes no clinical decision; the clinician does (for example, deciding the rhythm is torsades).
2. **The only calculations the app performs are ones clearly traced to a guideline.** The trace for
   every number, sentence and trigger is GUIDELINE-TRACE.md.
3. **A specific guideline beats a general one.** RSI doses come from the RSI guideline (EAS 9.3),
   not from the general paediatric tables (EAS 7.2).
4. **A dose printed in the guideline (for example in a table) beats a calculated dose.**
5. When 3 and 4 pull apart: rule 3 picks the guideline; inside it rule 4 applies. If the specific
   guideline gives only a formula and another guideline prints the number, show the printed number
   and quote the specific guideline's own words for the rest (the A19 pattern: table volume, then
   "EAS 3.14 allows up to 40 mL/kg").

**What this means for every chat and every change**
- Nothing clinical goes on screen without a row in GUIDELINE-TRACE.md naming the guideline, the page, and
  whether the value is looked up, fixed, counted or calculated.
- Not in the guideline: not shown as guidance. A missing or unclear dose shows no number and
  "Seek clinical advice".
- App mechanics (recording, clocks, undo, double-tap locks, log, export) are not guidance. They are
  listed as such in GUIDELINE-TRACE.md and must never look like a guideline instruction.
- Anything that does not yet follow the principle is on the **deviations list in GUIDELINE-TRACE.md**. Each one
  needs an owner ruling: make it match the guideline, remove it, or keep it labelled as an owner
  addition (which weakens the position below).

## 2. Regulatory position (not legal advice; nothing here is confirmed by a regulator)
- **The owner's position:** a dynamic display of existing guidance that makes no decisions is not a
  medical device. The principle above exists so that this can be shown by one check: the app matches
  the guideline.
- **Where the position is weaker than it sounds (audit, 15 Nov 2026):**
  1. Choosing *which* guideline line to show for *this* patient *now* (dose for the weight band,
     "amiodarone due" at the third shock, fluids after PEA) applies guideline rules to patient data
     even when no arithmetic is done. Regulators generally judge software by its intended purpose
     and patient-specific output, not by whether it multiplies. The principle makes the app easy to
     verify; it does not by itself settle the legal question.
  2. Every deviation in GUIDELINE-TRACE.md (D7 to D12 remain, by owner ruling) undercuts "it only shows the guideline".
  3. The editor (section 9) lets an editor type anything. The claim then rests on the editor's checks
     (citation required, word-for-word extracts, approval record), not on the app.
- **Open questions only the owner can settle (listed in section 6 "Waiting for the owner"):**
  Medsafe's view (NZ has no software-specific rules yet; Medsafe applies the general device
  definition by intended purpose); Apple review rule 1.4.2 (dose calculators must come from an
  approved body such as a hospital or university, or have regulator approval; Apple is likely to
  treat a weight-to-dose look-up as a dose calculator); permission from the guideline's owner to
  reproduce CPG text and PDFs in a published app (the packaged exports are marked "uncontrolled
  document"); who keeps the app in step when the guideline changes.
- **Context (owner, 15 Nov 2026):** the owner's employer, Wellington Free Ambulance, is on the CPG
  working group and endorses the product. Endorsement is not yet written permission to reproduce
  the guideline, nor publication by an approved body (Apple rule 1.4.2); both are still to ask.

## 3. Owner decisions
Numbers 2, 7 and 8 are quoted in code and tests: never renumber them. Missing numbers are finished steps.

| # | Decision |
|---|---|
| 2 | **Weight rounding.** Weights are entered in whole kg only (ruling D7, 15 Nov 2026). Children: weight rounded **up** to the EAS 7.2 bands 5, 10, 20, 30, 40 kg (EAS 7.2 page 1 states this). Over 40 kg: adult doses. RSI doses for adults: the next 10 kg column up in the EAS 9.3 adult table (50 to 90 kg); over 90 kg uses the "≥ 100 kg" column; the RSI pop-up says "weight rounded up to the next column" (ruling D8). Weights under 5 kg use the 5 kg band. |
| 3 | "+ Previous shock" adds 1 to the shock count (no time, no rhythm). App mechanic. |
| 4 | Portrait only. |
| 5 | Clinical changes are approved one at a time, each a row in the A-table (section 7) with its own named test and phone check. |
| 7 | **Dose rules.** (1) The band weight (decision 2) is used for every dose. (2) A calculation is allowed only where the guideline gives a formula and prints no value, and its trace is in GUIDELINE-TRACE.md (principle 2 and 4). (3) A dose that is missing or unclear in the guideline shows "Seek clinical advice" and no number. (4) The screen shows the outcome; the working is in GUIDELINE-TRACE.md for reviewers. |
| 8 | **Band tables are the authority.** The EAS 7.2 band tables (`cpg-paediatric-equipment.pdf` pages 5 to 15) are the source for child drug doses, tube size and length, shock energy and airway device (LMA). Weight from age uses the table headings; age is entered in whole years only, plus "under 1 year" (ruling D7); age 14 fills 50 kg, so adult (A41). RSI doses use EAS 9.3. |
| 9 | **Test-case limits (testing only, not app rules):** new generated or recorded test cases run at most 90 minutes of case time and at most 10 adrenaline doses. Existing recordings are not edited or skipped. |
| 10 | **`main` is the live app.** Nothing goes live until the owner says "release" (29 Dec 2026; `build-step` skill, `release.md`). Work goes to `rules-editor` and its preview without asking. Git history is the rollback. |
| 11 | **Store apps:** developer accounts go under the owner's personal name (see section 6, item 2, for what that costs). |
| 12 | **Timeline:** store publication by the end of December 2026 was a goal, not a deadline; it is on hold (decision 24). Nothing is rushed or skipped. |
| 13 | **Models:** the orchestrator, hard build steps and every review use Opus; routine build steps use Sonnet (`build-step` skill). |
| 14 | **Deviation rulings, 15 Nov 2026 (D1 to D8), all built.** D1 fluids after PEA only, no-shock choices PEA and Asystole; D2 no pads prompt; D3 shock energy as printed, nothing pre-filled; D4 amiodarone only in VF or VT once the shock count is met, magnesium once torsades is recorded; D5 EAS 3.14 p13 reversible causes; D6 guideline sentences as written, never paraphrased (which ones are drawn: decision 22); D7 whole years and whole kg; D8 adult RSI rounding kept and stated. |
| 15 | **Citations (Q9).** Every clinical value and sentence in the card file carries its guideline number and page; the checker refuses one without and compares each sentence with the packaged PDF text. No source lines on screen (decision 22). The nine guidelines are linked by number and title in "Guidance & sources" (website online, packaged PDF offline). |
| 16 | **Checker relationship rules (Q10).** The card checker holds the ones that still apply; "no child band energy is above the highest energy that can be recorded" is a test (`cards-rule-file`). |
| 17 | **Order of work (Q11).** Cards (done), owner phone check (C6), first editor (E2, E3), release v25, then store apps; the deeper editor stages after store publication. |
| 18 | **Deviation rulings, 16 Nov 2026 (D9 to D12), all option B.** D9 child second amiodarone keeps "Seek clinical advice"; D10 child magnesium time stays out, with a pointer line; D11 today's adult-dose label kept; D12 the two unsourced magnesium sentences stay out until EAS 14.27 is packaged. These are gaps in the guidelines themselves, to be raised with the guideline owner (the owner's employer). |
| 19 | **Unattended runs may re-record (16 Nov 2026).** An unattended run may commit and re-record the reference recordings for an approved A-row or cards step when the what-changed report shows that every difference is approved and the reviewer has no blocking findings (`build-step` skill, `unattended.md`). |
| 20 | **Cards approved (16 Nov 2026).** The owner has read and approved the cards in `CARDS-DESIGN.md`. |
| 21 | **Plan simplified (16 Nov 2026).** The editor is two steps, E2 (open, edit, what-changed) and E3 (approve, publish, rollback), each starting with a design note. **Build method (30 Dec 2026):** related approved rows can share one build (one comparison, review, re-recording and long test; a commit and a test each). The long test runs on GitHub after the push: nothing is released, and the next build does not start, unless it passed on that exact version. |
| 22 | **Streamlined screens (16 Nov 2026).** Guideline text appears in the app only when it adds real understanding. The trace (guideline number, page and exact sentence) lives in the card file and GUIDELINE-TRACE.md, not on screen. **Trim rule:** leave out sentences that restate what the app already does (when a card appears, timing, rhythm conditions), headings, lead-ins and source lines; keep, word for word, doses, how to give a drug, contraindications, and conditions that change the clinician's choice. |
| 23 | **Card questions (16 Nov 2026).** a: the header shows the shock energy only, at all times. b: the CPR clock sentence is not drawn. c: a child's second amiodarone dose shows "Seek clinical advice" only. d: the first Guidance paragraph is plain text. e: special situations stay in the Settings note; the causes title is "Reversible causes"; weight from age opens from the weight sheet. f: with no weight the fluids card shows the adult line. |
| 24 | **Store publication on hold (owner, 16 Nov 2026)** until the owner reaches an agreement with the employer (section 6 item 2). The D9 to D12 guideline gaps (decision 18) go on the owner's list of guideline updates to raise with the employer. |
| 26 | **Shock energy with no weight (29 Dec 2026).** The header shows no energy until a weight is entered, as in v24. |
| 27 | **Settings opens "Guidance & sources" (29 Dec 2026; row A38).** The Settings button "Clinical guidance & sources" opens the pop-up: the opening text, the nine "Guidelines used" links and the caption. The Guidance tab stays on the bottom bar. |
| 28 | **Undo keeps 10 steps, not 30 (29 Dec 2026; row A39).** App mechanic. Undo copies were about 96% of every save. |
| 29 | **Medicine cards outside a running arrest (29 Dec 2026): as in v24.** Before Start CPR the adrenaline card shows and can be recorded; after ROSC or the end the cards stay, greyed out ("ROSC recorded", "Session ended"). Which lower card shows still follows A20 and A23. |
| 30 | **Version 16 phone photos** (`docs/baseline/screenshots`) deleted (29 Dec 2026); they are in the git history. |
| 31 | **Amiodarone double tap (29 Dec 2026): option A (row A40).** The amiodarone button is locked for 5 seconds after a dose, as magnesium and fluids are, and is not greyed out. |
| 32 | **Three routes (29 Dec 2026):** quick, middle and full, by how clinical and how big the change is (CLAUDE.md "Which route"). A non-clinical change the owner asked for may re-record the test screens when a before-and-after report shows only that change (`tests/reference/README.md` "The rule"). |
| 33 | **Preview (29 Dec 2026):** `rules-editor` is published beside the live app at /Pocket_Resus/preview/ once its tests pass, labelled, with its own saved data. Sharing the live app's web address is accepted because the live app is not in use; look at this again before the app is used on patients. |

## 4. Project and current state
Pocket Resus (github.com/Dklapaukh/Pocket_Resus; live at dklapaukh.github.io/Pocket_Resus): an offline phone app that runs
a cardiac arrest as an active flowchart and records events. It shows NZ EAS CPG content only (sections 1 to 3). The owner
is a clinician, not a developer, and is the clinical reviewer.

- **Live (`main`): v24,** published 15 Nov 2026. It still runs the old rule file.
- **Branch `rules-editor`: the card version.** Every dose, sentence and rule comes from `src/cards/nz-eas-cards.yaml`
  through one engine; the old rule file, engine and checker are gone. It holds A20 to A40 (phone check done on Android 29 Dec 2026, section 6 item 1), then A43, A44, A46 and A51 (phone check passed 30 Dec 2026), then A41, A42, A52 and A54 (phone check passed 30 Dec 2026), then A53, A47, A48, A49, A55 and A56 (phone check due).
  Preview: https://dklapaukh.github.io/Pocket_Resus/preview/
- **The scheduled build is paused** (the owner starts each chat). Store publication is on hold (decision 24).

**Prototype mode since 30 Dec 2026** (`CLAUDE.md`): the approval, recording and review steps below apply again before patient use.

## 5. Build queue (the `build-step` skill has the method; commit messages hold each step's proof)
| Step | State |
|---|---|
| C1 to C5 Card file, checker, engine, screens; compared with v24; old files deleted | Done |
| **C6 Owner phone check** of the "Phone check" column in section 7 | **Next (owner)** |
| E2 Editor: open, edit, what-changed (design note first) | After C6 |
| E3 Approve, publish, rollback (design note first) | After E2 |
| v25 release | After C6 and E3 |
| S1 to S3 Store apps | **On hold** (decision 24) |
| 5, 6, 9, 10 Deeper editor stages | After store publication |

| Step | Goal | Extra proof | Worker |
|---|---|---|---|
| A-row | Build one approved row from section 7 exactly as written, in the card file where it can be; its test; the statement in `tests/helpers/approved-model.mjs` if a medicine card changes; GUIDELINE-TRACE.md. The reference is re-recorded only after every difference is shown to be the approved change | No other screen differs | Sonnet · high |
| E2 | **Editor: open, edit, what-changed.** A separate offline page of the same site. One-page design note first (reviewer checks it before code): tap a card, change a field, the card checker runs as you type and blocks saving an invalid file, see what changed (the old what-changed tool was deleted with the old rule file; replay the cases on two card files with `tests/reference/lib`). Do the "Before the editor" items in section 8 first. **Owner tries the editor after this step** | Every card field reachable; open and save with no edits gives an identical file; invalid edits cannot be saved; planted edits appear in the what-changed view | Opus · high |
| E3 | **Approve, publish, rollback** (editor decisions 18, 20, 21, 26). Design note first (how a confirmed file goes live; whether the phone runs the checker or checks a fingerprint): the owner approves the note before any code | Rollback restores the previous file exactly; the what-changed report is part of the approval record | Opus · high |
| v25 | **Release** (when the owner says "release"): `build-step` skill, `release.md` | Owner phone checks | Orchestrator |
| S1 | **Store apps, design note:** the same files wrapped for Android and iPhone, built by GitHub Actions, the card file still updatable; privacy policy and listing text; what each store asks about medical content (section 2). Owner approves the note | Note only | Opus · high |
| S2 | Build the wrappers and the GitHub Actions build; test builds the owner can install | Wrapped app behaves as the web app offline; update path proved | Sonnet · high |
| S3 | Closed test, store submissions (owner's accounts and actions) | Store acceptance | Owner, with Sonnet · medium |
| 5 | Situations, on-demand cards, addable checklists (editor decision 16) | Identical screens; test-only examples work | Opus · high |
| 6 | Appearance settings (editor decision 22). Owner phone check | Default settings give identical screens | Opus · medium |
| 9 | Trial with a second, deliberately different card file | Second file runs with no code change | Opus · high |
| 10 | Guideline candidates G1, G2, G3, G10, G11 through the editor, one at a time, each an approved A-row | Each appears in the what-changed report and nowhere else | Sonnet · medium; clinical cross-check Opus · high |

## 6. Waiting for the owner (in this order; clinical decisions one at a time)
1. **C6 phone check: done on Android, 29 Dec 2026,** including installing and offline use. All rows passed (A24 on the
   second check, after the layout fixes); an open query on A10 is answered by A46. Results in section 7. Item 5 lists what came out of it. Left for the v25 release: a
   tick made in an old v24 case (A31), file downloads, keeping the screen awake.
2. **Store publication, owner actions** (on hold until the owner reaches an agreement with the employer, decision 24):
   - Ask Medsafe whether the app is a medical device (section 2 "Regulatory position").
   - Written permission from the guideline's owners to reproduce CPG text and PDFs in a published app. Ask Wellington Free
     Ambulance whether it would publish the app or give that permission in writing. An organisation publishing it would
     also answer Apple rule 1.4.2 and remove Google's testing requirement.
   - Under a personal account (decision 11): Google needs a closed test with 12 testers for 14 days before public release;
     Apple rule 1.4.2 is not satisfied.
   - Open the developer accounts; recruit the 12 testers.
3. **New tutorial pictures:** the slides still show v16 to v24 screens (for example "Post ROSC checklist"). The words were
   corrected at C5; the pictures need new screenshots once C6 is passed.
4. Smaller items, each a possible A-row: a manual entry timed later than now is saved as the previous day (on purpose, for
   a case crossing midnight).
5. **From the C6 phone check (29 Dec 2026).**
   *Clinical items a to i:* all approved 29 Dec 2026 as rows A41 to A49 (section 7). Built: A43, A44, A46 and A53
   (amiodarone card), A41 and A42 (age and weight), A47 and A48 (shock record and Log), A49 (magnesium), A45 (Settings).
   *Layout and faults (no wording change; show pictures first for a new look):*
   - Built 29 Dec 2026, **phone check passed** the same day: Guidance scrolls to Thrombosis (A24); with three cards the clock is clear of "Rhythm check";
     messages sit over the tabs, not the medicine buttons; more space above the tabs (`layout-c6-faults` test).
   - "New patient / clear session" at the top of Settings; hide "Add to home screen" once installed.
   - Easier to read: tube sizes, RSI doses, and the "Administration" pop-ups with
     contraindications laid out as in the guideline. A clearer name or place for "Other…". Smoother CPR timer line.
   *Sound:* the governance paper has gone out saying "spoken and visual warnings", so the owner chose (29 Dec 2026) to add spoken
   warnings at 30 and 15 seconds in v25: row A50, built 1 Jan 2027 (section 7). The work phones are both Android and
   iPhone, and are almost never on silent.
   *Special situations:* **agreed 29 Dec 2026:** after v25, make the nine headings open their guideline page (offline too);
   in-app cards later, one situation at a time, each its own A-row.
6. **Paediatric pads prompt:** may return as an owner addition once the corpuls criterion (weight, age or energy) is supplied.
7. **Raise with work: when the owner mentions talking to the employer or the guideline's owners, remind them** to ask: how fast should a
   child in cardiac arrest with torsades get magnesium? EAS 7.2 dilution 13 says "approximately 15 minutes" (listed under "Other drugs");
   an adult gets it over 1-2 minutes (EAS 3.14 p2). The app shows the 15 minutes for now (A49). Also the gaps in decision 18, and
   a copy of EAS 14.27 (adult magnesium volume).
8. **Owner requests, 31 Dec 2026: built, phone check due.**
   - **Start and clocks.** Both clocks wait at 00:00 for "Start CPR" or the first thing recorded (not a weight, previous shock or
     special situation tick). Dial on the start screen: already running (clock runs from then). The same dial corrects "Resus duration" during a case.
   - **"Guidance" is now "References"** with an open book; "Guidelines & sources" moved there from the menu.
   - **Menu (•••).** During a case: Undo, End, New patient, Special situation. Before one: set-up as well. Screen kept awake by Start CPR.
   - **End and reset.** "End" on the Live screen after ROSC, then "New patient" in one tap. Two hours without a tap starts a new
     case. The last case is kept until the next is cleared ("Reopen last case" in ••• before a case).
9. **Work order (owner, 31 Dec 2026).** (1) item 8; (2) easier-to-read tube sizes, RSI doses and "Administration" pop-ups, a clearer
   "Other…", smoother CPR timer line; (3) spoken warnings (A50); (4) special situations, now before v25 (replaces "after v25" in
   item 5); (5) tutorial pictures; (6) rules editor, depending on timing: endorsement is due mid January 2027; (7) full tests,
   independent review, release.
   - **Step 2 built and phone-checked, 1 Jan 2027.** Fixes from the check, built the same day (phone check due): clearer "Resus already
     running?" wheel with − and +; "Rhythm check" always on the Live screen, also before Start CPR (the next cycle starts from it); the
     phone's Back goes one step at a time and never leaves the app (from Live it does nothing); RSI: full doses only, no
     suxamethonium, fentanyl 10 mcg/ml, ketamine 10 mg/ml; iGel sizes from the maker's weight ranges, adults too; adult magnesium
     dilution shown; a previous shock needs no time, and "Correct event" sets the time with two wheels.
   - **Step 3 built, 1 Jan 2027 (A50); phone check due.** Voice: Piper "cori" (public domain), recordings in `sounds/`.
   - **Question for the owner:** the RSI pop-up still quotes the guideline's "Consider reducing the dose to 1 mg/kg if…" (signs of shock,
     sedatives already given), with no reduced dose worked out. Keep or remove?
   - **Next:** (4) special situations.

## 7. A-table: changes built on `rules-editor`, not yet live
No clinical number, wording, timing or behaviour changes unless it is an approved row here. A new row is written in full
(what changes, which screens, the test, the guideline source) and shown to the owner; once built it shrinks to one line and
the card file and GUIDELINE-TRACE.md are the record. A row leaves the table when it is live and its phone check is done.
Rows of the old full text: git history before 29 Dec 2026. Withdrawn: A13, A14, A33.

| ID | Change | Phone check |
|---|---|---|
| A9 | Child magnesium, 5 and 10 kg bands: "Seek clinical advice" | **Passed** (Android, 29 Dec 2026): 7 kg, torsades shock: card and pop-up say "Seek clinical advice" |
| A10 | Child second amiodarone dose: no number. Until 6 shocks the card says "1 dose recorded"; at 6 "Seek clinical advice". The "Select dose" button is gone; the dose given is entered by "Other…" | Android, 29 Dec 2026: 15 kg, 6 shocks: "Seek clinical advice" and button greyed out **passed**. Query for the owner: after dose 1 (4 shocks) the card still showed "100 mg IV" above "1 dose recorded": changed by A46. "Other…" records the dose given **passed** |
| A12, A26 | RSI doses from the EAS 9.3 tables; "weight rounded up to the next column" for an adult | **Passed** (Android, 29 Dec 2026): 45 kg: fentanyl 100 mcg, blocker 100 mg and the line; 3 kg: "Seek clinical advice" four times |
| A15, A18 | Tube size, length and LMA from the EAS 7.2 band table | **Passed** (Android, 29 Dec 2026): 15 kg: "4 or 5 mm", "15 cm", "LMA size 2 · cuff 10 mL"; 60 kg: adult line |
| A16, A25 | Weight from the age headings; whole years (0 = under 1 year) and whole kg only | **Passed** (Android, 29 Dec 2026): weight keypad has no decimal point; age 5.5 not accepted; age 6: 30 kg. The age box is replaced by A42 |
| A17 | Tube sizes "Use age" with an empty box saves nothing | **Passed** (Android, 29 Dec 2026): Empty box: nothing saved, "Enter weight or age…" |
| A19, A20, A36 | Fluids after PEA only: table volume for a child, "1-2 litres IV for an adult." otherwise (also with no weight). No-shock choices PEA and Asystole. Torsades then PEA: magnesium and fluids together | **Passed** (Android, 29 Dec 2026): 20 kg: PEA: "400 mL IV" and the pop-up; Asystole: no lower card; torsades then PEA: three cards, all readable |
| A21 | Pads prompt removed | **Passed** (Android, 29 Dec 2026): 10 kg: no "Use paediatric pads" |
| A22 | Shock energy as printed; nothing pre-filled; no energy until a weight is entered (decision 26) | 15 kg: "80-100 J"; 60 kg: "Maximum joule setting for an adult."; no weight: nothing (all **passed**, Android, 29 Dec 2026); the energy box on the shock form is empty (**passed**; owner now asks for 200, section 6) |
| A23 | Amiodarone card only in VF or VT from 3 shocks, second dose at 6 | 3 × "+ Previous shock", no rhythm: no card; shock in VF: "300 mg IV for an adult." (both **passed**, Android, 29 Dec 2026; owner now asks for the card from the start, section 6). Asystole: card gone (**passed**) |
| A24 | EAS 3.14 reversible causes as text; the ANZCOR prompts are gone | **Passed** (29 Dec 2026, second check, after the layout fix): Guidance: "Reversible causes" and all eight causes can be reached |
| A27, A34, A35 | Magnesium card and pop-up word for word; child time pointer; unsourced sentences gone | **Passed** (Android, 29 Dec 2026): torsades, adult: "Withhold amiodarone." and "10 mmol (2.5 g) over 1-2 minutes for an adult."; 20 kg pop-up: "Administration time: see EAS 7.2, dilution 13" |
| A28 | Adrenaline and amiodarone pop-ups word for word | **Passed** (Android, 29 Dec 2026): amiodarone pop-up lists the four contraindications |
| A29 | Settings note: trauma sentence and nine special-situation headings | **Passed** (Android, 29 Dec 2026): Settings: the list under "Special situation" |
| A30 | RSI text word for word | **Passed** (Android, 29 Dec 2026): RSI text shows "Hypertension (SBP > 150 mmHg in an adult)." |
| A31 | Checklists word for word, titles as the PDFs, RSI headings once each; tube and age captions | **Passed** (Android, 29 Dec 2026): RSI checklist shows its section headings; a tick is kept after closing the app. Only checkable at the v25 release (the preview has no old cases): a tick made in an old v24 case is still on the same item |
| A32, A37 | No source lines on screen; guideline sentences trimmed by decision 22, all kept in the card file as `trace_only` (`a37` test lists them). The fourteen EAS 3.14 p1 sentences of the opening text are not drawn | **Passed** (Android, 29 Dec 2026): nothing needed during a case has been lost |
| A38 | Settings "Clinical guidance & sources" opens "Guidance & sources": opening text, nine guideline links, and the caption "Packaged NZCPG exports: 24 September 2026. Local protocol takes precedence. This extracted app requires clinical validation before patient-care use." (decision 27) | **Passed** (Android, 29 Dec 2026): the pop-up opens; links open the website, and the PDFs in airplane mode. Installing to the home screen and opening offline also passed |
| A39 | Undo keeps 10 steps (decision 28) | **Passed** (Android, 29 Dec 2026): undo several actions in a row |
| A40 | Amiodarone button: a tap within 5 seconds of a dose does nothing; not greyed out (decision 31, app mechanic) | **Passed** (Android, 29 Dec 2026): one 300 mg dose from a double tap, then 150 mg. Check: adult, 6 × "+ Previous shock", then a shock in VF: tap amiodarone twice quickly: the Log shows one 300 mg dose; wait 5 seconds, tap again: 150 mg is recorded |
| A41 | Age 14 fills in 50 kg, so adult doses (EAS 7.2 p1: 14 x 3 = 42, rounded up to 50, owner ruling); 0 to 13 unchanged; the message "Age 14: adult. Enter the weight." is gone | **Passed** (owner, 30 Dec 2026): weight, "14 years 50 kg": 50 kg and adult doses |
| A42 | "Patient weight" on one screen: weight box beside "Use weight", keypad, six age buttons ("Under 1 year 5 kg" to "14 years 50 kg"). One tap on an age saves its weight, closes the pop-up and logs "Estimated from age 6–10 years · CPG 7.2" (shown on screen as "EAS guideline 7.2"). The age box is gone. A typed weight replaces it and clears the age; a weight error shows under the box | **Passed** (owner, 30 Dec 2026): tap 6–10 years: 30 kg, main screen. One finding: "Weight reference updated" covered the tabs (after "Use weight" or an age): row A55 |
| A43 | Amiodarone card on the Live screen from the start; grey button "In VF or VT after 3 shocks" until then. "Administration" and "Other…" always work. Hidden while the last rhythm is PEA or asystole; hidden for good after torsades (changes A23) | **Passed** (owner, 30 Dec 2026): card grey from the start; works after the third shock in VF |
| A44 | For the amiodarone card only, a shock with no recorded rhythm counts as VF or VT; a later recorded rhythm wins (changes A23) | **Passed** (owner, 30 Dec 2026): 3 × "+ Previous shock": amiodarone button works |
| A45 | Settings button "Earlier shocks / doses / cycles" and its pop-up removed. Old cases with those counts still open and count. Earlier shocks: "+ Previous shock"; earlier medicines: "Other…" or "+ Event" | **Passed** (owner, 31 Dec 2026) Settings: button gone |
| A46 | After the first amiodarone dose the card and its "Administration" pop-up show the next one at once (adult "150 mg IV for an adult.", child "Seek clinical advice"); grey button "In VF or VT after 6 shocks" until then | **Passed** (owner, 30 Dec 2026): 15 kg, one dose, 4 shocks: no "100 mg IV" |
| A47 | "Record shock delivered": the energy box starts at 200 J (the machine's starting setting, an owner addition; EAS 3.14 p1 prints no number) for an adult weight and with no weight; empty for a child (40 kg and under). Saved only when the rhythm is tapped; closing records no energy; "+ Previous shock" has none. 200 is in the card file's settings (changes A22 and decision 26) | **Passed** (owner, 31 Dec 2026) 60 kg: box shows 200; 15 kg: empty |
| A48 | "‹ Back" on the rhythm pop-up straight after "Shock" or "No shock": removes that entry, puts the clock back, shows the three choices; not there when the pop-up is reopened later. The no-shock pop-up is as tall as the shock one and "‹ Back" is well clear of "Shock" (owner, 30 Dec 2026). Log "Correct event": "Outcome" on a shock or no-shock entry; the rhythm list follows; the energy box shows only for a shock, empty when a no-shock becomes a shock (a shock keeps its recorded energy); time and CPR clock unchanged; the original stays in the history; medicine cards update at once (EAS 3.14 p1 shock count) | **Passed** (owner, 31 Dec 2026) No shock, Back, Shock: one shock in the Log. Log, correct it to "No shock · rhythm check": the shock count goes down by one |
| A49 | Child magnesium "Administration" pop-up only: volume beside the dose (4, 6, 8 ml at 1 mmol/ml for the 20, 30, 40 kg bands) and a panel in the guideline's style with dilution 13 word for word; the pointer line is gone. No volume on the main screen or the torsades confirmation. 5 and 10 kg bands: "Seek clinical advice", no steps. Adult unchanged. Source EAS 7.2 p4, p5, p11, p13, p15 (reverses D10 and A34 for now) | **Passed** (owner, 31 Dec 2026) 15 kg, torsades, Administration: "4 mmol IV · 4 ml (1 mmol/ml)" and the four dilution lines |
| A50 | **Built 1 Jan 2027, phone check due.** (section 6 item 5, Sound). Spoken warnings, on Android and iPhone work phones: a short tone, then the words, plus a vibration (iPhones cannot vibrate from a web app). At 30 s "30 seconds remaining", at 15 s "Prepare for rhythm check" (the words on screen); on by default. Recordings stored in the app; unlocked by the Start CPR tap; both queued at the start of each cycle; cancelled by ROSC, Undo or the end; skipped if over 2 s late. Speaker symbol on the Live screen; Settings has "Spoken warnings" on/off and "Test sound". Visual warnings unchanged. Source: EAS 3.14 p1 for the two-minute cycle; the warnings are an app feature. Test: each phrase once per cycle at the right time, none after ROSC, Undo, the end or when off; works offline | Android and iPhone: both warnings heard in a cycle; none after ROSC |
| A51 | No pop-up message just to confirm a recording (doses, rhythm, ROSC, re-arrest, cycle start, previous shock, events, interventions). Kept: faults and warnings, and messages for Undo, corrections, weight, resus time, earlier counts, new patient, end, copying; an earlier message is cleared once something is recorded. Owner request, app mechanic | **Passed** (owner, 30 Dec 2026): record a dose: no message; the card and Log show it |
| A52 | Bar under the header, "A new version is ready." with "Update now", only with nothing recorded or the session ended; never during a case or after ROSC. Nothing updates by itself except as before (fully closed and reopened); the saved case is kept. Owner request, app mechanic | **Passed** (owner, 30 Dec 2026) |
| A53 | Grey amiodarone button: first dose "If in VF or VT after three shocks", second dose "If in VF or VT after six shocks" (owner, 30 Dec 2026; changes the words of A43 and A46 only). Source EAS 3.14 p1 | **Passed** (owner, 31 Dec 2026) Start of a case: the new words on the grey button; after one dose: "six shocks" |
| A54, A56 | Replaced 30 Dec 2026 by one half-second pause after any tap that changes the screen; the tabs and weight keypad always work | **Passed** (owner, 31 Dec 2026) Weight, tap an age: tabs work at once |
| A55 | No message "Weight reference updated" after a weight is saved ("Use weight" or an age button): it covered the tabs. The weight at the top and the Log show it; weight errors still show in the pop-up (changes A51). Approved 30 Dec 2026, app mechanic | **Passed** (owner, 31 Dec 2026) Weight, tap an age: no message; the tabs work at once |
| Rhythm check | Owner, 30 Dec 2026: no × on any step, only "Back" or a choice (the phone's Back gesture does the same); ROSC and the three choices have "‹ Back"; no "Recorded details" box when correcting a rhythm check; no message on a new case | **Passed** (owner, 31 Dec 2026) |
| Decision 29 | Medicine cards before Start CPR, after ROSC and after the end | **Passed** (Android, 29 Dec 2026): before Start: adrenaline can be recorded; after ROSC: cards greyed out, "ROSC recorded" |

## 8. Carried forward (not blocking; each has a "do before")
**Before the next release (v25)**
- The start page entry `./` is not part of the install check: require its download to equal `index.html`.
- `tools/check-offline-browser.cjs` sometimes fails at "old store changed" (the test browser still checks for updates while
  "offline"): wait for that install to end.
- Not checked anywhere: real phones beyond the owner's, iPhone Safari, the bytes GitHub Pages serves.

**From the C5 review**
- The "Withhold amiodarone." warning on the amiodarone "Other…" form (A27) can never appear, because the amiodarone card is
  hidden once torsades is recorded. Typing amiodarone under "Record another medicine" gives no warning.
- On a very small phone (360 × 640) the third card (torsades, then PEA) needs a scroll to reach its button.

**From the A40 review**
- Every double-tap lock runs from the dose's given time, not from when it was saved. After an "Other…" dose given an earlier
  time (or a form left open longer than the lock), the button is free at once.

**From the review of A43, A44, A46, A51 and A52 (30 Dec 2026)**
- The words on a greyed-out button are faint (about 2:1 contrast). Owner decision, 30 Dec 2026: on the amiodarone card leave
  them as faint as they are, but change the words (row A53).
- The update bar goes at the first recording and the screen moves up about 56 px: a fast second tap can miss.
- No quick test covers two rhythm checks corrected to the same minute (the later-recorded one must win).

**From the review of A41, A42 and A54 (30 Dec 2026)**
- With the weight error showing, the weight pop-up scrolls by 18 to 45 px on small phones; the box, error, keypad and age buttons stay in view.
- "Use weight" has no pause after it (A54 is for the age buttons only): on some short phones a fast second tap can open the rhythm
  check pop-up; it records nothing.
- No test covers a second tap on a link during the A54 pause.
- A damaged card file without the age 14 weight stops the weight pop-up opening (part of the E3 question below).

**Before the editor is used (E2)**
- Card checker: a page listed twice in a source ("p1, p1") is accepted; a table cell's cited pages are not checked against
  the page holding the value; guideline web links are checked by prefix only.
- A tenfold slip in a table value passes the checker (the table test catches it here): the editor needs its typed
  confirmation for a large change and the what-changed report.
- `index.html` still holds screen text ("Saving unavailable", tab names, header labels).
- Which hand-typed names count as a drug is in code (`manualMedicineType`).
- App text goes into page attributes without escaping, so it must not hold double quotes. Card text is escaped.

**Before the editor saves files (E2)**
- The writer can write `-0`, `1e-7` and `1e21` in a form the reader refuses; numbers over about 16 digits lose their last
  digits silently. The reader accepts forms the writer never writes (`|` and `>` text, text carried onto a second line,
  invisible-character escapes, a JSON-style body): refuse them.
- The card file is laid out by hand (one line per card line); the writer has no such layout yet.

**Design question for E3:** deleting one whole line from the card file is still read, and the phone does not run the checker.
Should the phone run the checker, or check a fingerprint of the file?

**From the review of A47 to A49, A53 and A55 (30 Dec 2026)**
- "‹ Back" when all 10 undo steps are in use leaves 9 (the oldest step is already gone).
- The recorded cases never tap "‹ Back" or change "Outcome": only the `a48` test covers them.
- The long test is a written rule for a release (`release.md`); GitHub itself does not block a push to `main` without it.
- On a 360 × 640 phone the last word of the magnesium preparation needs a small scroll.

## 9. Rules editor design
### Goal
Rules can be updated, and rule sets made for other services, without touching code. Nothing goes
live unchecked: plain data in; a checker that blocks impossible values; a "what changed" view;
automatic tests for each rule set; approval before a rule set goes live.

### What the guiding principle requires of the editor (15 Nov 2026)
The editor is where the principle could be broken, because an editor can type anything. So:
1. **Citation required (owner ruling Q9, 15 Nov 2026; owner decision 15).** Every clinical value, sentence and
   rule carries its guideline and page. The checker refuses a rule set with one missing.
2. **Guideline text is an extract.** A sentence shown as guidance is word for word from the
   guideline (whole sentences may be left out), checked against the packaged PDF text (owner
   ruling D6). A summary or an omission needs a recorded owner ruling and shows "Summary: see EAS
   [number] [title]" with its link. Anything else is marked as app text and cannot be styled to
   look like guidance.
3. **Dose methods, in order of preference:** a printed value (fixed, band table, column table);
   "Seek clinical advice" with no number; a guideline formula only where the cited guideline prints
   a formula and no value. "Per kg with cap" and "per kg with rounding" exist only as the last kind.
4. **No formula box (editor decision 13).** When a card shows is set only by the fixed list of
   conditions (`CARDS-DESIGN.md` section 2); doses, energies and sizes are never formulas.
5. **For another service,** "the guideline" means that service's own published guideline, packaged
   with its rule set. The approval record names the guideline edition the rule set was checked against.

### The files
One clinical file per service, `src/cards/nz-eas-cards.yaml` (`CARDS-DESIGN.md` section 2), and two files of the app's own:
`src/text/app-text.yaml` (words and settings) and `src/text/equipment.yaml` (what can be recorded). Plain YAML: no code,
anchors, aliases, tags or comments; each ends with the line `...`. Reader `src/rules/parse.js`, writer
`src/rules/write.js`, card checker `src/cards/check.js` (the app never loads the last two). A test (`app-text`) fails if a
clinical number, guideline sentence or link is typed into code.

### Decisions (numbers are quoted in code: never renumber)
| # | Decision |
|---|---|
| 2 | **One clinical file per service** holds numbers and guideline text, approved together; the app's own words and equipment are separate files. |
| 9 | **Rule set file format: YAML.** |
| 10 | **Scope:** the owner must be able to edit any clinically relevant function without touching code (values, wording, decision logic, pop-ups) and visual settings, in one interface. |
| 11 | **Logic is edited through menus:** "when it shows" is picked from the fixed list of conditions. |
| 12 | **Two ways into the editor:** a technical Rules view, and an App view (tap a card in a phone preview and see every rule attached to it). Long term the blocks become a no-code "flowchart to app" tool. Guideline gaps are added through the editor, not typed into code. |
| 13 | **New blocks, cheapest first:** add a card, rhythm or checklist in the editor; combine existing conditions; a new kind of condition or field is a new block, added once by a programmer with tests and checker rules. **No formula box:** a card shows by the fixed list of conditions in `CARDS-DESIGN.md` section 2, all of which must be true. |
| 14 | **Any number of drug cards, layout set by rules.** The checker warns when cards no longer fit a small phone; owner phone check the first time a third card is used (A20, at C6). |
| 16 | **Named situations as data,** replacing the single special-situation switch; built empty first, then filled one approved item at a time. |
| 17 | **Guideline candidates are added through the editor,** each approved and tested separately: G1, G2, G3, G10, G11 (below). |
| 18 | **Strict limits:** impossible values blocked; a large change (more than double or less than half) needs a typed confirmation; every clinical change needs a reason and a source. Anyone approved to make changes is an "editor"; until there are accounts the approval record holds the editor's typed name. |
| 19 | **Scenario tests are recorded by tapping through the preview,** saved as steps that can be edited. |
| 20 | **The editor is a separate page of the same site,** offline, no logins. A rule set goes live when it is confirmed in the editor after the checks and tests pass (how: design note at E3). Each service has its own URL; an organisation decides who its editors are. |
| 21 | **One rule set built into each published version;** version name on screen; nothing changes silently. |
| 22 | **Appearance:** named colours, text sizes, card order, pop-up style, labels, icons, with contrast and minimum-size checks; built so free layout can be added later. |
| 23 | **Five tabs:** App view, Rules, Appearance, Tests, Publish. The first editor (E2) has Rules, Tests, Publish. |
| 24 | **General blocks:** names avoid cardiac-arrest words where that costs nothing ("counted event", not "shock"). |
| 25 | **Few owner checkpoints:** phone checks after screen-changing stages, clinical approvals, releases. |
| 26 | **No version-history screens:** only the current version number is shown. Before a draft is confirmed the editor shows what it will change; the previous rule set is kept out of sight for one-step rollback. |

### How it works
**Never editable:** the record and audit trail, undo, saving, clocks, "nothing is recorded because
time passed", and the checker itself. A clinical card or disclaimer cannot be hidden from Appearance.

**Before a rule set goes live:** (1) the checker runs as you type and blocks saving an invalid rule
set; (2) general tests (record, undo, clocks, storage) run for every rule set, service-specific
tests stay with their rule set; (3) scenario tests written by the editor all pass; (4) the
what-changed report runs thousands of generated cases through the live and the edited file and
lists every screen that differs; (5) preview, approval (name, date, reason, source), publish; the
previous rule set is kept for rollback.

### Guideline candidates (decision 17; each needs the owner's approval of exact content)
All are from EAS 3.14 and must follow the principle: word-for-word text, printed doses, cited.

| # | Guideline action | Block |
|---|---|---|
| G1 | After 3 shocks in VF / VT: consider anterior/posterior pads or double sequential defibrillation | Prompt on the amiodarone trigger |
| G2 | Seek clinical advice if VF / VT persists after the second amiodarone dose | Status-line row on the amiodarone card |
| G3 | Patient movement: ketamine 1 mg/kg (max 150 mg), may repeat once; then rocuronium 2 mg/kg (max 200 mg) only with an ETT confirmed by ETCO2 | Two on-demand cards. The guideline prints a formula and no table here, so the trace must show that (principle 4) |
| G10 | Defibrillator failure action list | New checklist |
| G11 | Special situations that change treatment (anaphylaxis, cyclic antidepressant poisoning, asthma, drowning, pregnancy over 20 weeks, opiate, implanted device) | Situations as data |

Removed by the owner: G4 to G9, G12, and from G11 hanging and infant-in-sleep. Also noted: the
guideline's first action is "defibrillate immediately if VF or VT"; the app offers a rhythm check
only when the countdown reaches zero, so a shock on arrival is entered as "+ Previous shock".
