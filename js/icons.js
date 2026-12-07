(function () {
  'use strict';

  const selector = '.aisoc-icon[data-icon]';
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const spriteUrl = new URL('../assets/icons/aisoc-icons.svg', document.currentScript.src);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const mouseHover = matchMedia('(hover: hover) and (pointer: fine)');
  let spriteRequest;

  function loadSprite() {
    if (!spriteRequest) {
      spriteRequest = fetch(spriteUrl)
        .then(function (response) {
          if (!response.ok) throw new Error('Icon sprite unavailable');
          return response.text();
        })
        .then(function (source) {
          const sprite = new DOMParser().parseFromString(source, 'image/svg+xml');
          return new Map(Array.from(sprite.querySelectorAll('symbol[id]'), function (symbol) {
            return [symbol.id, symbol];
          }));
        })
        .catch(function () {
          // Preserve the caller's fallback when the sprite cannot be loaded.
          return new Map();
        });
    }
    return spriteRequest;
  }

  function findIcons(root) {
    if (root.matches?.(selector)) return [root];
    return Array.from(root.querySelectorAll(selector));
  }

  async function hydrate(root = document) {
    const icons = findIcons(root);
    if (!icons.length) return;
    const symbols = await loadSprite();

    icons.forEach(function (icon) {
      const name = icon.dataset.icon;
      if (icon.dataset.iconReady === name) return;
      const symbol = symbols.get('icon-' + name);
      if (!symbol) return;

      const svg = document.createElementNS(svgNamespace, 'svg');
      svg.setAttribute('viewBox', symbol.getAttribute('viewBox'));
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      const artwork = document.importNode(symbol.querySelector('g'), true);
      artwork.querySelectorAll('.icon-line, .icon-accent').forEach(function (piece, index) {
        piece.style.setProperty('--icon-order', index);
      });
      svg.append(artwork);
      icon.replaceChildren(svg);
      icon.dataset.iconReady = name;
    });
  }

  function redraw(root = document) {
    if (reducedMotion.matches) return;

    findIcons(root).forEach(function (icon) {
      if (!icon.hasAttribute('data-icon-ready')) return;
      if (!icon.classList.contains('is-drawn')) {
        icon.classList.add('is-drawn');
        return;
      }

      icon.getAnimations({ subtree: true }).forEach(function (animation) {
        if (animation.animationName !== 'aisoc-icon-draw' && animation.animationName !== 'aisoc-icon-fill') return;
        animation.currentTime = 0;
        animation.play();
      });
    });
  }

  document.addEventListener('pointerover', function (event) {
    if (event.pointerType !== 'mouse' || !mouseHover.matches || reducedMotion.matches) return;
    const target = event.target.closest('[data-icon-hover]') || event.target.closest(selector);
    if (target && !target.contains(event.relatedTarget)) redraw(target);
  });

  // Add is-drawn when a data-icon-draw placeholder should appear.
  window.AISOCIcons = { hydrate, redraw };
  hydrate();
})();
