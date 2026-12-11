# Title bands: one composed grid design per page

For Claude Code. Do the whole file in one go, from Step 0 to Step 8, without stopping to ask. If something is truly blocked, do everything else, then explain the block in your final report.

Reference picture: design-src/title-bands/concepts.png. It shows the layout of each page. The colours in it are only for the sketch: keep the site's current colours (navy outlines at rest, gold fill, navy lion that glows gold).

## Why

The shapes in each inner page's title band come from the random auto layout in js/shape-field.js (titleBand() plus a seed, count and cell per preset in PRESETS). They look scattered: sizes vary, gaps are uneven, shapes get clipped by the band edges, and the lion floats. We replace the random placement with a hand composed grid for each page. Every shape sits in its own equal square cell, and each page gets an arrangement that means something.

## Ground rules

1. Start from the audit-fixes branch. Create a branch called title-bands. Don't push, merge or deploy.
2. Only change: js/shape-field.js (the title band presets and a new grid mode), the shape field CSS in css/styles.css, one phone padding rule (Step 4), and 404.html (its preset name). Also commit design-src/TITLE_BANDS.md and design-src/title-bands/.
3. The homepage hero field (js/home.js and its options) must not change at all. The test checks this.
4. Keep every existing behaviour: outlines draw in after aisoc:page-header-in, shapes fill when the cursor comes near and stay filled, the lion draws in and glows near the cursor, reduced motion shows the finished state, and touch reveals shapes one after another.
5. No new libraries on the site. No em dashes in any visible text.
6. Never stage or commit anything in tmp/. Stage files by name, never with git add . or git add -A.

## Step 0: set up the checks before touching any code

1. `git checkout audit-fixes && git checkout -b title-bands`
2. Start a static server from the repo root in the background: `python3 -m http.server 8765`
3. Install the test browser outside git:
   ```
   mkdir -p tmp/band-check && cd tmp/band-check
   npm init -y && npm i playwright && npx playwright install chromium
   ```
4. Still in tmp/band-check, save the homepage baseline on the untouched code:
   `node ../../design-src/title-bands/check-bands.cjs --baseline`
   This records the homepage hero shapes so the final run can prove they didn't change.
5. Read design-src/title-bands/check-bands.cjs once so you know exactly what it checks. Don't weaken the checks to make them pass. If one is genuinely wrong, fix the check, and explain why in your report.

## Step 1: put the page designs in one place

In js/shape-field.js add a BANDS object holding every design in "The designs" below, and expose it as `window.ShapeField.bands` (next to init and presets). Each entry:

```js
about: {
  map: ['. . . . . . . L L', 'F F F F F* F F L L'],  // desktop rows, top to bottom
  phone: 'F F F F* F F L',                            // one row under 768px
  anchor: 'bottom',                                   // 'bottom' or 'centre'
  grid: false,         // or [firstCol, lastCol]: columns of the full map that get cell lines
  baseline: [0, 6],    // or false: columns of the full map that get a baseline under them
  path: false          // true only for resources
}
```

Keys: about, committee, events, insights, resources, partners, join, notfound.

## Step 2: build the grid mode

Map tokens, one per cell, separated by spaces:

| Token | Draws | Uses the existing |
|---|---|---|
| F | fanlight, a half shape with its flat edge on the cell bottom | fanlights style, type half |
| C | crown, flat base on the cell bottom | crowns style |
| O | coin, full circle | coins style, type full |
| K | market chart shape, a half shape with its flat edge on the cell bottom | markets style, type half |
| Y | empty seat: dashed rounded square in the rest colour that fills gold when revealed (Join only) | new |
| M | missing tile: dashed rounded square in the rest colour that never fills (404 only) | new |
| L | part of the lion block | lion |
| . | empty cell | |

A `*` after a token (for example `O*`) marks a tile that fills by itself.

### Sizing and position (768px wide and up)

1. Measure the text as line boxes with the existing lineRects() (a Range over each [data-shape-avoid] node, so a block element only counts where its text actually is). textRight is the furthest right edge of any line.
2. In field pixels: right edge R = the right edge of .page-header-inner. Free width = R minus (textRight + 24). Free height = field height minus 32.
3. cell = floor(min(96, 4.8% of the viewport width, free height / rows, free width / cols)).
4. If cell is under 40, remove the leftmost column of the map and work it out again. Stop removing if the next column holds L, Y or M. If the map still doesn't fit, or fewer than 3 shape columns are left, use the phone row instead.
5. The block's right edge sits exactly on R. For anchor bottom, the block's bottom edge is 16px above the bottom of the band. For anchor centre, the block is centred vertically in the band.
6. The whole block (every cell, including empty ones) must stay at least 24px clear of every text line box.
7. Work all of this out again on resize (debounced), and when measureOnDraw rebuilds. Nothing should visibly jump after the page settles.

### Drawing

1. Full shapes (O, Y, M) sit inside their cell with a 4px inset on every side. Half shapes and crowns (F, K, C) have a 4px inset on the left, right and top, and their flat base sits on the cell's bottom edge, so a row of them stands on one line.
2. Lion: it fills the rectangle made by the L cells. Its height is 90% of the block height, centred in the block. The width comes from the drawing's ratio (421 by 625), so it never runs past the block. All the L cells together must form a rectangle.
3. Cell lines (grid): 1px lines in the navy at 8% opacity, around every cell in the listed columns across all rows, in a `g.sf-grid` behind the tiles. On phones, draw them around the phone row's shape cells for the pages that have them.
4. Baseline: a 1px line in the rest outline colour along the bottom of the block, under the listed columns, extending 8px past each end, as `line.sf-baseline`. On phones it runs under the whole phone row.
5. Ladder path (resources): a 2px line in the navy at 9% opacity joining the centres of the ladder tiles from left to right, behind them, as `path.sf-path`. Desktop only.
6. Keep the existing rest colour, rest opacity, gold fill, draw timing and stagger for the title bands. Keep the coin mini lion stamp only if it still looks clean at the new sizes. If it doesn't, drop it and say so in your report.

### Filling

1. Starred tiles fill by themselves after fillDelay, left to right, 300ms apart, on devices with a fine pointer. No other tile fills by itself. This replaces the random autoFill for title bands.
2. The cursor fills tiles the same way it does now. Y fills gold like any tile. M never fills: leave it out of the reveal list.
3. Touch (no fine pointer): reveal every tile one after another as now, except M. On Join, reveal the Y seat last.
4. Reduced motion: the finished state as now.
5. Keep the record of which tiles are filled by their row and column in the full preset map (not by array index), so a resize that removes columns doesn't move gold onto the wrong tile.

### Test contract (the check script reads these, so add them exactly)

1. On the band's `svg.shape-field`: `data-grid="1"`, `data-mode` ("desktop" or "phone"), `data-cell`, `data-ox`, `data-oy` (top left of the block in field pixels), `data-cols`, `data-rows`, `data-map` (JSON array of the rows actually used, tokens and stars as written), and `data-dropped` (how many left columns were removed).
2. Every tile, including Y and M, is a `g.sf-shape` with `data-token` (F, C, O, K, Y or M, without the star), `data-row` and `data-col` (in the map actually used), and `data-auto="1"` if starred.
3. The lion stays `g.sf-lion`. Filled tiles keep the `is-shown` class, and the drawn svg keeps `is-drawn`.

## Step 3: wire up the pages

1. Replace the about, committee, events, insights, resources, partners and join presets with grid presets that read from BANDS. Keep the titleBand() settings that still apply (rest colour, draw timing, drawOn, startedIf, failsafe, measureOnDraw, the lion's src, colours and glow).
2. Add a notfound preset. In 404.html change `data-shape-field="about"` to `data-shape-field="notfound"`.
3. Delete code that nothing uses any more (the old random title band placement and the per-page lion functions). Leave everything the homepage hero uses alone.

## Step 4: phones (under 768px)

1. Each page shows its phone row: 7 cells of 36px, right edge on R, bottom edge 8px above the bottom of the band. The last cell is the lion (one cell).
2. To give the row its own space, under 768px the band's bottom padding grows by 44px. It is 34px now (css/editorial.css, in the phone media block), so make it 78px, only for bands that have a shape field: `.page-header:has(> .page-field) { padding-bottom: 78px; }` inside that same media block.

## Step 5: run the checks and fix until they pass

From tmp/band-check: `node ../../design-src/title-bands/check-bands.cjs`

It takes about 6 minutes. It loads all 8 pages at 2560×1440, 1512×860, 1190×690, 1024×768 and 390×844 and checks:

1. The map drawn matches the design (or the design minus left columns), and the phone row matches on phones.
2. Cells are within size limits. The block stays inside the band, and its right edge sits on the content edge.
3. Every tile sits inside its own cell, and no cell is within 24px of text.
4. The lion fills its block and stays inside it.
5. Cell lines, baselines and the ladder path exist where the design says.
6. Only the starred tiles fill by themselves. The cursor fills a tile (the seat on Join). The cursor never fills the 404 missing tile.
7. A resize from 1512 to 1024 and back rebuilds cleanly.
8. Reduced motion and touch work, and the homepage hero is unchanged.
9. There are no console errors, no failed requests and no sideways scroll.

It writes tmp/band-check/report.txt and screenshots to tmp/band-check/shots/. Fix the code and run it again until it says "All checks passed."

## Step 6: look at it yourself

Open every screenshot in tmp/band-check/shots/ and compare it with design-src/title-bands/concepts.png. Check these by eye:

1. The arrangement matches the concept, and spacing looks even.
2. The lion reads clearly.
3. Nothing feels cramped next to the heading.
4. The phone rows look tidy.

Fix anything that looks off, then run Step 5 again.

## Step 7: commit

Stage by name only: js/shape-field.js, css/styles.css, css/editorial.css, 404.html, design-src/TITLE_BANDS.md, design-src/title-bands/check-bands.cjs, design-src/title-bands/concepts.png. Run `git status` and make sure nothing from tmp/ is staged. Commit with "Title bands: composed grid layouts". Stop the server you started. Don't push.

## Step 8: report back (short)

1. The commit hash.
2. The last line of report.txt, plus any check you changed and why.
3. Anything that looked off in Step 6 and what you did about it.
4. The paths of four screenshots worth looking at first: about at 1512, committee at 1512, join at 390 and events at 1024.

## The designs

Columns are numbered from 0 on the left of the full map.

### about: "Strand street"
A row of Georgian door fanlights along the bottom line, like the street front of the Strand.
Anchor bottom. Baseline under columns 0 to 6. No cell lines.
```
. . . . . . . L L
F F F F F* F F L L
```
Phone: `F F F F* F F L`

### committee: "The table"
Exactly 12 crowns, one for each committee member, with the lion at the head of the table.
Anchor centre. Cell lines on columns 0 to 5.
```
C C C* C C C L L
C C C C* C C L L
```
Phone: `C C C* C C C L` with cell lines.

### events: "The calendar"
A 7 day calendar. Gold tiles mark event days.
Anchor centre. Cell lines on columns 0 to 6 (column 7 is a gap before the lion).
```
F . F* F . C F . L L
. . F . . F* . . L L
. F* . . F . . . . .
```
Phone: `F C F* F C F L` with cell lines.

### insights: "The chart"
Market shapes stacked into an uneven, rising bar chart (column heights 1, 2, 2, 3, 2, 4) with the lion above the end.
Anchor bottom. Baseline under columns 0 to 5.
```
. . . . . K* . L L
. . . K . K . L L
. K K K K K . . .
K K K K K K . . .
```
Phone: `K K K K K* K L`

### resources: "The ladder"
Four steps rising to the top right, like a career path, with the lion at the top.
Anchor bottom. Ladder path on. No cell lines.
```
. . . K* . L L
. . O . . L L
. K . . . . .
O . . . . . .
```
Phone: `O K O K O K* L`

### partners: "The vault"
A grid of coins with the lion guarding the middle.
Anchor centre. No cell lines.
```
O O L L O O*
O O L L O O
O O* O O O O
```
Phone: `O O O* O O O L`

### join: "Your seat"
A row of crowns and coins with one empty seat. The seat fills gold when the cursor reaches it.
Anchor bottom. Baseline under columns 0 to 6.
```
. . . . . . . L L
C O C O C Y C L L
```
Phone: `C O C Y C O L`

### notfound (404.html): "The missing tile"
A neat tile wall with one tile missing. The gap never fills.
Anchor centre. Cell lines on columns 0 to 5.
```
O C O C O C L L
C O C M O C L L
```
Phone: `O C O M O C L` with cell lines.
