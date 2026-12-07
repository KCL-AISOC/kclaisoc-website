/* ==========================================================================
   KCL AISOC, events.js
   Event filtering logic (vanilla JS, no dependencies)
   ========================================================================== */

/* Events themselves live in js/event-data.js and are rendered by
   js/event-listings.js, which loads before this file. Only upcoming cards
   carry data-category, so this filter never touches past events. */

(function () {
  'use strict';

  function initEventFilter() {
    var filterBtns = document.querySelectorAll('.filter-btn');
    var eventCards = document.querySelectorAll('.event-card[data-category]');

    if (!filterBtns.length || !eventCards.length) return;

    // Set all cards visible on load
    eventCards.forEach(function (card) {
      card.classList.add('visible');
      card.classList.remove('hidden');
    });

    var visibleCards = [];
    function showCards() {
      visibleCards.forEach(function (card) { card.classList.add('visible'); });
    }

    filterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var filter = btn.getAttribute('data-filter');

        // Update active state
        filterBtns.forEach(function (b) {
          b.classList.remove('active');
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-pressed', 'true');

        // Filter cards
        visibleCards = [];
        eventCards.forEach(function (card) {
          var category = card.getAttribute('data-category');
          var show = filter === 'all' || category === filter;

          if (show) {
            // Unhide: first remove hidden, then trigger reflow, then add visible
            card.classList.remove('hidden');
            visibleCards.push(card);
          } else {
            card.classList.remove('visible');
            card.classList.add('hidden');
          }
        });
        if (window.aisocFrame) window.aisocFrame.request(showCards);
        else showCards();
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEventFilter);
  } else {
    initEventFilter();
  }
})();
