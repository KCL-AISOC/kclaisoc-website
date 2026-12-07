(function () {
  'use strict';

  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const threshold = 0.25;
  const observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.intersectionRatio < threshold) return;
      entry.target.classList.add('is-drawn');
      observer.unobserve(entry.target);
    });
  }, { threshold, rootMargin: '-64px 0px -12px 0px' });

  document.querySelectorAll('.about-pillar-icon').forEach(function (icon) {
    icon.setAttribute('data-icon-draw', '');
    observer.observe(icon);
  });
})();
