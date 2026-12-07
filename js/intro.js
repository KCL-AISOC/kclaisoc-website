/* ==========================================================================
   KCL AISOC, intro.js (index.html only)
   A Livingbridge style intro: a cream screen, a navy circle that pops open
   around the lion, then grows to fill the screen while the lion flies to the
   nav. The circle is the same navy as the hero and nav, so the handover to
   the page is seamless.

   The head script in index.html decides whether it plays (once per session,
   not with reduced motion or a #hash) and adds .intro-armed. It also owns
   window.aisocPlayHero(), which adds hero-in and dispatches aisoc:intro-done,
   and a 4 second failsafe in case this file never runs.
   ========================================================================== */
(function () {
  'use strict';

  var html = document.documentElement;
  var overlay = document.querySelector('.intro');
  if (!overlay || !html.classList.contains('intro-armed')) return;

  var circle = overlay.querySelector('.intro-circle');
  var lion = overlay.querySelector('.intro-lion');
  var timeline = null;
  var finished = false;
  var INPUTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];

  /* Each step of the sequence, in seconds. Total: 0.2 + 0.6 + 0.3 + 1.1,
     plus the last unmask tail and the 0.35s fade, about 2.75s. */
  var T = { start: 0.2, pop: 0.6, hold: 0.3, expand: 1.1, tail: 0.5, fade: 0.35 };
  var RADIUS = 48;      /* the settled circle, 96px across */
  var OVERSHOOT = 2.65; /* back.out strength: peaks near 58px, settles at 48 */
  var LION_HEIGHT = 52; /* the lion inside the circle */

  function cursor(method) {
    if (window.aisocCursor && typeof window.aisocCursor[method] === 'function') window.aisocCursor[method]();
  }

  function skip(e) {
    if (e && e.type === 'wheel') e.preventDefault();
    if (timeline) timeline.progress(1);
    else finish();
  }

  function listen(on) {
    INPUTS.forEach(function (type) {
      (on ? window.addEventListener : window.removeEventListener)(type, skip, { passive: false, capture: true });
    });
    (on ? window.addEventListener : window.removeEventListener)('resize', skip);
  }

  /* One way out, used by the end of the timeline, a skip, an error, the
     head script's failsafe and a back/forward cache restore. */
  function finish() {
    if (finished) return;
    finished = true;
    listen(false);
    if (timeline) timeline.kill();

    /* Keep the cover on screen for its fade after .intro-armed goes. */
    overlay.style.display = 'block';
    html.classList.add('intro-played');
    window.scrollTo(0, 0);
    if (typeof window.aisocPlayHero === 'function') window.aisocPlayHero();
    else html.classList.remove('intro-armed', 'intro-lock');
    cursor('show');

    var remove = function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); };
    if (window.gsap) gsap.to(overlay, { opacity: 0, duration: T.fade, ease: 'power1.out', onComplete: remove });
    setTimeout(remove, T.fade * 1000 + 400);
  }

  /* A copy of a page element, placed exactly over the original. The cover
     sits above the page, so these let the wordmark and rules draw in over
     the circle and then hand over to the real ones without a jump. */
  function line(rect, color, vertical) {
    var el = document.createElement('div');
    el.className = 'intro-rule';
    el.style.cssText = 'left:' + rect.left + 'px;top:' + rect.top + 'px;width:' + rect.width + 'px;height:' +
      rect.height + 'px;background:' + color + ';transform-origin:' + (vertical ? 'top' : 'left');
    overlay.appendChild(el);
    return el;
  }

  function build() {
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var cover = Math.ceil(Math.hypot(vw / 2, vh / 2) + 24);

    /* Big circle shown small, so its edge is drawn at full size. */
    circle.style.cssText = 'width:' + cover * 2 + 'px;height:' + cover * 2 + 'px;margin:' + -cover + 'px 0 0 ' + -cover + 'px';
    var settled = RADIUS / cover;

    /* FLIP: park the lion on the nav mark, then offset it to the centre. */
    var mark = document.querySelector('.nav-logo-mark');
    var target = mark && mark.getBoundingClientRect();
    if (!target || !target.width) target = { left: vw / 2 - 14, top: vh / 2 - 17, width: 28, height: 35 };
    var inCircle = LION_HEIGHT / target.height;
    lion.style.cssText = 'left:' + target.left + 'px;top:' + target.top + 'px;width:' + target.width +
      'px;height:' + target.height + 'px';
    var dx = vw / 2 - (target.left + target.width / 2);
    var dy = vh / 2 - (target.top + target.height / 2);

    gsap.set(circle, { scale: 0, transformOrigin: '50% 50%' });
    gsap.set(lion, { x: dx, y: dy, scale: inCircle * 0.7, opacity: 0, transformOrigin: '50% 50%' });

    var tl = gsap.timeline({ paused: true, onComplete: finish });
    var expandAt = T.start + T.pop + T.hold;

    tl.to(circle, { scale: settled, duration: T.pop, ease: 'back.out(' + OVERSHOOT + ')' }, T.start)
      .to(lion, { opacity: 1, scale: inCircle, duration: 0.45, ease: 'power2.out' }, T.start + 0.25)
      .to(circle, { scale: 1, duration: T.expand, ease: 'power3.inOut' }, expandAt)
      .to(lion, { x: 0, y: 0, scale: 1, duration: T.expand, ease: 'power3.inOut' }, expandAt);

    /* The last 30 percent of the expansion: wordmark, nav rule, hero rule.
       Measured now, when fonts have long since loaded. */
    tl.add(function () {
      var word = document.querySelector('.nav-logo-text');
      if (word) {
        var r = word.getBoundingClientRect();
        var copy = word.cloneNode(true);
        var cs = getComputedStyle(word);
        copy.className = word.className + ' intro-wordmark';
        copy.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height +
          'px;font-family:' + cs.fontFamily + ';font-size:' + cs.fontSize + ';font-weight:' + cs.fontWeight +
          ';font-style:' + cs.fontStyle + ';letter-spacing:' + cs.letterSpacing + ';line-height:' + cs.lineHeight +
          ';color:' + cs.color + ';text-transform:' + cs.textTransform;
        overlay.appendChild(copy);
        gsap.fromTo(copy, { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: T.tail, ease: 'power2.inOut' });
      }
      var nav = document.getElementById('main-nav');
      if (nav) {
        var n = nav.getBoundingClientRect();
        var ns = getComputedStyle(nav);
        var bw = parseFloat(ns.borderBottomWidth) || 0;
        if (bw) {
          var navRule = line({ left: n.left, top: n.bottom - bw, width: n.width, height: bw }, ns.borderBottomColor, false);
          gsap.fromTo(navRule, { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: 'power2.inOut', delay: 0.05 });
        }
      }
      var film = document.querySelector('.opening-film');
      if (film) {
        var f = film.getBoundingClientRect();
        var fs = getComputedStyle(film);
        var lw = parseFloat(fs.borderLeftWidth) || 0;
        if (lw && f.height) {
          var heroRule = line({ left: f.left, top: f.top, width: lw, height: f.height }, fs.borderLeftColor, true);
          gsap.fromTo(heroRule, { scaleY: 0 }, { scaleY: 1, duration: 0.5, ease: 'power2.inOut' });
        }
      }
    }, expandAt + T.expand * 0.7);

    /* Hold the end until the unmask tail has played. */
    tl.to({}, { duration: 0.01 }, expandAt + T.expand * 0.7 + T.tail);
    return tl;
  }

  function start() {
    try {
      if (!window.gsap) { finish(); return; }
      cursor('hide');
      window.scrollTo(0, 0);
      listen(true);
      timeline = build();
      timeline.play();
    } catch (e) {
      finish();
    }
  }

  /* The head script's failsafe, or anything else that adds hero-in early. */
  document.addEventListener('aisoc:intro-done', finish);
  window.addEventListener('pageshow', function (e) { if (e.persisted) finish(); });

  start();
})();
