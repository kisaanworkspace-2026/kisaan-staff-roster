/* SINGLE SOURCE OF TRUTH FOR THE VERSION.
 * On every release: bump KR_VERSION and add notes at the TOP of KR_NOTES.
 * "What's new" opens once per release. An "Update" bar appears when a newer version is deployed. */
self.KR_VERSION = '3.0.0';
self.KR_NOTES = [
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
