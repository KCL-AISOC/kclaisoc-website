#!/usr/bin/env node
/*
  Title band checks for KCL AISOC (see design-src/TITLE_BANDS.md).

  Setup, once, outside git (tmp/ is never committed):
    mkdir -p tmp/band-check && cd tmp/band-check
    npm init -y && npm i playwright && npx playwright install chromium
  Serve the site from the repo root in another terminal:
    python3 -m http.server 8765
  Then, from tmp/band-check:
    node ../../design-src/title-bands/check-bands.cjs --baseline   before any code change
    node ../../design-src/title-bands/check-bands.cjs              after the change

  Writes tmp/band-check/report.txt and screenshots in tmp/band-check/shots/.
  Exit code 0 means every check passed.
*/
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');

const req = createRequire(path.join(process.cwd(), 'noop.js'));
const { chromium } = req('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'tmp', 'band-check');
const SHOTS = path.join(OUT, 'shots');
const BASE = process.env.BASE_URL || 'http://localhost:8765';
const BASELINE = process.argv.includes('--baseline');

const PAGES = [
  ['about', 'about'], ['committee', 'committee'], ['events', 'events'], ['insights', 'insights'],
  ['resources', 'resources'], ['partners', 'partners'], ['join', 'join'], ['404', 'notfound']
];
const SIZES = [[2560, 1440], [1512, 860], [1190, 690], [1024, 768], [390, 844]];

fs.mkdirSync(SHOTS, { recursive: true });
const lines = [];
let failures = 0;
function log(s) { lines.push(s); console.log(s); }
function report(label, fails, info) {
  if (fails.length) {
    failures += fails.length;
    log('FAIL ' + label);
    fails.forEach(f => log('     ' + f));
  } else {
    log('ok   ' + label + (info ? '  ' + info : ''));
  }
}

async function launch() {
  if (process.env.CHROME_PATH) return chromium.launch({ executablePath: process.env.CHROME_PATH });
  try { return await chromium.launch(); } catch (e) { return chromium.launch({ channel: 'chrome' }); }
}

/* ---------- homepage hero must not change ---------- */
async function heroSignature(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1512, height: 860 } });
  const page = await ctx.newPage();
  await page.goto(BASE + '/index.html', { waitUntil: 'load' });
  await page.waitForSelector('.hero-field svg.shape-field', { timeout: 20000 });
  await page.waitForTimeout(800);
  const sig = await page.evaluate(() => {
    const svg = document.querySelector('.hero-field svg.shape-field');
    const round = s => (s || '').replace(/-?\d+\.\d+/g, n => (+n).toFixed(1));
    return [...svg.querySelectorAll('path, circle, line, rect, image, g')].map(n =>
      n.tagName + ':' + ['d', 'cx', 'cy', 'r', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'transform']
        .map(a => round(n.getAttribute(a))).join(',')).join('|');
  });
  await ctx.close();
  return crypto.createHash('sha1').update(sig).digest('hex');
}

/* ---------- runs inside the page ---------- */
function inspect(key) {
  const fails = [];
  const fail = m => fails.push(m);
  const tok = s => String(s).trim().split(/\s+/);
  const field = document.querySelector('.page-field');
  const svg = field && field.querySelector('svg.shape-field');
  if (!svg) return { fails: ['no svg.shape-field in .page-field'] };
  if (!svg.hasAttribute('data-grid')) return { fails: ['svg.shape-field has no data-grid attributes (see the test contract)'] };
  const spec = window.ShapeField && window.ShapeField.bands && window.ShapeField.bands[key];
  if (!spec) fail('window.ShapeField.bands.' + key + ' is missing');

  const fb = field.getBoundingClientRect();
  const W = fb.width, H = fb.height;
  const d = svg.dataset;
  const cell = +d.cell, ox = +d.ox, oy = +d.oy, cols = +d.cols, rows = +d.rows;
  let map = [];
  try { map = JSON.parse(d.map || '[]'); } catch (e) { fail('data-map is not JSON'); }
  const phone = innerWidth < 768;
  const info = { mode: d.mode, cell: Math.round(cell), cols, rows };

  if (phone && d.mode !== 'phone') fail('expected data-mode="phone" under 768px');
  if (!phone && d.mode !== 'desktop') fail('expected data-mode="desktop" at 768px and up');
  if (map.length !== rows || (map[0] && tok(map[0]).length !== cols)) fail('data-rows / data-cols do not match data-map');

  /* The map used must be the preset map (or the preset map minus left columns). */
  if (spec) {
    if (phone) {
      if (map.length !== 1 || tok(map[0]).join(' ') !== tok(spec.phone).join(' ')) fail('phone row differs from bands.' + key + '.phone');
    } else {
      const full = spec.map.map(tok), used = map.map(tok);
      const drop = full[0].length - (used[0] || []).length;
      if (used.length !== full.length) fail('row count differs from the preset map');
      if (drop < 0) fail('map is wider than the preset map');
      used.forEach((row, i) => {
        if (full[i] && row.join(' ') !== full[i].slice(drop).join(' ')) fail('row ' + i + ' is not the preset row minus ' + drop + ' left columns');
      });
      if (drop > 0) info.dropped = drop;
    }
  }

  /* Cell size */
  const minCell = phone ? 36 : 40;
  if (!(cell >= minCell - 0.5)) fail('cell ' + cell.toFixed(1) + 'px is below ' + minCell + 'px');
  if (!phone && cell > Math.min(96, innerWidth * 0.048) + 0.5) fail('cell ' + cell.toFixed(1) + 'px is above the cap');

  /* Block inside the band and on the content edge */
  if (ox < -0.5 || oy < -0.5 || ox + cols * cell > W + 0.5 || oy + rows * cell > H + 0.5) fail('grid block runs outside the band');
  const inner = document.querySelector('.page-header-inner').getBoundingClientRect();
  const blockRight = fb.left + ox + cols * cell;
  if (Math.abs(blockRight - inner.right) > 1.5) fail('grid right edge ' + blockRight.toFixed(1) + ' is not on the content edge ' + inner.right.toFixed(1));

  /* Text, measured as line boxes, plus 24px */
  const text = [];
  document.querySelectorAll('.page-header [data-shape-avoid]').forEach(n => {
    const rg = document.createRange();
    rg.selectNodeContents(n);
    [...rg.getClientRects()].forEach(r => {
      if (r.width && r.height) text.push({ l: r.left - fb.left - 24, t: r.top - fb.top - 24, r: r.right - fb.left + 24, b: r.bottom - fb.top + 24 });
    });
  });
  const hit = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
  const rel = n => { const r = n.getBoundingClientRect(); return { l: r.left - fb.left, t: r.top - fb.top, r: r.right - fb.left, b: r.bottom - fb.top }; };

  /* Tiles */
  const tiles = [...svg.querySelectorAll('g.sf-shape[data-token]')];
  const expected = [];
  map.forEach((row, r) => tok(row).forEach((t, c) => {
    const base = t.replace('*', '');
    if (base !== '.' && base !== 'L') expected.push({ r, c, t: base, auto: t.endsWith('*') });
  }));
  if (tiles.length !== expected.length) fail(tiles.length + ' tiles drawn, the map has ' + expected.length);
  const tol = 0.75;
  expected.forEach(e => {
    const g = tiles.find(n => +n.dataset.row === e.r && +n.dataset.col === e.c);
    const at = 'tile ' + e.r + ',' + e.c;
    if (!g) return fail('no ' + at);
    if (g.dataset.token !== e.t) fail(at + ' is ' + g.dataset.token + ', the map says ' + e.t);
    if ((g.dataset.auto === '1') !== e.auto) fail(at + ' data-auto is wrong');
    const b = rel(g);
    const x0 = ox + e.c * cell, y0 = oy + e.r * cell;
    if (b.l < x0 + 3 - tol || b.t < y0 + 3 - tol || b.r > x0 + cell - 3 + tol || b.b > y0 + cell + tol) fail(at + ' pokes out of its cell');
    if (text.some(t => hit({ l: x0, t: y0, r: x0 + cell, b: y0 + cell }, t))) fail(at + ' is within 24px of text');
  });

  /* Lion */
  const Ls = [];
  map.forEach((row, r) => tok(row).forEach((t, c) => { if (t === 'L') Ls.push([r, c]); }));
  const lion = svg.querySelector('g.sf-lion');
  if (Ls.length) {
    if (!lion) fail('lion is missing');
    else {
      const r0 = Math.min(...Ls.map(x => x[0])), r1 = Math.max(...Ls.map(x => x[0]));
      const c0 = Math.min(...Ls.map(x => x[1])), c1 = Math.max(...Ls.map(x => x[1]));
      if (Ls.length !== (r1 - r0 + 1) * (c1 - c0 + 1)) fail('L cells do not form a rectangle');
      const L = rel(lion);
      const blk = { l: ox + c0 * cell, t: oy + r0 * cell, r: ox + (c1 + 1) * cell, b: oy + (r1 + 1) * cell };
      if (L.l < blk.l - 1 || L.t < blk.t - 1 || L.r > blk.r + 1 || L.b > blk.b + 1) fail('lion pokes out of its block');
      if (L.b - L.t < (blk.b - blk.t) * 0.8) fail('lion is under 80% of its block height');
      if (text.some(t => hit(blk, t))) fail('lion block is within 24px of text');
    }
  } else if (lion) fail('a lion is drawn but the map has no L');

  /* Extras */
  if (spec && !phone && spec.grid && !svg.querySelector('.sf-grid line, .sf-grid path, .sf-grid rect')) fail('grid lines missing');
  if (spec && spec.baseline && !svg.querySelector('.sf-baseline')) fail('baseline missing');
  if (spec && !phone && spec.path && !svg.querySelector('.sf-path')) fail('ladder path missing');

  /* Fill state with no cursor: exactly the starred tiles */
  tiles.forEach(g => {
    const on = g.classList.contains('is-shown');
    const at = 'tile ' + g.dataset.row + ',' + g.dataset.col;
    if (g.dataset.token === 'M') { if (on) fail('the missing tile filled'); return; }
    if (g.dataset.auto === '1' && !on) fail('starred ' + at + ' did not fill by itself');
    if (g.dataset.auto !== '1' && on) fail(at + ' filled with no cursor');
  });

  if (document.documentElement.scrollWidth > innerWidth + 1) fail('page scrolls sideways (' + document.documentElement.scrollWidth + 'px)');
  return { fails, info };
}

function pickHoverTarget() {
  const svg = document.querySelector('.page-field svg.shape-field');
  if (!svg) return null;
  const tiles = [...svg.querySelectorAll('g.sf-shape[data-token]')];
  const pick = tiles.find(g => g.dataset.token === 'Y') || tiles.find(g => g.dataset.auto !== '1' && g.dataset.token !== 'M');
  const miss = tiles.find(g => g.dataset.token === 'M');
  const centre = g => { if (!g) return null; const r = g.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, row: g.dataset.row, col: g.dataset.col }; };
  return { pick: centre(pick), miss: centre(miss) };
}

function isShown([row, col]) {
  const g = document.querySelector('.page-field g.sf-shape[data-row="' + row + '"][data-col="' + col + '"]');
  return !!g && g.classList.contains('is-shown');
}

async function settle(page) {
  await page.waitForSelector('.page-field svg.shape-field.is-drawn', { timeout: 12000 }).catch(() => {});
  await page.waitForTimeout(4200);   /* draw, lion, fillDelay and the auto fills */
}

async function checkPage(browser, file, key, size) {
  const [w, h] = size;
  const label = file + ' @ ' + w + 'x' + h;
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('page error: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console error: ' + m.text()); });
  page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('/' + file + '.html')) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  await page.goto(BASE + '/' + file + '.html', { waitUntil: 'load' });
  await settle(page);
  const res = await page.evaluate(inspect, key);
  const fails = res.fails.concat(errors);
  const header = page.locator('.page-header');
  await header.screenshot({ path: path.join(SHOTS, file + '-' + w + '.png') }).catch(e => fails.push('screenshot failed: ' + e.message));

  /* Cursor: a plain tile (or the Join seat) fills; the 404 missing tile never does */
  if (w >= 768) {
    const t = await page.evaluate(pickHoverTarget);
    if (t && t.pick) {
      await page.mouse.move(t.pick.x - 120, t.pick.y, { steps: 4 });
      await page.mouse.move(t.pick.x, t.pick.y, { steps: 12 });
      await page.waitForTimeout(900);
      const ok = await page.evaluate(isShown, [t.pick.row, t.pick.col]);
      if (!ok) fails.push('cursor over tile ' + t.pick.row + ',' + t.pick.col + ' did not fill it');
    }
    if (t && t.miss) {
      await page.mouse.move(t.miss.x, t.miss.y, { steps: 10 });
      await page.waitForTimeout(900);
      if (await page.evaluate(isShown, [t.miss.row, t.miss.col])) fails.push('the missing tile filled under the cursor');
    }
  }

  /* Resize: 1512 -> 1024 -> 1512 must rebuild cleanly */
  if (w === 1512) {
    for (const [rw, rh] of [[1024, 768], [1512, 860]]) {
      await page.setViewportSize({ width: rw, height: rh });
      await page.waitForTimeout(1200);
      const again = await page.evaluate(inspect, key);
      again.fails
        .filter(f => !/filled with no cursor|did not fill by itself/.test(f))   /* fill state carries over a resize */
        .forEach(f => fails.push('after resize to ' + rw + ': ' + f));
    }
  }
  await ctx.close();
  report(label, fails, res.info ? JSON.stringify(res.info) : '');
}

async function checkReducedMotion(browser, file) {
  const ctx = await browser.newContext({ viewport: { width: 1512, height: 860 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(BASE + '/' + file + '.html', { waitUntil: 'load' });
  await page.waitForTimeout(3500);
  const fails = await page.evaluate(() => {
    const out = [];
    const svg = document.querySelector('.page-field svg.shape-field');
    if (!svg) return ['no field with reduced motion'];
    const lines = [...svg.querySelectorAll('.sf-base, .sf-line')];
    if (!lines.length) out.push('no outlines found');
    if (lines.some(n => parseFloat(getComputedStyle(n).strokeDashoffset) > 0.5)) out.push('outlines not fully drawn with reduced motion');
    return out;
  });
  await ctx.close();
  report(file + ' reduced motion', fails);
}

async function checkTouch(browser, file) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(BASE + '/' + file + '.html', { waitUntil: 'load' });
  await page.waitForSelector('.page-field svg.shape-field.is-drawn', { timeout: 12000 }).catch(() => {});
  await page.waitForTimeout(6000);
  const fails = await page.evaluate(() => {
    const tiles = [...document.querySelectorAll('.page-field g.sf-shape[data-token]')].filter(g => g.dataset.token !== 'M');
    if (!tiles.length) return ['no tiles on touch'];
    const off = tiles.filter(g => !g.classList.contains('is-shown')).length;
    return off ? [off + ' of ' + tiles.length + ' tiles never revealed on touch'] : [];
  });
  await ctx.close();
  report(file + ' touch 390', fails);
}

(async () => {
  const browser = await launch();
  const sigFile = path.join(OUT, 'hero-baseline.txt');
  if (BASELINE) {
    const sig = await heroSignature(browser);
    fs.writeFileSync(sigFile, sig + '\n');
    log('Saved the homepage hero baseline: ' + sig);
    await browser.close();
    return;
  }
  log('Title band checks, ' + new Date().toISOString());
  for (const size of SIZES) for (const [file, key] of PAGES) await checkPage(browser, file, key, size);
  for (const [file] of PAGES) await checkReducedMotion(browser, file);
  for (const [file] of PAGES) await checkTouch(browser, file);
  if (fs.existsSync(sigFile)) {
    const before = fs.readFileSync(sigFile, 'utf8').trim();
    const now = await heroSignature(browser);
    report('homepage hero unchanged', before === now ? [] : ['hero shapes differ from the baseline']);
  } else {
    failures++;
    log('FAIL homepage hero: no baseline. Run with --baseline on the untouched code first.');
  }
  await browser.close();
  log(failures ? '\n' + failures + ' problem(s).' : '\nAll checks passed.');
  fs.writeFileSync(path.join(OUT, 'report.txt'), lines.join('\n') + '\n');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
