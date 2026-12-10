(function (data) {
  'use strict';

  if (!data) return;

  const entries = [...data.articles].sort((a, b) => b.date.localeCompare(a.date));
  const featured = entries.filter(article => article.featured);
  const highlights = featured.concat(entries.filter(article => !article.featured)).slice(0, 3);
  const assetClasses = Object.entries(data.assetClasses);
  const dateFormat = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
  });
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => entities[character]);
  }

  function date(article) {
    return `<time datetime="${escapeHTML(article.date)}">${dateFormat.format(new Date(article.date))}</time>`;
  }

  function icon(name, size, className = '') {
    const classes = className ? ` class="${escapeHTML(className)}"` : '';
    return `<svg${classes} viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true" focusable="false"><use href="assets/icons/aisoc-icons.svg#icon-${escapeHTML(name)}"></use></svg>`;
  }

  function category(article) {
    return escapeHTML(article.topic || data.assetClasses[article.assetClass]);
  }

  function thumbnail(article) {
    let seed = 0;
    for (const character of article.url) seed = (Math.imul(seed, 31) + character.charCodeAt(0)) >>> 0;

    const radius = 48 + (seed % 26);
    const shift = (seed >>> 12) % 28;
    const reflected = seed % 2 === 1;
    const orientation = reflected ? ' transform="translate(384 0) scale(-1 1)"' : '';
    const iconX = reflected ? 68 + shift : 222 - shift;
    const variant = ((seed + (seed >>> 19)) >>> 0) % 3;
    const schemes = ['navy', 'gold', 'ink'];
    const drawings = [
      [
        `<circle class="insights-art-disc" cx="12" cy="154" r="${radius + 54}"/>`,
        `<circle class="insights-art-ring" cx="12" cy="154" r="${radius + 54}"/>`,
        `<circle class="insights-art-ring" cx="12" cy="154" r="${radius + 38}"/>`,
        '<path class="insights-art-ring" d="M384 0H321 A63 63 0 0 0 384 63Z"/>'
      ],
      [
        '<path class="insights-art-disc" d="M0 0H160 A160 160 0 0 1 0 160Z"/>',
        '<path class="insights-art-ring" d="M0 0H160 A160 160 0 0 1 0 160Z"/>',
        `<circle class="insights-art-ring" cx="${radius + 6}" cy="208" r="${radius}"/>`,
        '<path class="insights-art-ring" d="M348 208 A36 36 0 0 1 384 172V208Z"/>'
      ],
      [
        '<path class="insights-art-disc" d="M0 20A84 84 0 0 1 0 188Z"/>',
        '<path class="insights-art-ring" d="M0 20A84 84 0 0 1 0 188Z"/>',
        '<path class="insights-art-ring" d="M0 34A70 70 0 0 1 0 174"/>',
        `<circle class="insights-art-ring" cx="${radius + 53}" cy="166" r="${Math.round(radius * 0.65)}"/>`,
        '<circle class="insights-art-disc" cx="365" cy="19" r="37"/>'
      ]
    ];
    return `<svg class="insights-thumb insights-thumb--${schemes[variant]}" viewBox="0 0 384 208" width="384" height="208" aria-hidden="true" focusable="false">
  <g${orientation}>
    ${drawings[variant].join('\n    ')}
  </g>
  <use href="assets/icons/aisoc-icons.svg#icon-${escapeHTML(article.assetClass || 'research')}" x="${iconX}" y="34" width="140" height="140"></use>
</svg>`;
  }

  function renderCards(articles) {
    return articles.map(function (article) {
      const byline = article.author ? `<span>By ${escapeHTML(article.author)}</span>` : '';
      return `<article class="insights-story">
  ${thumbnail(article).replaceAll('\n', '\n  ')}
  <div class="insights-story-copy">
    <p class="insights-story-category">${icon(article.assetClass || 'research', 20)} ${category(article)}</p>
    <h3><a class="insights-story-link" href="${escapeHTML(article.url)}">${escapeHTML(article.title)}</a></h3>
    <div class="insights-story-meta">
      ${date(article)}
      <span class="insights-read-time">${icon('clock', 16)} <span class="visually-hidden">Reading time </span>${article.readingMinutes} min</span>
      ${byline}
    </div>
    <p class="insights-story-summary">${escapeHTML(article.summary)}</p>
  </div>
</article>`;
    }).join('\n');
  }

  function renderLatest() {
    return entries.slice(0, 3).map(article => `<li class="home-insight">
  <p class="insight-category">${category(article)}</p>
  <h3><a href="${escapeHTML(article.url)}">${escapeHTML(article.title)}</a></h3>
  <p class="insight-date">${date(article)}</p>
  <a href="${escapeHTML(article.url)}" class="text-action" tabindex="-1" aria-hidden="true">Read <span aria-hidden="true">${icon('arrow', 16, 'aisoc-arrow')}</span></a>
</li>`).join('\n');
  }

  function renderOptions() {
    const chips = assetClasses.map(([id, label]) => `<button class="insights-filter" type="button" data-insights-class="${escapeHTML(id)}" aria-pressed="false">
  ${icon(id, 22)} <span>${escapeHTML(label)}</span>
</button>`).join('\n');
    return `<fieldset class="insights-filters">
  <legend>Filter by asset class</legend>
  <div class="insights-filter-list">
    ${chips.replaceAll('\n', '\n    ')}
  </div>
</fieldset>
<div class="insights-sort">
  <label for="insights-sort">Sort by</label>
  <select id="insights-sort" data-insights-sort>
    <option value="newest">Newest first</option>
    <option value="oldest">Oldest first</option>
  </select>
</div>`;
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = { entries, highlights, renderCards, renderLatest, renderOptions };
    return;
  }

  const latestList = document.querySelector('[data-insights-latest]');
  if (latestList) latestList.innerHTML = renderLatest();

  const archive = document.querySelector('[data-insights-archive]');
  if (!archive) return;

  document.querySelector('[data-insights-highlights]').innerHTML = renderCards(highlights);
  const controls = document.querySelector('[data-insights-controls]');
  const options = controls.querySelector('[data-insights-options]');
  const status = controls.querySelector('[data-insights-status]');
  options.innerHTML = renderOptions();
  const chips = [...options.querySelectorAll('[data-insights-class]')];
  const sort = options.querySelector('[data-insights-sort]');
  let selected;

  function renderArchive() {
    chips.forEach(chip => chip.setAttribute('aria-pressed', selected.has(chip.dataset.insightsClass)));
    // With no filter, the Highlights above already show three pieces, so the
    // grid leaves them out. Any filter shows every match, highlights included.
    const filtered = selected.size
      ? entries.filter(article => selected.has(article.assetClass))
      : entries.filter(article => !highlights.includes(article));
    if (sort.value === 'oldest') filtered.reverse();
    archive.innerHTML = renderCards(filtered);
    const count = filtered.length;
    if (count) status.textContent = `Showing ${count} ${count === 1 ? 'insight' : 'insights'}`;
    else status.textContent = selected.size ? 'No insights match these filters.' : '';
  }

  function readLocation() {
    const params = new URLSearchParams(location.search);
    selected = new Set(params.getAll('class').filter(id => Object.hasOwn(data.assetClasses, id)));
    sort.value = params.get('sort') === 'oldest' ? 'oldest' : 'newest';
    renderArchive();
  }

  function updateLocation() {
    const url = new URL(location.href);
    url.searchParams.delete('class');
    assetClasses.forEach(([id]) => {
      if (selected.has(id)) url.searchParams.append('class', id);
    });
    if (sort.value === 'oldest') url.searchParams.set('sort', 'oldest');
    else url.searchParams.delete('sort');
    if (url.href !== location.href) history.pushState(null, '', url);
    renderArchive();
  }

  chips.forEach(chip => {
    chip.addEventListener('click', function () {
      const id = chip.dataset.insightsClass;
      if (selected.has(id)) selected.delete(id);
      else selected.add(id);
      updateLocation();
    });
  });
  sort.addEventListener('change', updateLocation);
  window.addEventListener('popstate', readLocation);

  controls.hidden = false;
  readLocation();
})(typeof module === 'object' && module.exports ? require('./insights-data.js') : window.AISOC_INSIGHTS);
