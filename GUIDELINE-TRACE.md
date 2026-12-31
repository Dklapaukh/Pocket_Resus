# Guideline trace: where everything clinical on screen comes from

This is the evidence for the guiding principle (DECISIONS.md section 1): the app shows what the NZ EAS CPGs say and
calculates only what a guideline tells it to. **Every clinical number, sentence and trigger must
have a row here. A change that adds or alters one updates this page in the same commit.**

All clinical values and sentences live in one file, `src/cards/nz-eas-cards.yaml`, each with its guideline and page. The
card checker (`src/cards/check.js`, run by the tests) compares every sentence word for word with the packaged PDF text,
including the lines kept for audit and not drawn (`trace_only`, A37); `cards-rule-file` reads every table value back from
the PDF page. This is a software trace, not independent clinical validation: a second person has not yet checked each
cell by eye (see "Still to do"). "Doc 11" in older code comments and commit messages means this page.

Packaged guidelines (exports dated 24 Sep 2026): EAS 3.14 cardiac arrest (`cpg-cardiac-arrest.pdf`), 3.15 treatment
following ROSC (`cpg-post-rosc.pdf`), 7.2 paediatric equipment and doses (`cpg-paediatric-equipment.pdf`), 9.2 airway
backup checklist (`cpg-preparation-rsi.pdf`), 9.3 RSI (`cpg-rsi.pdf`), 9.4 RSI checklist (`cpg-rsi-checklist.pdf`), 14.3
adrenaline and 14.4 amiodarone (`cpg-drugs/`). EAS 14.27 magnesium is linked online only.
**Page numbers ("p") are PDF pages; they equal the printed footer "Page n of N".**

## 1. Patient-specific numbers
"Looked up" = read from the guideline table copied into the card file. Band = the child's weight rounded up to 5, 10, 20,
30 or 40 kg (EAS 7.2 p1 states this rule). Every row is checked on the drawn screen by `screens-cards` and the
independent statement in `tests/helpers/approved-model.mjs`; the tests named are the ones for that row.

| Output | How | Guideline | Notes and test |
|---|---|---|---|
| Child adrenaline, first amiodarone, magnesium | Looked up by band | EAS 7.2 p5, p8, p10, p12, p14; magnesium p7, p9, p11, p13, p15 | `cards-rule-file` |
| Child magnesium, 5 and 10 kg bands | No number: "Seek clinical advice" | EAS 7.2 p7, p9 print "-" | A9 |
| Child magnesium "Administration" pop-up, 20 to 40 kg bands | Volume beside the dose ("4 ml (1 mmol/ml)", 6, 8) and, below, a panel "Paediatric Equipment and Drug Doses", "CPG EAS 7.2" with "13. Magnesium IV 1 mmol/ml" and its three sentences, word for word. 5 and 10 kg: neither | EAS 7.2 p4, p5 (preparation), p11, p13, p15 (volumes) | A49. `a49`, `cards-rule-file` |
| Child second amiodarone dose | No number: "Seek clinical advice" | EAS 3.14 p1: "See the paediatric drug dose tables for a child"; EAS 7.2 prints one amiodarone dose per band, not marked first or second | A10, D9. `a33` |
| Adult adrenaline, amiodarone, magnesium, fluids | Guideline sentence as printed: "1 mg IV for an adult.", "300 mg IV for an adult.", "150 mg IV for an adult.", "10 mmol (2.5 g) over 1-2 minutes for an adult.", "1-2 litres IV for an adult." Also shown when no weight is entered (D11, A36). A tap records the number printed in the sentence | EAS 3.14 p1, p2 | `a23`, `a27`, `a36` |
| Adult doses above 40 kg | Threshold | EAS 7.2 p1-2 "Children weighing greater than 40 kg can usually be administered adult doses, but clinical judgement must be used…"; EAS 14.3 p2 "rounded to 50 kg or more" | D11: the caution is not shown; the pop-up label is "Adult dose reference · CPG weight band above 40 kg" |
| Child shock energy | Looked up by band, the printed range: 20-25, 40-50, 80-100, 120-150, 160-200 J | EAS 7.2 p5, p8, p10, p12, p14 ("Manual defibrillation") | A22. The energy box on the shock form is empty for a child (A47). `a22`, `a47` |
| Adult shock energy | "Maximum joule setting for an adult." Nothing until a weight is entered (decision 26) | EAS 3.14 p1 | A22 |
| Energy box on the shock record form | Starts at 200 J for an adult weight and with no weight; empty for a child (40 kg and under) or an unusable saved weight. Saved only when a rhythm is tapped | Owner addition (D15); EAS 3.14 p1 prints no number | A47; card file setting `shock_energy_start`. `a47` |
| Child fluid volume | Looked up by band: 100, 200, 400, 600, 800 mL; the pop-up adds "20-40 ml/kg IV for a child." | EAS 7.2 p7, p9, p12, p14, p16; EAS 3.14 p2 | A19, A37 |
| Weight from age | Looked up from the band headings: under 1 year 5 kg; 1 year 10; 2-5 years 20; 6-10 years 30; 11-13 years 40. Age 14: 50 kg, an adult | EAS 7.2 p5, p8, p10, p12, p14; age 14: p1 | A16, A25: whole years only. A41 (owner ruling): age 14 has no heading; 14 x 3 = 42, rounded up to 50. A42: one button per age band on the weight pop-up; one tap saves it. `a25`, `a41`, `a42` |
| Tube size and length at lips | Whole table, this patient's row in green: 3 mm / 9 cm; 3 or 4 / 12; 4 or 5 / 15; 5 or 6 / 17; 6 or 7 / 19. Adults: not shown | EAS 7.2 p6, p8, p10, p12, p14 | A15, A18. The guideline's LMA sizes and cuff volumes are not shown (owner, 1 Jan 2027) |
| iGel size | Not from the guideline: the maker's weight range for each size, every size covering the weight in green: 1: 2-5 kg; 1.5: 5-12; 2: 10-25; 2.5: 25-35; 3: 30-60; 4: 50-90; 5: 90 and over | intersurgical.com/info/igel-anaesthesia, read 1 Jan 2027 (`src/text/equipment.yaml`) | Owner request, 1 Jan 2027. `step3-sound-back-wheels` |
| Child volume beside adrenaline and first amiodarone doses ("Administration" pop-ups) | Looked up by band: 0.5, 1, 2, 3, 4 ml; adrenaline "(1:10,000)", amiodarone "(undiluted)" | EAS 7.2 p5, p8, p10, p12, p14 | Owner request, 1 Jan 2027. `cards-rule-file` |
| Adult volume beside adrenaline and amiodarone doses | **Calculated:** dose x ml / amount of the ampoule: 1 mg = 1 ml; 300 mg = 6 ml; 150 mg = 3 ml | Ampoules EAS 14.3 p4, 14.4 p3; undiluted EAS 14.3 p2, 14.4 p3 | Owner request, 1 Jan 2027 |
| RSI volumes | **Calculated:** fentanyl at 10 mcg/ml (100 mcg to 10 ml), ketamine at 10 mg/ml (200 mg to 20 ml), rocuronium undiluted from 50 mg/5 ml | Dilutions: **owner ruling, 1 Jan 2027** (the guidelines print none; the "to 10 ml / to 20 ml" is arithmetic from the ampoule). Ampoules: EAS 14.13, 14.23, 14.40, website read 1 Jan 2027 (not packaged) | `screens-cards` |
| RSI doses: fentanyl, ketamine (full dose), rocuronium. Owner, 1 Jan 2027: the reduced ketamine row and all suxamethonium are not shown | Looked up by column. Child: band (the 5 kg band has no column: "Seek clinical advice"). Adult: next 10 kg column up, over 90 kg the "≥ 100 kg" column, with "weight rounded up to the next column" | EAS 9.3 p2, adult and paediatric tables | A12, A26 (D8). `a26` |

## 2. Timing, counting and triggers
| What the app does | How | Guideline | Notes |
|---|---|---|---|
| 2-minute CPR cycle; adrenaline every 4 minutes | Clock from recorded times | EAS 3.14 p1 | Nothing is recorded because time passed |
| Amiodarone can be recorded from 3 shocks, the second dose from 6 | Only while the latest rhythm is VF or VT; shocks before arrival count | EAS 3.14 p1 "If in VF or VT after three shocks, including shocks delivered prior to ambulance arrival:" and the six-shock sentence | A23 (D4). `a23` |
| Amiodarone card on screen from the start; the button is grey and says "If in VF or VT after three shocks" (after one dose: "If in VF or VT after six shocks", with the next dose shown) | Hidden while the latest rhythm is PEA or asystole, and for the rest of the case once torsades is recorded | EAS 3.14 p1, as above; EAS 14.4 p1 (torsades) | Showing the dose early is an owner addition (D13). A43, A46, A53. `a43`, `a46`, `a53` |
| A shock with no recorded rhythm counts as VF or VT, for the amiodarone card only | "+ Previous shock", earlier shock counts and in-app shocks; a later recorded rhythm wins | EAS 3.14 p1 "including shocks delivered prior to ambulance arrival" | Assuming the rhythm is an owner ruling (D14). A44. `a44` |
| Magnesium card, "Withhold amiodarone.", one repeat | From the first recorded torsades to the end of the case | EAS 3.14 p2; EAS 14.4 p1 (contraindication) | The clinician records torsades; the app does not diagnose it. A27. `a27` |
| Fluids card and pop-up | Only while the latest recorded rhythm is PEA; with magnesium if torsades was recorded | EAS 3.14 p2 "If the patient is in PEA" | A20 (D1). `a20` |
| Cards before Start CPR, after ROSC and after the end | Stay on screen; recording allowed before the start, greyed out after ROSC or the end | App mechanic | Decision 29 |

## 3. Wording, checklists and references
Every sentence is word for word. What is trimmed from the screen is listed in A37 (DECISIONS.md section 7) and stays in the card file.

| Content | Guideline | Test |
|---|---|---|
| Arrest, post cardiac arrest, airway backup and RSI checklists | EAS 3.14 p2-3; 3.15 p2-3; 9.2 p1; 9.4 p1-2 | `a31`. Section headings of 9.4 once each |
| Adrenaline pop-up: how to give it | EAS 14.3 p2 | `a28` |
| Amiodarone pop-up: how to give it, four contraindications | EAS 14.4 p1, p3 | `a28` |
| Magnesium pop-up, torsades confirmation, repeat sheet; "Administration time: see EAS 7.2, dilution 13" for a child (app words) | EAS 3.14 p2; EAS 7.2 p4-5 | `a27`, `a34`, `a35` |
| Fluids pop-up | EAS 3.14 p2 | `a27` |
| "Guidance & sources" pop-up (Settings): the 5, 10, 20, 30 or 40 kg rounding, 4 J/kg and next highest level | EAS 7.2 p1, p2 | `a29`; the rest of its opening text is app words |
| Reversible causes | EAS 3.14 p13 | `a24` |
| Special situations (Settings note) | EAS 3.14 p1, p16-18 | `a29` |
| RSI conditions: fentanyl, ketamine | EAS 9.3 p1 | `a30` |
| RSI: neuromuscular blockade lines | EAS 9.3 p2 | `a30` |
| RSI: "Do not reduce the dose of ketamine…" | EAS 9.3 p4 | `a30` |
| Weight-from-age caption, tube caution | EAS 7.2 p1 | `a31` |
| "Seek clinical advice" where no dose is printed | App wording (decision 7 rule 3); EAS 3.14 p2 uses the same phrase | |

## 4. Every calculation the app performs
1. Rounds a child's weight up to its band (EAS 7.2 p1) and an adult's weight up to the next RSI column (decision 2, D8).
2. Counts shocks and doses, and runs the 2-minute and 4-minute clocks (EAS 3.14 p1).
3. Adds up recorded fluid volumes for the status line (the record, not guidance).

No dose, energy or size is multiplied, divided or typed into the code.

## 5. Deviations: where the app is not "the guideline, as written, at the right time"
D1 to D8 are resolved: the app follows the guideline as rows A20 to A31 say. What remains, each by an owner ruling of
16 Nov 2026 (DECISIONS.md decision 18); these are gaps in the guidelines, to be raised with the guideline owner:

| # | The app | The guideline |
|---|---|---|
| D7 | Age in whole years; weight in whole kg | The headings are whole years; nothing is said about part years |
| D8 | An adult's weight is rounded up to the next RSI column, and the pop-up says so | EAS 9.3 p2 prints the columns; no rounding rule for adult weight |
| D9 | A child's second amiodarone dose: "Seek clinical advice", no number | EAS 3.14 p1 sends the reader to the tables; EAS 7.2 prints one amiodarone dose per band, not marked first or second |
| D10 | Child magnesium: the volume and the dilution show only in the "Administration" pop-up, not on the main screen or the torsades confirmation (A49; reverses A34, whose pointer line is gone) | EAS 7.2 p4-5 and p11, p13, p15 print them |
| D11 | Adult doses above 40 kg and with no weight, labelled "CPG weight band above 40 kg"; the caution is not shown | EAS 7.2 p1-2: "…clinical judgement must be used if the dose may be potentially harmful… If there is any doubt, a paediatric dose should be administered." |
| D12 | The adrenaline-line warning is left out. The adult magnesium dilution is shown in "Administration" since 1 Jan 2027 (owner), as app text from the EAS 14.27 website | They are credited to EAS 14.27, which is not packaged |
| D13 | The amiodarone dose is shown before it is due, with the button grey and the condition on it (A43, A46) | EAS 3.14 p1 gives the dose after three, then six, shocks in VF or VT |
| D14 | A shock with no recorded rhythm is taken as VF or VT for amiodarone (A44) | EAS 3.14 p1 counts shocks before arrival; it does not say what to assume when the rhythm is unknown |
| D15 | The "Record shock delivered" energy box starts at 200 J for an adult weight and with no weight (A47): the machine's starting setting, an owner addition | EAS 3.14 p1 says "Maximum joule setting for an adult." and prints no number |

## 6. App mechanics (not guidance; must never read like a guideline instruction)
Timer messages ("30 seconds remaining", "Prepare for rhythm check", overdue time); the arrest checklist reminder (cycle
running, at least 1 min 30 s left, adrenaline given); double-tap locks (adrenaline 3 min 30 s, amiodarone (A40), magnesium and fluids 5 s;
A5); the half-second pause in taps after any screen change; the special-situation switch; "+ Previous shock"; the "A new version is ready." bar with "Update now", only with no case in progress (A52); "Different dose" manual entry (records what was given, suggests nothing; a
child's second amiodarone dose can only be entered this way); "‹ Back" on the rhythm pop-up straight after "Shock" or "No shock", and "Outcome" in the Log's "Correct event" (A48; the shock count follows, EAS 3.14 p1); corrections, voids, undo (10 steps, A39); the log and its
exports; saving and recovery (README "Session storage and recovery"). The caption "Packaged NZCPG exports: 24 September
2026. Local protocol takes precedence. This extracted app requires clinical validation before patient-care use." is shown
in the "Guidance & sources" pop-up, opened by the Settings button "Clinical guidance & sources" (A38). Equipment lists,
sites, laryngoscopy grades, tube confirmation methods, and iGel sizes and colours are things that can be **recorded**, not
recommendations (iGel data: Intersurgical).

## 7. Still to do
- **Second-person check:** each cell of sections 1 to 3 compared by eye with the PDF page (not only
  with extracted text), recorded here with name and date.
- **Independent clinical review:** the reviewer works from
  this page and the PDFs, never from the app as the authority, and records reviewer, date,
  guideline edition and pages, and a decision for each row.
- **Guideline currency:** the packaged exports are dated 24 Sep 2026 and marked "uncontrolled
  document". Before each release compare each guideline's online version with the packaged export
  and record the result here. Last compared: EAS 3.14 only, 12 Nov 2026 (version 1.1.0.1 of
  16 June 2026, same text).
- EAS 14.27 is not packaged, so nothing is checked against it; only the adult magnesium dilution comes from it (D12, owner ruling 1 Jan 2027).
- Not in the app, noted in the guideline: the newborn tube-length formula (EAS 7.2 page 1); the
  wider context, cautions and practice levels in EAS 14.3 and 14.4; on EAS 3.14 pages 1–2, "Consider
  changing to anterior/posterior pad placement or performing double sequential defibrillation"
  (after three shocks), "Seek clinical advice if VF or VT persists", ketamine and rocuronium for
  patient movement, and "Backup from an ICP/CCP should be requested" (also EAS 3.15 page 2).
