(function () {
  'use strict';

  const MINIMUM_FIRMS = 6;
  const FIRMS_HEADING = 'Firms strip title (TODO)';
  const entries = window.AISOC_FIRMS;
  if (!Array.isArray(entries) || entries.length < MINIMUM_FIRMS) return;

  const logoDirectory = new URL('../assets/logos/', document.currentScript.src);
  const firms = entries.map(readFirm).filter(Boolean);
  if (firms.length < MINIMUM_FIRMS) return;

  const events = document.getElementById('programme-heading')?.closest('section');
  if (!events) return;

  const section = document.createElement('section');
  section.id = 'firms';
  section.className = 'firms-strip';
  section.setAttribute('aria-labelledby', 'firms-heading');
  section.setAttribute('data-cursor-theme', 'dark');
  section.style.setProperty('--firm-count', firms.length);
  section.innerHTML = `
    <div class="container">
      <div class="firms-header">
        <h2 id="firms-heading"></h2>
        <button class="btn firms-toggle" type="button" aria-controls="firms-list">Pause logos</button>
      </div>
      <div class="firms-window">
        <ul class="firms-list" id="firms-list" role="list"></ul>
      </div>
    </div>
  `;
  section.querySelector('h2').textContent = FIRMS_HEADING;

  const list = section.querySelector('ul');
  firms.forEach((firm, index) => list.appendChild(makeItem(firm, index)));

  const toggle = section.querySelector('button');
  toggle.addEventListener('click', function () {
    const paused = section.toggleAttribute('data-firms-paused');
    toggle.textContent = paused ? 'Resume logos' : 'Pause logos';
  });

  events.after(section);

  function readFirm(entry) {
    if (!entry || typeof entry.name !== 'string' || !entry.name.trim() ||
        typeof entry.logo !== 'string' || !entry.logo.trim() ||
        !['speaker', 'partner'].includes(entry.relationship)) return null;

    try {
      const logo = new URL(entry.logo, logoDirectory);
      const website = new URL(entry.website);
      if (!logo.pathname.startsWith(logoDirectory.pathname) || logo.origin !== logoDirectory.origin ||
          logo.pathname === logoDirectory.pathname || !['http:', 'https:'].includes(website.protocol)) return null;
      return { name: entry.name.trim(), logo: logo.href, website: website.href };
    } catch (_) {
      return null;
    }
  }

  function makeItem(firm, index) {
    const item = document.createElement('li');
    item.className = 'firms-item';
    item.style.setProperty('--firm-index', index);

    const link = document.createElement('a');
    link.className = 'firms-link';
    link.href = firm.website;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', firm.name + ' (opens in a new tab)');

    const mark = document.createElement('span');
    mark.className = 'firms-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.hidden = true;
    const fallback = document.createElement('span');
    fallback.textContent = firm.name;
    link.append(mark, fallback);

    const image = new Image();
    image.addEventListener('load', function () {
      mark.style.setProperty('--firm-logo', 'url(' + JSON.stringify(firm.logo) + ')');
      fallback.hidden = true;
      mark.hidden = false;
    }, { once: true });
    image.src = firm.logo;

    item.appendChild(link);
    return item;
  }
})();
