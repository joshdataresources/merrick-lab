"""The street corners (the user, 2027-01-01: "can we make these corners rounded with ramps downs with Bollards to protect").

Every corner gets a round curb. Where a street meets Merrick Ave, Hewlett Ave or Sunrise Hwy, and at every painted crosswalk,
the sidewalk slopes down to the street, all the way around the part of the corner that people and bikes cross. A median has a
way through at the height of the street. The app stands the bollards on the lines that come with the ramps.
Used by build_design.py. All sizes are a look, not a measurement.
"""
import math

import numpy as np
import shapely
from shapely import set_precision
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

ROUND, WIDE_ROUND = 10, 15  # ft. The radius of a corner, and of one on Sunrise Hwy
FOOT = 10                   # ft. The radius where a bump out goes back to the curb
DEEP = 6                    # ft that a ramp takes for the half foot of the curb, so 1 to 12
FLARE = 5                   # ft along the curb at each end of a ramp, where the curb comes back up
JOINED = 16                 # ft. Ramps closer than this along a curb are one
WALK = 4.5                  # ft to each side of the middle of a sidewalk that its ramp covers
STRIP = (0.4, 2.4)          # ft from the street: the strip with bumps that one feels underfoot
LINE = (3.2, 1.8)           # ft from the street to the bollards, and where the bike path is right behind them
# the bike path on Merrick Ave gets narrow and steps aside on the last feet before Sunrise Hwy. Here it goes straight on: x0, y0, x1, y1
BIKE_ENDS = [(-57.5, -456, -50.5, -426), (6, -456, 13, -425), (-57.5, -562, -50.5, -536)]
GAP = 26                    # ft. A gap in the bike path up to this long closes, when there is no street in it
NARROW = 300                # sq ft. A narrow piece of sidewalk larger than this is not a corner that got round. It stays
MAIN = (("x", -22), ("x", 700), ("y", -496))  # the middle of Merrick Ave, Hewlett Ave and Sunrise Hwy
WIDEST = 90                 # ft. Only Sunrise Hwy is wider

polys = lambda g: [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and not p.is_empty]
fine = lambda g: set_precision(unary_union(polys(g)), 0.1)
cut = lambda a, b: shapely.difference(fine(a), fine(b), grid_size=0.1)  # so both have the same edge where they meet
size = lambda p: (p.bounds[2] - p.bounds[0], p.bounds[3] - p.bounds[1])


def crossings(white):
    """The painted crosswalks, each as [x0, y0, x1, y1, 0 when one walks along x or 1 along y]. Their bars lie side by side."""
    bars = [p for p in polys(white) if 2.5 < min(size(p)) < 3.8 and 9.5 < max(size(p)) < 15]
    out = []
    for group in polys(unary_union([box(*p.bounds).buffer(1.2, join_style=2) for p in bars])):
        mine = [p for p in bars if group.contains(p.centroid)]
        if len(mine) >= 4:
            w, h = size(mine[0])
            out.append((*group.buffer(-1.2, join_style=2).bounds, 0 if w < h else 1))
    return out


def over(c, out=14):
    """A crosswalk, longer at both ends, so it reaches over the curbs."""
    x0, y0, x1, y1, k = c
    return box(x0, y0 - out, x1, y1 + out) if k else box(x0 - out, y0, x1 + out, y1)


def meets(ways):
    """Where streets meet: [(x, y), [way, …]]."""
    out = []
    for w in ways:
        for e in (w[0].coords[0], w[0].coords[-1]):
            at = next((m for m in out if math.dist(m[0], e) < 3), None)
            at[1].append(w) if at else out.append([e, [w]])
    return [m for m in out if len(m[1]) > 1]


def heading(w, n):
    """The way a street goes from a place where it starts or ends."""
    a, b = (np.array(w[0].coords[i]) for i in ((0, 1) if math.dist(w[0].coords[0], n) < 3 else (-1, -2)))
    return (b - a) / np.linalg.norm(b - a)


def main(w):
    ends = w[0].coords[0], w[0].coords[-1]
    return any(all(abs(e["xy".index(k)] - v) < 20 for e in ends) for k, v in MAIN)


def curbs(road, painted, ways, mouths, frame):
    """The ground off the street with round corners, and the medians. mouths: where a drive comes out, as boxes."""
    off = polys(frame.buffer(60).difference(road))
    medians = unary_union([p for p in off if p.buffer(-12).is_empty])
    blocks = unary_union([p for p in off if not p.buffer(-12).is_empty])
    nodes = meets(ways)
    # each end of each crosswalk: how far along it the curb is
    faces = []
    for c in painted:
        k, mid = c[4], ((c[0] + c[2]) / 2, (c[1] + c[3]) / 2)
        for e in (-1, 1):
            far = next((d / 4 for d in range(8, 300) if blocks.contains(Point(*(mid[i] + (e * d / 4 if i == k else 0) for i in (0, 1))))), None)
            if far is not None and far < (c[2 + k] - c[k]) / 2 + 12:
                faces.append((c, e, mid[k] + e * far))
    more = []
    for c, e, at in faces:
        k, mid = c[4], ((c[0] + c[2]) / 2, (c[1] + c[3]) / 2)
        node = min(nodes, key=lambda n: math.dist(n[0], mid))[0]
        # the bump out goes on past the side without the corner, so all of the crosswalk still ends at it when that end is round
        lo, hi = (c[1 - k] - ROUND, c[3 - k]) if node[1 - k] > mid[1 - k] else (c[1 - k], c[3 - k] + ROUND)
        a, b = sorted((at, at + e * 9))
        more.append(box(lo, a, hi, b) if k else box(a, lo, b, hi))
        # where both streets of a corner have a bump out, they make one corner
        for d, g, to in faces:
            if k == 0 and d[4] == 1 and math.dist(node, (at, to)) < 85 and max(Point(at, to).distance(over(q, 0)) for q in (c, d)) < 24:
                more.append(box(min(at, at + e * 18), min(to, to + g * 18), max(at, at + e * 18), max(to, to + g * 18)))
    full = unary_union([blocks, *more])
    near = lambda some: unary_union([Point(n).buffer(max(w[1] for w in ws) / 2 + 50) for n, ws in nodes if some(max(w[1] for w in ws) >= WIDEST)])
    wide, usual = near(lambda w: w), unary_union([near(lambda w: not w), *(box(*m) for m in mouths)])
    smooth = lambda r: full.buffer(-r, 16).buffer(r + FOOT, 16).buffer(-FOOT, 16)
    new = unary_union([smooth(WIDE_ROUND).intersection(wide), smooth(ROUND).intersection(usual.difference(wide)), full.difference(wide.union(usual))])
    narrow = [p.buffer(0.05) for p in polys(full.difference(new)) if p.area > NARROW]
    new = unary_union([new, *narrow])
    # a curve is in short pieces where one stands right beside it, and in longer ones at a corner in the neighborhood
    close = unary_union([*(Point(n).buffer(95) for n, ws in nodes if any(main(w) for w in ws)), *(over(c, 40) for c in painted)])
    return unary_union([new.intersection(close).simplify(0.07), new.difference(close).simplify(0.2)]), medians


def closed_gaps(bike, road):
    """The bike path, with its short gaps closed, and where it goes on over a street."""
    boxes = [p.bounds for p in polys(bike)]
    fill, on = [], []
    for a in boxes:
        for b in boxes:
            x0, x1 = max(a[0], b[0]), min(a[2], b[2])
            if x1 - x0 > 2 and 0 < b[1] - a[3] < GAP:
                gap = box(min(a[0], b[0]), a[3] - 0.6, max(a[2], b[2]), b[1] + 0.6)
                if gap.intersection(road).area < 1:
                    fill.append(gap)
        on.append(box(a[0], a[1] - 14, a[2], a[3] + 14))
    ends = unary_union([box(*b) for b in BIKE_ENDS])
    return fine(unary_union([bike, *fill, ends.difference(road)])), on


def wanted(painted, ways, bike_on):
    """What people and bikes cross on: the painted crosswalks, the bike path, and where a street meets one of the main ones the
    line of each sidewalk straight over the other street. Sunrise Hwy is only crossed at a crosswalk."""
    out = [over(c) for c in painted] + bike_on
    for n, ws in meets(ways):
        for w in ws if any(main(w) for w in ws) else []:
            u = heading(w, n)
            across = [o[1] for o in ws if o is not w and abs(u[0] * heading(o, n)[1] - u[1] * heading(o, n)[0]) > 0.5]
            if not across or max(across) > 60:
                continue
            right = np.array([u[1], -u[0]]) * (1 if math.dist(w[0].coords[0], n) < 3 else -1)
            for side, e in zip(w[2], (1, -1)):
                if side:
                    at, far = np.array(n) + right * e * sum(side) / 2, max(across) / 2 + 24
                    out.append(LineString([at - u * far, at + u * far]).buffer(min(WALK, (side[1] - side[0]) / 2), cap_style=2))
    return unary_union(out)


def stretches(ring, marks):
    """The parts of a curb inside the marks, as [from, to] in ft along it, with close ones joined."""
    hit = ring.intersection(marks)
    at = sorted([m - l.length / 2, m + l.length / 2] for l in getattr(hit, "geoms", [hit]) if l.length > 1.5 for m in [ring.project(l.interpolate(0.5, normalized=True))])
    out = []
    for a, b in at:
        if out and a - out[-1][1] < JOINED:
            out[-1][1] = max(b, out[-1][1])
        else:
            out.append([a, b])
    # the last one can go on over the place where the ring starts
    if len(out) > 1 and out[0][0] + ring.length - out[-1][1] < JOINED:
        out[-1][1] = out.pop(0)[1] + ring.length
    return out


def stations(ring, a, b, ends, off):
    """Points along a curb, each [ft along it, the point, the way into the sidewalk]: where it turns, and at the ends of the ramp and of its slopes."""
    n, at = ring.length, lambda s: np.array(ring.interpolate(s % n).coords[0])
    own = {s + k * n for s in (ring.project(Point(p)) for p in ring.coords[:-1]) for k in (-1, 0, 1)}
    fixed = [a - ends[0], a, b, b + ends[1]]
    out = []
    for s in sorted([*fixed, *(s for s in own if fixed[0] < s < fixed[3] and min(abs(s - f) for f in fixed) > 0.5)]):
        # along the curb on both sides of the point, so it is right in a turn, but not past the ends
        t = at(min(s + 0.6, fixed[3])) - at(max(s - 0.6, fixed[0]))
        w = np.array([-t[1], t[0]]) / np.linalg.norm(t)
        out.append((s, at(s), w if off.contains(Point(at(s) + w * 0.5)) else -w))
    return out


def level(f):
    """The height at any point of a flat face, given as [(point, height), …]."""
    k, *_ = np.linalg.lstsq(np.array([[*p, 1] for p, _ in f]), np.array([h for _, h in f]), rcond=None)
    return lambda x, y: float(k @ (x, y, 1))


def ramps(off, marks, ground, bike):
    """Gives the faces of all ramps by what they are made of, each [(x, y, height), …] with 0 for the street and 1 for the
    sidewalk, the lines where the bollards stand, and the ground under all of it. ground: the sidewalks and the bike path."""
    faces, lines, area = {"walk": [], "bike": [], "strip": []}, [], []
    all_of_it, paths = ground.buffer(0.2), bike

    def add(kind, f, where=None):
        h = level(f)
        flat = Polygon([p for p, _ in f]).buffer(0)
        for q in polys(flat if where is None else where(flat)):
            if q.area > 0.3:
                faces[kind].append([(x, y, h(x, y)) for x, y in q.exterior.coords[:-1]])

    for ring in [l for p in polys(off) for l in (p.exterior, *p.interiors)]:
        for a, b in stretches(ring, marks):
            here = Point(ring.interpolate((a + b) / 2 % ring.length)).buffer((b - a) / 2 + 20, 2)
            wide, bike = all_of_it.intersection(here), paths.intersection(here)
            # an end is shorter where the sidewalk ends
            in_ = lambda s: wide.contains(ring.interpolate((s + 0.3) % ring.length)) and wide.contains(ring.interpolate((s - 0.3) % ring.length))
            ends = [next((k / 2 for k in range(2 * FLARE, 1, -1) if in_(s + e * k / 2)), 0) for s, e in ((a, -1), (b, 1))]
            if 0 in ends:
                continue
            st = stations(ring, a, b, ends, off)
            high = [min(1, max(0, (a - s) / ends[0], (s - b) / ends[1])) for s, _, _ in st]
            low, top = [p for _, p, _ in st], [p + w * DEEP for _, p, w in st]
            whole = []
            for i, (h, g) in enumerate(zip(high, high[1:])):
                p, q, r, t = (low[i], h), (low[i + 1], g), (top[i + 1], 1), (top[i], 1)
                # a slope to the side is cut in two, so that each half is flat
                for f in [[p, q, r, t]] if h == g else [[p, q, t], [q, r, t]] if h < g else [[p, q, r], [p, r, t]]:
                    # where the curb turns in sharply, two of them would lie over each other
                    flat = Polygon([c for c, _ in f]).buffer(0)
                    free = unary_union([o for o in whole if o.intersection(flat).area > 0.5])
                    add("walk", f, lambda g: g.intersection(wide).difference(bike).difference(free))
                    add("bike", f, lambda g: g.intersection(bike).difference(free))
                    whole.append(flat.intersection(wide))
                if h == g == 0:
                    rim = lambda k, d: (st[k][1] + st[k][2] * d, d / DEEP)
                    add("strip", [rim(i, STRIP[0]), rim(i + 1, STRIP[0]), rim(i + 1, STRIP[1]), rim(i, STRIP[1])], lambda g: g.difference(bike))
            area.append(unary_union(whole))
            near = bike.buffer(0.7)
            lines.append([tuple(p + w * LINE[near.contains(Point(p + w * LINE[0])) and not near.contains(Point(p + w * LINE[1]))]) for s, p, w in st if a - 0.01 <= s <= b + 0.01])
    return faces, lines, area


def ways_through(medians, painted):
    """Where a crosswalk goes over a median: that part lies as low as the street. Gives the same as ramps()."""
    faces, lines, strips = [], [], []
    there = [(m, c[4]) for c in painted for m in polys(over(c).intersection(medians)) if m.area > 40]
    for i, (m, k) in enumerate(there):
        if any(m.equals_exact(o, 1) or m.intersection(o).area > 0.5 * m.area for o, _ in there[:i]):
            continue  # the other half of the same crosswalk
        x0, y0, x1, y1 = m.bounds
        faces.append(m)
        rows = [(a + STRIP[0], a + STRIP[1]) if e > 0 else (a - STRIP[1], a - STRIP[0]) for a, e in (((y0, 1), (y1, -1)) if k else ((x0, 1), (x1, -1)))]
        strips += [q for a, b in rows for q in polys((box(x0, a, x1, b) if k else box(a, y0, b, y1)).intersection(m))]
        # the bollards stand at both ends, between the people who wait and the cars
        lines += [[(x, y0 + 1), (x, y1 - 1)] for x in (x0 + 1, x1 - 1)] if k else [[(x0 + 1, y), (x1 - 1, y)] for y in (y0 + 1, y1 - 1)]
    low = lambda g: [[(x, y, 0) for x, y in p.exterior.coords[:-1]] for p in g]
    return {"walk": low(faces), "bike": [], "strip": low(strips)}, lines, faces


def step_aside(trees, ramp, road, was):
    """A street tree that stood where a ramp or the street is now goes on along its street to the next free place on the sidewalk."""
    off = unary_union([ramp.buffer(3), road.buffer(1)])
    for x in trees:
        here = Point(x[0], x[1])
        if x[2] > 3 or not (ramp.buffer(1).contains(here) or road.contains(here) and not was.contains(here)):
            continue
        others = [o for o in trees if o is not x]
        to = next(((x[0] + i * d, x[1] + j * d) for d in np.arange(1, 40, 0.5) for i, j in ((0, 1), (0, -1), (1.5 / d, 1), (1.5 / d, -1), (-1.5 / d, 1), (-1.5 / d, -1))
                   if not off.contains(Point(x[0] + i * d, x[1] + j * d)) and min(math.dist(o[:2], (x[0] + i * d, x[1] + j * d)) for o in others) > 12), None)
        if to:
            print("  a street tree moved from", (round(x[0]), round(x[1])), "to", tuple(round(float(v)) for v in to))
            x[0], x[1] = (float(v) for v in to)


def round_off(land, white, ways, mouths, frame, lots, trees):
    """The ground with round corners and ramps, and what the app draws of them: { walk, bike, strip, lines }."""
    was = land["road"] = land["road"].simplify(0.3)
    painted = crossings(white)
    off, medians = curbs(was, painted, ways, mouths, frame)
    off = off.union(lots)  # no corner takes anything from a lot
    bike, on = closed_gaps(land["bike"].simplify(0.3), was)
    road = cut(frame, unary_union([off, medians]))
    # what the street gives up is sidewalk, and the other way around
    won = was.difference(road)
    bike = cut(bike, unary_union([road, lots]))
    walk = cut(unary_union([land["walk"], won, road.buffer(0.3).difference(road).intersection(land["walk"].buffer(0.3))]), unary_union([road, bike, land["brick"], lots]))
    ground = unary_union([walk, bike])
    made = [ramps(off, wanted(painted, ways, on), ground, bike), ways_through(medians, painted)]
    area = fine(unary_union([a for m in made for a in m[2]]).intersection(ground.buffer(0.1)))
    faces = {k: [f for m in made for f in m[0][k]] for k in ("walk", "bike", "strip")}
    step_aside(trees, area, road, was)
    out = {**land, "road": road, "walk": cut(walk, area), "bike": cut(bike, area), "ramp": cut(area, road)}
    print("corners: crosswalks", len(painted), "| ramps", len(made[0][2]), "| ways through a median", len(made[1][2]), "| ft of bollards", round(sum(LineString(l).length for m in made for l in m[1])),
          "| sidewalk given to the street", round(road.difference(was).area), "sq ft, and taken", round(won.area), "sq ft")
    return out, {**faces, "lines": [l for m in made for l in m[1]]}
