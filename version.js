/* SINGLE SOURCE OF TRUTH FOR THE VERSION.
 * On every release: bump KR_VERSION and add notes at the TOP of KR_NOTES.
 * "What's new" opens once per release. New versions are offered in a popup; the user taps Refresh now. */
self.KR_VERSION = '3.6.3';
self.KR_NOTES = [
  {
    v: '3.6.3', date: '2026-12-03', title: 'Update popup, shift times, compact line tasks',
    items: [
      'The new version popup appears by itself within a minute of a new release, and Refresh now updates the app.',
      'The shift list scrolls inside the assignment popup, and the chosen shift shows its times.',
      'Line tasks are shown as compact chips. Tap one to edit it.'
    ]
  },
  {
    v: '3.6.2', date: '2026-12-03', title: 'Updates, line tasks, shift times',
    items: [
      'A new version shows a "New version available" popup with What\'s new. Tap Refresh now to update.',
      'The shift list scrolls inside the popup when it is long.',
      'Line tasks are shown above Shift for the chosen line. Add or edit them in the same place.',
      'General tasks are chosen from a dropdown, one or many. Add or edit them there too.',
      'You can change the start and end time for one person without changing the Sheet.'
    ]
  },
  {
    v: '3.6.1', date: '2026-12-03', title: 'Assign faster, mark off duty',
    items: [
      'Shift is a dropdown of the shifts from the Sheet. Times cannot be edited here.',
      'Tasks are a dropdown: General tasks first, then the line duty tasks.',
      'New tasks typed here are saved to the Sheet as General tasks.',
      'Off duty: each person can be marked off duty from the assign sheet.',
      'Sheets scroll inside the screen, and the Home header is simpler.'
    ]
  },
  {
    v: '3.6.0', date: '2026-12-02', title: 'Staff first, live from the Sheet',
    items: [
      'Pick the roster date in a calendar that opens in the middle of the screen, or from the bottom on a phone. It works on iPhone too.',
      'The roster opens with your staff list. Tap a name to set its production line, shift and tasks.',
      'Anyone with no line is off duty for the day. Time slots, Add shift and Not on duty are gone from the roster.',
      'Shifts, lines and staff come only from the Google Sheet. The app refreshes them when it opens, when you come back to it, and with the refresh button on Home.',
      'Saved rosters and templates open with the same people, lines, shifts and tasks.'
    ]
  },
  {
    v: '3.5.0', date: '2026-12-02', title: 'Faster, clearer, simpler',
    items: [
      'Home shows your rosters straight away, then refreshes them.',
      'Home counts are clearer: rosters today with their slots and people, and rosters coming up.',
      'New roster: choose blank or a template, then pick the roster date in the calendar.',
      'Back button closes sheets, the editor and tabs one step at a time.',
      'Add person matches Edit time.',
      'PDF: no shaded table header or empty shift-task strip.',
      'Settings: What\'s new opens by itself with each release.'
    ]
  },
  {
    v: '3.4.1', date: '2026-12-01', title: 'Clearer editor and PDF',
    items: [
      'Shift tasks are set once per production line, under its heading.',
      'Time slots are clearly marked; names and actions are quieter.',
      'PDF: each production line is a full-width heading with its time slots under it.',
      'The keyboard no longer covers the field you are typing in.'
    ]
  },
  {
    v: '3.4.0', date: '2026-12-01', title: 'New look',
    items: [
      'New colours, type and spacing, matching the Butter Tracker design.',
      'Buttons show a spinner beside their label while they work.',
      'Sheets and dialogs have softer corners, blur and a clearer header.',
      'Desktop side menu shows the Kisaan logo.'
    ]
  },
  {
    v: '3.3.0', date: '2026-12-01', title: 'Redesign, faster saving, desktop layout',
    items: [
      'New Home: greeting, today at a glance, and all planned rosters grouped by day.',
      'Save & PDF no longer stops with an error. The PDF is built while the roster saves.',
      'Shifts: adding a new time slot folds the other production lines away.',
      'Staff tab: add and edit people, and plan today by tapping a name. No calendar here.',
      'Templates can be edited, then saved back under the same name.',
      'Desktop: side menu and wider layout. Roster titles no longer repeat the date.',
      'Signing in opens straight away from your last session, then refreshes.'
    ]
  },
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
