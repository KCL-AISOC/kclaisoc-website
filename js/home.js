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
   "60+" is shown as a fallback.
   -------------------------------------------------------------------------- */

var MEMBERS_SHEET_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vS7vrVQ1DIpFtBXDiYbL07P01n8BnrSaLp2khQplePJfkq_Y4Odw-AX7FDN45IkzTu-O_tmjg0c4h6X/pub?gid=1163297358&single=true&output=csv';

(function () {
  'use strict';

  var FALLBACK_COUNT = '60+';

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

  /* The text the circles keep clear of. */
  function textBlocks() {
    return [one('.opening-meta')].concat(
      Array.prototype.slice.call(document.querySelectorAll('.opening h1 > span')),
      [one('.opening-bottom p'), one('.opening-bottom .editorial-button')]
    );
  }

  /* Right edge of the headline column's actual text, in layer pixels. */
  function textRight() {
    var left = layer.getBoundingClientRect().left;
    var right = 0;
    textBlocks().slice(1).forEach(function (node) {
      if (!node) return;
      var range = document.createRange();
      range.selectNodeContents(node);
      right = Math.max(right, range.getBoundingClientRect().right - left);
    });
    return right;
  }

  /* The lion sits in the open space between the headline text and the
     film, where it reads in full and is not behind any letters. (Tried
     against centring it on the film's edge and tucking it behind the film
     at the right: both hid most of it behind the film.) Where that space is
     too narrow it starts just right of the text and shrinks to fit, letting
     up to a quarter of it sit behind the film. On phones, with no free
     space, a smaller lion bleeds off the right edge beside the headline. */
  var RATIO = 421 / 625;   /* lion width / height, from lion-line.svg */
  function placeLion(box, measure) {
    var height = box.height * 0.76;
    var width = height * RATIO;
    var film = measure(one('.film-window'));
    if (window.matchMedia('(max-width: 640px)').matches || !film) {
      var head = measure(one('.opening h1'));
      /* Keep the glow beside the headline, clear of the eyebrow and the
         introductory copy above and below it. */
      var small = box.height * 0.45;
      if (head) small = Math.min(small, head.height + 32);
      return { cx: box.width - small * RATIO * 0.1, cy: head ? head.top + head.height / 2 : box.height / 2, height: small };
    }
    var right = textRight();
    var gap = film.left - right;
    if (width <= gap - 24) return { cx: (right + film.left) / 2, cy: box.height / 2, height: height };
    width = Math.max(box.height * 0.45 * RATIO, Math.min(width, (gap - 16) / 0.75));
    return { cx: right + 16 + width / 2, cy: box.height / 2, height: width / RATIO };
  }

  window.ShapeField.init(layer, {
    seed: 2026,
    /* 24 to 32 on wide screens, fewer as the hero narrows so the text
       areas can stay sparse. */
    count: function (w) {
      if (w <= 640) return 9;
      if (w <= 960) return 14;
      if (w < 1280) return 18;
      return Math.max(24, Math.min(32, Math.round(w / 55)));
    },
    avoid: textBlocks,
    lion: { src: 'assets/images/lion-line.svg', place: placeLion, opacity: 0.25, glowRadius: 80 },
    drawOn: ['aisoc:hero-reveal', 'aisoc:intro-done'],
    interactOn: 'aisoc:intro-done',
    startedIf: function () { return html.classList.contains('hero-in'); }
  });
})();

