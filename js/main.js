/* ==========================================================================
   KCL AISOC, main.js
   GSAP-powered animations + navigation + shared interactions
   GSAP & ScrollTrigger loaded via CDN before this file in each HTML page.
   ========================================================================== */

/* Batch site motion on the GSAP ticker, or one browser frame without GSAP. */
window.aisocFrame = (function () {
  'use strict';

  var pending = new Set();
  var ticker = window.gsap && window.gsap.ticker;
  var active = false;
  var frame = 0;

  function stop() {
    if (ticker) ticker.remove(flush);
    else cancelAnimationFrame(frame);
    active = false;
  }

  function flush() {
    var callbacks = Array.from(pending);
    pending.clear();
    try {
      callbacks.forEach(function (callback) { callback(); });
    } finally {
      if (!pending.size) stop();
      else if (!ticker) frame = requestAnimationFrame(flush);
    }
  }

  window.addEventListener('pagehide', function () {
    pending.clear();
    if (active) stop();
  });

  return {
    request: function (callback) {
      pending.add(callback);
      if (active) return;
      active = true;
      if (ticker) ticker.add(flush);
      else frame = requestAnimationFrame(flush);
    },
    cancel: function (callback) { pending.delete(callback); }
  };
})();

(function () {
  'use strict';

  var docEl = document.documentElement;

  /* Show every reveal element and clear the armed hidden state. Used as a
     hard fallback and on back/forward cache restores so nothing stays hidden.
     Class-based on purpose: inline opacity/transform here would permanently
     override the elements' own hover transitions. */
  function showAllContent() {
    docEl.classList.remove('reveals-on');
    document.querySelectorAll('.reveal, .reveal-left, .reveal-right').forEach(function (el) {
      el.classList.add('is-revealed');
      el.style.animationDelay = '';
    });
    document.querySelectorAll('.hero-word').forEach(function (el) {
      el.style.opacity = '1';
      el.style.transform = 'none';
    });
    ['main', 'footer', '.hero-inner', '.hero-bg'].forEach(function (sel) {
      var el = document.querySelector(sel);
      if (el) { el.style.opacity = '1'; el.style.transform = 'none'; }
    });
    /* The lion's design opacity is 0.09, so clear the inline value and let the
       stylesheet win rather than forcing it to 1. */
    ['.hero-lion', '.hero-lion img'].forEach(function (sel) {
      var el = document.querySelector(sel);
      if (el) { el.style.opacity = ''; }
    });
  }

  /* ------------------------------------------------------------------
     Guard: if GSAP hasn't loaded, the shared reveal observer still runs
     (it has no GSAP dependency); everything else degrades to static.
     ------------------------------------------------------------------ */
  if (typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') {
    initNav();
    initScrollReveals();
    /* No GSAP to run the hero entrance, so reveal the armed headline lines. */
    document.querySelectorAll('.hero-word').forEach(function (el) {
      el.style.opacity = '1';
      el.style.transform = 'none';
    });
    return;
  }

  gsap.registerPlugin(ScrollTrigger);

  /* reveals-done is added by initScrollReveals once its observer is live;
     until then the inline head failsafe can still rescue a failed init. */

  /* On load, refresh ScrollTrigger to fix iOS Safari viewport calculations
     that shift when the browser URL bar shows or hides. */
  window.addEventListener('load', function () {
    ScrollTrigger.refresh();
  });

  /* Back/forward cache: when a page is restored from history (browser Back),
     scripts do not re-run. The page is frozen exactly as it was left — so if
     you navigated away while scrolled past the hero, the scrub-driven exit
     state (faded headline, zoomed lion) and the page-transition fade are
     restored and look stuck. Clear those frozen inline transforms, show all
     content, then force ScrollTrigger to re-sync to the restored scroll. */
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    showAllContent();
    /* The hero entrance is CSS driven and has already finished; keep it shown
       and clear the page transition fade that bfcache froze at opacity 0. */
    docEl.classList.add('hero-in');
    gsap.set(['main', 'footer'], { clearProps: 'opacity,transform' });
    if (document.querySelector('.hero')) {
      gsap.set('.hero-lion', { scale: 1, xPercent: -50, yPercent: -50 });
      gsap.set('.hero-inner', { clearProps: 'opacity,transform' });
      gsap.set('.hero-bg', { clearProps: 'transform' });
      var tk = document.querySelector('.hero-ticker');
      if (tk) gsap.set(tk, { clearProps: 'opacity' });
    }
    if (typeof ScrollTrigger !== 'undefined') {
      ScrollTrigger.refresh(true);
      ScrollTrigger.update();
    }
  });

  /* ------------------------------------------------------------------
     1. Scroll Progress Indicator
     ------------------------------------------------------------------ */
  function initScrollProgress() {
    var bar = document.getElementById('scroll-progress');
    if (!bar) return;

    gsap.to(bar, {
      width: '100%',
      ease: 'none',
      scrollTrigger: {
        trigger: document.body,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.4,
      },
    });
  }

  /* ------------------------------------------------------------------
     2. Fixed header, active link and modal navigation drawer
     ------------------------------------------------------------------ */
  function initNav() {
    const announcement = null; // Optional { text, href, label }.
    var nav = document.getElementById('main-nav');
    if (!nav) return;

    var strip = document.createElement('div');
    var brand = document.createElement('span');
    strip.className = 'nav-announcement';
    brand.className = 'nav-announcement-brand';
    brand.textContent = "KING'S COLLEGE LONDON";
    strip.append(brand);
    if (announcement) {
      var note = document.createElement('div');
      var text = document.createElement('span');
      var link = document.createElement('a');
      note.className = 'nav-announcement-note';
      text.textContent = announcement.text;
      link.href = announcement.href;
      link.textContent = announcement.label;
      note.append(text, link);
      strip.append(note);
    }
    nav.prepend(strip);

    function updateNav() {
      nav.classList.toggle('scrolled', !docEl.classList.contains('intro-armed') && window.scrollY > 80);
    }
    window.addEventListener('scroll', function () {
      window.aisocFrame.request(updateNav);
    }, { passive: true });
    window.addEventListener('pageshow', updateNav);
    document.addEventListener('aisoc:intro-done', updateNav, { once: true });
    document.addEventListener('aisoc:hero-reveal', function () {
      nav.classList.add('nav-revealing');
    }, { once: true });
    updateNav();

    /* Preserve the section highlight on articles, events and guides. */
    var page = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();
    if (page.indexOf('.') === -1) page += '.html';
    var sectionMap = {
      'spring-week-panel.html': 'events.html',
      'cv-guide.html': 'resources.html',
      'cover-letter-guide.html': 'resources.html',
      'application-questions.html': 'resources.html',
      'spring-weeks.html': 'resources.html',
      'organisations-to-join.html': 'resources.html',
      'where-to-look.html': 'resources.html',
      'cold-outreach.html': 'resources.html',
      'infrastructure-article.html': 'insights.html',
    };
    var target = sectionMap[page] || (page.endsWith('-article.html') ? 'insights.html' : page);
    var navLinks = Array.from(nav.querySelectorAll('.nav-links a'));

    function matchesTarget(link) {
      var href = (link.getAttribute('href') || '').toLowerCase();
      return href === target || (target === 'index.html' && href === './');
    }
    if (navLinks.some(matchesTarget)) {
      navLinks.forEach(function (link) {
        var active = matchesTarget(link);
        link.classList.toggle('active', active);
        if (active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
    }

    var fallback = document.getElementById('nav-toggle');
    var join = nav.querySelector('.nav-cta');
    if (fallback && join) {
      var joinItem = join.parentElement;
      var actions = document.createElement('div');
      actions.className = 'nav-actions';
      fallback.replaceWith(actions);
      actions.append(join, fallback);
      joinItem.remove();
    }
    var drawer = document.createElement('dialog');
    if (!fallback || typeof drawer.showModal !== 'function') return;

    drawer.className = 'nav-drawer';
    drawer.id = 'nav-drawer';
    drawer.setAttribute('aria-labelledby', 'nav-drawer-title');
    drawer.setAttribute('data-cursor-theme', 'dark');
    drawer.innerHTML = [
      '<div class="nav-drawer-panel">',
      '  <div class="nav-drawer-header">',
      '    <h2 class="nav-drawer-title" id="nav-drawer-title">Menu</h2>',
      '    <button class="nav-close nav-icon-button" type="button" aria-label="Close menu" autofocus>',
      '      <svg viewBox="0 0 48 48" width="26" height="26" aria-hidden="true" focusable="false">',
      '        <use href="assets/icons/aisoc-icons.svg#icon-close"></use>',
      '      </svg>',
      '    </button>',
      '  </div>',
      '  <nav class="nav-drawer-nav" aria-label="Site pages"><ul role="list"></ul></nav>',
      '</div>'
    ].join('');

    var descriptions = {
      'about.html': 'Who we are and why we exist.',
      'committee.html': 'The people running AISOC.',
      'events.html': 'Panels, workshops and competitions.',
      'insights.html': 'Our research and analysis.',
      'resources.html': 'Guides for applications and careers.',
      'partners.html': 'The firms we work with.',
      'join.html': 'Become a member.'
    };
    var list = drawer.querySelector('ul');
    navLinks.forEach(function (link) {
      var href = link.getAttribute('href');
      var description = descriptions[href];
      if (!description) return;
      var row = document.createElement('li');
      var item = document.createElement('a');
      var name = document.createElement('span');
      var detail = document.createElement('span');
      item.className = 'nav-drawer-link';
      item.href = href;
      if (link.hasAttribute('aria-current')) item.setAttribute('aria-current', link.getAttribute('aria-current'));
      name.className = 'nav-drawer-name';
      name.textContent = link.textContent;
      detail.className = 'nav-drawer-description';
      detail.textContent = description;
      item.append(name, detail);
      row.append(item);
      list.append(row);
    });

    var toggle = document.createElement('button');
    toggle.id = fallback.id;
    toggle.className = fallback.className;
    toggle.type = 'button';
    toggle.setAttribute('aria-label', 'Open menu');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', drawer.id);
    toggle.setAttribute('aria-haspopup', 'dialog');
    toggle.setAttribute('data-cursor-hide-on-click', '');
    toggle.append(...fallback.childNodes);
    fallback.replaceWith(toggle);
    document.body.append(drawer);

    var closeButton = drawer.querySelector('.nav-close');
    var links = Array.from(list.querySelectorAll('a'));
    var last = links[links.length - 1] || closeButton;
    var panel = drawer.querySelector('.nav-drawer-panel');
    var drawerMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var openFrame = 0;
    var closeTimer = 0;
    var restoreDrawerFocus = false;

    function openMenu() {
      if (drawer.open) return;
      docEl.classList.add('nav-locked');
      var instant = drawerMotion.matches;
      if (instant) drawer.classList.add('is-visible', 'is-open');
      drawer.showModal();
      toggle.setAttribute('aria-expanded', 'true');
      if (window.aisocCursor) window.aisocCursor.setLayer(drawer);
      if (instant) return;

      /* Paint the modal with the panel off screen before starting the slide. */
      openFrame = requestAnimationFrame(function () {
        drawer.classList.add('is-visible');
        openFrame = requestAnimationFrame(function () {
          openFrame = 0;
          drawer.classList.add('is-open');
        });
      });
    }

    function finishClose() {
      clearTimeout(closeTimer);
      closeTimer = 0;
      cancelAnimationFrame(openFrame);
      openFrame = 0;
      drawer.classList.remove('is-visible', 'is-open', 'is-closing');
      drawer.close();
      docEl.classList.remove('nav-locked');
      toggle.setAttribute('aria-expanded', 'false');
      if (window.aisocCursor) window.aisocCursor.setLayer(document.body);
      if (restoreDrawerFocus) toggle.focus({ preventScroll: true });
    }

    function closeMenu(restoreFocus, immediate) {
      if (!drawer.open || (closeTimer && !immediate)) return;
      restoreDrawerFocus = restoreFocus;
      if (immediate || drawerMotion.matches || !drawer.classList.contains('is-open')) {
        finishClose();
        return;
      }

      drawer.classList.remove('is-open');
      drawer.classList.add('is-closing');
      closeTimer = setTimeout(finishClose, 350);
    }

    panel.addEventListener('transitionend', function (event) {
      if (closeTimer && event.target === panel && event.propertyName === 'transform') finishClose();
    });
    if (drawerMotion.addEventListener) drawerMotion.addEventListener('change', function () {
      if (closeTimer && drawerMotion.matches) finishClose();
    });
    toggle.addEventListener('click', openMenu);
    closeButton.addEventListener('click', function () { closeMenu(true); });
    drawer.addEventListener('cancel', function (event) {
      event.preventDefault();
      closeMenu(true, !event.cancelable);
    });
    drawer.addEventListener('click', function (event) {
      if (event.target === drawer) closeMenu(true);
      else if (event.target.closest('a') && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) closeMenu(false);
    });
    drawer.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
        return;
      }
      if (event.key !== 'Tab') return;
      var edge = event.shiftKey ? closeButton : last;
      if (document.activeElement !== edge) return;
      event.preventDefault();
      (event.shiftKey ? last : closeButton).focus();
    });
    window.addEventListener('pagehide', function () { closeMenu(false, true); });
  }

  /* ------------------------------------------------------------------
     3. Page Transitions (fade out on leave, fade in on load)
     ------------------------------------------------------------------ */
  function initPageTransitions() {
    /* No fade in on load. The page paints immediately and section reveals plus
       the CSS hero entrance handle the arrival, so nothing fades the whole
       main region (which previously competed with the hero entrance and could
       flash on a slow script load). Only the fade out on leaving remains. */

    /* Fade out on internal link click */
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      var link = e.target.closest('a[href]');
      if (!link) return;

      var href = link.getAttribute('href');
      if (!href) return;

      var isInternal = !href.startsWith('http') &&
                       !href.startsWith('//') &&
                       !href.startsWith('#') &&
                       !href.startsWith('mailto') &&
                       !href.startsWith('tel') &&
                       !link.hasAttribute('target') &&
                       !link.hasAttribute('download');

      if (isInternal) {
        e.preventDefault();
        gsap.to('main, footer', {
          opacity: 0,
          duration: 0.2,
          ease: 'power1.in',
          onComplete: function () {
            window.location.href = href;
          },
        });
      }
    });
  }

  /* ------------------------------------------------------------------
     4. Scroll-Triggered Section Reveals (vertical + horizontal)
     Elements already in the viewport on load animate in immediately so the
     page is never blank; elements below the fold animate as they scroll in.
     Cards reveal one after another (subtle stagger) on every page.
     ------------------------------------------------------------------ */
  function initScrollReveals(signal) {
    var els = Array.prototype.slice.call(
      document.querySelectorAll(':is(.reveal, .reveal-left, .reveal-right):not(.is-revealed)')
    );
    if (!els.length) {
      docEl.classList.add('reveals-done');
      return;
    }

    /* No IntersectionObserver: show everything statically. */
    if (!('IntersectionObserver' in window)) {
      showAllContent();
      return;
    }

    /* Each element reveals exactly once and is then unobserved, so nothing
       can re-hide or re-animate on later scrolling in either direction.
       Elements entering in the same observer tick (a grid scrolling into
       view, or everything above the fold at load) cascade top-to-bottom
       with a short stagger; animation-fill-mode in the CSS holds the
       hidden state through each element's delay. */
    var io = new IntersectionObserver(function (entries) {
      var batch = entries.filter(function (e) { return e.isIntersecting; });
      if (!batch.length) return;
      batch.sort(function (a, b) {
        return (a.boundingClientRect.top - b.boundingClientRect.top) ||
               (a.boundingClientRect.left - b.boundingClientRect.left);
      });
      batch.forEach(function (entry, i) {
        entry.target.style.animationDelay = (Math.min(i, 10) * 75) + 'ms';
        entry.target.classList.add('is-revealed');
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0 });

    els.forEach(function (el) { io.observe(el); });
    if (signal) signal.addEventListener('abort', function () { io.disconnect(); }, { once: true });

    /* Mark the reveal system live so the inline head failsafe leaves the
       armed state in place. */
    docEl.classList.add('reveals-done');
  }

  /* ------------------------------------------------------------------
     4b. Page header entrance (eyebrow + h1 + p + numeral)
     ------------------------------------------------------------------ */
  /* Tell anything waiting on the title (the shape field on inner pages)
     that it is in place. */
  function pageHeaderIn() {
    if (window.aisocPageHeaderIn) return;
    window.aisocPageHeaderIn = true;
    document.dispatchEvent(new CustomEvent('aisoc:page-header-in'));
  }

  function initPageHeader() {
    var pageHeader = document.querySelector('.page-header-text');
    if (!pageHeader) return;
    var phEls = pageHeader.querySelectorAll('.eyebrow, h1, p');
    gsap.from(phEls, {
      opacity: 0,
      y: 28,
      duration: 0.7,
      ease: 'power3.out',
      stagger: 0.12,
      delay: 0.2,
      onComplete: pageHeaderIn,
    });
    /* Numeral sweeps in from right */
    var numeral = document.querySelector('.page-header-numeral');
    if (numeral) {
      gsap.from(numeral, {
        opacity: 0,
        x: 40,
        duration: 1,
        ease: 'power3.out',
        delay: 0.1,
      });
    }
  }

  /* ------------------------------------------------------------------
     5. Hero entrance is CSS driven (see styles.css and the head script).
     It is decoupled from GSAP on purpose so the headline appears as soon as
     the font is ready, without waiting on the deferred GSAP bundle. The lion
     centring it used to do is handled in initParallax below.
     ------------------------------------------------------------------ */

  /* ------------------------------------------------------------------
     6. Hero Parallax (index.html only)
     Lion zooms in as user scrolls; content fades and rises out.
     ------------------------------------------------------------------ */
  function initParallax() {
    if (!document.querySelector('.hero-bg')) return;

    /* Centre lion via GSAP so scale animation never fights a CSS translate */
    var lion = document.querySelector('.hero-lion');
    if (lion) gsap.set(lion, { xPercent: -50, yPercent: -50 });

    /* Subtle background parallax */
    gsap.to('.hero-bg', {
      y: 60, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
    });

    /* Lion zooms in on scroll-down, zooms out on scroll-up (bidirectional via scrub) */
    gsap.to('.hero-lion', {
      scale: 1.55, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 1.4 },
    });

    /* Ticker fades out as hero leaves view */
    var ticker = document.querySelector('.hero-ticker');
    if (ticker) {
      gsap.to(ticker, {
        opacity: 0, ease: 'none',
        scrollTrigger: { trigger: '.opening', start: 'center top', end: 'bottom top', scrub: 0.5 },
      });
    }

    /* Hero content fades and rises - cinematic exit */
    gsap.to('.hero-inner', {
      opacity: 0, y: -50, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: '8% top', end: '55% top', scrub: 1 },
    });
  }

  /* ------------------------------------------------------------------
     6b. Hero asset class ticker, GSAP driven so it loops reliably on
     every device (a CSS marquee can be frozen by reduced motion settings
     or a sticky tap state on touch screens). The track content is
     duplicated in the markup, so sliding it to minus 50 percent and
     repeating gives a seamless continuous loop.
     ------------------------------------------------------------------ */
  function initTicker() {
    var track = document.querySelector('.hero-ticker-track');
    if (!track) return;
    gsap.to(track, {
      xPercent: -50,
      ease: 'none',
      duration: 32,
      repeat: -1,
    });
  }

  /* ------------------------------------------------------------------
     7. Stat Counter, IntersectionObserver, fires once at 40% threshold
     ------------------------------------------------------------------ */
  function initStatCounters(signal) {
    var statsBar = document.querySelector('.stats-bar');
    if (!statsBar) return;

    var intersected = false;
    var countReady = window.__memberCountReady || false;
    var animationRun = false;

    function runAnimations() {
      if (animationRun || !intersected || !countReady) return;
      animationRun = true;

      /* Member count (live from Google Sheets via home.js, fallback 60) */
      var memberEl = document.getElementById('member-count');
      if (memberEl) {
        var target = parseInt(memberEl.getAttribute('data-count')) || 60;
        memberEl.textContent = '0+';
        var obj = { n: 0 };
        gsap.to(obj, {
          n: target,
          duration: 2,
          ease: 'power2.out',
          onUpdate: function () {
            memberEl.textContent = Math.round(obj.n) + '+';
          },
          onComplete: function () { memberEl.textContent = target + '+'; },
        });
      }

      /* Instagram followers */
      var igEl = document.getElementById('ig-count');
      if (igEl) {
        var igTarget = parseInt(igEl.getAttribute('data-count')) || 500;
        igEl.textContent = '0+';
        var igObj = { n: 0 };
        gsap.to(igObj, {
          n: igTarget,
          duration: 2,
          ease: 'power2.out',
          onUpdate: function () {
            igEl.textContent = Math.round(igObj.n) + '+';
          },
          onComplete: function () { igEl.textContent = igTarget + '+'; },
        });
      }

      /* Executive committee count */
      var execEl = document.querySelector('[data-count="10"]');
      if (execEl) {
        execEl.textContent = '0';
        var execObj = { n: 0 };
        gsap.to(execObj, {
          n: 10,
          duration: 2,
          ease: 'power2.out',
          onUpdate: function () {
            execEl.textContent = Math.round(execObj.n);
          },
          onComplete: function () { execEl.textContent = '10'; },
        });
      }
    }

    /* Wait for home.js to resolve the live count before animating, so the
       animation targets the real fetched value rather than the HTML fallback. */
    document.addEventListener('memberCountReady', function () {
      clearTimeout(timeout);
      countReady = true;
      runAnimations();
    }, { once: true, signal: signal });

    /* Fallback: if home.js never fires the event (e.g. page cached without it),
       run with whatever data-count is set to after 3 s. */
    var timeout = setTimeout(function () {
      countReady = true;
      runAnimations();
    }, 3000);

    var observer = new IntersectionObserver(function (entries) {
      if (intersected || !entries[0].isIntersecting) return;
      intersected = true;
      observer.disconnect();
      runAnimations();
    }, { threshold: 0.25 });

    observer.observe(statsBar);
    signal.addEventListener('abort', function () {
      clearTimeout(timeout);
      observer.disconnect();
    }, { once: true });
  }

  /* ------------------------------------------------------------------
     8. Asset Class Tile Hover (about.html)
     ------------------------------------------------------------------ */
  function initAssetTileHovers(options) {
    document.querySelectorAll('.asset-tile').forEach(function (tile) {
      var line = tile.querySelector('.asset-tile-hover-line');
      var title = tile.querySelector('h3');

      if (!line || !title) return;

      tile.addEventListener('mouseenter', function () {
        gsap.to(line,  { height: '100%', duration: 0.22, ease: 'power2.out' });
        gsap.to(title, { color: '#C9A961', duration: 0.22 });
        gsap.to(tile,  { backgroundColor: '#0d2755', duration: 0.22 });
      }, options);

      tile.addEventListener('mouseleave', function () {
        gsap.to(line,  { height: '0%',    duration: 0.18, ease: 'power2.in' });
        gsap.to(title, { color: '#FFFFFF', duration: 0.18 });
        gsap.to(tile,  { backgroundColor: '#0A1F44', duration: 0.18 });
      }, options);
    });
  }

  /* ------------------------------------------------------------------
     9. Committee Card Hover (committee.html)
     ------------------------------------------------------------------ */
  function initCommitteeCardHovers(options) {
    document.querySelectorAll('.committee-card').forEach(function (card) {
      var photo = card.querySelector('.committee-photo');
      var role  = card.querySelector('.committee-role');

      card.addEventListener('mouseenter', function () {
        gsap.to(card,  { y: -4, duration: 0.25, ease: 'power2.out' });
        if (photo) gsap.to(photo, { scale: 1.05, duration: 0.25, ease: 'power2.out' });
        if (role)  gsap.to(role,  { color: '#77612d', duration: 0.2 });
      }, options);

      card.addEventListener('mouseleave', function () {
        gsap.to(card,  { y: 0, duration: 0.25, ease: 'power2.inOut' });
        if (photo) gsap.to(photo, { scale: 1, duration: 0.25, ease: 'power2.inOut' });
        if (role)  gsap.to(role,  { color: '#77612d', duration: 0.2 });
      }, options);
    });
  }

  /* ------------------------------------------------------------------
     10. Sticky Section Headings (resources.html + insights.html)
     ------------------------------------------------------------------ */
  function initStickyHeadings() {
    var sections = document.querySelectorAll('.resource-section, .insights-category-section');
    sections.forEach(function (section) {
      var heading = section.querySelector('.resource-section-title, .insights-section-heading');
      if (!heading) return;

      ScrollTrigger.create({
        trigger: section,
        start: 'top top+=8px',
        end: 'bottom top+=120px',
        pin: heading,
        pinSpacing: false,
        invalidateOnRefresh: true,
      });
    });
  }

  /* ------------------------------------------------------------------
     10b. Scroll-driven video, about-preview section (index.html only)
     Scrubs video.currentTime directly from scroll position so the video
     is static until the user scrolls. Works best with a high-keyframe
     density MP4; ordinary MP4s may stutter slightly on fast seeks.
     ------------------------------------------------------------------ */
  function initScrollVideo(signal) {
    var section = document.querySelector('.about-preview');
    var video   = section && section.querySelector('video');
    if (!section || !video) return;

    /* iOS will not decode/paint frames while seeking unless the video has
       played at least once. Prime it: muted play, then immediately pause,
       so the first frame renders and scroll scrubbing shows real frames. */
    video.muted = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');

    var primed = false;
    function prime() {
      if (primed) return;
      primed = true;
      var p = video.play();
      if (p && typeof p.then === 'function') {
        p.then(function () { video.pause(); video.currentTime = 0; })
         .catch(function () { /* blocked; scrubbing may show first frame only */ });
      } else {
        try { video.pause(); } catch (e) {}
      }
    }

    var proxy = { t: 0 };

    function setTime() {
      if (video.duration) video.currentTime = proxy.t * video.duration;
    }

    /* Wait until metadata is loaded so duration is known */
    function setup() {
      prime();
      gsap.to(proxy, {
        t: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: section,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 1,
        },
        onUpdate: setTime,
      });
    }

    if (video.readyState >= 1) {
      setup();
    } else {
      video.addEventListener('loadedmetadata', setup, { once: true, signal: signal });
      video.load();
    }
  }

  /* ------------------------------------------------------------------
     10c. Headings now use the shared .reveal fade up (see initScrollReveals),
     so every page and section reveals with one uniform motion. The old line
     mask split, which snapped its rows, has been removed.
     ------------------------------------------------------------------ */

  /* ------------------------------------------------------------------
     10d. Stats rule — a full-gold hairline ruled across the strip as it
     enters view (index.html only)
     ------------------------------------------------------------------ */
  function initStatsRule() {
    var rule = document.querySelector('.stats-rule');
    if (!rule) return;
    gsap.from(rule, {
      scaleX: 0,
      duration: 1.4,
      ease: 'power2.inOut',
      scrollTrigger: { trigger: '.stats-bar', start: 'top 80%', once: true },
    });
  }

  /* ------------------------------------------------------------------
     10e. About-preview parallax — the video layer drifts against the
     text so the section reads as two planes (index.html only). The
     wrapper is overscanned by 50px in CSS to cover the travel.
     ------------------------------------------------------------------ */
  function initAboutParallax() {
    var layer = document.querySelector('.about-preview-video');
    if (!layer) return;
    gsap.fromTo(layer, { y: -50 }, {
      y: 50,
      ease: 'none',
      scrollTrigger: {
        trigger: '.about-preview',
        start: 'top bottom',
        end: 'bottom top',
        scrub: true,
      },
    });
  }

  /* ------------------------------------------------------------------
     10f. The Vault — asset class index (index.html only).
     Entrance stagger via GSAP; the gold centre highlight is driven by
     IntersectionObserver with a narrow centre band rather than raw
     scroll position, so iOS momentum scrolling cannot make it jitter.
     ------------------------------------------------------------------ */
  function initVault(signal) {
    var list = document.getElementById('vault-list');
    if (!list) return;
    var lines = gsap.utils.toArray(list.querySelectorAll('.vault-line'));
    if (!lines.length) return;

    list.closest('.vault').classList.add('vault-armed');

    /* Entrance is handled by the shared reveal system (the lines carry
       .reveal classes); this function only drives the centre highlight. */

    if (!('IntersectionObserver' in window)) {
      lines[2].classList.add('vault-active');
      return;
    }

    /* A line becomes active when it enters the middle ~12% of the
       viewport; the last active line keeps its gold when none is in
       the band, so one line is always lit once scrolling begins. */
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        lines.forEach(function (l) { l.classList.remove('vault-active'); });
        entry.target.classList.add('vault-active');
      });
    }, { rootMargin: '-44% 0px -44% 0px', threshold: 0 });

    lines.forEach(function (l) { io.observe(l); });
    signal.addEventListener('abort', function () { io.disconnect(); }, { once: true });
  }

  /* ------------------------------------------------------------------
     10g. Magnetic button, leans toward the cursor on pointer devices only.
     By default it moves on the horizontal axis only (the nav Join link), so a
     button sitting in a row stays level with its neighbour. A button marked
     .btn-magnetic-xy (the bottom CTA, which stands alone) also follows the
     cursor vertically. Both axes always return to 0 on leave, so the resting
     position is fixed. The top hero button is deliberately not magnetic, so it
     stays baseline aligned with Our Story.
     ------------------------------------------------------------------ */
  function initMagnetic(options) {
    document.querySelectorAll('.btn-magnetic').forEach(function (btn) {
      var bothAxes = btn.classList.contains('btn-magnetic-xy');
      var strength = 16;
      btn.addEventListener('mousemove', function (e) {
        var r = btn.getBoundingClientRect();
        var x = ((e.clientX - r.left) / r.width - 0.5) * 2;
        var y = bothAxes ? ((e.clientY - r.top) / r.height - 0.5) * 2 : 0;
        gsap.to(btn, { x: x * strength, y: y * strength, duration: 0.4, ease: 'power3.out' });
      }, options);
      btn.addEventListener('mouseleave', function () {
        gsap.to(btn, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(1, 0.45)' });
      }, options);
    });
  }

  /* ------------------------------------------------------------------
     11. Mobile-safe matchMedia wrapper
     ------------------------------------------------------------------ */
  function initAnimations() {
    var mm = gsap.matchMedia();

    /* Reduced motion: a graceful static page. Everything visible, stat
       numbers keep their markup values, and the vault rests with one
       line lit instead of tracking the scroll. */
    mm.add('(prefers-reduced-motion: reduce)', function () {
      showAllContent();
      pageHeaderIn();
      var vaultLines = document.querySelectorAll('.vault-line');
      if (vaultLines.length > 2) vaultLines[2].classList.add('vault-active');
    });

    /* Full motion on every screen size. Mobile gets the same hero line
       unmask, lion zoom, scroll-scrubbed video, vault highlight, counters
       and reveals as desktop. A safety net in init() force-shows anything
       that stalls. */
    mm.add('(prefers-reduced-motion: no-preference)', function () {
      var controller = new AbortController();
      var signal = controller.signal;
      initParallax();
      initTicker();
      initScrollReveals(signal);
      initPageHeader();
      initStatCounters(signal);
      initStatsRule();
      initStickyHeadings();
      initScrollProgress();
      initScrollVideo(signal);
      initAboutParallax();
      initVault(signal);
      return function () { controller.abort(); };
    });

    /* Hover effects only make sense on real hover (pointer) devices */
    mm.add('(hover: hover) and (min-width: 769px) and (prefers-reduced-motion: no-preference)', function () {
      var controller = new AbortController();
      var options = { signal: controller.signal };
      initAssetTileHovers(options);
      initCommitteeCardHovers(options);
      initMagnetic(options);
      return function () { controller.abort(); };
    });
  }

  /* ------------------------------------------------------------------
     12. Init
     ------------------------------------------------------------------ */
  function init() {
    initNav();
    initPageTransitions();
    initAnimations();

    /* Safety net: after 2.5 s, force-show anything an entrance may have left at
       opacity 0 (hero lines, CTAs, page-header sequence). The hero entrance is
       CSS driven, but this still covers the rare case where its play class is
       never added. Scroll reveals are NOT touched here, they are owned solely
       by the IntersectionObserver in initScrollReveals; resetting them mid
       animation is what caused visible flicker. */
    setTimeout(function () {
      var selectors = '.hero-eyebrow, .hero-word, .hero-actions .btn, ' +
        '.stat-number, .page-header-numeral, ' +
        '.page-header-text .eyebrow, .page-header-text h1, .page-header-text p';
      document.querySelectorAll(selectors).forEach(function (el) {
        if (parseFloat(getComputedStyle(el).opacity) < 0.5) {
          el.style.opacity = '1';
          el.style.transform = 'none';
        }
      });
      ['main', 'footer', '.hero-inner'].forEach(function (sel) {
        var el = document.querySelector(sel);
        if (el && parseFloat(getComputedStyle(el).opacity) < 0.5) {
          el.style.opacity = '1';
          el.style.transform = 'none';
        }
      });
      /* Hero lion: its design opacity is 0.09, so don't force it to 1 - just
         clear a stuck inline 0 so the stylesheet value applies again. */
      ['.hero-lion', '.hero-lion img'].forEach(function (sel) {
        var el = document.querySelector(sel);
        if (el && parseFloat(getComputedStyle(el).opacity) < 0.05) {
          el.style.opacity = '';
        }
      });
    }, 2500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();

/* ==========================================================================
   Custom cursor: a trailing dot, modelled on livingbridge.com.
   Kept separate from the GSAP code above so it works even if GSAP fails.

   How it behaves
   - Resting: a 20px dot that trails the pointer. Navy with a cream border,
     or gold with a navy border inside anything marked data-cursor-theme="dark".
   - Over a link, button, summary or [data-cursor] element it switches to a
     white "difference" disc up to 72px across. Larger targets keep the
     resting dot or get a gold View disc if they contain media.
   - Single line text targets: the disc sizes to the text's line height plus
     padding, locks to the text's centre line, and slides left and right with
     the pointer, stopping at each end of the text.
   - data-cursor-cover: the disc snaps to the element's centre and stretches
     to cover it plus padding.

   Per element attributes
     data-cursor-padding, -padding-x, -padding-y   padding in px
                                       (default: half the font size, max 10)
     data-cursor-cover                 cover the whole element
     data-cursor-radius                corner radius in px for cover mode
                                       (default: element radius + padding)
     data-cursor-target                on a child: wrap that child instead
     data-cursor-view                  force the View disc unless in cover mode
     data-cursor-label                 text on the View disc (default: View)
     data-cursor-class="gold"          use aisoc-cursor--gold instead of the
                                       difference style (also on a section)
     data-cursor-disable               hide the cursor over this element
     data-cursor-hide-on-click         hide the cursor once clicked
     data-cursor-theme="dark"          navy surface (on a section)

   API: window.aisocCursor.hide(), .show(), .refresh(), .setLayer(element)
   ========================================================================== */
(function () {
  'use strict';

  if (!window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  var TARGETS = 'a, button, [role="button"], summary, [data-cursor], [data-cursor-view]:not([data-cursor-target])';
  var MEDIA = 'img, picture, video, canvas';
  var TEXT_FIELDS = 'textarea, select, input:not([type="checkbox"]):not([type="radio"])' +
    ':not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="range"])' +
    ':not([type="color"]):not([type="file"]):not([type="image"])';
  var SIZE = 20;          /* resting diameter, px */
  var MAX_DISC_DIAMETER = 72;
  var MAX_PADDING = 10;   /* default padding is half the font size, up to this */
  var UNSCALED_DISC = { sx: 1, sy: 1, radius: '50%' };

  /* Shared components (nav, footer, forms) and surfaces on other pages are
     marked here once instead of in every page's markup. An attribute that is
     already in the HTML always wins. */
  var DEFAULTS = [
    ['data-cursor-theme', 'dark',
      '#main-nav, footer, .page-cta, .cv-download-section, .form-section, .asset-classes, ' +
      '.pricing-card--premium, .partner-kpi-box, .insights-cta-block, .insight-card:first-child, ' +
      '.ia-stat-block, .ia-chart-wrap, .ia-compare-chart, .ia-why-card, .sw-callout, ' +
      '.co-callout, .cv-formula-box, [style*="background: var(--navy)"]'],
    ['data-cursor-class', 'gold',
      '.btn-primary, .editorial-button, #main-nav .nav-cta, ' +
      '.page-about [aria-labelledby="who-we-are-heading"], .partner-kpi-source'],
    ['data-cursor-padding', '7', '.nav-logo, .footer-logo-link'],
    ['data-cursor-cover', '', '.social-icon, button[type="submit"], input[type="submit"]']
  ];

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var cursor, inner, view;
  var pointer = { x: -100, y: -100, inside: false };
  var target = null;
  var visible = false;
  var hiddenByApi = false;
  var hiddenByField = false;
  var hiddenByClick = null;
  var inputListeners;

  function num(value) {
    var n = parseFloat(value);
    return isNaN(n) ? null : n;
  }

  /* Read an attribute from the wrapped child first, then the hovered target. */
  function attr(shape, el, name) {
    if (shape.hasAttribute(name)) return shape.getAttribute(name);
    return el.hasAttribute(name) ? el.getAttribute(name) : null;
  }

  function paddingFor(shape, el, style) {
    var both = num(attr(shape, el, 'data-cursor-padding'));
    var base = both !== null ? both : Math.min(MAX_PADDING, (num(style.fontSize) || 16) / 2);
    var x = num(attr(shape, el, 'data-cursor-padding-x'));
    var y = num(attr(shape, el, 'data-cursor-padding-y'));
    return { x: x !== null ? x : base, y: y !== null ? y : base };
  }

  function radiusPx(style, rect) {
    var raw = style.borderTopLeftRadius || '0';
    if (raw.indexOf('%') !== -1) return Math.min(rect.width, rect.height) * num(raw) / 100;
    return num(raw) || 0;
  }

  /* The box of an element's content: its text and inline children. */
  function contentBox(el) {
    var range = document.createRange();
    range.selectNodeContents(el);
    var box = range.getBoundingClientRect();
    if (range.detach) range.detach();
    return box;
  }

  function viewDisc(shape, el) {
    return { label: attr(shape, el, 'data-cursor-label') || 'View' };
  }

  /* Return the interactive disc, or null for an unblended resting dot. */
  function shapeFor(el) {
    var shape = el.querySelector('[data-cursor-target]') || el;
    var style = getComputedStyle(shape);
    var pad = paddingFor(shape, el, style);

    if (attr(shape, el, 'data-cursor-cover') !== null) {
      var rect = shape.getBoundingClientRect();
      var sx = (rect.width + 2 * pad.x) / SIZE;
      var sy = (rect.height + 2 * pad.y) / SIZE;
      /* One corner radius for both axes (the element's own radius plus the
         smaller padding, or data-cursor-radius), written per axis so the
         corners stay round rather than stretching once scaled. */
      var set = num(attr(shape, el, 'data-cursor-radius'));
      var r = set !== null ? set : radiusPx(style, rect) + Math.min(pad.x, pad.y);
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        sx: sx, sy: sy,
        radius: (r / sx) + 'px / ' + (r / sy) + 'px'
      };
    }

    if (attr(shape, el, 'data-cursor-view') !== null) return viewDisc(shape, el);

    /* The Insights title link has a hit area that spans the entire card. */
    var card = el.matches('.insights-story-link') && el.closest('.insights-story');
    var hitArea = card || el;
    var hasText = shape.textContent.trim() !== '';
    var box = hasText && !card ? contentBox(shape) : (card || shape).getBoundingClientRect();
    if (!box.width || !box.height) box = shape.getBoundingClientRect();
    var lineHeight = num(style.lineHeight) || box.height;
    var multiline = hasText && box.height > lineHeight * 1.5;
    /* These links already use a small difference dot over both lines. */
    if (multiline && el.matches('.nav-drawer-link')) return UNSCALED_DISC;

    var d = Math.max(lineHeight, box.height) + 2 * pad.y;
    if (d > MAX_DISC_DIAMETER) {
      return hitArea.matches(MEDIA) || hitArea.querySelector(MEDIA) ? viewDisc(shape, el) : null;
    }
    if (multiline) return UNSCALED_DISC;

    var x = box.left + box.width / 2;
    var min = box.left + d / 2 - pad.x;
    var max = box.right - d / 2 + pad.x;
    if (min < max) x = Math.min(max, Math.max(min, pointer.x));
    return { x: x, y: box.top + box.height / 2, sx: d / SIZE, sy: d / SIZE, radius: '50%' };
  }

  function setTarget(el) {
    if (el === target) return;
    if (target) target.classList.remove('is-hovered');
    target = el;
    hiddenByClick = null;
    if (target) target.classList.add('is-hovered');
  }

  function schedule() {
    if (inputListeners) window.aisocFrame.request(render);
  }

  function settle() {
    if (!reduceMotion.matches) cursor.classList.remove('is-instant');
  }

  function render() {
    var under = pointer.inside ? document.elementFromPoint(pointer.x, pointer.y) : null;
    var el = under && under.closest ? under.closest(TARGETS) : null;
    if (el && el.matches(':disabled, [aria-disabled="true"]')) el = null;
    setTarget(el);

    var hide = !under || hiddenByApi || hiddenByField ||
      under.tagName === 'IFRAME' || !!under.closest('[data-cursor-disable]') ||
      (hiddenByClick && hiddenByClick === target);

    if (hide) {
      if (visible) { visible = false; cursor.classList.remove('is-visible'); }
      return;
    }

    /* Appear in place rather than gliding in from the last position. */
    if (!visible) {
      visible = true;
      cursor.classList.add('is-instant');
      window.aisocFrame.request(settle);
    }

    var themed = under.closest('[data-cursor-theme]');
    var shape = target ? shapeFor(target) : null;
    var label = shape && shape.label;
    var mode = '';
    if (label) {
      mode = 'aisoc-cursor--view';
      if (view.textContent !== label) view.textContent = label;
    } else if (shape) {
      var styled = target.closest('[data-cursor-class]');
      mode = 'aisoc-cursor--' + (styled ? styled.getAttribute('data-cursor-class') : 'difference');
    }

    cursor.className = 'aisoc-cursor is-visible' +
      (cursor.classList.contains('is-instant') ? ' is-instant' : '') +
      (themed && themed.getAttribute('data-cursor-theme') === 'dark' ? ' aisoc-cursor--dark' : '') +
      (mode ? ' ' + mode : '');

    var x = shape?.x ?? pointer.x;
    var y = shape?.y ?? pointer.y;
    cursor.style.transform = 'translate3d(' + x + 'px, ' + y + 'px, 0)';
    inner.style.transform = 'translate(-50%, -50%) scale(' +
      (shape?.sx ?? 1) + ', ' + (shape?.sy ?? 1) + ')';
    inner.style.borderRadius = shape?.radius ?? '50%';
  }

  function trackInput() {
    if (inputListeners) return;
    inputListeners = new AbortController();
    var options = { passive: true, signal: inputListeners.signal };
    hiddenByField = !!(document.activeElement && document.activeElement.matches(TEXT_FIELDS));
    document.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.inside = true;
      schedule();
    }, options);

    /* A touch on a hybrid device, or the pointer leaving the window. */
    document.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch') { pointer.inside = false; schedule(); }
    }, options);
    document.addEventListener('mouseout', function (e) {
      if (!e.relatedTarget) { pointer.inside = false; schedule(); }
    }, options);

    window.addEventListener('scroll', schedule, { passive: true, capture: true, signal: inputListeners.signal });
    window.addEventListener('resize', schedule, options);
    if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', settle, options);

    /* Hide while a text field or select has focus. */
    document.addEventListener('focusin', function (e) {
      if (e.target.matches && e.target.matches(TEXT_FIELDS)) { hiddenByField = true; schedule(); }
    }, options);
    document.addEventListener('focusout', function (e) {
      if (e.target.matches && e.target.matches(TEXT_FIELDS)) { hiddenByField = false; schedule(); }
    }, options);

    document.addEventListener('click', function () {
      if (target && target.hasAttribute('data-cursor-hide-on-click')) { hiddenByClick = target; schedule(); }
    }, options);
  }

  function init() {
    DEFAULTS.forEach(function (entry) {
      document.querySelectorAll(entry[2]).forEach(function (el) {
        if (!el.hasAttribute(entry[0])) el.setAttribute(entry[0], entry[1]);
      });
    });

    cursor = document.createElement('div');
    cursor.className = 'aisoc-cursor is-instant';
    cursor.setAttribute('aria-hidden', 'true');
    inner = document.createElement('div');
    inner.className = 'aisoc-cursor__inner';
    view = document.createElement('span');
    view.className = 'aisoc-cursor__view';
    cursor.append(inner, view);
    document.body.appendChild(cursor);

    trackInput();
    window.addEventListener('pagehide', function () {
      if (inputListeners) inputListeners.abort();
      inputListeners = null;
      pointer.inside = false;
      render();
    });
    window.addEventListener('pageshow', function (e) {
      if (e.persisted) trackInput();
    });

    window.aisocCursor = {
      hide: function () { hiddenByApi = true; schedule(); },
      show: function () { hiddenByApi = false; schedule(); },
      refresh: schedule,
      setLayer: function (layer) {
        layer.appendChild(cursor);
        // The click revealed a different surface under the stationary pointer.
        pointer.inside = false;
        schedule();
      }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
