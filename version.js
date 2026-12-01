/* SINGLE SOURCE OF TRUTH FOR THE VERSION.
 * On every release: bump KR_VERSION and add notes at the TOP of KR_NOTES.
 * "What's new" opens once per release. An "Update" bar appears when a newer version is deployed. */
self.KR_VERSION = '3.2.0';
self.KR_NOTES = [
  {
    v: '3.2.0', date: '2026-12-01', title: 'Faster planning and clearer screens',
    items: [
      'Save & PDF goes straight back to Home. The saved roster appears in the Planned rosters list.',
      'Saved-roster popup has large buttons: Share on WhatsApp, Download PDF and Home.',
      'Home has no calendar. Choose the date in New roster, then Blank roster or a template.',
      'Home lists every planned roster, grouped by day (yesterday to 30 days ahead).',
      'Shift popup: add more time slots as rows in one box. The End label is simpler.',
      'Editor is compact: one header per production line, with its time slots and people inside.',
      'PDF: production lines with nobody assigned are left out, and the logo keeps its shape.',
      'Signing in shows a spinner on the name you tap.'
    ]
  },
  {
    v: '3.1.0', date: '2026-12-01', title: 'Simpler screens and fixes',
    items: [
      'Add several shifts in one popup with "Add another shift".',
      'Home is simpler: no week strip. Pick a day with the calendar button.',
      'Buttons show a spinner while they work, so you can see the tap registered.',
      'Android back closes popups and returns from the editor instead of closing the app.',
      'Cleaner mobile layout: fixed bottom tabs, Save and Save & PDF buttons, logo shown in full.'
    ]
  },
  {
    v: '3.0.0', date: '2026-12-01', title: 'Shift-first planning',
    items: [
      'Plan by shift: create each shift (line + time), then add people and their tasks. Several tasks per person.',
      'People tab: tap a name to tick their shifts, set their tasks and mark them not available. New shifts and tasks can be created there.',
      'Several rosters per day (e.g. Morning and Evening). Opening a day shows its saved rosters first.',
      'Templates: save a roster as a named template (e.g. "Monday roster") and reuse it on any date.',
      'PDF: no signature column, note at the bottom, planner name shown. PDFs are no longer stored in Drive.',
      'Opens instantly from your last saved data. No more automatic page refreshes.'
    ]
  }
];
