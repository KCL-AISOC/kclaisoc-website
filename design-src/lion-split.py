"""Turn the filled lion mark (design-src/lion-source.svg) into a line drawing.

Dev tool only, never deployed (design-src/ is in .vercelignore).
Usage: python3 design-src/lion-split.py [corner_degrees]

Each filled shape's outline is split at its sharp corners (the tips of the
mane strands, the brow, the jaw) into separate open strokes, tiny fragments
are merged into a neighbour, and every piece is written as a stroke-only
path with pathLength="1" so it can draw itself in. Output:
assets/images/lion-line.svg
"""
import math, re, sys

SRC = 'design-src/lion-source.svg'
OUT = 'assets/images/lion-line.svg'
CORNER = float(sys.argv[1]) if len(sys.argv) > 1 else 50.0   # degrees
MIN_LEN = 22.0                                                 # merge pieces shorter than this
PAD = 6

# Names for the source shapes, in their order in the source path.
NAMES = ['mane-lower', 'face', 'beard', 'mane-middle', 'jaw', 'mane-upper',
         'nose', 'brow', 'mane-crown', 'tuft', 'mane-top']

def parse(d):
    """Return a list of closed loops, each a list of cubic segments."""
    loops = []
    for sub in [s for s in re.split(r'(?=M)', d.strip()) if s.strip()]:
        tokens = re.findall(r'[MCZ]|-?\d*\.?\d+(?:e-?\d+)?', sub)
        i, segs, cur, start = 0, [], None, None
        while i < len(tokens):
            t = tokens[i]
            if t == 'M':
                cur = start = (float(tokens[i + 1]), float(tokens[i + 2])); i += 3
            elif t == 'C':
                i += 1
                while i < len(tokens) and tokens[i] not in 'MCZ':
                    p1 = (float(tokens[i]), float(tokens[i + 1]))
                    p2 = (float(tokens[i + 2]), float(tokens[i + 3]))
                    p3 = (float(tokens[i + 4]), float(tokens[i + 5]))
                    segs.append((cur, p1, p2, p3)); cur = p3; i += 6
            elif t == 'Z':
                if math.dist(cur, start) > 0.01:
                    segs.append((cur, cur, start, start))   # closing straight line
                cur = start; i += 1
            else:
                i += 1
        loops.append(segs)
    return loops

def direction(a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = math.hypot(dx, dy)
    return (dx / n, dy / n) if n > 1e-9 else None

def tangent_out(seg):
    p0, p1, p2, p3 = seg
    return direction(p0, p1) or direction(p0, p2) or direction(p0, p3)

def tangent_in(seg):
    p0, p1, p2, p3 = seg
    return direction(p2, p3) or direction(p1, p3) or direction(p0, p3)

def seg_len(seg):
    pts = [bez(seg, k / 12) for k in range(13)]
    return sum(math.dist(pts[k], pts[k + 1]) for k in range(12))

def bez(seg, t):
    p0, p1, p2, p3 = seg
    u = 1 - t
    return tuple(u**3 * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t**3 * p3[k] for k in range(2))

SPAN = 6.0   # how far along the outline to look each side of a point

def turn_angles(loop):
    """Turning angle at each segment start, measured over SPAN units of
    outline either side, so a tip built from several short curves still
    reads as one sharp corner."""
    pts, at = [], []          # dense samples, and where each segment starts
    for seg in loop:
        at.append(len(pts))
        pts.extend(bez(seg, k / 10) for k in range(10))
    cum = [0.0]
    for k in range(1, len(pts)):
        cum.append(cum[-1] + math.dist(pts[k - 1], pts[k]))
    total = cum[-1] + math.dist(pts[-1], pts[0])
    def point_at(s):
        s %= total
        lo, hi = 0, len(cum) - 1
        while lo < hi:
            mid = (lo + hi + 1) // 2
            if cum[mid] <= s: lo = mid
            else: hi = mid - 1
        return pts[lo]
    out = []
    for k, i in enumerate(at):
        s = cum[i]
        a = direction(point_at(s - SPAN), pts[i])
        b = direction(pts[i], point_at(s + SPAN))
        out.append(math.degrees(math.acos(max(-1, min(1, a[0] * b[0] + a[1] * b[1])))) if a and b else 0)
    return out

def split(loop):
    n = len(loop)
    angles = turn_angles(loop)
    corners = [k for k in range(n) if angles[k] > CORNER]
    # keep only the sharpest of neighbouring corner nodes
    corners = [k for k in corners if not any(abs(k - j) <= 1 and angles[j] > angles[k] for j in corners if j != k)]
    if not corners:
        return [loop], True
    runs = []
    for c in range(len(corners)):
        s, e = corners[c], corners[(c + 1) % len(corners)]
        run = []
        k = s
        while True:
            run.append(loop[k]); k = (k + 1) % n
            if k == e:
                break
        runs.append(run)
    # merge short runs into the following run
    merged = True
    while merged and len(runs) > 1:
        merged = False
        for r in range(len(runs)):
            if sum(seg_len(s) for s in runs[r]) < MIN_LEN:
                nxt = (r + 1) % len(runs)
                runs[nxt] = runs[r] + runs[nxt] if nxt != 0 or r == len(runs) - 1 else runs[r] + runs[nxt]
                del runs[r]
                merged = True
                break
    return runs, False

def fmt(v):
    s = f'{v:.1f}'.rstrip('0').rstrip('.')
    return '0' if s == '-0' else s

def path_d(run, closed, dx, dy):
    p = run[0][0]
    out = [f'M{fmt(p[0] - dx)} {fmt(p[1] - dy)}']
    for (_, p1, p2, p3) in run:
        if p1 == run[0][0] and False:
            pass
        out.append('C' + ' '.join(f'{fmt(q[0] - dx)} {fmt(q[1] - dy)}' for q in (p1, p2, p3)))
    return ''.join(out) + ('Z' if closed else '')

def main():
    src = open(SRC).read()
    d = re.search(r'<path[^>]*\sd="([^"]+)"', src).group(1)
    loops = parse(d)
    xs = [p[0] for l in loops for s in l for p in s]
    ys = [p[1] for l in loops for s in l for p in s]
    dx, dy = math.floor(min(xs)) - PAD, math.floor(min(ys)) - PAD
    w = math.ceil(max(xs)) + PAD - dx
    h = math.ceil(max(ys)) + PAD - dy
    groups, count = [], 0
    for idx, loop in enumerate(loops):
        runs, closed = split(loop)
        name = NAMES[idx] if idx < len(NAMES) else f'part-{idx}'
        paths = []
        for r, run in enumerate(runs):
            paths.append(f'    <path data-part="{name}-{r + 1}" pathLength="1" d="{path_d(run, closed, dx, dy)}"/>')
            count += 1
        groups.append(f'  <g data-part="{name}">\n' + '\n'.join(paths) + '\n  </g>')
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" fill="none" stroke="currentColor" '
           f'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">\n'
           f'  <!-- KCL AISOC lion, line drawing. Generated from design-src/lion-source.svg by '
           f'design-src/lion-split.py. Every path has pathLength="1" so it can draw itself in. -->\n'
           f'  <style>path{{vector-effect:non-scaling-stroke}}</style>\n'
           + '\n'.join(groups) + '\n</svg>\n')
    open(OUT, 'w').write(svg)
    print(f'{count} paths, viewBox 0 0 {w} {h}, {len(svg.encode())} bytes -> {OUT}')

main()
