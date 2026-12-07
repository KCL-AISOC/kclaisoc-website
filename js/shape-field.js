/* ==========================================================================
   KCL AISOC, shape-field.js
   A decorative field of circle shapes (full, half and quarter circles) with
   an optional line drawing of the society lion, drawn into any positioned
   container. Shapes draw their outline in, then fill when the pointer comes
   near and stay filled. Lion pieces glow briefly as the pointer passes.
   Styles: "Shape field" in css/styles.css.

     var field = ShapeField.init(container, options);

   Options (all optional)
     seed          number   same seed, same layout
     layout        'auto' or a hand placed list of
                   { x, y, size, type: 'full'|'half'|'quarter', turn: 0-3 }
                   with x, y, size as fractions of the container height
     count         number, or function (width, height) returning one
     cell          number, or function (width, height): grid cell size in px
     avoid         function returning elements to keep clear of (text);
                   cells over them are kept much sparser
     avoidDensity  0-1, chance a cell over text still gets a shape (0.12)
     palette       [{ fill, opacity }] fills, used in turn
     rest          { color, opacity } resting outline
     revealRadius  px from a shape's centre that reveals it (60)
     autoFill      how many shapes fill by themselves once drawn (0)
     lion          { src, place(box, measure) -> { cx, cy, height },
                     opacity, glowRadius, origin: [x, y] in lion units,
                     clear: keep circles sparse over the lion (true) }
     drawOn        event name(s) on document that start the draw in
                   ('load' means the window load event, the default)
     interactOn    event name(s) after which the pointer is followed
                   (defaults to drawOn)
     startedIf     function: true if those events have already happened

   The layer never takes pointer events. The pointer is followed at
   document level, so shapes react under text and the film, and only while
   the container is on screen. Touch devices reveal the shapes one by one
   after the draw in; reduced motion shows everything finished at once.
   ========================================================================== */
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var lionCache = {};

  var DEFAULTS = {
    seed: 1,
    layout: 'auto',
    count: 28,
    cell: null,
    avoid: null,
    avoidDensity: 0.12,
    palette: [
      { fill: 'var(--gold)', opacity: 0.2 },
      { fill: 'var(--cream)', opacity: 0.1 },
      { fill: 'color-mix(in srgb, var(--navy) 70%, var(--cream))', fallback: '#50607a', opacity: 0.45 },
      { fill: 'color-mix(in srgb, var(--grey) 55%, var(--cream))', fallback: '#a1a7aa', opacity: 0.16 }
    ],
    rest: { color: 'var(--cream)', opacity: 0.13 },
    revealRadius: 60,
    autoFill: 0,
    lion: null,
    drawOn: 'load',
    interactOn: null,
    startedIf: null
  };

  /* Small seeded random generator, so a layout is the same on every visit. */
  function random(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function el(name, attrs) {
    var node = document.createElementNS(NS, name);
    for (var key in attrs) node.setAttribute(key, attrs[key]);
    return node;
  }

  function list(value) {
    return value ? [].concat(value) : [];
  }

  function result(value, a, b) {
    return typeof value === 'function' ? value(a, b) : value;
  }

  /* The path for one shape in a square cell at (x, y) of size s. */
  function shapePath(type, turn, x, y, s) {
    var r = s / 2;
    if (type === 'full') {
      return 'M' + x + ' ' + (y + r) + 'A' + r + ' ' + r + ' 0 1 0 ' + (x + s) + ' ' + (y + r) +
        'A' + r + ' ' + r + ' 0 1 0 ' + x + ' ' + (y + r) + 'Z';
    }
    if (type === 'half') {
      return [
        'M' + x + ' ' + (y + s) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + s) + ' ' + (y + s) + 'Z',
        'M' + x + ' ' + y + 'A' + r + ' ' + r + ' 0 0 1 ' + x + ' ' + (y + s) + 'Z',
        'M' + (x + s) + ' ' + y + 'A' + r + ' ' + r + ' 0 0 1 ' + x + ' ' + y + 'Z',
        'M' + (x + s) + ' ' + (y + s) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + s) + ' ' + y + 'Z'
      ][turn % 4];
    }
    return [
      'M' + x + ' ' + y + 'L' + (x + s) + ' ' + y + 'A' + s + ' ' + s + ' 0 0 1 ' + x + ' ' + (y + s) + 'Z',
      'M' + (x + s) + ' ' + y + 'L' + (x + s) + ' ' + (y + s) + 'A' + s + ' ' + s + ' 0 0 1 ' + x + ' ' + y + 'Z',
      'M' + (x + s) + ' ' + (y + s) + 'L' + x + ' ' + (y + s) + 'A' + s + ' ' + s + ' 0 0 1 ' + (x + s) + ' ' + y + 'Z',
      'M' + x + ' ' + (y + s) + 'L' + x + ' ' + y + 'A' + s + ' ' + s + ' 0 0 1 ' + (x + s) + ' ' + (y + s) + 'Z'
    ][turn % 4];
  }

  function overlap(a, b) {
    var w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    var h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 0 && h > 0 ? w * h : 0;
  }

  /* Auto layout: a grid of square cells fitted to the container, with a
     shape in some of them, chosen at random but kept sparse over text. */
  function autoLayout(o, w, h, avoidRects) {
    var rand = random(o.seed);
    var s = result(o.cell, w, h) || h / Math.max(3, Math.round(h / 130));
    var cols = Math.max(1, Math.floor(w / s));
    var rows = Math.max(1, Math.floor(h / s));
    var ox = (w - cols * s) / 2;
    var oy = (h - rows * s) / 2;
    var cells = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var box = { left: ox + c * s, top: oy + r * s, right: ox + (c + 1) * s, bottom: oy + (r + 1) * s };
        var covered = 0;
        avoidRects.forEach(function (a) { covered += overlap(box, a); });
        cells.push({ x: box.left, y: box.top, weight: covered > 0.15 * s * s ? o.avoidDensity : 1, key: rand() });
      }
    }
    var target = Math.min(cells.length, Math.round(result(o.count, w, h)));
    /* Weighted pick without replacement, still deterministic for the seed. */
    cells.forEach(function (cell) { cell.key = Math.pow(cell.key, 1 / cell.weight); });
    cells.sort(function (a, b) { return b.key - a.key; });
    return cells.slice(0, target)
      .sort(function (a, b) { return a.y - b.y || a.x - b.x; })
      .map(function (cell) {
        var pick = rand();
        return {
          x: cell.x, y: cell.y, size: s,
          type: pick < 0.3 ? 'full' : pick < 0.65 ? 'half' : 'quarter',
          turn: Math.floor(rand() * 4)
        };
      });
  }

  function loadLion(src) {
    if (!lionCache[src]) {
      lionCache[src] = fetch(src)
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
        .then(function (text) {
          var doc = new DOMParser().parseFromString(text, 'image/svg+xml');
          var svg = doc.querySelector('svg');
          var vb = (svg.getAttribute('viewBox') || '0 0 100 100').split(/[\s,]+/).map(Number);
          return {
            width: vb[2], height: vb[3],
            paths: Array.prototype.map.call(svg.querySelectorAll('path'), function (p) { return p.getAttribute('d'); })
          };
        });
    }
    return lionCache[src];
  }

  function init(container, options) {
    if (!container) return null;
    var o = {};
    for (var k in DEFAULTS) o[k] = DEFAULTS[k];
    for (var j in options) o[j] = options[j];

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var lionData = null;
    var svg = null;
    var shapes = [];      /* { node, cx, cy, reach, shown } */
    var pieces = [];      /* { node, points: [x, y, ...], lit, last } */
    var shown = {};       /* indices revealed so far, kept across rebuilds */
    var drawn = false;
    var interacting = false;
    var visible = true;
    var built = { w: 0, h: 0 };
    var pointer = { x: 0, y: 0 };
    var frame = 0;
    var cooling = 0;

    function build() {
      var w = container.clientWidth;
      var h = container.clientHeight;
      if (!w || !h) return;
      built = { w: w, h: h };
      var box = container.getBoundingClientRect();
      var avoidRects = list(result(o.avoid)).filter(Boolean).map(function (node) {
        var r = node.getBoundingClientRect();
        return { left: r.left - box.left - 8, top: r.top - box.top - 8, right: r.right - box.left + 8, bottom: r.bottom - box.top + 8 };
      });

      var next = el('svg', { 'class': 'shape-field' + (drawn ? ' is-drawn' : ''), viewBox: '0 0 ' + w + ' ' + h,
        'aria-hidden': 'true', focusable: 'false' });
      /* In the document before anything is measured (path lengths need it). */
      if (svg && svg.parentNode) svg.parentNode.replaceChild(next, svg);
      else container.appendChild(next);
      svg = next;

      /* Where the lion goes, worked out first so the circles can keep clear
         of it as they do of text, and it reads as one drawing. */
      var spot = null;
      if (lionData && o.lion) {
        spot = o.lion.place ? o.lion.place({ width: w, height: h }, measure) : { cx: w / 2, cy: h / 2, height: h * 0.75 };
        if (spot && o.lion.clear !== false) {
          var lw = spot.height * lionData.width / lionData.height;
          avoidRects.push({ left: spot.cx - lw * 0.42, right: spot.cx + lw * 0.42, top: spot.cy - spot.height * 0.45, bottom: spot.cy + spot.height * 0.45 });
        }
      }

      /* Circles */
      var layout = Array.isArray(o.layout)
        ? o.layout.map(function (s) { return { x: s.x * h, y: s.y * h, size: s.size * h, type: s.type, turn: s.turn || 0 }; })
        : autoLayout(o, w, h, avoidRects);
      var rand = random(o.seed + 7);
      shapes = layout.map(function (s, i) {
        var tone = o.palette[i % o.palette.length];
        var g = el('g', { 'class': 'sf-shape' + (shown[i] ? ' is-shown' : '') });
        var mixed = !tone.fallback || (window.CSS && CSS.supports && CSS.supports('color', tone.fill));
        g.style.setProperty('--sf-fill', mixed ? tone.fill : tone.fallback);
        g.style.setProperty('--sf-fill-opacity', tone.opacity);
        g.style.setProperty('--sf-delay', (rand() * 0.6).toFixed(2) + 's');
        var d = shapePath(s.type, s.turn, s.x, s.y, s.size);
        g.appendChild(el('path', { 'class': 'sf-base', d: d, pathLength: 1 }));
        g.appendChild(el('path', { 'class': 'sf-line', d: d, pathLength: 1 }));
        next.appendChild(g);
        var centre = shapeCentre(s);
        return { node: g, cx: centre[0], cy: centre[1], reach: Math.max(o.revealRadius, s.size * 0.45), shown: !!shown[i] };
      });
      next.style.setProperty('--sf-rest-color', o.rest.color);
      next.style.setProperty('--sf-rest-opacity', o.rest.opacity);

      /* Lion */
      pieces = [];
      if (spot) {
        var k = spot.height / lionData.height;
        var tx = spot.cx - (lionData.width * k) / 2;
        var ty = spot.cy - spot.height / 2;
        var lg = el('g', { 'class': 'sf-lion', transform: 'translate(' + tx.toFixed(1) + ' ' + ty.toFixed(1) + ') scale(' + k.toFixed(4) + ')' });
        if (o.lion.opacity != null) next.style.setProperty('--sf-lion-opacity', o.lion.opacity);
        var origin = o.lion.origin || [lionData.width * 0.45, lionData.height * 0.38];
        next.appendChild(lg);
        var order = [];
        lionData.paths.forEach(function (d) {
          var piece = el('g', { 'class': 'sf-lion-piece' });
          piece.appendChild(el('path', { 'class': 'sf-lion-glow', d: d, pathLength: 1 }));
          var line = el('path', { 'class': 'sf-lion-line', d: d, pathLength: 1 });
          piece.appendChild(line);
          lg.appendChild(piece);
          /* Points along the piece, in container pixels, for the glow. */
          var total = line.getTotalLength();
          var step = Math.max(2, 10 / k);
          var pts = [];
          var sx = 0, sy = 0, n = 0;
          for (var t = 0; t <= total; t += step) {
            var p = line.getPointAtLength(t);
            pts.push(tx + p.x * k, ty + p.y * k);
            sx += p.x; sy += p.y; n++;
          }
          var entry = { node: piece, points: pts, lit: false, last: 0 };
          pieces.push(entry);
          order.push({ entry: entry, d: Math.hypot(sx / n - origin[0], sy / n - origin[1]) });
        });
        /* Draw in from the mane outward: nearest the origin first. */
        order.sort(function (a, b) { return a.d - b.d; });
        order.forEach(function (item, i) {
          item.entry.node.style.setProperty('--sf-delay', ((i / Math.max(1, order.length - 1)) * 0.8).toFixed(3) + 's');
        });
      }
    }

    function shapeCentre(s) {
      var r = s.size / 2;
      if (s.type === 'full') return [s.x + r, s.y + r];
      if (s.type === 'half') return [[s.x + r, s.y + s.size * 0.79], [s.x + s.size * 0.21, s.y + r], [s.x + r, s.y + s.size * 0.21], [s.x + s.size * 0.79, s.y + r]][s.turn % 4];
      return [[s.x + s.size * 0.42, s.y + s.size * 0.42], [s.x + s.size * 0.58, s.y + s.size * 0.42], [s.x + s.size * 0.58, s.y + s.size * 0.58], [s.x + s.size * 0.42, s.y + s.size * 0.58]][s.turn % 4];
    }

    /* Rects of page elements relative to the container, for lion placement. */
    function measure(node) {
      if (!node) return null;
      var a = container.getBoundingClientRect();
      var r = node.getBoundingClientRect();
      return { left: r.left - a.left, top: r.top - a.top, right: r.right - a.left, bottom: r.bottom - a.top, width: r.width, height: r.height };
    }

    function reveal(i) {
      var s = shapes[i];
      if (!s || s.shown) return;
      s.shown = true;
      shown[i] = true;
      s.node.classList.add('is-shown');
    }

    /* Pointer: one check per animation frame, in container coordinates. */
    function check() {
      frame = 0;
      if (!visible || !svg) return;
      var box = container.getBoundingClientRect();
      var x = pointer.x - box.left;
      var y = pointer.y - box.top;
      var glow = (o.lion && o.lion.glowRadius) || 80;
      if (x < -glow || y < -glow || x > box.width + glow || y > box.height + glow) return;

      for (var i = 0; i < shapes.length; i++) {
        var s = shapes[i];
        if (!s.shown && Math.hypot(x - s.cx, y - s.cy) <= s.reach) reveal(i);
      }

      var now = performance.now();
      for (var p = 0; p < pieces.length; p++) {
        if (near(pieces[p], x, y, glow)) {
          pieces[p].last = now;
          if (!pieces[p].lit) { pieces[p].lit = true; pieces[p].node.classList.add('is-lit'); }
        }
      }
      if (!cooling) cooling = requestAnimationFrame(cool);
    }

    function near(piece, x, y, radius) {
      var pts = piece.points;
      var r2 = radius * radius;
      for (var q = 0; q < pts.length; q += 2) {
        var dx = pts[q] - x;
        var dy = pts[q + 1] - y;
        if (dx * dx + dy * dy <= r2) return true;
      }
      return false;
    }

    /* A lit piece stays lit while the pointer is near it (even resting
       still) and lets go a moment after it leaves; the CSS transition then
       fades it back over about 1.5s. */
    function cool() {
      cooling = 0;
      var box = container.getBoundingClientRect();
      var x = pointer.x - box.left;
      var y = pointer.y - box.top;
      var glow = (o.lion && o.lion.glowRadius) || 80;
      var now = performance.now();
      var any = false;
      pieces.forEach(function (piece) {
        if (!piece.lit) return;
        if (near(piece, x, y, glow)) piece.last = now;
        if (now - piece.last > 120) { piece.lit = false; piece.node.classList.remove('is-lit'); }
        else any = true;
      });
      if (any) cooling = requestAnimationFrame(cool);
    }

    function onMove(e) {
      if (e.pointerType === 'touch') return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      if (!frame) frame = requestAnimationFrame(check);
    }

    function draw() {
      if (drawn) return;
      drawn = true;
      if (svg) svg.classList.add('is-drawn');
      var fine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      if (reduce) {
        shapes.forEach(function (s, i) { reveal(i); });
        return;
      }
      /* After the lion has drawn (about 2s): touch devices reveal every
         shape in turn; otherwise fill any autoFill shapes. */
      setTimeout(function () {
        if (!fine) {
          shapes.forEach(function (s, i) { setTimeout(function () { reveal(i); }, i * 120); });
        } else if (o.autoFill) {
          var rand = random(o.seed + 13);
          var order = shapes.map(function (s, i) { return { i: i, k: rand() }; })
            .sort(function (a, b) { return a.k - b.k; }).slice(0, o.autoFill);
          order.forEach(function (item, n) { setTimeout(function () { reveal(item.i); }, n * 300); });
        }
      }, 2000);
    }

    function interact() {
      if (interacting || reduce) return;
      interacting = true;
      document.addEventListener('pointermove', onMove, { passive: true });
    }

    function whenever(events, fn) {
      list(events).forEach(function (name) {
        if (name === 'load') {
          if (document.readyState === 'complete') fn();
          else window.addEventListener('load', fn, { once: true });
        } else {
          document.addEventListener(name, fn, { once: true });
        }
      });
    }

    /* Keep the layer fitted to the container. */
    var resizeTimer = 0;
    if ('ResizeObserver' in window) {
      new ResizeObserver(function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
          if (Math.abs(container.clientWidth - built.w) > 2 || Math.abs(container.clientHeight - built.h) > 2) build();
        }, 150);
      }).observe(container);
    }

    /* Only follow the pointer while the container is on screen. */
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; }).observe(container);
    }

    /* Listen straight away, so an event that fires while the lion is still
       loading is not missed; act on it once the layer is built. */
    var ready = false;
    var wantDraw = false;
    var wantInteract = false;
    function requestDraw() { wantDraw = true; if (ready) draw(); }
    function requestInteract() { wantInteract = true; if (ready) interact(); }
    whenever(o.drawOn, requestDraw);
    whenever(o.interactOn || o.drawOn, requestInteract);

    function start() {
      ready = true;
      build();
      if (result(o.startedIf)) { wantDraw = true; wantInteract = true; }
      if (wantDraw) draw();
      if (wantInteract) interact();
    }

    if (o.lion && o.lion.src) {
      loadLion(o.lion.src).then(function (data) { lionData = data; }, function () {}).then(start);
    } else {
      start();
    }

    return {
      rebuild: build,
      reveal: reveal,
      draw: draw
    };
  }

  window.ShapeField = { init: init };
})();
