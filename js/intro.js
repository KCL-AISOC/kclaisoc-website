/* ==========================================================================
   KCL AISOC, intro.js (index.html only)
   A Livingbridge style intro. The screen starts cream; a hole opens in the
   middle around the lion, holds, then grows past the screen edges while the
   lion flies to the nav. The hole is a window onto the real page, so the
   navy inside it is the hero itself. While it is still growing, the hero and
   nav reveal one piece after another, and the cover is removed once the hole
   is bigger than the screen, so nothing ever fades or snaps in at the end.

   The head script in index.html decides whether it plays (every load, but
   not with reduced motion or a #hash) and adds .intro-armed and .intro-run.
   It also owns window.aisocPlayHero(), which adds hero-in and dispatches
   aisoc:intro-done, and a 6 second failsafe in case this file never runs.

   Events on document:
     aisoc:hero-reveal   the hero reveal begins (later phases hook in here)
     aisoc:intro-done    everything has finished
   ========================================================================== */
(function () {
  'use strict';

  var html = document.documentElement;
  var overlay = document.querySelector('.intro');
  if (!overlay || !html.classList.contains('intro-armed')) return;

  var cover = overlay.querySelector('.intro-cover');
  var lion = overlay.querySelector('.intro-lion');
  var timeline = null;
  var finished = false;
  var coverGone = false;
  var INPUTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* The opening, in seconds: a short cream hold, the pop, a hold, then the
     hole grows over 1.1s. The reveal starts 60 percent of the way through
     the growth and ends about 1.2s after the hole covers the screen. */
  var T = { start: 0.2, pop: 0.6, hold: 0.3, expand: 1.1 };
  var RADIUS = 48;      /* the settled hole, 96px across */
  var OVERSHOOT = 2.65; /* back.out strength: peaks near 58px, settles at 48 */
  var LION_HEIGHT = 52; /* the lion inside the hole */

  function one(selector) { return document.querySelector(selector); }
  function all(selector) { return Array.prototype.slice.call(document.querySelectorAll(selector)); }

  /* Everything the reveal brings in. On narrow screens the nav links live in
     the closed menu, so the menu button takes their place. */
  var narrow = window.matchMedia('(max-width: 960px)').matches;
  var parts = {
    mark: one('.nav-logo-mark'),
    wordmark: one('.nav-logo-text'),
    nav: one('#main-nav'),
    navItems: narrow ? all('.nav-toggle') : all('.nav-links > li'),
    eyebrow: one('.opening-meta'),
    lines: all('.opening h1 > span'),
    copy: one('.opening-bottom p'),
    button: one('.opening-bottom .editorial-button'),
    film: one('.opening-film'),
    filmWindow: one('.film-window'),
    caption: one('.opening-film figcaption'),
    ticker: one('.hero-ticker')
  };

  function touched() {
    return [parts.mark, parts.wordmark, parts.nav, parts.eyebrow, parts.copy,
      parts.button, parts.film, parts.filmWindow, parts.caption, parts.ticker]
      .concat(parts.navItems, parts.lines)
      .filter(Boolean);
  }

  function dispatch(name) {
    var event;
    try { event = new CustomEvent(name); }
    catch (e) { event = document.createEvent('Event'); event.initEvent(name, false, false); }
    document.dispatchEvent(event);
  }

  function cursor(method) {
    if (window.aisocCursor && typeof window.aisocCursor[method] === 'function') window.aisocCursor[method]();
  }

  /* Shared with the head script, so the event fires once and always
     before aisoc:intro-done. */
  function heroReveal() {
    if (window.aisocHeroRevealed) return;
    window.aisocHeroRevealed = true;
    dispatch('aisoc:hero-reveal');
  }

  /* The hole is bigger than the screen by now, so removing the cover changes
     nothing on screen. The real nav mark takes over from the flying lion. */
  function removeCover() {
    if (coverGone) return;
    coverGone = true;
    if (parts.mark) {
      parts.mark.style.removeProperty('visibility');
      parts.mark.style.removeProperty('opacity');
    }
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    cursor('show');
  }

  /* Give every property back to the stylesheet. */
  function release() {
    var props = ['opacity', 'visibility', 'transform', 'clip-path', '-webkit-clip-path',
      'transition', 'transform-origin', 'translate', 'rotate', 'scale', '--intro-navline', '--intro-rule'];
    touched().forEach(function (el) {
      props.forEach(function (p) { el.style.removeProperty(p); });
      el.removeAttribute('data-intro-hide');
    });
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
    if (motion.addEventListener) (on ? motion.addEventListener : motion.removeEventListener).call(motion, 'change', onMotionChange);
  }

  function onMotionChange() { if (motion.matches) skip(); }

  /* One way out, used by the end of the timeline, a skip, an error, the
     head script's failsafe and a back/forward cache restore. */
  function finish() {
    if (finished) return;
    finished = true;
    listen(false);
    document.removeEventListener('aisoc:intro-done', finish);
    window.removeEventListener('pagehide', finish);
    if (lion) {
      lion.removeEventListener('load', play);
      lion.removeEventListener('error', finish);
    }
    if (timeline) timeline.kill();
    heroReveal();
    removeCover();
    release();
    window.scrollTo(0, 0);
    if (typeof window.aisocPlayHero === 'function') window.aisocPlayHero();
    else html.classList.remove('intro-armed', 'intro-lock');
  }

  /* Hide the hero and nav before the hole opens, so all it shows is navy and
     the lion. Marked so the head script can undo it if this file fails. */
  function hide() {
    touched().forEach(function (el) { el.setAttribute('data-intro-hide', ''); });
    if (parts.mark) gsap.set(parts.mark, { autoAlpha: 0 });
    if (parts.wordmark) gsap.set(parts.wordmark, { clipPath: 'inset(0% 100% 0% 0%)' });
    if (parts.nav) gsap.set(parts.nav, { '--intro-navline': 0 });
    gsap.set(parts.navItems, { autoAlpha: 0, y: 8 });
    if (parts.eyebrow) gsap.set(parts.eyebrow, { autoAlpha: 0 });
    gsap.set(parts.lines, { autoAlpha: 0, y: 32, clipPath: 'inset(-0.3em -0.15em 1.2em -0.15em)' });
    if (parts.copy) gsap.set(parts.copy, { autoAlpha: 0, y: 16 });
    /* The button has its own transform transition for hover; switch it off
       while GSAP moves it so the two never fight. */
    if (parts.button) gsap.set(parts.button, { autoAlpha: 0, y: 16, transition: 'none' });
    if (parts.film) gsap.set(parts.film, { '--intro-rule': 0 });
    if (parts.filmWindow) gsap.set(parts.filmWindow, { clipPath: 'inset(100% 0% 0% 0%)', scale: 1.04, transformOrigin: '50% 50%' });
    if (parts.caption) gsap.set(parts.caption, { autoAlpha: 0 });
    if (parts.ticker) gsap.set(parts.ticker, { autoAlpha: 0, y: 12 });
  }

  function build() {
    var vw = window.innerWidth;
    var vh = window.innerHeight;

    /* Centre the hole on the screen, or on the visible part of the hero if
       the window is taller than the hero, so the first thing seen through it
       is always navy. */
    var hero = one('.opening');
    var heroBottom = hero ? hero.getBoundingClientRect().bottom : vh;
    var cx = vw / 2;
    var cy = Math.min(vh, heroBottom) / 2;
    var reach = Math.ceil(Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy)) + 24);

    /* FLIP: park the lion on the nav mark, then offset it to the centre. */
    var target = parts.mark && parts.mark.getBoundingClientRect();
    if (!target || !target.width || !target.height) return null;
    var inCircle = LION_HEIGHT / target.height;
    lion.style.cssText = 'left:' + target.left + 'px;top:' + target.top + 'px;width:' + target.width +
      'px;height:' + target.height + 'px';
    gsap.set(lion, {
      x: cx - (target.left + target.width / 2),
      y: cy - (target.top + target.height / 2),
      scale: inCircle * 0.7, opacity: 0, transformOrigin: '50% 50%'
    });
    /* The hole: the cover is clipped to the screen rectangle with a circle
       cut out (evenodd), redrawn from this radius on every frame. */
    var hole = { r: 0 };
    function drawHole() {
      var r = Math.max(0, hole.r);
      var ring = r < 0.5 ? '' :
        'M' + (cx - r) + ' ' + cy + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0Z';
      cover.style.clipPath = 'path(evenodd, "M0 0H' + vw + 'V' + vh + 'H0Z' + ring + '")';
    }
    drawHole();

    var tl = gsap.timeline({ paused: true, onComplete: finish });
    var grow = T.start + T.pop + T.hold;
    var reveal = grow + T.expand * 0.6;
    var out = 'power3.out';

    /* The hole and the lion. */
    tl.to(hole, { r: RADIUS, duration: T.pop, ease: 'back.out(' + OVERSHOOT + ')', onUpdate: drawHole }, T.start)
      .to(lion, { opacity: 1, scale: inCircle, duration: 0.45, ease: 'power2.out' }, T.start + 0.25)
      .to(hole, { r: reach, duration: T.expand, ease: 'power3.inOut', onUpdate: drawHole }, grow)
      .to(lion, { x: 0, y: 0, scale: 1, duration: T.expand, ease: 'power3.inOut' }, grow)
      .add(removeCover, grow + T.expand);

    /* Bring something in: movement on a settling ease, opacity on an even
       one, so nothing goes from hidden to fully visible in under 0.5s. */
    var fade = 'sine.inOut';
    function rise(targets, motion, duration, at, stagger) {
      targets = [].concat(targets).filter(Boolean);
      if (!targets.length) return;
      if (motion) tl.to(targets, Object.assign({ duration: duration, stagger: stagger || 0 }, motion), at);
      tl.to(targets, { autoAlpha: 1, duration: duration, ease: fade, stagger: stagger || 0 }, at);
    }

    /* The reveal, overlapping the end of the growth. Times are offsets from
       its start; no more than two things begin together. */
    tl.add(heroReveal, reveal);
    if (parts.wordmark) tl.to(parts.wordmark, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.7, ease: out }, reveal);
    if (parts.nav) tl.to(parts.nav, { '--intro-navline': 1, duration: 0.6, ease: out }, reveal + 0.05);
    rise(parts.navItems, { y: 0, ease: out }, 0.7, reveal + 0.1, 0.05);
    rise(parts.eyebrow, null, 0.7, reveal + 0.2);
    rise(parts.lines, { y: 0, clipPath: 'inset(-0.3em -0.15em -0.3em -0.15em)', ease: 'expo.out' }, 0.9, reveal + 0.3, 0.1);
    rise([parts.copy, parts.button], { y: 0, ease: out }, 0.8, reveal + 0.55, 0.12);
    if (parts.film) tl.to(parts.film, { '--intro-rule': 1, duration: 1, ease: out }, reveal + 0.6);
    if (parts.filmWindow) tl.to(parts.filmWindow, { clipPath: 'inset(0% 0% 0% 0%)', scale: 1, duration: 1, ease: out }, reveal + 0.62);
    rise(parts.ticker, { y: 0, ease: out }, 0.8, reveal + 0.8);
    rise(parts.caption, null, 0.7, reveal + 0.85);
    return tl;
  }

  /* The hole is a clip-path path(); without support, skip straight to the
     page. (A radial mask stuttered in Safari, so this replaced it.) */
  function holeSupported() {
    return !!(window.CSS && CSS.supports && CSS.supports('clip-path', 'path(evenodd, "M0 0H1V1H0Z")'));
  }

  function play() {
    if (finished) return;
    if (!lion.naturalWidth) { finish(); return; }
    try {
      timeline = build();
      /* A late image should give way to the page before the failsafe can
         cut off the flight and leave the lion short of the nav. */
      var deadline = window.aisocIntroDeadline;
      if (!timeline || (deadline && performance.now() + timeline.duration() * 1000 >= deadline)) { finish(); return; }
      timeline.play();
    } catch (e) {
      finish();
    }
  }

  function start() {
    try {
      if (!lion || !window.gsap || !holeSupported()) { finish(); return; }
      cursor('hide');
      window.scrollTo(0, 0);
      hide();
      listen(true);
      if (lion.complete) play();
      else {
        lion.addEventListener('load', play, { once: true });
        lion.addEventListener('error', finish, { once: true });
      }
    } catch (e) {
      finish();
    }
  }

  /* The head script's failsafe, or anything else that adds hero-in early. */
  document.addEventListener('aisoc:intro-done', finish);
  window.addEventListener('pagehide', finish);

  start();
})();
