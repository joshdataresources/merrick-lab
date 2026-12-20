"""Fits the blocks of the regulating plan to the streets of the design, so every lot ends at the back of its sidewalk.

Used by tools/build_design.py. First street_edge() gives each block one outline with straight sides: the back of the
sidewalk, which is the front lot line. The plan and the Blender model have the same streets at slightly different places,
so then each block of the plan is moved and stretched, on its own, onto the ground inside that outline, and the lots on
its rim are run on to it. They fill the block with nothing left over, nothing in the sidewalk and nothing in the street.
"""
import numpy as np
import shapely
import shapely.affinity
from shapely.geometry import Polygon
from shapely.ops import unary_union

FAR = 70        # ft. The edge of a block is looked for this far from where the plan has it
STRETCH = 0.4   # a block is not stretched by more than this share. Then it keeps its size and is only cut off
LEAST = 350     # sq ft. Smaller leftovers of a lot go to the lot next to it
BUMP = 16       # ft. A jog in a lot line shorter than this is a slip in the drawing
DEEP = 30       # ft. Paving up to this far from the curb can be sidewalk. The deepest sidewalk in the model is 28.4 ft, and what runs on deeper is a plaza
REACH = 40      # ft. Steps along one side of a block up to this deep are its sidewalk, a driveway or a plaza. That is DEEP with the bike lane beside it
DRIVEWAY = 36   # ft. A gap in the sidewalk up to this wide is a driveway, and the lot stops behind it. The widest in the model is 35 ft
SOME = 0.05     # share of a side that has to have a sidewalk in front for it to set the line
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


def sides(c):
    """The sides of a block, from its corners: runs of edges that look the same way, over steps up to REACH deep. [(way it runs, [edges])]"""
    n = len(c)
    edge = [c[(i + 1) % n] - c[i] for i in range(n)]
    long = [float(np.hypot(*e)) for e in edge]
    u = [e / l for e, l in zip(edge, long)]
    out, used = [], set()
    for i in sorted(range(n), key=lambda k: -long[k]):
        if i in used or long[i] < 20:
            continue
        normal = np.array([u[i][1], -u[i][0]])
        off = lambda k: float((c[k] + c[(k + 1) % n]) @ normal) / 2
        mine = [i]
        for step in (1, -1):
            k = i
            while True:
                j, way, found = (k + step) % n, 0, False
                while j != i and j not in used and way < 2 * REACH:
                    if u[j] @ u[i] > 0.995 and long[j] > 1.5:
                        found = True
                        break
                    way += long[j]
                    j = (j + step) % n
                if not found or abs(off(j) - off(k)) > REACH or abs(off(j) - off(i)) > REACH:
                    break
                mine = [*mine, j] if step > 0 else [j, *mine]
                k = j
        used |= set(mine)
        out.append((u[i], mine))
    return out


def true_up(g, paving):
    """A block with one straight line for each of its sides. Also what that took away or added: [(where, ft deep, ft long)]."""
    jogs = []
    for _ in range(40):
        c = [np.array(p) for p in shapely.geometry.polygon.orient(g).exterior.coords[:-1]]
        n = len(c)
        for u, mine in sides(c):
            normal = np.array([u[1], -u[0]])
            a, b = mine[0], mine[-1]
            path = [(a + k) % n for k in range((b - a) % n + 1)]  # every edge from the first of them to the last
            if len(path) < 2:
                continue
            seg = [(c[k], c[(k + 1) % n]) for k in mine]
            off = [float((p + q) @ normal) / 2 for p, q in seg]
            size = [float(np.hypot(*(q - p))) for p, q in seg]
            on = lambda p, d: paving.contains(shapely.Point(p + normal * d))
            # the sidewalk ends where there is paving in front and none behind. With paving behind it is a plaza, and with none in front a driveway
            real = [k for k, (p, q) in enumerate(seg) if on((p + q) / 2, 2) and not on((p + q) / 2, -2)]
            if sum(size[k] for k in real) < SOME * sum(size):
                real = [k for k, (p, q) in enumerate(seg) if not on((p + q) / 2, -2)] or range(len(seg))
            most = max(real, key=lambda k: sum(size[j] for j in real if abs(off[j] - off[k]) < 0.6))
            same = [j for j in real if abs(off[j] - off[most]) < 0.6]
            line = float(np.average([off[j] for j in same], weights=[size[j] for j in same]))

            def meet(p, q):
                """Where the edge before or after this side runs into its line."""
                d = q - p
                k = d @ normal
                # unless it runs almost the same way
                return p + d * ((line - p @ normal) / k) if abs(k) > 0.3 * np.hypot(*d) else q + normal * (line - q @ normal)

            first, last = meet(c[a - 1], c[a]), meet(c[(b + 2) % n], c[(b + 1) % n])
            rest = [c[(b + 2 + k) % n] for k in range(n - len(path) - 1)]
            to = Polygon([first, last, *rest])
            if not to.is_valid or abs(to.area - g.area) < 0.5 and len(path) == len(mine) and max(off) - min(off) < 0.05:
                continue
            for k in path:
                p, q = c[k], c[(k + 1) % n]
                d = float((p + q) @ normal) / 2 - line
                if abs(d) > 1 and np.hypot(*(q - p)) > 1 and abs((q - p) @ u) > 0.5 * np.hypot(*(q - p)):
                    jogs.append((tuple(round(float(v)) for v in (p + q) / 2), round(abs(d), 1), round(float(np.hypot(*(q - p))))))
            g = to
            break
        else:
            break
    return g, jogs


def street_edge(frame, hard, paving, street, lots):
    """
    One outline for each block: the back of its sidewalk, with straight sides. hard: streets, bike lanes and tracks. lots:
    the ground that any lot of the plan is close to. Returns the outlines, on tenths of a foot, and the jogs straightened.
    """
    grid = lambda g: shapely.set_precision(g, 0.1)
    paving = grid(paving.buffer(0.4, join_style=2))
    walk = grid(paving.intersection(street.buffer(DEEP, join_style=2)))
    free = opened(shapely.difference(frame, grid(hard), grid_size=0.1).difference(walk), 3)
    gaps = free.difference(opened(free, DRIVEWAY / 2)).intersection(street.buffer(REACH, join_style=2))
    free = opened(free.difference(gaps.buffer(0.05, join_style=2)), 3)
    out, jogs = [], []
    for g in parts(free):
        if g.area < 1500 or g.intersection(lots).area < 0.2 * min(g.area, 5000):
            continue
        # medians and other small holes in a block are part of it
        h, found = true_up(Polygon(g.exterior).simplify(0.2), paving)
        big = [i for i in g.interiors if Polygon(i).area > 3000]
        h = h.difference(unary_union([Polygon(i) for i in big])) if big else h
        out += [grid(q) for q in parts(opened(h, 1).simplify(0.3)) if q.area > 1500]
        jogs += found
    return out, jogs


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


def settle(polys, ground):
    """Lots in whole tenths of a foot, as they are stored, that share their edges exactly and stay inside the ground."""
    if not polys:
        return []
    # hairline tails go first
    polys = [p.buffer(-0.6, join_style=2).buffer(0.6, join_style=2).intersection(p.buffer(0.01)) or p for p in polys]
    lines = shapely.unary_union([p.boundary for p in [ground, *polys]], grid_size=0.1)
    got = [[] for _ in polys]
    loose = []
    for f in shapely.polygonize([lines]).geoms:
        at = f.representative_point()
        if not ground.contains(at):
            continue
        n = max(range(len(polys)), key=lambda k: polys[k].intersection(f).area)
        (got[n] if polys[n].intersection(f).area > 0.5 * f.area else loose).append(f)
    # what is between two lots goes to the one that it shares the most edge with. What is open ground stays open
    for f in sorted(loose, key=lambda q: -q.area):
        if f.buffer(-1).is_empty:
            near = max(range(len(got)), key=lambda k: sum(f.boundary.intersection(q.boundary).length for q in got[k]), default=None)
            if got[near] and sum(f.boundary.intersection(q.boundary).length for q in got[near]) > 0:
                got[near].append(f)
    whole = [max(parts(unary_union(q)), key=lambda p: p.area) for q in got]
    whole = shapely.coverage_simplify(np.array([Polygon(p.exterior) for p in whole], dtype=object), 0.3, simplify_boundary=False)
    return [shapely.transform(p, lambda c: np.round(c, 1)).buffer(0) for p in whole]


def fit(blocks, lots, grounds, past=(), same=lambda a, b: True):
    """past: points on ground that runs past the edge of the plan and still belongs to one lot. blocks: the outlines in the plan. lots: for each block, [(what it is, outline)]. grounds: the outlines from street_edge(). same: whether two lots are in one zone."""
    tree = shapely.STRtree(blocks)
    # a piece of ground belongs to the blocks that mostly lie on it, and a small piece to the block that covers most of it
    owners = []
    for g in grounds:
        on = [(int(j), blocks[j].intersection(g).area) for j in tree.query(g)]
        owners.append([j for j, a in on if a > INTO * blocks[j].area] or [j for j, a in on if a > (0.1 if any(g.contains(p) for p in past) else INTO) * g.area])
    out, skipped = [], []
    for i, b in enumerate(blocks):
        t = [q for q in parts(target(blocks, i, grounds, owners, past)) if q.area > 1500]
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
    # leftovers too small to be a lot go to the one of the same zone that they share the most edge with, or stay when there is none
    tiny = lambda o: o[2].area < LEAST or o[2].buffer(-7).is_empty
    big, odd = [o for o in out if not tiny(o)], []
    for z, i, p in [o for o in out if tiny(o)]:
        edge = p.buffer(0.5)
        beside = [o for o in big if o[1] == i and o[2].intersection(edge).area > 1]
        best = max((o for o in beside if same(o[0], z)), key=lambda o: o[2].intersection(edge).area, default=None)
        if best is None and p.area >= LEAST:
            odd.append([z, i, p])
            continue
        best = best or max(beside, key=lambda o: o[2].intersection(edge).area, default=None)
        if best is not None:
            best[2] = max(parts(best[2].union(p.buffer(0.1)).buffer(0.1, join_style=2).buffer(-0.1, join_style=2)), key=lambda q: q.area)
    big += odd
    # the lots on one piece of ground end up edge to edge, up to the street edge and not over it
    on = [max(range(len(grounds)), key=lambda k: grounds[k].intersection(p).area) for _, _, p in big]
    for k, g in enumerate(grounds):
        mine = [o for o, j in zip(big, on) if j == k]
        for o, p in zip(mine, settle([o[2] for o in mine], g)):
            o[2] = p
    return [tuple(o) for o in big], skipped
