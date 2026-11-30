/* SINGLE SOURCE OF TRUTH FOR THE VERSION.
 * On every release: bump KR_VERSION and add a notes entry at the TOP of KR_NOTES.
 * Users then get the "New version available" bar, and "What's new" after updating. */
self.KR_VERSION = '2.1.0';
self.KR_NOTES = [
  {
    v: '2.1.0', date: '2026-11-30', title: 'Team, tasks and a fresh look',
    items: [
      'Side menu with new Team and Tasks pages: managers add/edit staff and tasks.',
      'Each person can have their own task. Pick an existing task or create a new one on the spot.',
      'One shared PIN, then choose who you are. Manager or Staff comes from the Role column in Staff_List.',
      'PDF now shows who planned the roster, a special note for all staff, and full names.',
      'Calendar and week strip: jump to any date; dots show days that already have a roster.',
      'New home screen design, professional icons and a built-in Kisaan logo mark.'
    ]
  },
  {
    v: '2.0.0', date: '2026-11-30', title: 'Roster v2: rebuilt for phones',
    items: [
      'New mobile-first design: big touch targets, bottom action bar, staff picker sheet.',
      'PIN sign-in. Manager PIN edits and publishes; a separate staff PIN gives read-only access.',
      'Start AND end times per slot, with real overlap detection between lines.',
      'Mark staff as not available (leave/off) for the day; they are flagged if assigned.',
      'Empty time slots are now saved. Blank duties no longer turn into "-".',
      'Changing the date now loads that day; unsaved work is kept as a draft per date.',
      'New A4 PDF layout with clear green line banners; one-tap Share to WhatsApp.',
      'Installable app (Add to Home Screen), update notice and these release notes.'
    ]
  }
];
