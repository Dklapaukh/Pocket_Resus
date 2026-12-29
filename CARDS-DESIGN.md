# Cards: the format of the clinical file (approved by the owner 15 Nov 2026; owner decisions 5 and 20, editor decision 13)

One **card** for each guideline instruction the app acts on. The clinical file `src/cards/nz-eas-cards.yaml` is a short list
of cards plus the verified dose tables and checklists; the engine `src/cards/engine.js` is one routine that asks "which
cards show now?"; the editor (E2) will be "tap a card, change a field, see what changed, publish".

## 1. Every instruction the app acts on
| # | Instruction (EAS text) | Source | Ruling | Card |
|---|---|---|---|---|
| 1 | "Perform two-minute cycles of high performance CPR between rhythm checks." | 3.14 p1 | | CPR clock (setting) |
| 2 | "Administer adrenaline IV every four minutes:" "1 mg IV for an adult." "See the paediatric drug dose tables for a child." | 3.14 p1; 7.2 band tables | D11 B (no change) | adrenaline |
| 3 | "Maximum joule setting for an adult." "See the paediatric drug dose tables for joule settings for a child." | 3.14 p1; 7.2 p2, band tables | D3 | shock energy |
| 4 | "If in VF or VT after three shocks, including shocks delivered prior to ambulance arrival:" "Administer amiodarone:" "300 mg IV for an adult." | 3.14 p1 | D4 | amiodarone-1 |
| 5 | "If in VF or VT after six shocks, including shocks delivered prior to ambulance arrival, administer a second dose of amiodarone:" "150 mg IV for an adult." Child: "Seek clinical advice" | 3.14 p1 | D4; D9 B (A33) | amiodarone-2 |
| 6 | "If torsades de pointes is present or has occurred" "Withhold amiodarone." "Administer magnesium IV:" "10 mmol (2.5 g) over 1-2 minutes for an adult." "Repeat once if torsades de pointes recurs or persists." | 3.14 p2; 7.2 dilution 13 | D10 B (A34), D12 B (A35) | magnesium |
| 7 | "If the patient is in PEA" "Correct immediately reversible causes." "Administer 0.9% sodium chloride IV:" "1-2 litres IV for an adult." "20-40 ml/kg IV for a child." | 3.14 p2; 7.2 band tables | D1 | fluids |
| 8 | "Potentially reversible causes of PEA include:" and the eight causes | 3.14 p13 | D5 | reversible causes |
| 9 | Trauma sentence and the special-situation headings | 3.14 p1, p16–18 | D6 (A29) | special situations |
| 10 | Weight rounded up to 5, 10, 20, 30, 40 kg; over 40 kg adult doses | 7.2 p1–2 | decision 2; D7; D11 B | look-up (code) |
| 11 | Weight from the band headings ("5 kg / less than one year" … "40 kg / 11-13 years") | 7.2 p5–14; age 14: p1 | D7; A41 | weight from age |
| 12 | Cuffed ETT size, length at lips, LMA size and cuff; caution sentence | 7.2 p1, p6–14 | D6 (A31) | tubes and LMA |
| 13 | Adrenaline preparation (undiluted ≥ 50 kg; 1 mg to 10 ml ≤ 40 kg) | 14.3 p2 | D6 (A28) | adrenaline details |
| 14 | Amiodarone contraindications; "administer IV undiluted as a bolus." | 14.4 p1, p3 | D6 (A28) | amiodarone details |
| 15 | Magnesium dilution and the adrenaline-line sentence | 14.27 (online only) | D12 B: removed (A35) | magnesium details |
| 16 | RSI doses by column; fentanyl, ketamine, blocker sentences | 9.3 p1, p2, p4, p5 | D6 (A30); D8 | RSI reference |
| 17 | Arrest, post-ROSC, RSI preparation, RSI checklists | 3.14 p2–3; 3.15; 9.2; 9.4 | D6 (A31) | checklists (lists) |

D2 (pads prompt) and the "Other" no-shock rhythm (D1) have no card: they go. Not acted on today
(G1, G2, G3, backup request): each would be one new card later, through the editor.

## 2. Card fields and the fixed list of conditions
A card file has these parts, in this order, and ends with the line `...` (same strict reader as
today's rule set: no comments, anchors or tags): `about`, `guidelines` (number → title, packaged PDF
or `null` if online only, optional `https://` link), `settings` (rhythm lists), `tables` (each with
`source`, the `key` column and `rows`), `cards`, `checklists` (`id`, `title`, `items` as lines).
The checker is `src/cards/check.js` (README "Code map").

| Field | Holds |
|---|---|
| `id`, `title` | name; the title is app text |
| `place` | `top`, `lower`, `header`, `guidance`, `settings` (Settings tab note) or `weight-sheet` (opened from the weight sheet) (where it is drawn; decision 23e) |
| `group` | optional: only the first matching card of a group shows (amiodarone-2 before -1) |
| `show_when` | conditions from the list below, all must be true |
| `lines` | each `{text, source}`, found word for word on a cited page of the packaged PDF (spacing, quote and dash style ignored; a sentence across a page break needs both pages cited); or `{app_text}` with an optional source, drawn differently. A header card may have no lines (decision 23a) |
| `dose` | `adult:` one line and `child:` a table cell `{table, column, source}` and/or lines; a dose in app text needs a source citing an owner ruling; an empty ("-") cell shows "Seek clinical advice" |
| `wait` | optional (A43): `until:` conditions with a value, `app_text:` and `source:`. The card shows, but its record button is grey with these words until every condition is met |
| `shock_without_rhythm` | optional (A44): for this card's `latest_rhythm` conditions, a shock with no recorded rhythm, or an earlier shock count (placed first), counts as this rhythm |
| `record` | what tapping records: drug, amount (`dose` or `typed`), unit; never pre-filled when `typed`. With `dose`, the first drawn adult dose line is a table cell or starts with the number and unit recorded ("1 mg IV for an adult." records 1 mg) |
| `timer` | clock on the card, e.g. `every_min: 4, from: last_dose` |
| `repeat` | `max` doses; optional `confirm` lines before a repeat |
| `details` | the "Administration ⓘ" pop-up: `{text, source}` lines |
| `pop_up_on_show` | open `details` each time a rhythm is recorded that brings this card (fluids, every time PEA is recorded); needs at least one `details` line |
| `lock_s` | double-tap lock after recording (app mechanic, A5) |
| `older_ages` | card `weight-from-age` only (A41): `{ageYears: [first, last], kg, source}`, a set weight for the age after the weight table. The ages carry straight on from the table and the weight is above its last |
| `note` | plain-English note for the owner; never shown |

**Trace-only lines** (decision 22, step C4): a guideline line marked `trace_only: true` (in `lines`, a `dose`
part, `details`, `repeat.confirm` or a checklist) stays in the file for audit and is never drawn; the checker
still compares it with the PDF. Every one is listed in A37. A checklist, a dose part or a pop-up on show must keep at least one drawn line (a dose
card's `lines` may all be trace-only); app text is deleted, not marked.

**Sources** are parts joined by " · ": `EAS 3.14 p1`, `EAS 7.2 p5, p8-9`, `Owner ruling A10`. A guideline
sentence or table cell needs at least one EAS part. Card text is plain: no `{gaps}`, no bold or italic.

**Conditions (nine; no "or" between conditions, no formulas; each at most once per card; exactly one
of `arrest_running`, `on_request` and `always`, and an `on_request` or `always` card has no other condition):**
1. `arrest_running`: CPR started, no ROSC or end since. The Live screen asks the engine for its medicine cards in every phase (`anyPhase`, owner decision 29): before Start CPR they can be recorded, after ROSC or the end they stay, greyed out.
2. `latest_rhythm: [list]`: the latest rhythm recorded at a rhythm check (ROSC rhythms ignored, A8; "not recorded" changes nothing, except on a card with `shock_without_rhythm`, A44).
3. `shocks_at_least: n`: shocks so far, counting "+ Previous shock" and earlier counts.
4. `ever_recorded: rhythm`: recorded at any time in this arrest (torsades).
5. `never_recorded: rhythm`.
6. `doses_at_least: n`: doses of this card's drug, counting earlier doses entered.
7. `on_request`: shown only when opened from the Guidance tab (or the weight sheet, or the Settings note).
8. `always`: shown at all times (the shock energy header, decision 23a).
9. `latest_rhythm_not: [list]`: the latest recorded rhythm is none of these (also true before any rhythm is recorded).

Adult or child is not a condition: it only picks the `dose` line. The special-situation switch stays
one app setting that turns every card that shows by itself (`arrest_running` or `always`, header cards included)
to "Manual review" in the engine. On screen the medicine cards' buttons say so and stop recording; the shock energy still
shows, beside the "Special situation · manual review" flag, as in v24.

## 3. What is not in the card file
| What | Where |
|---|---|
| CPR clock, 30 s / 15 s warnings, rhythm check only at zero, two-step shock then rhythm, torsades confirmation | code; the times are settings in `src/text/app-text.yaml` |
| Whether a card's dose can be recorded now | `recordState` in `src/cards/engine.js`, the one check used for drawing the button and for recording |
| Record, undo, void, correct, "+ Previous shock", earlier counts, saving and repair, log, export | code (`src/engine/`, `src/app/`) |
| Band and column look-up, rounding (decisions 2, 7, 8; D7, D8) | code, one look-up routine; the tables are data |
| Correction lists, input limits (500 kg, 1000 J), medicine units, log filter, undo depth | settings in `src/text/app-text.yaml` |
| Labels, buttons, messages, errors | wording in `src/text/app-text.yaml` |
| Devices, sizes, colours, sites | `src/text/equipment.yaml` |
| Tutorial slides | `src/app/data.js` |

With torsades then PEA, magnesium and fluids both show (A20): a third card on screen.
