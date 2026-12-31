/* Slides of the Explain-me tutorial (screenshots in the tutorial folder). */
export const EXPLAIN_ME_SLIDES = [
  {
    title: 'Set the patient’s weight',
    image: 'tutorial/step-01.png',
    action: 'Tap <b>Pt weight (kg)</b>. Enter the weight, then tap <b>Use weight</b>.',
    note: 'Doses are looked up from the guideline tables by weight band. The shock energy appears in the header too.',
    alt: 'Resus Pocket screen detail: Set the patient’s weight',
  },
  {
    title: 'Record a medicine',
    image: 'tutorial/step-02.png',
    action: 'Check the displayed dose and route. Tap <b>Record</b> on the medicine card.',
    note: 'The event is timestamped. The medicine review clock updates. Use <b>Other…</b> for another dose, route or time.',
    alt: 'Resus Pocket screen detail: Record a medicine',
  },
  {
    title: 'Check how to give it',
    image: 'tutorial/step-03.png',
    action: 'Tap <b>Administration</b> beneath the Record button.',
    note: 'The pop-up shows the dose and how to give it. Guideline links are under <b>References → Guidelines & sources</b>.',
    alt: 'Resus Pocket screen detail: Check how to give it',
  },
  {
    title: 'Add airway or access',
    image: 'tutorial/step-04.png',
    action: 'Tap <b>Airway</b> or <b>Access</b>, then select the intervention.',
    note: 'Choose the size and relevant details, then tap <b>Record</b>. Colour-coded choices reduce typing; IV/IO sites use left/right plus location.',
    alt: 'IV cannulation: 18G, Right ACF, Unsuccessful selected',
  },
  {
    title: 'Follow the cycle timer',
    image: 'tutorial/step-05.png',
    action:
      'Tap <b>Start CPR</b> to begin. At any time, tap <b>Rhythm check</b>, choose the outcome, then the rhythm. The next cycle starts from there.',
    note: 'A voice warns at 30 and 15 seconds. The card turns yellow at 15 seconds. Adrenaline highlights 30 seconds before review. Timer expiry records no treatment.',
    alt: 'Resus Pocket screen detail: Follow the cycle timer',
  },
  {
    title: 'Review cycles and timing',
    image: 'tutorial/step-06.png',
    action: 'Tap the <b>CPR cycle / shock count</b> to see timestamped cycle history.',
    note: 'Both clocks start with <b>Start CPR</b>. If the resus is already running, set the dial first, or tap <b>Resus duration</b> later. Unexpected ROSC sits at the timer’s top right.',
    alt: 'Resus Pocket screen detail: Review cycles and timing',
  },
  {
    title: 'Find weight-based RSI doses',
    image: 'tutorial/step-07.png',
    action: 'Open <b>References → RSI doses</b>.',
    note: 'RSI doses are looked up in the guideline table for the entered weight. <b>Tube sizes & age</b> has equipment references.',
    alt: 'Resus Pocket screen detail: Find weight-based RSI doses',
  },
  {
    title: 'Use a checklist',
    image: 'tutorial/step-07.png',
    action:
      'Open <b>Arrest checklist</b> from the footer. Find the other checklists under <b>References</b>.',
    note: 'Each tick is timestamped. Checklists open full-screen with Back. The reversible causes are listed in References.',
    alt: 'Resus Pocket screen detail: Use a checklist',
  },
  {
    title: 'Add an event or correction',
    image: 'tutorial/step-09.png',
    action: 'Tap <b>+ Event</b> to add a note or an earlier event.',
    note: 'Open <b>Log</b> to review colour-coded entries. Use an entry’s edit control to correct it. <b>••• → Undo last action</b> reverses the last action.',
    alt: 'Resus Pocket screen detail: Add an event or correction',
  },
  {
    title: 'Copy the event log',
    image: 'tutorial/step-10.png',
    action: 'Tap <b>Log</b>, then <b>Export</b>. Paste the copied text where you need it.',
    note: 'Each line contains <b>hh:mm:ss + key details</b>. Export before starting a new patient or clearing browser data; the session saves on this device.',
    alt: 'Resus Pocket screen detail: Copy the event log',
  },
];
