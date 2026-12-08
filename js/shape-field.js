/* ==========================================================================
   KCL AISOC, shape-field.js
   A decorative field of circle shapes (full, half and quarter circles) with
   an optional line drawing of the society lion, drawn into any positioned
   container. Shapes draw their outline in, then fill when the pointer comes
   near and stay filled. Lion pieces glow briefly as the pointer passes.
   Styles: "Shape field" in css/styles.css and css/shape-styles.css.

     var field = ShapeField.init(container, options);

   or, with a named preset (see PRESETS at the end of this file), simply
     <div data-shape-field="about" aria-hidden="true"></div>
   which is set up on its own once this script runs. Load the script only
   on pages that use it.

   Options (all optional)
     preset        name of a preset to start from; options given here win
     seed          number   same seed, same layout
     layout        'auto' or a hand placed list of
                   { x, y, size, type: 'full'|'half'|'quarter', turn: 0-3 }
                   with x, y, size as fractions of the container height
     count         number, or function (width, height) returning one
     style         'plain', 'coins', 'crowns', 'fanlights' or 'markets';
                   a map of style weights, or a function of the final count
     mix           [a, b]: auto layout shapes are full circles below a,
                   halves below b, quarters above ([0.3, 0.65])
     cell          number, or function (width, height): grid cell size in px
     avoid         function returning elements (or viewport rects) to keep
                   clear of, such as text; cells over them are kept much
                   sparser
     avoidDensity  0-1, chance a cell over text still gets a shape (0.12)
     avoidShare    0-1, how much of a cell text must cover to count (0.15)
     faint         0-1, fill strength of shapes that touch text at all (1)
     palette       [{ fill, opacity }] fills, used in turn
     rest          { color, opacity } resting outline
     revealRadius  px from a shape's centre that reveals it (60)
     drawTime      seconds each outline takes to draw in (1.6)
     stagger       seconds over which the outlines start (0.6)
     autoFill      how many shapes fill by themselves once drawn (0);
                   shapes over text are never picked
     fillDelay     ms after the draw before those fill, and before touch
                   devices start revealing every shape (2000)
     lion          { src, place(box, measure, snap) -> { cx, cy, height }
                     or null for no lion, opacity, color, litColor,
                     glowRadius, origin: [x, y] in lion units,
                     clear: set to false to allow shapes over the lion }
                   snap(spot) moves a spot onto the auto layout grid,
                   centred in a column and on a row line, so it takes few
                   cells; place can use it before checking the spot.
     drawOn        event name(s) on document that start the draw in
                   ('load' means the window load event, the default)
     interactOn    event name(s) after which the pointer is followed
                   (defaults to drawOn)
     startedIf     function: true if those events have already happened
     failsafe      ms after which the draw starts anyway, in case its
                   event never comes (off)
     measureOnDraw lay out again just before the draw, for text that is
                   still moving into place at first (false)

   Elements marked data-shape-avoid in the containing band reserve space
   around their visible boxes. The layer never takes pointer events and
   tracks the pointer only while on screen. Touch devices reveal shapes one by one
   after the draw in; reduced motion shows everything finished at once.
   ========================================================================== */
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var lionCache = {};
  var miniLion = new URL('../assets/images/lion-mini.svg', document.currentScript.src).href;

  var DEFAULTS = {
    seed: 1,
    layout: 'auto',
    count: 28,
    style: 'plain',
    mix: [0.3, 0.65],
    cell: null,
    avoid: null,
    avoidDensity: 0.12,
    avoidShare: 0.15,
    faint: 1,
    palette: [
      { fill: 'var(--gold)', opacity: 0.2 },
      { fill: 'var(--cream)', opacity: 0.1 },
      { fill: 'color-mix(in srgb, var(--navy) 70%, var(--cream))', fallback: '#50607a', opacity: 0.45 },
      { fill: 'color-mix(in srgb, var(--grey) 55%, var(--cream))', fallback: '#a1a7aa', opacity: 0.16 }
    ],
    rest: { color: 'var(--cream)', opacity: 0.13 },
    revealRadius: 60,
    drawTime: 1.6,
    stagger: 0.6,
    autoFill: 0,
    fillDelay: 2000,
    lion: null,
    drawOn: 'load',
    interactOn: null,
    startedIf: null,
    failsafe: null,
    measureOnDraw: false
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

  /* Use a 100 unit tile for the new drawings, then scale each tile to its
     cell. The non-scaling strokes keep the weight of the original field. */
  var STYLES = ['plain', 'coins', 'crowns', 'fanlights', 'markets'];

  function styleOrder(value, count, seed) {
    if (typeof value === 'string') return Array(count).fill(STYLES.indexOf(value) >= 0 ? value : 'plain');
    var weights = STYLES.map(function (name) { return Math.max(0, Number(value && value[name]) || 0); });
    var total = weights.reduce(function (sum, weight) { return sum + weight; }, 0);
    if (!total) return Array(count).fill('plain');

    var styles = [];
    var sum = 0;
    weights.forEach(function (weight, i) {
      sum += weight;
      var limit = Math.round(sum * count / total);
      while (styles.length < limit) styles.push(STYLES[i]);
    });
    var rand = random(seed + 29);
    for (var i = styles.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var other = styles[j];
      styles[j] = styles[i];
      styles[i] = other;
    }
    return styles;
  }

  function outline(group, d, faceOnly) {
    group.appendChild(el('path', { 'class': 'sf-base' + (faceOnly ? ' sf-face' : ''), d: d, pathLength: 1 }));
    group.appendChild(el('path', { 'class': 'sf-line', d: d, pathLength: 1 }));
  }

  function detail(group, d, kind, delay) {
    var node = el('path', { 'class': 'sf-detail ' + (kind || 'sf-engraving'), d: d, pathLength: 1 });
    if (delay) node.style.setProperty('--sf-detail-delay', delay);
    group.appendChild(node);
  }

  function pointsOnArc(cx, cy, radius, angle) {
    var radians = angle * Math.PI / 180;
    return [(cx + radius * Math.cos(radians)).toFixed(2), (cy + radius * Math.sin(radians)).toFixed(2)].join(' ');
  }

  function arc(cx, cy, r, from, to) {
    return 'M' + pointsOnArc(cx, cy, r, from) + 'A' + r + ' ' + r + ' 0 0 1 ' + pointsOnArc(cx, cy, r, to);
  }

  function circle(x, y, r) {
    return shapePath('full', 0, x - r, y - r, r * 2);
  }

  function coin(group, type, stamp, scale) {
    var full = type === 'full';
    var quarter = type === 'quarter';
    var cx = quarter ? 0 : 50;
    var cy = full ? 50 : quarter ? 0 : 100;
    var r = quarter ? 94 : 45;
    var from = quarter ? 0 : 180;
    var to = full ? 540 : quarter ? 90 : 360;
    var rim = full ? circle(cx, cy, r) : arc(cx, cy, r, from, to) + (quarter ? 'L0 0' : '') + 'Z';
    outline(group, rim);
    detail(group, full ? circle(cx, cy, r - 9) : arc(cx, cy, r - 9, from, to));

    var tickCount = full ? 32 : quarter ? 14 : 17;
    var step = (to - from) / (full ? tickCount : tickCount - 1);
    for (var i = 0; i < tickCount; i++) {
      var angle = from + i * step;
      var d = 'M' + pointsOnArc(cx, cy, r + 2, angle) + 'L' + pointsOnArc(cx, cy, r + 5, angle);
      detail(group, d, 'sf-tick', (0.2 + i * 0.012).toFixed(3) + 's');
    }
    if (full && stamp) {
      var height = Math.max(16, Math.min(32, 42 * scale)) / scale;
      var width = height * 0.75;
      group.appendChild(el('image', { 'class': 'sf-stamp', href: miniLion, x: 50 - width / 2, y: 50 - height / 2, width: width, height: height }));
    }
  }

  function crown(group) {
    var bowl = 'M2 50A48 48 0 0 0 98 50';
    var peaks = 'L82 28 66 48 50 13 34 48 18 28 2 50';
    outline(group, bowl + peaks + 'Z', true);
    detail(group, bowl, 'sf-crown-arc');
    detail(group, 'M98 50' + peaks, 'sf-crown-points', 'var(--sf-draw)');
    [[18, 28], [50, 13], [82, 28]].forEach(function (point) {
      detail(group, circle(point[0], point[1] - 2.7, 2.7), 'sf-crown-tip', 'calc(var(--sf-draw) + 0.35s)');
    });
  }

  function fanlight(group, type) {
    outline(group, shapePath(type, 0, 0, 0, 100));
    var full = type === 'full';
    var cy = full ? 50 : 100;
    detail(group, full ? circle(50, cy, 13) : arc(50, cy, 13, 180, 360));
    var count = full ? 6 : 5;
    for (var i = 0; i < count; i++) {
      var angle = full ? i * 60 - 90 : 180 + (i + 1) * 30;
      detail(group, 'M' + pointsOnArc(50, cy, 13, angle) + 'L' + pointsOnArc(50, cy, 49, angle));
    }
  }

  function market(group, type) {
    outline(group, shapePath(type, 0, 0, 0, 100));
    var charts = {
      full: 'M24 66L38 56 50 61 65 43 76 35',
      half: 'M32 73V81M32 89V94M28 81H36V89H28ZM50 59V67M50 78V89M46 67H54V78H46ZM68 67V74M68 83V92M64 74H72V83H64Z',
      quarter: 'M15 72C31 71 45 67 54 56S65 36 69 20'
    };
    detail(group, charts[type]);
    if (type === 'full') detail(group, circle(76, 35, 2.4), 'sf-engraving sf-chart-dot');
  }

  function drawTile(group, shape, style, stamp) {
    if (style === 'plain') {
      outline(group, shapePath(shape.type, shape.turn, shape.x, shape.y, shape.size));
      return;
    }
    var scale = shape.size / 100;
    group.setAttribute('transform', 'translate(' + shape.x + ' ' + shape.y + ') scale(' + scale + ') rotate(' + shape.turn * 90 + ' 50 50)');
    group.style.setProperty('--sf-dash', Math.max(1, scale));
    group.setAttribute('data-style', style);
    group.setAttribute('data-footprint', shape.type);
    if (style === 'coins') coin(group, shape.type, stamp, scale);
    else if (style === 'crowns') crown(group);
    else if (style === 'fanlights') fanlight(group, shape.type);
    else market(group, shape.type);
  }

  function overlap(a, b) {
    var w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    var h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 0 && h > 0 ? w * h : 0;
  }

  function cellBox(x, y, size) {
    return { left: x, top: y, right: x + size, bottom: y + size };
  }

  /* Auto layout: a grid of square cells fitted to the container, with a
     shape in some of them, chosen at random but kept sparse over text. */
  function grid(o, w, h) {
    var s = result(o.cell, w, h) || h / Math.max(3, Math.round(h / 130));
    /* A tile size derived from h should keep its final row despite rounding. */
    var cols = Math.max(1, Math.floor(w / s + 1e-8));
    var rows = Math.max(1, Math.floor(h / s + 1e-8));
    return { s: s, cols: cols, rows: rows, ox: (w - cols * s) / 2, oy: (h - rows * s) / 2 };
  }

  function autoLayout(o, w, h, avoidRects, blocked) {
    var rand = random(o.seed);
    var g = grid(o, w, h);
    var s = g.s, cols = g.cols, rows = g.rows, ox = g.ox, oy = g.oy;
    var cells = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var box = cellBox(ox + c * s, oy + r * s, s);
        if (blocked.some(function (area) { return overlap(box, area); })) continue;
        var covered = 0;
        avoidRects.forEach(function (a) { covered += overlap(box, a); });
        cells.push({ x: box.left, y: box.top, weight: covered > o.avoidShare * s * s ? o.avoidDensity : 1, key: rand() });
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
          type: pick < o.mix[0] ? 'full' : pick < o.mix[1] ? 'half' : 'quarter',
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
    options = options || {};
    var preset = PRESETS[options.preset] ? PRESETS[options.preset](container) : {};
    var o = {};
    for (var k in DEFAULTS) o[k] = DEFAULTS[k];
    for (var m in preset) o[m] = preset[m];
    for (var j in options) o[j] = options[j];

    var motion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    var fine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)');
    var lionData = null;
    var svg = null;
    var shapes = [];      /* { node, cx, cy, reach, shown } */
    var pieces = [];      /* { node, points: [x, y, ...], lit, coolAt } */
    var shown = {};       /* indices revealed so far, kept across rebuilds */
    var drawn = false;
    var interacting = false;
    var visible = true;
    var built = { w: 0, h: 0, zones: [] };
    var pointer = null;
    var inputListeners;
    var scheduler;
    var fallbackFrame = 0;
    var cooling = 0;
    var fillAll = false;

    var avoidNodes = Array.prototype.slice.call(container.parentElement.querySelectorAll('[data-shape-avoid]'));
    function avoidZones() {
      return avoidNodes.map(measure).filter(function (r) { return r.width && r.height; }).map(function (r) {
        return { left: r.left - 24, top: r.top - 24, right: r.right + 24, bottom: r.bottom + 24 };
      });
    }

    function zonesChanged(zones) {
      return zones.length !== built.zones.length || zones.some(function (zone, i) {
        return Object.keys(zone).some(function (edge) { return Math.abs(zone[edge] - built.zones[i][edge]) > 1; });
      });
    }

    function build(zones) {
      var w = container.clientWidth;
      var h = container.clientHeight;
      if (!w || !h) return;
      zones = zones || avoidZones();
      built = { w: w, h: h, zones: zones };
      var box = container.getBoundingClientRect();
      var avoidRects = list(result(o.avoid)).filter(Boolean).map(function (node) {
        var r = node.getBoundingClientRect ? node.getBoundingClientRect() : node;
        return { left: r.left - box.left - 8, top: r.top - box.top - 8, right: r.right - box.left + 8, bottom: r.bottom - box.top + 8 };
      });
      var textRects = avoidRects.slice();
      var blocked = zones.slice();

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
        var snap = function (at) {
          if (!at || Array.isArray(o.layout)) return at;
          var g = grid(o, w, h);
          var col = Math.max(0, Math.min(g.cols - 1, Math.floor((at.cx - g.ox) / g.s)));
          var line = Math.max(1, Math.min(g.rows - 1, Math.round((at.cy - g.oy) / g.s)));
          return { cx: g.ox + (col + 0.5) * g.s, cy: g.rows > 1 ? g.oy + line * g.s : at.cy, height: at.height };
        };
        spot = o.lion.place ? o.lion.place({ width: w, height: h }, measure, snap) : { cx: w / 2, cy: h / 2, height: h * 0.75 };
        if (spot && o.lion.clear !== false) {
          /* Leave room around the full artwork, including its hover glow. */
          var halfWidth = spot.height * lionData.width / lionData.height / 2 + 12;
          var halfHeight = spot.height / 2 + 12;
          blocked.push({ left: spot.cx - halfWidth, right: spot.cx + halfWidth, top: spot.cy - halfHeight, bottom: spot.cy + halfHeight });
        }
      }

      /* Tiles go in free grid cells. Explicit layouts drop blocked tiles. */
      var layout = Array.isArray(o.layout)
        ? o.layout.map(function (s) { return { x: s.x * h, y: s.y * h, size: s.size * h, type: s.type, turn: s.turn || 0 }; })
          .filter(function (s) {
            var bounds = cellBox(s.x, s.y, s.size);
            return !blocked.some(function (area) { return overlap(bounds, area); });
          })
        : autoLayout(o, w, h, avoidRects, blocked);
      var styles = styleOrder(result(o.style, layout.length), layout.length, o.seed);
      var rand = random(o.seed + 7);
      var fullCoins = 0;
      shapes = layout.map(function (s, i) {
        var style = styles[i];
        if (style === 'crowns' || (style === 'fanlights' && s.type === 'quarter')) s.type = 'half';
        if (style !== 'plain' && (style !== 'coins' || s.type === 'full')) s.turn = 0;
        var tone = style === 'plain' ? o.palette[i % o.palette.length] : { fill: 'var(--gold)', opacity: 1 };
        var covered = 0;
        var bounds = cellBox(s.x, s.y, s.size);
        textRects.forEach(function (a) { covered += overlap(bounds, a); });
        var faint = covered > 0.02 * s.size * s.size;
        var g = el('g', { 'class': 'sf-shape' + (shown[i] ? ' is-shown' : '') });
        var mixed = !tone.fallback || (window.CSS && CSS.supports && CSS.supports('color', tone.fill));
        g.style.setProperty('--sf-fill', mixed ? tone.fill : tone.fallback);
        g.style.setProperty('--sf-fill-opacity', faint ? tone.opacity * o.faint : tone.opacity);
        if (faint && o.faint < 1) g.style.setProperty('--sf-line-opacity', 0.6 * o.faint);
        g.style.setProperty('--sf-delay', (rand() * o.stagger).toFixed(2) + 's');
        var stamp = style === 'coins' && s.type === 'full' && fullCoins++ % 4 === 0;
        drawTile(g, s, style, stamp);
        next.appendChild(g);
        var centre = style === 'crowns' ? [s.x + s.size / 2, s.y + s.size * 0.55] : shapeCentre(s);
        return { node: g, cx: centre[0], cy: centre[1], reach: Math.max(o.revealRadius, s.size * 0.45), shown: !!shown[i], faint: faint };
      });
      next.style.setProperty('--sf-rest-color', o.rest.color);
      next.style.setProperty('--sf-rest-opacity', o.rest.opacity);
      next.style.setProperty('--sf-draw', o.drawTime + 's');

      /* Lion */
      pieces = [];
      if (spot) {
        var k = spot.height / lionData.height;
        var tx = spot.cx - (lionData.width * k) / 2;
        var ty = spot.cy - spot.height / 2;
        var lg = el('g', { 'class': 'sf-lion', transform: 'translate(' + tx.toFixed(1) + ' ' + ty.toFixed(1) + ') scale(' + k.toFixed(4) + ')' });
        if (o.lion.opacity != null) next.style.setProperty('--sf-lion-opacity', o.lion.opacity);
        if (o.lion.color) next.style.setProperty('--sf-lion-color', o.lion.color);
        if (o.lion.litColor) next.style.setProperty('--sf-lion-lit', o.lion.litColor);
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
          var entry = { node: piece, points: pts, lit: false, coolAt: 0 };
          pieces.push(entry);
          order.push({ entry: entry, d: Math.hypot(sx / n - origin[0], sy / n - origin[1]) });
        });
        /* Draw in from the mane outward: nearest the origin first. */
        order.sort(function (a, b) { return a.d - b.d; });
        order.forEach(function (item, i) {
          item.entry.node.style.setProperty('--sf-delay', ((i / Math.max(1, order.length - 1)) * 0.8).toFixed(3) + 's');
        });
      }
      if (fillAll) shapes.forEach(function (s, i) { reveal(i); });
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
      /* Entrance translations should not move the reserved space. */
      var transform = getComputedStyle(node).transform;
      var matrix = transform === 'none' ? null : new DOMMatrixReadOnly(transform);
      var left = r.left - a.left - (matrix ? matrix.m41 : 0);
      var top = r.top - a.top - (matrix ? matrix.m42 : 0);
      return { left: left, top: top, right: left + r.width, bottom: top + r.height, width: r.width, height: r.height };
    }

    function reveal(i) {
      var s = shapes[i];
      if (!s || s.shown) return;
      s.shown = true;
      shown[i] = true;
      s.node.classList.add('is-shown');
    }

    function queueCheck() {
      if (!inputListeners || fallbackFrame) return;
      /* The shared scheduler can load after this field is initialised. */
      if (!scheduler) scheduler = window.aisocFrame;
      if (scheduler) scheduler.request(check);
      else fallbackFrame = requestAnimationFrame(check);
    }

    /* Check after input, scrolling or a glow timeout. A resting pointer
       can keep the lion lit without keeping a frame loop running. */
    function check() {
      fallbackFrame = 0;
      if (!inputListeners || !svg) return;
      var box = container.getBoundingClientRect();
      var x = pointer ? pointer.x - box.left : Infinity;
      var y = pointer ? pointer.y - box.top : Infinity;
      var glow = (o.lion && o.lion.glowRadius) || 80;
      var inside = x >= -glow && y >= -glow && x <= box.width + glow && y <= box.height + glow;

      if (inside) {
        for (var i = 0; i < shapes.length; i++) {
          var s = shapes[i];
          var dx = x - s.cx, dy = y - s.cy;
          if (!s.shown && dx * dx + dy * dy <= s.reach * s.reach) reveal(i);
        }
      }

      var now = performance.now();
      var next = Infinity;
      pieces.forEach(function (piece) {
        if (inside && near(piece, x, y, glow)) {
          piece.coolAt = 0;
          if (!piece.lit) { piece.lit = true; piece.node.classList.add('is-lit'); }
        } else if (piece.lit) {
          if (!piece.coolAt) piece.coolAt = now + 120;
          if (now >= piece.coolAt) {
            piece.lit = false;
            piece.node.classList.remove('is-lit');
          } else next = Math.min(next, piece.coolAt);
        }
      });
      clearTimeout(cooling);
      cooling = next < Infinity ? setTimeout(queueCheck, next - now) : 0;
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

    function onMove(e) {
      if (e.pointerType === 'touch') return;
      if (!pointer) pointer = { x: 0, y: 0 };
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      queueCheck();
    }

    function onLeave(e) {
      if (e.relatedTarget) return;
      pointer = null;
      queueCheck();
    }

    function onScroll() { if (pointer) queueCheck(); }

    function stopTracking() {
      if (!inputListeners) return;
      inputListeners.abort();
      inputListeners = null;
      pointer = null;
      if (scheduler) scheduler.cancel(check);
      else if (fallbackFrame) cancelAnimationFrame(fallbackFrame);
      fallbackFrame = 0;
      clearTimeout(cooling);
      pieces.forEach(function (piece) {
        if (piece.lit) piece.node.classList.remove('is-lit');
        piece.lit = false;
        piece.coolAt = 0;
      });
    }

    function trackInput() {
      if (!observers || !interacting || !visible || document.hidden || (motion && motion.matches) || (fine && !fine.matches)) {
        stopTracking();
        return;
      }
      if (inputListeners) return;
      inputListeners = new AbortController();
      var options = { passive: true, signal: inputListeners.signal };
      document.addEventListener('pointermove', onMove, options);
      document.addEventListener('pointerout', onLeave, options);
      window.addEventListener('blur', onLeave, options);
      window.addEventListener('scroll', onScroll, options);
    }

    function finishFilling() {
      fillAll = true;
      shapes.forEach(function (s, i) { reveal(i); });
    }

    function draw() {
      if (drawn) return;
      /* Measure again now the text is in its final place (it may have been
         mid entrance at the first build). Nothing is drawn yet, so this is
         unseen; the style read lets the draw in transition from the start. */
      if (o.measureOnDraw) {
        build();
        if (svg) getComputedStyle(svg).opacity;
      }
      drawn = true;
      if (svg) svg.classList.add('is-drawn');
      if (motion && motion.matches) {
        finishFilling();
        return;
      }
      /* Once the lion has drawn (fillDelay): touch devices reveal every
         shape in turn; otherwise fill any autoFill shapes, away from text. */
      setTimeout(function () {
        if (!fine || !fine.matches) {
          shapes.forEach(function (s, i) {
            setTimeout(function () {
              reveal(i);
              if (i === shapes.length - 1) finishFilling();
            }, i * 120);
          });
        } else if (o.autoFill) {
          var rand = random(o.seed + 13);
          var order = shapes.map(function (s, i) { return { i: i, k: s.faint ? 2 : rand() }; })
            .sort(function (a, b) { return a.k - b.k; }).slice(0, o.autoFill);
          order.forEach(function (item, n) { setTimeout(function () { reveal(item.i); }, n * 300); });
        }
      }, o.fillDelay);
    }

    function interact() {
      interacting = true;
      trackInput();
    }

    function onMotionChange() {
      if (drawn && motion.matches) finishFilling();
      trackInput();
    }

    var arrival = new AbortController();
    function whenever(events, fn) {
      list(events).forEach(function (name) {
        var options = { once: true, signal: arrival.signal };
        if (name === 'load') {
          if (document.readyState === 'complete') fn();
          else window.addEventListener('load', fn, options);
        } else {
          document.addEventListener(name, fn, options);
        }
      });
    }

    /* Stop observers while the document is cached and reconnect on return. */
    var resizeTimer = 0;
    function updateLayout() {
      if (!ready) return;
      var zones = avoidZones();
      if (container.clientWidth !== built.w || container.clientHeight !== built.h || zonesChanged(zones)) {
        build(zones);
        queueCheck();
      }
    }

    var resize = 'ResizeObserver' in window && new ResizeObserver(function () {
      clearTimeout(resizeTimer);
      /* The static artwork is already visible. Correct font reflow before paint. */
      if (motion && motion.matches) updateLayout();
      else resizeTimer = setTimeout(updateLayout, 150);
    });
    var intersection = 'IntersectionObserver' in window && new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      trackInput();
    });
    var observers;

    function resume() {
      if (observers) return;
      observers = new AbortController();
      var options = { signal: observers.signal };
      document.addEventListener('visibilitychange', trackInput, options);
      if (motion && motion.addEventListener) motion.addEventListener('change', onMotionChange, options);
      if (fine && fine.addEventListener) fine.addEventListener('change', trackInput, options);
      if (resize) {
        resize.observe(container);
        avoidNodes.forEach(function (node) { resize.observe(node); });
      }
      if (intersection) intersection.observe(container);
      else trackInput();
    }

    resume();
    window.addEventListener('pagehide', function () {
      if (!observers) return;
      observers.abort();
      observers = null;
      if (intersection) intersection.disconnect();
      if (resize) resize.disconnect();
      clearTimeout(resizeTimer);
      stopTracking();
    });
    window.addEventListener('pageshow', function (e) { if (e.persisted) resume(); });

    /* Listen straight away, so an event that fires while the lion is still
       loading is not missed; act on it once the layer is built. */
    var ready = false;
    var wantDraw = false;
    var wantInteract = false;
    var failsafe = o.failsafe && setTimeout(function () { requestDraw(); requestInteract(); }, o.failsafe);
    function settleArrival() {
      if (!wantDraw || !wantInteract) return;
      clearTimeout(failsafe);
      arrival.abort();
    }
    function requestDraw() { wantDraw = true; settleArrival(); if (ready) draw(); }
    function requestInteract() { wantInteract = true; settleArrival(); if (ready) interact(); }
    whenever(o.drawOn, requestDraw);
    whenever(o.interactOn || o.drawOn, requestInteract);

    function start() {
      ready = true;
      build();
      if (result(o.startedIf)) { wantDraw = true; wantInteract = true; }
      settleArrival();
      if (wantDraw) draw();
      if (wantInteract) interact();
    }

    /* Build once the fonts are in, so the text is measured as it will be. */
    var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    var lion = o.lion && o.lion.src ? loadLion(o.lion.src).then(function (data) { lionData = data; }, function () {}) : null;
    Promise.all([fonts, lion]).then(start, start);

    return {
      rebuild: build,
      reveal: reveal,
      draw: draw
    };
  }

  /* ------------------------------------------------------------------
     Presets: one named arrangement per page, so each page can have its
     own layout and lion position. A preset is a function of the container
     returning options; the container's data-shape-field names it.
     ------------------------------------------------------------------ */

  /* The line boxes of some text, in container pixels. */
  function lineRects(container, nodes) {
    var box = container.getBoundingClientRect();
    var rects = [];
    nodes.forEach(function (node) {
      var range = document.createRange();
      range.selectNodeContents(node);
      Array.prototype.forEach.call(range.getClientRects(), function (r) {
        if (r.width && r.height) rects.push({ left: r.left - box.left, top: r.top - box.top, right: r.right - box.left, bottom: r.bottom - box.top });
      });
    });
    return rects;
  }

  /* Inner page title band: a cream band with the eyebrow, heading and intro
     line on the left and open space on the right. Navy outlines, most
     shapes in the free space to the right, and a small navy lion that
     glows gold. Draws in once the heading and intro line have faded up
     (main.js sends aisoc:page-header-in), then
     a few shapes fill on their own. Each page passes its own arrangement:
       seed, style, mix, cell (target px, desktop),
       count(w), autoFill, and lion(box, ctx) -> { cx, cy, height } where
       ctx = { lines, right (where the text ends), pad, narrow, heading }. */
  function titleBand(container, page) {
    var band = container.parentNode;
    function text() {
      return Array.prototype.slice.call(band.querySelectorAll('.page-header-text .eyebrow, .page-header-text h1, .page-header-text p'));
    }
    function narrow(w) { return w < 768; }
    return {
      seed: page.seed,
      style: page.style,
      mix: page.mix,
      count: page.count,
      cell: function (w, h) { return h / Math.max(2, Math.round(h / (narrow(w) ? 32 : w < 1024 ? 88 : page.cell))); },
      rest: { color: 'var(--navy)', opacity: 0.11 },
      drawTime: 1.2,
      stagger: 0.6,
      autoFill: page.autoFill,
      fillDelay: 1400,
      drawOn: 'aisoc:page-header-in',
      startedIf: function () { return !!window.aisocPageHeaderIn; },
      failsafe: 3000,
      measureOnDraw: true,
      lion: {
        src: 'assets/images/lion-line.svg',
        color: 'var(--navy)',
        litColor: 'var(--gold)',
        opacity: 0.4,
        glowRadius: 80,
        /* The page picks the spot, which on wider screens is moved onto the
           grid where that keeps it clear; it is left out if it would touch
           a line of text or run off the band. */
        place: function (box, measure, snap) {
          var all = lineRects(container, text());
          var ctx = {
            lines: all,
            right: all.reduce(function (m, r) { return Math.max(m, r.right); }, 0),
            pad: parseFloat(getComputedStyle(band).paddingRight) || 24,
            narrow: narrow(box.width),
            heading: lineRects(container, [band.querySelector('.page-header-text h1')])[0]
          };
          function clear(spot) {
            if (!spot) return false;
            var half = spot.height * 0.36;
            var area = { left: spot.cx - half - 12, right: spot.cx + half + 12, top: spot.cy - spot.height / 2, bottom: spot.cy + spot.height / 2 };
            return spot.cx + half <= box.width && area.top >= 0 && area.bottom <= box.height &&
              !all.some(function (r) { return overlap(r, area); });
          }
          var spot = page.lion(box, ctx);
          var snapped = spot && !ctx.narrow ? snap(spot) : null;
          /* Off the grid if the grid spot would touch the text. */
          return clear(snapped) ? snapped : clear(spot) ? spot : null;
        }
      }
    };
  }

  /* One named arrangement per page. */
  var PRESETS = {
    /* about.html: lion just past the middle of the open space, on the
       lower row line; on phones, small in the top right corner. */
    about: function (container) {
      return titleBand(container, {
        seed: 1829,
        mix: [0.3, 0.65],
        style: 'fanlights',
        cell: 115,
        count: function (w) { return w < 768 ? 5 : w < 1024 ? 6 : Math.min(15, 10 + Math.round((w - 1024) / 160)); },
        autoFill: 4,
        lion: function (box, ctx) {
          if (ctx.narrow) return { cx: box.width - ctx.pad - 64 * 0.36, cy: 12 + 32, height: 64 };
          return { cx: ctx.right + (box.width - ctx.pad - ctx.right) * 0.6, cy: box.height / 2, height: Math.max(140, Math.min(180, box.height * 0.5)) };
        }
      });
    },

    /* Committee: a finer grid of crowns, with the lion toward the right
       edge. On phones the lion sits beside the heading. */
    committee: function (container) {
      return titleBand(container, {
        seed: 3371,
        mix: [0.15, 0.5],
        style: 'crowns',
        cell: 80,
        count: function (w) { return w < 768 ? 5 : w < 1024 ? 7 : Math.min(19, 13 + Math.round((w - 1024) / 120)); },
        autoFill: 3,
        lion: function (box, ctx) {
          if (ctx.narrow) {
            var head = ctx.heading;
            return head ? { cx: box.width - ctx.pad - 64 * 0.36, cy: (head.top + head.bottom) / 2, height: 64 } : null;
          }
          return { cx: ctx.right + (box.width - ctx.pad - ctx.right) * 0.84, cy: box.height / 2, height: Math.max(140, Math.min(170, box.height * 0.5)) };
        }
      });
    },

    /* Events: fanlights with a few crowns, and the lion near the text on
       desktop or in the bottom right on phones. */
    events: function (container) {
      return titleBand(container, {
        seed: 5113,
        mix: [0.5, 0.82],
        style: { fanlights: 0.75, crowns: 0.25 },
        cell: 100,
        count: function (w) { return w < 768 ? 5 : w < 1024 ? 7 : Math.min(16, 11 + Math.round((w - 1024) / 140)); },
        autoFill: 4,
        lion: function (box, ctx) {
          if (ctx.narrow) {
            /* Beside the intro's short last line: as tall as the room
               between the line above it and the foot of the band allows. */
            var last = ctx.lines[ctx.lines.length - 1];
            var above = ctx.lines.filter(function (r) { return r.bottom <= last.top + 2; }).pop();
            var top = (above ? above.bottom : last.top) + 10;
            var height = Math.min(64, box.height - 8 - top);
            return height < 44 ? null : { cx: box.width - ctx.pad - height * 0.36, cy: top + height / 2, height: height };
          }
          return { cx: ctx.right + (box.width - ctx.pad - ctx.right) * 0.28, cy: box.height / 3, height: Math.max(140, Math.min(170, box.height * 0.5)) };
        }
      });
    },

    /* Insights: a coarse grid of market charts, with the lion in the
       middle on desktop or by the eyebrow and heading on phones. */
    insights: function (container) {
      return titleBand(container, {
        seed: 7243,
        mix: [0.2, 0.8],
        style: 'markets',
        cell: 140,
        count: function (w) { return w < 768 ? 5 : w < 1024 ? 6 : Math.min(12, 8 + Math.round((w - 1024) / 180)); },
        autoFill: 3,
        lion: function (box, ctx) {
          if (ctx.narrow) {
            var head = ctx.heading;
            if (!head) return null;
            var top = ctx.lines[0].top - 4;
            var height = Math.min(84, head.bottom - top);
            return { cx: box.width - ctx.pad - height * 0.36, cy: top + height / 2, height: height };
          }
          return { cx: ctx.right + (box.width - ctx.pad - ctx.right) * 0.45, cy: box.height / 2, height: Math.max(140, Math.min(170, box.height * 0.5)) };
        }
      });
    },

    /* Resources: market charts and a few coins, with a high lion set
       toward the right edge. */
    resources: function (container) {
      return titleBand(container, {
        seed: 9461,
        mix: [0.1, 0.35],
        style: { markets: 0.75, coins: 0.25 },
        cell: 95,
        count: function (w) { return w < 768 ? 5 : w < 1024 ? 7 : Math.min(17, 10 + Math.round((w - 1024) / 100)); },
        autoFill: 5,
        lion: function (box, ctx) {
          if (ctx.narrow) return { cx: box.width - ctx.pad - 56 * 0.36, cy: ctx.lines[0].top + 28, height: 56 };
          return { cx: ctx.right + (box.width - ctx.pad - ctx.right) * 0.92, cy: box.height / 3, height: Math.max(140, Math.min(170, box.height * 0.5)) };
        }
      });
    },

    /* partners.html: a mix led by half circles, three arrival fills, and
       a smaller lion low in the open space to the right. On phones it
       sits above the long heading. */
    partners: function (container) {
      return titleBand(container, {
        seed: 6079,
        mix: [0.25, 0.75],
        style: 'coins',
        cell: 108,
        count: function (w) { return w < 768 ? 4 : w < 1024 ? 8 : Math.min(14, 10 + Math.round((w - 1024) / 170)); },
        autoFill: 3,
        lion: function (box, ctx) {
          if (ctx.narrow) {
            return { cx: box.width - ctx.pad - 54 * 0.36, cy: 30, height: 54 };
          }
          return { cx: ctx.right + (box.width - ctx.pad - ctx.right) * 0.68, cy: box.height * 0.7, height: Math.min(126, box.height * 0.42) };
        }
      });
    },

    /* Join: crowns and a few coins, with the lion centred in the open
       space or beside the heading on phones. */
    join: function (container) {
      return titleBand(container, {
        seed: 2707,
        mix: [0.38, 0.64],
        style: { crowns: 0.72, coins: 0.28 },
        cell: 73,
        count: function (w) { return w < 768 ? 5 : w < 1024 ? 9 : Math.min(16, 11 + Math.round((w - 1024) / 140)); },
        autoFill: 4,
        lion: function (box, ctx) {
          if (ctx.narrow) {
            var head = ctx.heading;
            if (!head) return null;
            var height = Math.min(62, (box.width - ctx.pad - head.right - 14) / 0.72);
            return height < 42 ? null : { cx: box.width - ctx.pad - height * 0.36, cy: (head.top + head.bottom) / 2, height: height };
          }
          return { cx: ctx.right + (box.width - ctx.pad - ctx.right) * 0.5, cy: box.height / 2, height: Math.min(136, box.height * 0.5) };
        }
      });
    }
  };

  window.ShapeField = { init: init, presets: PRESETS };

  function auto() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-shape-field]'), function (node) {
      init(node, { preset: node.getAttribute('data-shape-field') });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto);
  else auto();
})();
