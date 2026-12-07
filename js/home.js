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
   Hero shape pattern (index.html .hero-shapes, styles in css/styles.css)
   The shapes sit under the headline, so they never get pointer events of
   their own. Instead pointer positions are tested against each shape: inside
   its outline, or within 60px of its centre, reveals it for good. Touch
   devices reveal them in turn instead, and reduced motion shows them filled
   from the start (CSS only). Nothing starts until the intro has finished.
   ========================================================================== */
(function () {
  'use strict';

  var svg = document.querySelector('.hero-shapes');
  if (!svg || !svg.querySelectorAll) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var RANGE = 60;      /* px from a shape's centre */
  var STAGGER = 120;   /* ms between shapes on touch devices */
  var shapes = Array.prototype.slice.call(svg.querySelectorAll('.hero-shape'));

  function reveal(shape) { shape.classList.add('is-shown'); }

  function revealInTurn() {
    shapes.forEach(function (shape, i) {
      setTimeout(function () { reveal(shape); }, i * STAGGER);
    });
  }

  function followPointer() {
    var hidden = shapes.slice();
    var centres = null;
    var pointer = { x: 0, y: 0 };
    var frame = 0;
    var point = svg.createSVGPoint ? svg.createSVGPoint() : null;

    function measure() {
      centres = hidden.map(function (shape) {
        var r = shape.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
    }

    function inside(shape) {
      var base = shape.querySelector('.hero-shape-base');
      var ctm = svg.getScreenCTM();
      if (!point || !ctm || !base.isPointInFill) return false;
      point.x = pointer.x;
      point.y = pointer.y;
      return base.isPointInFill(point.matrixTransform(ctm.inverse()));
    }

    function check() {
      frame = 0;
      var area = svg.getBoundingClientRect();
      if (pointer.x < area.left - RANGE || pointer.x > area.right + RANGE ||
          pointer.y < area.top - RANGE || pointer.y > area.bottom + RANGE) return;
      if (!centres) measure();
      var keep = [];
      var keepCentres = [];
      hidden.forEach(function (shape, i) {
        var c = centres[i];
        if (Math.hypot(pointer.x - c.x, pointer.y - c.y) <= RANGE || inside(shape)) reveal(shape);
        else { keep.push(shape); keepCentres.push(c); }
      });
      hidden = keep;
      centres = keepCentres;
      if (!hidden.length) stop();
    }

    function onMove(e) {
      if (e.pointerType === 'touch') return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      if (!frame) frame = requestAnimationFrame(check);
    }

    function remeasure() { centres = null; }

    function stop() {
      document.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', remeasure);
      window.removeEventListener('resize', remeasure);
    }

    document.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', remeasure, { passive: true });
    window.addEventListener('resize', remeasure, { passive: true });
  }

  var started = false;
  function start() {
    if (started) return;
    started = true;
    /* Decided now rather than on load, so it reflects the current input. */
    var finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (finePointer) followPointer();
    else revealInTurn();
  }

  /* hero-in is already set if the intro was skipped and the hero came in
     before this script ran; otherwise wait for the intro to finish. */
  if (document.documentElement.classList.contains('hero-in')) start();
  else document.addEventListener('aisoc:intro-done', start);
})();
