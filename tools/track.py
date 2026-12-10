"""Trace each rail line of the PDF map between neighbouring stations, so a drawn route follows the track.

  data/track.json   {"A|B": [[x, y], ...]}  points between stations A and B on the map, in the order A to B
                    (map units: the 1932 x 1932 space of app/js/coords.js); tools/build_data.py adds it to data.js

Each line is one stroked path in the PDF, in the line's own colour (the colours of the map's legend).
Every station of the line is placed on that path at its nearest point, the stations are sorted along
the path, and the path between two neighbours is kept, simplified to the points that matter.

Run after tools/coords.py: python -X utf8 tools/track.py [overlay]   (overlay: tools/out/track_*.png to eyeball it)
"""
import json
import math
import os
import sys

from map_tiles import CROP, open_page

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W = 1932.0
# stroke colour of a line's track in the PDF -> the line ids (data.js) whose stations lie on it
TRACKS = {
    (0.464, 0.72, 0.165): ['1'],          # Sukhumvit
    (0.0, 0.502, 0.49): ['2'],            # Silom
    (0.677, 0.544, 0.095): ['3'],         # Gold
    (1.0, 0.834, 0.0): ['4'],             # Yellow
    (0.9, 0.374, 0.524): ['5'],           # Pink (main line and the Muang Thong Thani branch)
    (0.145, 0.189, 0.507): ['BL'],        # MRT Blue
    (0.566, 0.203, 0.527): ['PP'],        # MRT Purple
    (0.708, 0.077, 0.069): ['RN', 'RW'],  # SRT Red: Dark Red and Light Red
    (0.457, 0.087, 0.198): ['ARL'],       # Airport Rail Link
    (0.87, 0.863, 0.0): ['BRT'],          # BRT Sathorn - Ratchaphruek
}
NEAR = 14.0     # a station further than this from its line's track is not on it (map units)
SNAP = 2.0      # a station marker closer than this to the track is drawn as on it
TOL = 0.4       # simplification tolerance (map units)


def to_map(p):
    x0, y0, side = CROP
    return ((p.x - x0) * W / side, (p.y - y0) * W / side)


def bezier(a, b, c, d, n):
    out = []
    for i in range(1, n + 1):
        t = i / n
        u = 1 - t
        out.append((u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
                    u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]))
    return out


def polylines(drawing):
    """The drawing's path as polylines in map units (curves flattened)."""
    out, cur = [], None
    for it in drawing['items']:
        if it[0] not in ('l', 'c'):
            continue
        pts = [to_map(q) for q in it[1:]]
        start = pts[0]
        if cur is None or math.dist(cur[-1], start) > 0.05:
            cur = [start]
            out.append(cur)
        if it[0] == 'l':
            cur.append(pts[1])
        else:
            n = max(4, int(math.dist(pts[0], pts[3]) / 2))
            cur.extend(bezier(*pts, n))
    return [p for p in out if len(p) > 1]


def tracks():
    """line id -> polylines of its track (the legend under the map is left out)."""
    out = {}
    for d in open_page().get_drawings():
        if d['type'] != 's' or not d.get('color') or (d.get('width') or 0) < 0.45:
            continue
        ids = TRACKS.get(tuple(round(v, 3) for v in d['color']))
        if not ids:
            continue
        for pl in polylines(d):
            if max(y for _, y in pl) > W:          # the legend
                continue
            for i in ids:
                out.setdefault(i, []).append(pl)
    return out


def project(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    L2 = dx * dx + dy * dy
    t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2))
    q = (a[0] + t * dx, a[1] + t * dy)
    return math.dist(p, q), t, q


def stops_on(pl, stations):
    """Where each station sits along the polyline: (arc length, id, point). A station the line passes
    twice (the end of a loop) is found at both places."""
    seglen = [math.dist(pl[i], pl[i + 1]) for i in range(len(pl) - 1)]
    cum = [0.0]
    for L in seglen:
        cum.append(cum[-1] + L)
    found = []
    for sid, p in stations:
        best = None
        for i in range(len(pl) - 1):
            d, t, q = project(p, pl[i], pl[i + 1])
            if d < NEAR:
                if best is None or d < best[0]:
                    best = (d, cum[i] + t * seglen[i], q)
            elif best is not None:              # left the station's neighbourhood: keep its nearest point
                found.append((best[1], sid, best[2]))
                best = None
        if best is not None:
            found.append((best[1], sid, best[2]))
    return sorted(found), cum


def between(pl, cum, s0, s1):
    """The polyline from arc length s0 to s1 (s0 < s1)."""
    out = []
    for i in range(len(pl) - 1):
        a, b = cum[i], cum[i + 1]
        if b < s0 or a > s1:
            continue
        L = b - a or 1e-9
        for s in (max(a, s0), min(b, s1)):
            t = (s - a) / L
            q = (pl[i][0] + t * (pl[i + 1][0] - pl[i][0]), pl[i][1] + t * (pl[i + 1][1] - pl[i][1]))
            if not out or math.dist(out[-1], q) > 0.01:
                out.append(q)
    return out


def simplify(pts, tol):
    """Ramer-Douglas-Peucker."""
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    far, idx = -1.0, 0
    for i in range(1, len(pts) - 1):
        d, _, _ = project(pts[i], a, b)
        if d > far:
            far, idx = d, i
    if far <= tol:
        return [a, b]
    return simplify(pts[:idx + 1], tol)[:-1] + simplify(pts[idx:], tol)


def main():
    data = json.loads(open(os.path.join(R, 'app', 'js', 'data.js'), encoding='utf8').read().split('=', 1)[1].strip().rstrip(';'))
    coords = json.loads(open(os.path.join(R, 'app', 'js', 'coords.js'), encoding='utf8').read().split('=', 1)[1].strip().rstrip(';'))
    pos = {k: (x * W, y * W) for k, (x, y) in coords.items()}
    members = {}
    for s in data['stations']:
        for l in s['lines']:
            if s['id'] in pos:
                members.setdefault(l, []).append((s['id'], pos[s['id']]))
    out, unplaced = {}, []
    for line, pls in tracks().items():
        if line not in members:
            continue
        placed = set()
        for pl in pls:
            stops, cum = stops_on(pl, members[line])
            placed.update(sid for _, sid, _ in stops)
            for (s0, a, qa), (s1, b, qb) in zip(stops, stops[1:]):
                if a == b:
                    continue
                pts = simplify(between(pl, cum, s0, s1), TOL)[1:-1]
                if math.dist(pos[a], qa) > SNAP:       # marker off the track: go to the track first
                    pts.insert(0, qa)
                if math.dist(pos[b], qb) > SNAP:
                    pts.append(qb)
                out[a + '|' + b] = [[round(x, 1), round(y, 1)] for x, y in pts]
        unplaced += [sid for sid, _ in members[line] if sid not in placed]
    with open(os.path.join(R, 'data', 'track.json'), 'w', encoding='utf8') as f:
        json.dump(out, f, separators=(',', ':'), sort_keys=True)
    print(f'{len(out)} station pairs traced, {sum(len(v) for v in out.values())} points; not on a traced line: {sorted(set(unplaced)) or "none"}')
    if len(sys.argv) > 1:
        overlay(out, pos)


def overlay(track, pos):
    from PIL import ImageDraw
    from map_tiles import render
    im = render(open_page(), 1, 0, 0, 3864)
    f = im.width / W
    d = ImageDraw.Draw(im)
    for k, pts in track.items():
        a, b = k.split('|')
        line = [pos[a], *[tuple(p) for p in pts], pos[b]]
        d.line([(x * f, y * f) for x, y in line], fill=(255, 0, 255), width=3)
    for x, y in pos.values():
        d.ellipse([x * f - 5, y * f - 5, x * f + 5, y * f + 5], outline=(255, 0, 0), width=2)
    out = os.path.join(R, 'tools', 'out')
    os.makedirs(out, exist_ok=True)
    boxes = {'west': (300, 1150, 1050, 1500), 'centre': (850, 650, 1250, 1300), 'loop': (180, 650, 1250, 1350),
             'north': (380, 60, 1320, 620), 'east': (1350, 600, 1900, 1900)}
    for n, (a, b, c, e) in boxes.items():
        im.crop((int(a * f), int(b * f), int(c * f), int(e * f))).save(os.path.join(out, f'track_{n}.png'))


if __name__ == '__main__':
    main()
