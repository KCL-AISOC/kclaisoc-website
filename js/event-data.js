/* ==========================================================================
   KCL AISOC, event-data.js
   The single list of society events. The home page "Upcoming events" list,
   the Events page and each event's own page all read from here, so an event
   only ever needs to be entered once.
   ========================================================================== */

/* --------------------------------------------------------------------------
   HOW TO ADD AN EVENT
   --------------------------------------------------------------------------
   1. Copy the example object below into AISOC_EVENTS and fill it in.
   2. start / end are ISO date-times WITH the London offset:
        +01:00 from late March to late October (BST)
        +00:00 for the rest of the year (GMT)
   3. That is all. While the end time is in the future the event shows as
      upcoming (with its sign-up link). Once the end time passes it moves
      to "Past events" on its own and the sign-up link disappears. Nothing
      else needs editing when an event finishes.

   Fields
     id         Short unique slug, e.g. 'spring-week-panel'. An event page
                links itself to this entry with <body data-event-id="...">.
     title      Event name.
     category   workshops | speakers | competitions | networking
                (drives the Events page filter and the card tag).
     start/end  ISO date-times, see above.
     when       Human date and time, e.g. 'Wednesday 7 October 2026 · 6.30pm to 8pm'.
     where      Venue, e.g. 'Bush House, Strand Campus'.
     summary    Present or future tense copy, shown while upcoming.
     recap      Past tense copy, shown once the event has ended.
                Optional: falls back to summary.
     signupUrl  Optional. Shown only while the event is upcoming.
     page       Optional. The event's own page, e.g. 'spring-week-panel.html'.

   To preview the site as of another date, add ?preview-date=2026-10-01 to
   any page URL.

   COMING SOON (optional)
   AISOC_COMING_SOON lists events that are planned but have no date yet.
   When nothing is upcoming, the home page shows the most recent past event
   and these as a "Coming up" row beneath it. Once an event has a date,
   remove it here and add it to AISOC_EVENTS above.
     title      Event name, e.g. 'Speaker series'.
     category   workshops | speakers | competitions | networking, or any
                short label (shown as given if it is not one of these).
     note       One short line, e.g. 'Dates announced soon'.
   Leave the array empty ([]) to hide the row.
   -------------------------------------------------------------------------- */

window.AISOC_EVENTS = [
  {
    id: 'spring-week-panel',
    title: 'Spring Week Panel',
    category: 'speakers',
    start: '2026-10-07T18:30:00+01:00',
    end: '2026-10-07T20:00:00+01:00',
    when: 'Wednesday 7 October 2026 · 6.30pm to 8pm',
    where: 'Bush House, Strand Campus',
    summary: 'Six KCL students who have completed spring weeks talk through what the week looks like day to day, what doing well involves, and how they approached networking. Open to KCL students, run with KCL Capital Markets Society, KREPS and KCL Green Finance Society.',
    recap: 'Six KCL students who have completed spring weeks talked through what the week looks like day to day, what doing well involves, and how they approached networking. Run with KCL Capital Markets Society, KREPS and KCL Green Finance Society.',
    signupUrl: 'https://forms.gle/qQHoRtk6SXhtvFoa8',
    page: 'spring-week-panel.html'
  }
];

// TODO: Muntasir must confirm these three before deploying. They are
// placeholders for the home page "Coming up" row, not confirmed events.
window.AISOC_COMING_SOON = [
  { title: 'Speaker series', category: 'speakers', note: 'Dates announced soon' },
  { title: 'Pitch competition', category: 'competitions', note: 'Dates announced soon' },
  { title: 'Conference', category: 'Conference', note: 'Dates announced soon' }
];
