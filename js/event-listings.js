/* ==========================================================================
   KCL AISOC, event-listings.js
   Renders event lists from js/event-data.js and decides, from each event's
   end time, whether it is upcoming or past. Load it after event-data.js and
   BEFORE main.js, so the scroll reveal system sees the rendered cards.

   Hooks (all optional, a page uses whichever it needs):
     <div data-event-list="upcoming|past" data-event-layout="programme|card">
         Filled with events. Optional attributes on the same element:
           data-event-limit="3"       show at most this many
           data-event-fallback="past" if nothing is upcoming, show past events
           data-event-feature         with the fallback, show the latest past
                                      event as a fuller card, followed by the
                                      AISOC_COMING_SOON teasers
     [data-event-heading="Text"]   inside the same <section> as a list with a
         fallback: its text becomes "Text" when the fallback is used.
     [data-event-filter]           hidden when the upcoming list is empty.
     [data-event-hide-empty]       hidden when the list inside it is empty.
     <body data-event-id="slug">   an event's own page. Then:
         [data-event-status]       gets "Upcoming Event" or "Past Event"
         [data-event-category]     gets the category icon and label
         [data-event-when="upcoming|past"] shown only in that state
   ========================================================================== */

(function () {
  'use strict';

  var CATEGORY_LABELS = {
    workshops: 'Workshop',
    speakers: 'Speaker Event',
    competitions: 'Competition',
    networking: 'Networking'
  };

  var events = Array.isArray(window.AISOC_EVENTS) ? window.AISOC_EVENTS : [];
  var comingSoon = Array.isArray(window.AISOC_COMING_SOON) ? window.AISOC_COMING_SOON : [];

  /* ?preview-date=YYYY-MM-DD lets anyone check how the site will look on
     another day. Ignored if it does not parse. */
  function getNow() {
    var param = new URLSearchParams(window.location.search).get('preview-date');
    var preview = param ? new Date(param) : null;
    return preview && !isNaN(preview) ? preview : new Date();
  }

  var now = getNow();

  function isPast(ev) {
    return new Date(ev.end) <= now;
  }

  function isLive(ev) {
    return new Date(ev.start) <= now && !isPast(ev);
  }

  function byStart(a, b) {
    return new Date(a.start) - new Date(b.start);
  }

  var upcoming = events.filter(function (ev) { return !isPast(ev); }).sort(byStart);
  var past = events.filter(isPast).sort(function (a, b) { return byStart(b, a); });

  /* ---- small DOM helpers (textContent only, never innerHTML) ---- */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function link(href, className, text, external) {
    var a = el('a', className, text);
    a.href = href;
    if (external) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    return a;
  }

  function spriteIcon(name, className, size) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', className);
    svg.setAttribute('viewBox', '0 0 48 48');
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    var shape = document.createElementNS(ns, 'use');
    shape.setAttribute('href', 'assets/icons/aisoc-icons.svg#icon-' + name);
    svg.appendChild(shape);
    return svg;
  }

  function categoryIcon(category) {
    if (!Object.hasOwn(CATEGORY_LABELS, category)) return null;
    return spriteIcon(category, 'event-category-icon', 18);
  }

  function showCategory(node, category, fallback) {
    var icon = categoryIcon(category);
    node.textContent = (icon && CATEGORY_LABELS[category]) || fallback || category || 'Event';
    if (icon) node.prepend(icon);
    return node;
  }

  function dateLine(ev) {
    return [ev.when, ev.where].filter(Boolean).join(' · ');
  }

  function copyFor(ev) {
    return isPast(ev) ? (ev.recap || ev.summary) : ev.summary;
  }

  function statusFor(ev) {
    if (isPast(ev)) return 'Past event';
    if (isLive(ev)) return 'Happening now';
    return ev.signupUrl ? 'Sign ups open' : 'Coming soon';
  }

  /* ---- layouts ---- */

  /* Home page: an expandable row per event. */
  function programmeRow(ev) {
    var row = el('details', 'programme-row');
    var summary = el('summary');
    var title = el('h3', 'programme-event-title', ev.title);
    var icon = categoryIcon(ev.category);
    if (icon) {
      title.prepend(icon, el('span', 'visually-hidden', CATEGORY_LABELS[ev.category] + '. '));
    }
    summary.appendChild(title);
    summary.appendChild(el('span', 'event-status', statusFor(ev)));
    var plus = el('span', 'programme-plus', '+');
    plus.setAttribute('aria-hidden', 'true');
    plus.setAttribute('data-cursor-target', '');
    plus.setAttribute('data-cursor-padding', '2');
    summary.appendChild(plus);
    row.appendChild(summary);

    var detail = el('div', 'programme-detail');
    detail.appendChild(el('p', 'event-card-date', dateLine(ev)));
    detail.appendChild(el('p', null, copyFor(ev)));

    var actions = el('div', 'programme-actions');
    if (!isPast(ev) && ev.signupUrl) actions.appendChild(textAction(ev.signupUrl, 'Sign up', true));
    if (ev.page) actions.appendChild(textAction(ev.page, isPast(ev) ? 'See how it went' : 'View event details'));
    if (actions.children.length) detail.appendChild(actions);

    row.appendChild(detail);
    return row;
  }

  function textAction(href, label, external) {
    var a = link(href, 'text-action', label + ' ', external);
    var arrow = el('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.appendChild(spriteIcon('arrow', 'aisoc-arrow', 16));
    a.appendChild(arrow);
    return a;
  }

  /* Events page: a card per event. Only upcoming cards carry
     data-category, so the filter bar (js/events.js) acts on those alone. */
  function card(ev, wide) {
    var article = el('article', 'event-card reveal' + (wide ? ' event-card--wide' : ''));
    if (!isPast(ev)) article.setAttribute('data-category', ev.category);

    article.appendChild(showCategory(el('span', 'event-card-tag event-category'), ev.category, 'Event'));
    article.appendChild(el('h3', null, ev.title));
    article.appendChild(el('p', 'event-card-date', dateLine(ev)));
    article.appendChild(el('p', null, copyFor(ev)));

    var actions = el('div', 'event-card-actions');
    if (!isPast(ev) && ev.signupUrl) actions.appendChild(link(ev.signupUrl, 'btn btn-primary', 'Sign up', true));
    if (ev.page) actions.appendChild(link(ev.page, 'btn btn-outline', isPast(ev) ? 'View recap' : 'View details'));
    if (actions.children.length) article.appendChild(actions);

    return article;
  }

  /* Home page, when nothing is upcoming: the latest past event as a fuller
     card, with its date, venue and recap side by side. */
  function featureCard(ev) {
    var article = el('article', 'event-feature reveal');

    var meta = el('div', 'event-feature-meta');
    meta.appendChild(showCategory(el('span', 'event-card-tag event-category'), ev.category));
    var facts = el('dl', 'event-feature-facts');
    [['Date', ev.when], ['Venue', ev.where]].forEach(function (pair) {
      if (!pair[1]) return;
      var item = el('div');
      item.appendChild(el('dt', null, pair[0]));
      item.appendChild(el('dd', null, pair[1]));
      facts.appendChild(item);
    });
    meta.appendChild(facts);
    article.appendChild(meta);

    var body = el('div', 'event-feature-body');
    body.appendChild(el('p', 'event-status', statusFor(ev)));
    body.appendChild(el('h3', null, ev.title));
    body.appendChild(el('p', 'event-feature-copy', copyFor(ev)));
    if (ev.page) {
      var actions = el('div', 'programme-actions');
      actions.appendChild(textAction(ev.page, isPast(ev) ? 'See how it went' : 'View event details'));
      body.appendChild(actions);
    }
    article.appendChild(body);
    return article;
  }

  /* Teasers from window.AISOC_COMING_SOON: planned events with no date yet. */
  function comingUp(items) {
    var wrap = el('div', 'coming-up reveal');
    wrap.appendChild(el('p', 'coming-up-label', 'Coming up'));
    var list = el('ul', 'coming-up-list');
    list.setAttribute('role', 'list');
    items.forEach(function (item) {
      var li = el('li', 'coming-up-item');
      li.appendChild(showCategory(el('span', 'coming-up-category event-category'), item.category));
      li.appendChild(el('p', 'coming-up-title', item.title));
      if (item.note) li.appendChild(el('p', 'coming-up-note', item.note));
      list.appendChild(li);
    });
    wrap.appendChild(list);
    return wrap;
  }

  function emptyState(container, layout) {
    var box = el('div', 'events-empty' + (layout === 'card' ? ' events-empty--card' : ''));
    box.appendChild(el('p', 'events-empty-title', 'No upcoming events right now.'));
    var p = el('p', null, 'New dates are announced on ');
    p.appendChild(link('https://www.instagram.com/kclaisoc', null, 'Instagram', true));
    p.appendChild(document.createTextNode(' and to members first. '));
    p.appendChild(link('join.html', null, 'Join the society'));
    p.appendChild(document.createTextNode(' to hear about them.'));
    box.appendChild(p);
    container.appendChild(box);
  }

  /* ---- render every list on the page ---- */
  function renderLists() {
    document.querySelectorAll('[data-event-list]').forEach(function (container) {
      var which = container.getAttribute('data-event-list');
      var layout = container.getAttribute('data-event-layout') || 'card';
      var limit = parseInt(container.getAttribute('data-event-limit'), 10) || Infinity;
      var list = which === 'past' ? past : upcoming;

      var fellBack = false;
      if (!list.length && container.getAttribute('data-event-fallback') === 'past' && past.length) {
        list = past;
        fellBack = true;
        var section = container.closest('section');
        var heading = section && section.querySelector('[data-event-heading]');
        if (heading) heading.textContent = heading.getAttribute('data-event-heading');
      }

      list = list.slice(0, limit);
      if (!list.length && which === 'upcoming' && container.querySelector('.events-empty')) return;
      container.textContent = '';

      /* data-event-feature: when falling back to past events, show the
         latest as a fuller card plus the "Coming up" teasers instead of
         a list of rows. */
      if (fellBack && container.hasAttribute('data-event-feature')) {
        container.appendChild(featureCard(list[0]));
        if (comingSoon.length) container.appendChild(comingUp(comingSoon));
        return;
      }

      if (!list.length) {
        var wrapper = container.closest('[data-event-hide-empty]');
        if (wrapper) wrapper.hidden = true;
        else if (which === 'upcoming') emptyState(container, layout);
        return;
      }

      list.forEach(function (ev) {
        container.appendChild(layout === 'programme' ? programmeRow(ev) : card(ev, list.length === 1));
      });
    });

    document.querySelectorAll('[data-event-filter]').forEach(function (bar) { bar.hidden = !upcoming.length; });
  }

  /* ---- an event's own page ---- */
  function applyPageState() {
    var id = document.body.getAttribute('data-event-id');
    if (!id) return;
    var ev = events.filter(function (e) { return e.id === id; })[0];
    if (!ev) return;
    var state = isPast(ev) ? 'past' : 'upcoming';

    document.querySelectorAll('[data-event-status]').forEach(function (node) {
      node.textContent = state === 'past' ? 'Past Event' : 'Upcoming Event';
    });
    document.querySelectorAll('[data-event-category]').forEach(function (node) {
      showCategory(node, ev.category);
    });
    document.querySelectorAll('[data-event-when]').forEach(function (node) {
      node.hidden = node.getAttribute('data-event-when') !== state;
    });
  }

  function init() {
    renderLists();
    applyPageState();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
