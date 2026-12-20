"""Fits the blocks of the regulating plan to the streets of the design, so every lot ends at its sidewalk.

Used by tools/build_design.py. The plan and the Blender model have the same streets at slightly different places. Each
block of the plan is moved and stretched, on its own, onto the ground between the streets around it. Then the lots on its
rim are run on to the new edge, so they fill the block with nothing left over and nothing in the street.
"""
import numpy as np
import shapely
import shapely.affinity
from shapely.geometry import Polygon
from shapely.ops import unary_union

FAR = 70        # ft. The edge of a block is looked for this far from where the plan has it
STRETCH = 0.4   # a block is not stretched by more than this share. Then it keeps its size and is only cut off
LEAST = 350     # sq ft. Smaller leftovers of a lot go to the lot next to it
BUMP = 16       # ft. A bump in the edge of a block that is less deep than this is the sidewalk's, not the block's
LONG = 90       # ft
INTO = 0.5      # share of a block that has to be on some ground for it to belong there

parts = lambda g: [p for p in shapely.get_parts(g) if p.geom_type == "Polygon" and not p.is_empty]
opened = lambda g, r: g.buffer(-r, join_style=2).buffer(r, join_style=2).intersection(g)


def shares(blocks, i, others, ground):
    """The part of some ground that is closer to one block than to any other one."""
    near = [j for j in others if j != i and blocks[j].distance(blocks[i]) < 3 * FAR]
    if not near:
        return ground
    pts, own = [], []
    for j in [i, *near]:
        c = shapely.get_coordinates(shapely.segmentize(blocks[j].exterior, 12))[:-1]
        pts.append(c)
        own += [j] * len(c)
    cells = shapely.get_parts(shapely.voronoi_polygons(shapely.MultiPoint(np.vstack(pts)), extend_to=ground.envelope.buffer(200)))
    tree = shapely.STRtree(shapely.points(np.vstack(pts)))
    mine = [c for c in cells if any(own[k] == i for k in tree.query(c, predicate="contains"))]
    return ground.intersection(unary_union([c.buffer(0.1, join_style=2) for c in mine]))


def target(blocks, i, grounds, owners, past):
    """The ground between the streets that one block of the plan stands for."""
    b, got = blocks[i], []
    for g, own in zip(grounds, owners):
        if i in own:
            got.append((shares(blocks, i, own, g) if len(own) > 1 else g).intersection(g if any(g.contains(p) for p in past) else b.buffer(FAR, join_style=2)))
    return unary_union(got) if got else Polygon()


def flare(g, rim):
    """A lot with its edges on the rim of the block pushed out, along the lot lines that end there."""
    c = [np.array(p) for p in shapely.geometry.polygon.orient(g).exterior.coords[:-1]]
    n = len(c)
    edge = lambda k: c[(k + 1) % n] - c[k % n]
    unit = lambda v: v / (np.hypot(*v) or 1)
    outer = [rim.distance(shapely.Point((c[k] + c[(k + 1) % n]) / 2)) < 1 and rim.distance(shapely.Point(c[k] * 0.9 + c[(k + 1) % n] * 0.1)) < 1 for k in range(n)]
    normal = lambda k: np.array([unit(edge(k))[1], -unit(edge(k))[0]])  # outward, as the outline runs counterclockwise

    def way(k):
        """Where a corner goes to when the edges around it are pushed out."""
        a, b = outer[k - 1], outer[k % n]
        if a and b:
            u, v = normal((k - 1) % n), normal(k % n)
            m = u + v
            return c[k % n] + m * (FAR / max(0.35, 1 + u @ v))
        # along the lot line that ends here, unless it runs almost the same way as the edge
        line, out = (unit(-edge(k % n)), normal((k - 1) % n)) if a else (unit(edge((k - 1) % n)), normal(k % n))
        return c[k % n] + (line / (line @ out) if line @ out > 0.5 else out) * FAR

    more = [Polygon([c[k], way(k), way((k + 1) % n) if k + 1 < n else way(0), c[(k + 1) % n]]).buffer(0) for k in range(n) if outer[k]]
    return unary_union([g, *more])


def straight(g):
    """A block without the bumps at its bus stops and corners: anything that sticks out less than BUMP and is shorter than LONG."""
    for dx, dy in ((0, 1), (1, 0)):
        steps = np.linspace(-LONG / 2, LONG / 2, 19)
        at = lambda h, d: shapely.affinity.translate(h, dx * d, dy * d)
        core = g
        for d in steps:
            core = core.intersection(at(g, d))
        # everything that a line of that length, along one street, fits in
        holds = unary_union([at(core, d) for d in np.linspace(-LONG / 2, LONG / 2, 91)]).buffer(1, join_style=2).buffer(-0.9, join_style=2)
        out = [q for q in parts(g.difference(holds)) if q.area > 5 and q.area < LONG * BUMP and min(q.bounds[2] - q.bounds[0], q.bounds[3] - q.bounds[1]) < BUMP]
        g = max(parts(g.difference(unary_union([q.buffer(0.2, join_style=2) for q in out]))), key=lambda q: q.area)
    return g.simplify(1)


def corners(g):
    """The four corners of a block that has four, from the lower left around. Otherwise nothing."""
    hull = g.convex_hull
    if hull.geom_type != "Polygon" or g.area < 0.93 * hull.area:
        return None
    for tol in range(1, 14, 2):
        c = shapely.get_coordinates(shapely.geometry.polygon.orient(hull.simplify(tol)).exterior)[:-1]
        if len(c) <= 4:
            break
    if len(c) != 4 or Polygon(c).area < 0.96 * hull.area:
        return None
    return np.roll(c, -int(np.argmin(c.sum(1))), axis=0)


def warp(a, b):
    """The map that takes four corners to four others and keeps straight lines straight."""
    m, r = [], []
    for (x, y), (u, v) in zip(a, b):
        m += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        r += [u, v]
    h = np.append(np.linalg.solve(np.array(m), np.array(r)), 1).reshape(3, 3)

    def to(c):
        q = np.c_[c, np.ones(len(c))] @ h.T
        return q[:, :2] / q[:, 2:]

    return to


def onto(t, b, lots):
    """Lots moved and stretched so that what is around them, b, has the same width and depth as the ground t."""
    x0, y0, x1, y1 = b.bounds
    u0, v0, u1, v1 = t.bounds
    kx, ky = (u1 - u0) / (x1 - x0), (v1 - v0) / (y1 - y0)
    if abs(kx - 1) > STRETCH:
        kx, u0 = 1, u0 if abs(u0 - x0) < abs(u1 - x1) else u1 - (x1 - x0)
    if abs(ky - 1) > STRETCH:
        ky, v0 = 1, v0 if abs(v0 - y0) < abs(v1 - y1) else v1 - (y1 - y0)
    to = lambda g: shapely.transform(g, lambda c: np.c_[u0 + (c[:, 0] - x0) * kx, v0 + (c[:, 1] - y0) * ky])
    # when that leaves gaps, a block with four corners goes onto ground with four corners, corner by corner
    p, q = corners(b), corners(t)
    if p is not None and q is not None and to(b).buffer(0).intersection(t).area < 0.88 * t.area:
        turn = warp(p, q)
        to = lambda g: shapely.transform(g, turn)
    return [(z, max(parts(to(g).buffer(0)), key=lambda q: q.area)) for z, g in lots]


def tile(t, moved):
    """The ground t divided between its lots, with nothing left over."""
    # the outline of all of them, without the hairlines between lots
    whole = unary_union([Polygon(q.exterior) for q in parts(unary_union([g.buffer(0.3, join_style=2) for _, g in moved]).buffer(-0.3, join_style=2))])
    taken = unary_union([g for _, g in moved])
    left, tiles = t, []
    for z, g in sorted(moved, key=lambda m: m[1].area):
        # it grows only into ground that is not another lot's
        q = flare(g, whole.boundary).difference(taken.difference(g)).intersection(left)
        left = left.difference(q)
        tiles.append([z, [p for p in parts(q) if p.area > 0.5]])
    # what no lot reaches goes to the closest one
    for p in parts(left):
        if p.area > 0.5:
            min(tiles, key=lambda m: min((q.distance(p) - 0.01 * q.buffer(0.2).intersection(p).area for q in m[1]), default=1e9))[1].append(p)
    return [(z, p) for z, got in tiles for p in parts(unary_union([q.buffer(0.05, join_style=2) for q in got]).buffer(-0.05, join_style=2))]


def fit(blocks, lots, free, past=()):
    """past: points on ground that runs past the edge of the plan and still belongs to one lot. blocks: the outlines in the plan. lots: for each block, [(what it is, outline)]. free: the ground that is not street or sidewalk."""
    grounds = [g for g in parts(opened(free, 3)) if g.area > 1500]
    tree = shapely.STRtree(blocks)
    # a piece of ground belongs to the blocks that mostly lie on it, and a small piece to the block that covers most of it
    owners = []
    for g in grounds:
        on = [(int(j), blocks[j].intersection(g).area) for j in tree.query(g)]
        owners.append([j for j, a in on if a > INTO * blocks[j].area] or [j for j, a in on if a > (0.1 if any(g.contains(p) for p in past) else INTO) * g.area])
    out, skipped = [], []
    for i, b in enumerate(blocks):
        t = [q for q in parts(target(blocks, i, grounds, owners, past)) if q.area > 1500]
        t = [q for p in t for q in parts(straight(p)) if q.area > 1500]
        if not t:
            skipped.append(i)
            continue
        whole = unary_union(t)
        moved = onto(whole, b, lots[i])
        groups = [(whole, b, lots[i])]
        if len(t) > 1:
            # the design has a street here that the plan has not. Each side gets the lots that are mostly on it
            side = [max(range(len(t)), key=lambda k: (t[k].intersection(g).area, -t[k].distance(g))) for _, g in moved]
            groups = [(q, unary_union([l[1].buffer(0.3, join_style=2) for l, s in zip(lots[i], side) if s == k]), [l for l, s in zip(lots[i], side) if s == k]) for k, q in enumerate(t) if k in side]
        for q, own, those in groups:
            own = Polygon(max(parts(own), key=lambda g: g.area).exterior) if len(parts(own)) else own
            out += [[z, i, p] for z, p in tile(q, onto(q, own, those))]
    # leftovers too small to be a lot go to the one they share the most edge with
    big = [o for o in out if o[2].area >= LEAST and not o[2].buffer(-7).is_empty]
    for z, i, p in [o for o in out if not any(o is b for b in big)]:
        edge = p.buffer(0.5)
        best = max((o for o in big if o[1] == i), key=lambda o: o[2].intersection(edge).area, default=None)
        if best is not None and best[2].intersection(edge).area > 1:
            best[2] = max(parts(best[2].union(p.buffer(0.1)).buffer(0.1, join_style=2).buffer(-0.1, join_style=2)), key=lambda q: q.area)
    # whole tenths of a foot, as they are stored
    # hairline tails go first
    clean = lambda p: p.buffer(-0.6, join_style=2).buffer(0.6, join_style=2) or p
    whole = lambda p: max(parts(shapely.set_precision(clean(p).simplify(0.4), 0.1)), key=lambda q: q.area)
    return [(z, i, whole(p)) for z, i, p in big], skipped
