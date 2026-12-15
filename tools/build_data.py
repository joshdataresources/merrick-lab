"""Turns data/merrick-rhino.json (the raw export from the Rhino model, in meters) into
src/data/merrick.json (what the app loads, in feet). Run it with: npm run data

Lengths are whole tenths of a foot to keep the single file small. x runs east and y runs north from the
model's own origin, Sunrise Hwy x Merrick Ave. Every number here is either read from the model or named
as a choice below.
"""
import heapq
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

from shapely import affinity
from shapely.geometry import LineString, MultiLineString, Point, Polygon
from shapely.ops import linemerge, unary_union
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parent.parent
FT = 3.280839895013123

# --- choices, all in one place -------------------------------------------------------------------
WALK_FT_PER_MIN = 264            # 3 mph, the walking speed in Hub Massing Lab
MIN_LOT_SF = {1: 6000, 2: 4000}  # smallest lot area in Ring 1 and Ring 2, from Hub Massing Lab
MERRICK_AVE_FT = 77              # building to building on Merrick Ave, measured in the model, picked by the user
OTHER_STREET_FT = 60             # the rules never count a street as less than 60 ft. The model draws these at 41 to 43
DOWNTOWN = (-300, 45, 170, 620)  # meters. Group A: flat roofs on and near Merrick Ave, north of the tracks
SCHOOL = (-83, 463)              # meters. Stays, as it does in the user's Merrick vision
STEP_FT, NARROW_FT = 8, 15       # steps in a building line smaller than this are drawn straight
TOUCH = 1.5                      # meters. Buildings this close count as side by side
# -------------------------------------------------------------------------------------------------

raw = json.loads((ROOT / "data/merrick-rhino.json").read_text())
poly = lambda loops: Polygon(loops[0], loops[1:]).buffer(0)
t = lambda m: round(m * FT * 10)
flat = lambda pts: [c for p in pts for c in (t(p[0]), t(p[1]))]


def rings(shape):
    out = []
    for g in shape.geoms if hasattr(shape, "geoms") else [shape]:
        if g.is_empty or g.area < 0.5:
            continue
        out.append([flat(list(r.coords)[:-1]) for r in [g.exterior, *g.interiors]])
    return out


# --- walking distance along the streets ---
graph = defaultdict(list)
node = lambda p: (round(p[0], 1), round(p[1], 1))
edges = []
for kind in ("Highway", "Secondary", "Local", "Service"):
    for line in raw["cl" + kind]:
        L = LineString(line)
        stops = sorted({0, L.length, *(L.project(Point(p)) for p in line), *range(5, int(L.length), 5)})
        pts = [L.interpolate(s).coords[0] for s in stops]
        for a, b in zip(pts, pts[1:]):
            na, nb = node(a), node(b)
            if na != nb:
                w = math.dist(a, b)
                graph[na].append((nb, w))
                graph[nb].append((na, w))
                edges.append((na, nb, kind))

station = next(m["p"] for m in raw["markers"] if "Station" in m["text"])
start = min(graph, key=lambda n: math.dist(n, station))
dist = {start: math.dist(start, station)}
heap = [(dist[start], start)]
while heap:
    d, n = heapq.heappop(heap)
    if d > dist[n]:
        continue
    for m, w in graph[n]:
        if d + w < dist.get(m, 1e12):
            dist[m] = d + w
            heapq.heappush(heap, (d + w, m))
reached = list(dist)
tree = STRtree([Point(n) for n in reached])
minutes = lambda meters: meters * FT / WALK_FT_PER_MIN


def walk(p):
    i = int(tree.nearest(p))
    return minutes(dist[reached[i]] + p.distance(Point(reached[i])))


def walk_lines(lo, hi):
    seg = [
        LineString([a, b])
        for a, b, kind in edges
        if kind != "Service" and a in dist and b in dist and lo < minutes(max(dist[a], dist[b])) <= hi
    ]
    merged = linemerge(MultiLineString(seg)).simplify(0.3)
    return [flat(g.coords) for g in getattr(merged, "geoms", [merged]) if g.length > 6]


# --- buildings, roofs ---
B = [poly(b["p"]) for b in raw["buildings"]]
heights = [b["z1"] - b["z0"] for b in raw["buildings"]]
btree = STRtree(B)
roof_of = {}
for r in raw["roofs"]:
    (e0, e1, r1, r0), (e2, e3, _, _) = r[0], r[1]
    mid = Point(sum(p[0] for p in (e0, e1, e2, e3)) / 4, sum(p[1] for p in (e0, e1, e2, e3)) / 4)
    roof_of[int(btree.nearest(mid))] = (e0, e1, e2, e3, r0, r1)
assert len(roof_of) == len(raw["roofs"]), "every pitched roof belongs to its own building"

x0, y0, x1, y1 = DOWNTOWN
school = min((i for i in range(len(B)) if i not in roof_of), key=lambda i: B[i].distance(Point(SCHOOL)))
core = [
    i
    for i in range(len(B))
    if i not in roof_of and i != school and x0 < B[i].centroid.x < x1 and y0 < B[i].centroid.y < y1
]

# --- streets: which centerlines are Merrick Ave ---
main = [("Highway", LineString(c)) for c in raw["clHighway"]]
main += [("Local", LineString(c)) for c in raw["clLocal"]]
secondary = [LineString(c) for c in raw["clSecondary"]]


def bearing(a, b):
    return math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])) % 180


def line_bearing(l):
    return bearing(l.coords[0], l.coords[-1])


turn = lambda a, b: min(abs(a - b), 180 - abs(a - b))
origin = next(m["p"] for m in raw["markers"] if "Merrick Ave" in m["text"])
seed = [l for l in secondary if l.distance(Point(origin)) < 3]
avenue, grew = list(seed), True
while grew:
    grew = False
    for l in secondary:
        if l not in avenue and any(l.distance(Point(p)) < 1 for a in avenue for p in (a.coords[0], a.coords[-1])):
            if turn(line_bearing(l), line_bearing(seed[0])) < 25:
                avenue.append(l)
                grew = True
service = [("Service", LineString(c)) for c in raw["clService"]]
main += [("Merrick Ave" if l in avenue else "Secondary", l) for l in secondary]


# --- downtown lots: each building's outline, and small neighbors joined up to the ring's smallest lot ---
def frame(shape, long_side=False):
    """The lot's box turned to its street: front corner, unit vector along the street, unit vector into the lot."""
    box = list(shape.minimum_rotated_rectangle.exterior.coords)[:4]
    c = shape.centroid
    best = None
    longest = max(math.dist(box[0], box[1]), math.dist(box[1], box[2]))
    for i in range(4):
        a, b = box[i], box[(i + 1) % 4]
        if long_side and math.dist(a, b) < longest - 0.01:
            continue
        m = Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        out = (m.x - c.x, m.y - c.y)
        n = math.hypot(*out)
        side = bearing(a, b)
        for kind, l in main + service if long_side else main:
            p = l.interpolate(l.project(m))
            d = m.distance(p)
            if not d or turn(side, line_bearing(l)) > 30:
                continue
            facing = ((p.x - m.x) * out[0] + (p.y - m.y) * out[1]) / (n * d)
            if facing < 0.7:
                continue
            # a lot that reaches two streets fronts Merrick Ave
            score = d - (25 if kind == "Merrick Ave" else 0)
            if best is None or score < best[0]:
                best = (score, kind, i, d)
    if best is None or best[3] > 60:
        return None
    _, kind, i, d = best
    a, b = box[i], box[(i + 1) % 4]
    w = math.dist(a, b)
    U = ((b[0] - a[0]) / w, (b[1] - a[1]) / w)
    V = (box[(i + 3) % 4][0] - a[0], box[(i + 3) % 4][1] - a[1])
    depth = math.hypot(*V)
    V = (V[0] / depth, V[1] / depth)
    if depth > 2 * w and not long_side:
        # a long thin building fronts its long side, on a street or a station drive, when there is one
        turned = frame(shape, True)
        if turned:
            return turned

    def corner(u):
        """True when the side of the lot at u faces another street."""
        m = Point(a[0] + U[0] * u + V[0] * depth / 2, a[1] + U[1] * u + V[1] * depth / 2)
        away = -1 if u == 0 else 1
        for _, l in main:
            p = l.interpolate(l.project(m))
            q = m.distance(p)
            if 0 < q < 18 and turn(line_bearing(l), bearing((0, 0), V)) < 30:
                if ((p.x - m.x) * U[0] + (p.y - m.y) * U[1]) * away / q > 0.7:
                    return True
        return False

    return {"street": kind, "o": a, "U": U, "V": V, "w": w, "depth": depth, "ends": [corner(0), corner(w)]}


def front_steps(shape, w):
    """Where the building line steps back along the front: [from, to, how far back], in feet along the street."""
    f = affinity.scale(shape, FT, FT, origin=(0, 0))
    back = []
    for u in range(int(w * FT)):
        cut = f.intersection(LineString([(u + 0.5, -10), (u + 0.5, 1e4)]))
        back.append(None if cut.is_empty else max(0, cut.bounds[1]))
    runs = []
    for u, v in enumerate(back):
        v = runs[-1][2] if v is None and runs else v or 0
        if runs and abs(v - runs[-1][2]) < STEP_FT:
            runs[-1][1] = u + 1
            runs[-1][2] = min(v, runs[-1][2])
        else:
            runs.append([u, u + 1, v])
    while len(runs) > 1:
        i = min(range(len(runs)), key=lambda j: runs[j][1] - runs[j][0])
        if runs[i][1] - runs[i][0] >= NARROW_FT:
            break
        j = i - 1 if i and (i == len(runs) - 1 or runs[i - 1][1] - runs[i - 1][0] >= runs[i + 1][1] - runs[i + 1][0]) else i + 1
        a, b = runs[min(i, j)], runs[max(i, j)]
        runs[min(i, j) : max(i, j) + 1] = [[a[0], b[1], runs[j][2]]]
    runs[-1][1] = w * FT
    return [[round(c * 10) for c in r] for r in runs]


ring_at = lambda m: 1 if m <= 5 else 2 if m <= 10 else 3
join = lambda ids: unary_union([B[i].buffer(TOUCH / 2, join_style=2) for i in ids]).buffer(-TOUCH / 2, join_style=2)
near = {i: [j for j in core if j != i and B[i].distance(B[j]) < TOUCH] for i in core}
seen, lots, stay = set(), [], []
for first in core:
    if first in seen:
        continue
    row, todo = [], [first]
    while todo:
        i = todo.pop()
        if i not in seen:
            seen.add(i)
            row.append(i)
            todo += near[i]
    # walk the row along its street, closing a lot each time it reaches the smallest lot area
    f = frame(join(row))
    ax = f["U"] if f else (1, 0)
    row.sort(key=lambda i: B[i].centroid.x * ax[0] + B[i].centroid.y * ax[1])
    groups, cur = [], []
    for i in row:
        if cur and not any(j in near[i] for j in cur):
            # the next building along the street does not touch this group: start again
            groups.append(cur)
            cur = []
        cur.append(i)
        ring = ring_at(walk(unary_union([B[j] for j in cur]).centroid))
        if sum(B[j].area for j in cur) * FT * FT >= MIN_LOT_SF.get(ring, 0):
            groups.append(cur)
            cur = []
    if cur:
        groups.append(cur)
    big = lambda g: sum(B[j].area for j in g) * FT * FT >= MIN_LOT_SF.get(
        ring_at(walk(unary_union([B[j] for j in g]).centroid)), 0
    )
    done = []
    for g in groups:
        touching = next((h for h in done if any(j in near[i] for i in g for j in h)), None)
        if not big(g) and touching is not None:
            touching += g
        else:
            done.append(g)
    for g in list(done):
        if not big(g):
            other = next((h for h in done if h is not g and any(j in near[i] for i in g for j in h)), None)
            if other is not None:
                other += g
                done.remove(g)
    for g in done:
        (lots if big(g) else stay).append(g)

out_lots = []
for g in lots:
    shape = join(g)
    if hasattr(shape, "geoms"):
        shape = max(shape.geoms, key=lambda s: s.area)
    shape = shape.simplify(0.4)
    f = frame(shape)
    if f is None:
        stay.append(g)
        continue
    m = walk(shape.centroid)
    local = [
        [
            c
            for p in list(r.coords)[:-1]
            for c in (
                t((p[0] - f["o"][0]) * f["U"][0] + (p[1] - f["o"][1]) * f["U"][1]),
                t((p[0] - f["o"][0]) * f["V"][0] + (p[1] - f["o"][1]) * f["V"][1]),
            )
        ]
        for r in [shape.exterior, *shape.interiors]
    ]
    wide = f["street"] == "Merrick Ave"
    turned = Polygon(
        [((x - f["o"][0]) * f["U"][0] + (y - f["o"][1]) * f["U"][1], (x - f["o"][0]) * f["V"][0] + (y - f["o"][1]) * f["V"][1]) for x, y in shape.exterior.coords]
    )
    out_lots.append(
        {
            "ring": ring_at(m),
            "min": round(m, 1),
            "street": "Merrick Ave" if wide else "station drive" if f["street"] == "Service" else "side street",
            "W": MERRICK_AVE_FT if wide else OTHER_STREET_FT,
            "o": [t(f["o"][0]), t(f["o"][1])],
            "U": [round(c, 5) for c in f["U"]],
            "V": [round(c, 5) for c in f["V"]],
            "w": t(f["w"]),
            "d": t(f["depth"]),
            "ends": f["ends"],
            "poly": local,
            "steps": front_steps(turned, f["w"]),
            "sf": round(shape.area * FT * FT),
            "was": t(max(heights[i] for i in g)),
            "b": sorted(g),
        }
    )
out_lots.sort(key=lambda l: (l["min"], l["o"]))
replaced = {i: k for k, l in enumerate(out_lots) for i in l["b"]}

# where the two street names sit: the point on the street closest to a spot with room for a label (meters)
name_at = lambda ls, p: min((l.interpolate(l.project(Point(p))) for l in ls), key=lambda q: q.distance(Point(p))).coords[0]
solids = lambda key: [[c for p in face for c in (t(p[0]), t(p[1]), t(p[2]))] for box in raw[key] for face in box]
size = max(abs(c) for p in raw["base"][0][0] for c in p)
data = {
    "half": t(size),
    "station": [t(c) for c in station],
    "crossing": [t(c) for c in origin],
    "names": {"merrick": [t(c) for c in name_at(avenue, (-115, 380))], "sunrise": [t(c) for c in name_at([l for k, l in main if k == "Highway"], (-215, -62))]},
    "houses": [
        {"p": rings(B[i]), "h": t(heights[i]), "r": flat(r), "z": t(r[4][2] - raw["buildings"][i]["z0"])}
        for i, r in sorted(roof_of.items())
    ],
    "others": [
        {"p": rings(B[i]), "h": t(heights[i]), "lot": replaced.get(i, -1)} for i in range(len(B)) if i not in roof_of
    ],
    "lots": out_lots,
    "streets": [r for k in ("Service", "Local", "Secondary", "Highway") for s in raw["st" + k] for r in rings(poly(s))],
    "sidewalks": [r for s in raw["sidewalks"] for r in rings(poly(s))],
    "parking": [r for s in raw["parking"] for r in rings(poly(s))],
    "green": [r for s in raw["green"] for r in rings(poly(s))],
    "water": [r for s in raw["water"] for r in rings(poly(s))],
    "waterway": [flat(l) for l in raw["waterway"]],
    "rail": [flat(l) for l in raw["rail"]],
    "trees": [c for x, y, _, s, h in raw["trees"] for c in (round(x * FT), round(y * FT), t(s), t(h))],
    "walk5": walk_lines(-1, 5),
    "walk10": walk_lines(5, 10),
    "station3d": {k: solids(k) for k in ("viaduct", "platform", "canopy", "headhouse", "track")},
}
(ROOT / "src/data/merrick.json").write_text(json.dumps(data, separators=(",", ":")))

area = [l["sf"] for l in out_lots]
print("houses", len(data["houses"]), "| other buildings", len(data["others"]), "| trees", len(data["trees"]) // 4)
print("downtown buildings", len(core), "| on lots", len(replaced), "| stay", sum(map(len, stay)), "| school kept")
print("lots", len(out_lots), "by ring", dict(Counter(l["ring"] for l in out_lots)), "by street", dict(Counter(l["street"] for l in out_lots)))
print("lot sf", min(area), sorted(area)[len(area) // 2], max(area))
print("depths ft", sorted(l["d"] // 10 for l in out_lots))
print("widths ft", sorted(l["w"] // 10 for l in out_lots))
print("walking start", round(dist[start] * FT), "ft from the station label |", len(dist), "of", len(graph), "street points reached")
