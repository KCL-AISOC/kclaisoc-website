/* ==========================================================================
   KCL AISOC, home.js
   Live member counter from Google Sheets
   ========================================================================== */

/* --------------------------------------------------------------------------
   HOW TO CONNECT THE LIVE MEMBER COUNTER
   --------------------------------------------------------------------------
   For PRIVACY, do NOT publish the whole member sheet. Publish a count only:
   1. In the member spreadsheet, add a new tab named "Count".
   2. In its cell A1 put a formula that counts the member rows, e.g.
         =COUNTA('Form Responses 1'!A2:A)
      (replace 'Form Responses 1' with the exact name of your responses tab).
   3. File → Share → Publish to web → pick the "Count" tab (NOT Entire document)
      → CSV → Publish, and STOP publishing the entire document.
   4. Paste that count-only URL as MEMBERS_SHEET_URL below.

   The code reads the number, rounds it DOWN to the nearest 5, and shows "N+"
   (so 61 and 63 show "60+", 66 shows "65+"). It also still works if you point
   it at a full sheet (it counts rows minus the header). If the fetch fails,
   "130+" is shown as a fallback.
   -------------------------------------------------------------------------- */

var MEMBERS_SHEET_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vS7vrVQ1DIpFtBXDiYbL07P01n8BnrSaLp2khQplePJfkq_Y4Odw-AX7FDN45IkzTu-O_tmjg0c4h6X/pub?gid=1163297358&single=true&output=csv';

(function () {
  'use strict';

  var FALLBACK_COUNT = '130+';

  function updateMemberCount(count) {
    var el = document.getElementById('member-count');
    if (el) {
      el.textContent = count;
    }
  }

  // Feed the real number into the GSAP count-up animation in main.js, which
  // reads data-count as its target. Without this the animation overwrites the
  // fetched count with the hardcoded default when the stats bar scrolls in.
  function setCountTarget(n) {
    var el = document.getElementById('member-count');
    if (el) {
      el.setAttribute('data-count', n);
    }
  }

  // Round down to the nearest 5 (61 -> 60, 66 -> 65).
  function roundDownToFive(n) {
    return Math.floor(n / 5) * 5;
  }

  // Pull the member count from the CSV. Supports two shapes:
  //  - a count-only sheet: a cell that is just a number (with or without a
  //    title row above it, e.g. "Number of Members" then "61")
  //  - a full sheet: count the data rows (non-empty lines minus the header)
  function parseCount(csv) {
    var lines = csv.split('\n').map(function (l) {
      return l.trim();
    }).filter(function (l) {
      return l.length > 0;
    });

    // Count-only sheet: take the last line that is just a number (strip quotes).
    var numberOnly = null;
    lines.forEach(function (l) {
      var cell = l.replace(/^"|"$/g, '').trim();
      if (/^\d+$/.test(cell)) numberOnly = parseInt(cell, 10);
    });
    if (numberOnly !== null) return numberOnly;

    // Full sheet: data rows = non-empty lines minus the header row.
    return Math.max(0, lines.length - 1);
  }

  function signalReady() {
    window.__memberCountReady = true;
    document.dispatchEvent(new CustomEvent('memberCountReady'));
  }

  async function fetchMemberCount() {
    if (!MEMBERS_SHEET_URL || MEMBERS_SHEET_URL.trim() === '') {
      updateMemberCount(FALLBACK_COUNT);
      signalReady();
      return;
    }

    try {
      var response = await fetch(MEMBERS_SHEET_URL, { cache: 'no-store' });
      if (!response.ok) throw new Error('HTTP ' + response.status);

      var csv = await response.text();
      var rounded = roundDownToFive(parseCount(csv));

      // Display as "N+" for a sense of live, growing membership
      if (rounded > 0) {
        setCountTarget(rounded);
        updateMemberCount(rounded + '+');
      } else {
        updateMemberCount(FALLBACK_COUNT);
      }
    } catch (err) {
      // Network error, CORS issue, or sheet not published - use fallback
      updateMemberCount(FALLBACK_COUNT);
    }

    signalReady();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', fetchMemberCount);
  } else {
    fetchMemberCount();
  }
})();

/* Sprite hover is delegated by icons.js. Keyboard focus uses the same draw. */
(function () {
  'use strict';

  var icons = window.AISOCIcons;
  if (!icons) return;

  document.querySelectorAll('.market-row > summary').forEach(function (row) {
    row.addEventListener('focus', function () {
      if (!row.matches(':focus-visible')) return;
      icons.hydrate(row).then(function () {
        if (document.activeElement === row) icons.redraw(row);
      });
    });
  });
})();

/* ==========================================================================
   Hero shape field (js/shape-field.js): circles across the whole hero and
   the lion line drawing as its centrepiece. The lion draws in on
   aisoc:hero-reveal (or once the hero is in, if the intro is skipped); the
   pointer is followed from aisoc:intro-done.
   ========================================================================== */
(function () {
  'use strict';

  var layer = document.querySelector('.hero-field');
  if (!layer || !window.ShapeField) return;
  var html = document.documentElement;

  function one(selector) { return document.querySelector(selector); }

  /* Fit the whole lion into the gap, including room for the glow. */
  var RATIO = 421 / 625;   /* lion width / height, from lion-line.svg */
  function placeLion(box, measure) {
    var copy = measure(one('.opening-copy'));
    var film = measure(one('.opening-film'));
    var eyebrow = measure(one('.opening-meta span'));
    if (!copy || !film) return null;
    var gap = film.left - copy.right;
    var height = Math.min(box.height * 0.74, (gap - 64) / RATIO, box.height - 2 * (eyebrow.bottom + 24));
    if (height < 120) return null;
    return { cx: (copy.right + film.left) / 2, cy: box.height / 2, height: height };
  }

  window.ShapeField.init(layer, {
    seed: 2026,
    style: function (count) {
      var crowns = Math.min(Math.max(0, count - 1), count >= 18 ? 3 : 2);
      return { coins: count - crowns, crowns: crowns };
    },
    count: function (w) {
      if (w < 768) return 7;
      return Math.min(28, Math.round(w / 82));
    },
    cell: function (w, h) {
      var size = w < 768 ? 48 : w < 1280 ? 84 : 106;
      return h / Math.max(3, Math.round(h / size));
    },
    lion: { src: 'assets/images/lion-line.svg', place: placeLion, opacity: 0.25, glowRadius: 80 },
    drawOn: ['aisoc:hero-reveal', 'aisoc:intro-done'],
    interactOn: 'aisoc:intro-done',
    startedIf: function () { return html.classList.contains('hero-in'); }
  });
})();

