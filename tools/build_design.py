"""Turns data/merrick-design.json (the raw export from the Blender working model, in feet) into
src/data/design.json (what the app loads). Run it with: npm run data

The design keeps its own axes, where the streets run straight, in tenths of a foot. "turn" places it on the
real map: the best fit between its houses and the same houses in the Rhino model.
"""
import json
import math
import re
from collections import Counter, defaultdict
from itertools import combinations

from shapely import affinity, set_precision
from shapely.geometry import LineString, MultiLineString, MultiPolygon, Point, Polygon, box
from shapely.ops import linemerge, nearest_points, unary_union
from shapely.strtree import STRtree

from walking import FT, ROOT, raw as rhino, walk

# --- choices, all in one place -------------------------------------------------------------------
FIT_START = (math.radians(17), (-23, -328), (-54, 177))  # a first guess, then fitted: turn, design point, map point
REAL_FLOOR = 7        # ft. A layer lower than this is a roof step or an attic, not a floor to count
SLIVER = 25           # sq ft. Smaller leftovers between two floor outlines are dropped
STACK_GAP = 3.5       # ft. A building this close above another stands on it
MIN_HOUSE = 120       # sq ft. Smaller boxes are porches and sheds
# The Blender model has only the main roads. The house blocks get the real neighborhood streets from the Rhino
# model, which run through the gaps between its houses. Both widths are measured there.
STREET_FT, WALKS_FT = 26.2, 41
# where the design has its own streets and buildings, in its own axes. No real street is added inside
OWN = [(-735, -545), (-735, -150), (-400, 770), (-60, 770), (-60, 1400), (700, 1400), (700, -870), (-60, -870), (-60, -730), (-310, -730), (-310, -545)]
# the design's own street between the townhome rows, which the model draws as a pale strip
STRIP = [(-1258, 1243.5), (-30, 1243.5)]
JOIN = 25             # ft. A real street this close to one of the design's roads is that road, or runs into it
PAINT_EXTRA = 0.35    # ft added around painted lines so they show from above
RAMP = 36             # ft. Openings in a deck up to this wide are for its ramp, and close when the deck is converted
ALLEY = 15            # ft. Lots this close or closer can be combined. Their buildings fill the gap
SIDE_BY_SIDE = 10     # ft. Two lots must face each other for at least this long to be combined
# -------------------------------------------------------------------------------------------------

D = json.loads((ROOT / "data/merrick-design.json").read_text())
t = lambda v: round(v * 10)
pairs = lambda f: list(zip(f[::2], f[1::2]))
polys = lambda g: [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and not p.is_empty]
solid = lambda pts: Polygon(pts).buffer(0)
# fills gaps up to twice r wide, and any hole left inside (a ramp opening)
closed = lambda g, r: unary_union([Polygon(q.exterior) for q in polys(g.buffer(r, join_style=2, mitre_limit=20).buffer(-r, join_style=2, mitre_limit=20))])


def rings(g, least=SLIVER, smooth=0.15):
    out = []
    for p in polys(g):
        p = p.simplify(smooth)
        if p.area < least:
            continue
        out.append([[c for q in list(r.coords)[:-1] for c in (t(q[0]), t(q[1]))] for r in [p.exterior, *(i for i in p.interiors if Polygon(i).area > least)]])
    return out


# --- houses: boxes with a hip roof ---
boxes = {}
for f in D["walls"]:
    if all(abs(p[2]) < 0.05 for p in f):
        xs, ys = [p[0] for p in f], [p[1] for p in f]
        boxes[(min(xs), min(ys), max(xs), max(ys))] = {"eave": 0, "roof": []}
keys = list(boxes)
tree = STRtree([box(*k) for k in keys])


def house_at(f):
    c = Point(sum(p[0] for p in f) / len(f), sum(p[1] for p in f) / len(f))
    return boxes[keys[int(tree.nearest(c))]]


for f in D["walls"]:
    top = max(p[2] for p in f)
    if top > 0.05:
        h = house_at(f)
        h["eave"] = max(h["eave"], top)
for f in D["roofs"]:
    house_at(f)["roof"] += [tuple(p) for p in f]
houses = []
for k, h in boxes.items():
    if (k[2] - k[0]) * (k[3] - k[1]) < MIN_HOUSE or not h["roof"]:
        continue
    top, low = max(p[2] for p in h["roof"]), min(p[2] for p in h["roof"])
    ridge = sorted({p for p in h["roof"] if p[2] > top - 0.2})
    rim = [p for p in h["roof"] if p[2] < low + 0.2]
    edge = (min(p[0] for p in rim), min(p[1] for p in rim), max(p[0] for p in rim), max(p[1] for p in rim))
    houses.append([t(c) for c in (*k, h["eave"], *edge, low, *ridge[0][:2], *ridge[-1][:2], top)])

# --- where the design sits on the real map: turn and shift only, no stretching ---
real = [Polygon(b["p"][0]).centroid for b in rhino["buildings"] if b["z1"] - b["z0"] < 5.6]
real = [Point(p.x * FT, p.y * FT) for p in real]
rtree = STRtree(real)
mine = [((k[0] + k[2]) / 2, (k[1] + k[3]) / 2) for k in boxes]
a, (px, py), (qx, qy) = FIT_START
tx = qx - (math.cos(a) * px - math.sin(a) * py)
ty = qy - (math.sin(a) * px + math.cos(a) * py)
place = lambda p: (math.cos(a) * p[0] - math.sin(a) * p[1] + tx, math.sin(a) * p[0] + math.cos(a) * p[1] + ty)
for reach in (40, 30, 25, 20, 20, 20, 20, 20):
    hits = []
    for m in mine:
        g = Point(place(m))
        n = real[int(rtree.nearest(g))]
        if g.distance(n) < reach:
            hits.append((m, (n.x, n.y)))
    mx, my = (sum(h[0][i] for h in hits) / len(hits) for i in (0, 1))
    nx, ny = (sum(h[1][i] for h in hits) / len(hits) for i in (0, 1))
    s = sum((p[0] - mx) * (q[1] - ny) - (p[1] - my) * (q[0] - nx) for p, q in hits)
    c = sum((p[0] - mx) * (q[0] - nx) + (p[1] - my) * (q[1] - ny) for p, q in hits)
    a = math.atan2(s, c)
    tx, ty = nx - (math.cos(a) * mx - math.sin(a) * my), ny - (math.sin(a) * mx + math.cos(a) * my)
gaps = sorted(Point(place(m)).distance(real[int(rtree.nearest(Point(place(m))))]) for m in mine)


# --- floors: each floor plate rises to the next plate above it ---
def cells(plates):
    at = defaultdict(list)
    for z, f in plates:
        near = next((k for k in at if abs(k - z) < 0.25), z)
        at[near].append(solid(pairs(f)))
    level = sorted((z, unary_union(ps).buffer(0.05).buffer(-0.05)) for z, ps in at.items())
    out = []
    for i, (z, p) in enumerate(level):
        left = p
        for z2, q in level[i + 1 :]:
            part = left.intersection(q)
            if part.area > SLIVER:
                out.append([z, z2, part])
            left = left.difference(q)
            if left.area < SLIVER:
                break
    return out


groups = []
for b in D["buildings"]:
    name, pr = b["name"], b["props"]
    deck = "parking" in name.lower() and not name.startswith("BASE")
    if "Top unchanged ft" in pr:
        # this base has a floor but no drawn top. The model gives the height instead
        b["plates"] += [[float(pr["Top unchanged ft"]), f] for _, f in b["plates"]]
    cs = cells(b["plates"])
    if b.get("homes"):
        levels = sorted({z for z, *_ in cs} | {max(c[1] for c in cs)})
        homes = [box(h[0], h[1], h[3], h[4]) for h in b["homes"]]
        cs = [[z0, z1, p.difference(unary_union(homes))] for z0, z1, p in cs]
        for h in homes:
            groups.append({"name": "Homes along the deck", "deck": False, "stories": len(levels) - 1, "cells": [[z0, z1, h] for z0, z1 in zip(levels, levels[1:])]})
    if deck:
        # the decks are drawn whole: ramp openings are left out
        cs = [[z0, z1, MultiPolygon([Polygon(q.exterior) for q in polys(p)]) if "Two-level" not in name else p] for z0, z1, p in cs]
        if b.get("homes"):
            cs = [[z0, z1, p.difference(unary_union(homes))] for z0, z1, p in cs]
    groups.append({"name": name, "deck": deck, "stories": pr.get("Stories at tallest tier"), "props": pr, "cells": cs})

# the covered deck fills only the ground no building stands on
standing = unary_union([p for g in groups if not g["deck"] for z0, z1, p in g["cells"] if z0 < 20])
for g in groups:
    if "Two-level" in g["name"]:
        g["cells"] = [[z0, z1, p.difference(standing)] for z0, z1, p in g["cells"]]

# --- buildings: the separate parts of each group, joined to whatever they stand on ---
parts = []
for g in groups:
    whole = unary_union([c[2] for c in g["cells"]]).buffer(0.3)
    for q in [whole] if g["deck"] else polys(whole):
        cs = [[z0, z1, c.intersection(q)] for z0, z1, c in g["cells"] if c.intersection(q).area > SLIVER]
        if cs:
            parts.append({**g, "cells": cs, "foot": unary_union([c[2] for c in cs]), "z0": min(c[0] for c in cs), "z1": max(c[1] for c in cs)})
low = [p for p in parts if p["z0"] < 3]
for p in [p for p in parts if p["z0"] >= 3]:
    under = [
        (q["foot"].intersection(p["foot"]).area, q)
        for q in low
        if any(abs(c[1] - p["z0"]) < STACK_GAP and c[2].intersection(p["foot"]).area > 0.2 * p["foot"].area for c in q["cells"])
    ]
    if not under:
        # a bay that hangs past the ground floor belongs to its own building
        assert p["foot"].area < 200, ("nothing under", p["name"], p["z0"], p["foot"].area)
        own = min((q for q in low if q["name"] == p["name"]), key=lambda q: q["foot"].distance(p["foot"]))
        own["cells"] += p["cells"]
        continue
    q = max(under, key=lambda u: u[0])[1]
    assert not q["deck"], ("stands on a deck", p["name"])
    # the model leaves up to 1.4 ft between some roofs and the floor above. The upper floor is drawn down to the roof
    roof = max(c[1] for c in q["cells"] if abs(c[1] - p["z0"]) < STACK_GAP)
    q["cells"] += [[roof if c[0] == p["z0"] else c[0], c[1], c[2]] for c in p["cells"]]
    q["above"] = p["name"]
    q["props"] = {**p["props"], **q["props"]}
    q["foot"] = q["foot"].union(p["foot"])
    q["z1"] = max(q["z1"], p["z1"])

NAMES = [("T-5", "T-5"), ("Commerial", "Commercial"), ("Corner Orange", "Corner building"), ("Residential row", "Residential row"), ("Unit_", "Residential row"), ("Homes along", "Homes along the deck"), ("Parking 1", "Long garage"), ("Parking 2", "Parking deck with homes"), ("Two-level", "Two-level parking deck")]  # fmt: skip


def title(p):
    use = p.get("props", {}).get("Ground-floor use", "")
    if use.startswith("Grocery on the west facade of the eastern building") and p["foot"].centroid.x > 450:
        return "Grocery building"
    if "Apartment_Bars" in p.get("above", ""):
        return "Apartments over shops"
    m = re.match(r"BLD \| (Station West|Park West|Park Central|Park East|Boulevard|Library Row) \| Lot (\d+)", p["name"])
    if m:
        return f"{m[1]}, lot {int(m[2])}"
    return next((n for k, n in NAMES if k in p["name"]), "Building")


def whole_floors(cs):
    """A thin layer right on a floor with the same outline is the top of that floor, not a floor of its own."""
    out = []
    for z0, z1, q in sorted(cs, key=lambda c: (c[0], c[1])):
        under = next((c for c in out if abs(c[1] - z0) < 0.3 and c[2].symmetric_difference(q).area < 0.01 * q.area), None)
        if z1 - z0 < REAL_FLOOR and under:
            under[1] = z1
        else:
            out.append([z0, z1, q])
    return out


out, feet, check = [], [], Counter()
for p in low:
    grade = p["z0"]
    cs = whole_floors([c for c in p["cells"] if c[2].area > SLIVER])
    # floors at the tallest point: the layers stacked over one spot
    best = 0
    for c in (c for c in cs if c[1] > p["z1"] - 0.3):
        spot = max(polys(c[2]), key=lambda q: q.area).representative_point()
        best = max(best, sum(1 for z0, z1, q in cs if q.contains(spot) and z1 - z0 >= REAL_FLOOR))
    if not p["deck"] and p["stories"] and "above" not in p:
        check["same" if best == p["stories"] else f'{p["name"]}: counted {best}, model says {p["stories"]}'] += 1
    c = place(p["foot"].centroid.coords[0])
    m = walk(Point(c[0] / FT, c[1] / FT))
    rec = {
        "n": title(p),
        "min": round(m, 1),
        "h": t(p["z1"] - grade),
        "fl": best,
        # each floor: bottom, top, outline, and 1 where its roof shows
        "s": [
            [
                t(z0 - grade) if z0 > grade else 0,
                t(z1 - grade),
                rings(q),
                int(q.difference(unary_union([c[2] for c in cs if abs(c[0] - z1) < 0.3]).buffer(0.2)).area > SLIVER),
            ]
            for z0, z1, q in sorted(cs, key=lambda c: c[0])
        ],
    }
    if p.get("props", {}).get("Transect"):
        rec["t"] = p["props"]["Transect"]
    if p["deck"]:
        rec["deck"] = 1
        stalls = [int(p["props"][k]) for k in ("P1 conceptual stalls", "P2 conceptual stalls") if k in p["props"]]
        if stalls:
            rec["stalls"] = sum(stalls)
            rec["fl"] = 2  # a covered level and an open one on its roof
        # what a converted deck fills: its outline, with the car ramp's slot closed
        others = unary_union([q["foot"] for q in low if q is not p])
        rec["foot"] = rings(closed(unary_union([c[2] for c in cs]), RAMP / 2).difference(others), SLIVER, 1)
    out.append((rec, unary_union([c[2] for c in cs])))
out.sort(key=lambda r: (r[0].get("deck", 0), r[0]["min"], r[0]["n"]))
feet = [f for _, f in out]
out = [r for r, _ in out]

# --- surface parking next to downtown, and which lots sit side by side ---
built = unary_union(feet)
for l in D["parking"]:
    f = unary_union([solid(pairs(q)) for _, q in l["plates"]]).difference(built.buffer(2, join_style=2))
    c = place(f.centroid.coords[0])
    out.append({"n": l["name"], "lot": 1, "min": round(walk(Point(c[0] / FT, c[1] / FT)), 1), "h": 0, "fl": 0, "s": [], "foot": rings(f)})
    feet.append(f)
links = []
for i, j in combinations(range(len(out)), 2):
    gap = feet[i].distance(feet[j])
    if gap <= ALLEY and feet[i].buffer(gap + 1).intersection(feet[j]).area >= SIDE_BY_SIDE:
        # the strip between them, running a little into both so the two join cleanly
        r = gap + 0.6
        strip = feet[i].buffer(r, join_style=2).intersection(feet[j].buffer(r, join_style=2))
        strip = strip.intersection(closed(feet[i].union(feet[j]), gap / 2 + 0.3))
        if not any(strip.intersection(f).area > SLIVER for k, f in enumerate(feet) if k not in (i, j)):
            links.append([i, j, rings(strip, 1, 0)])
            if gap > 3:
                print(f'  {gap:4.1f} ft between {out[i]["n"]} and {out[j]["n"]}')

# --- the ground, painted from the lowest surface up so each spot keeps what is on top ---
order = ["grass", "road", "paving", "brick", "bike"]
by_z = defaultdict(lambda: defaultdict(list))
for k, fs in D["land"].items():
    for z, f in fs:
        p = solid(pairs(f))
        if p.area > 0.5:
            by_z[round(z, 1)][k].append(p)
land = {k: Polygon() for k in order}
for z in sorted(by_z):
    for k in order:
        if by_z[z][k]:
            new = set_precision(unary_union(by_z[z][k]), 0.1)
            for o in order:
                land[o] = land[o].union(new) if o == k else land[o].difference(new)
base = D["base"]
frame = box(*base)
# the base itself is lawn
del land["grass"]
land = {k: g.intersection(frame).buffer(0.3).buffer(-0.6).buffer(0.3) for k, g in land.items()}

# --- the neighborhood streets, from the Rhino model ---
unplace = lambda p: (
    math.cos(a) * (p[0] - tx) + math.sin(a) * (p[1] - ty),
    -math.sin(a) * (p[0] - tx) + math.cos(a) * (p[1] - ty),
)
lines_of = lambda g: [l for l in getattr(g, "geoms", [g]) if l.geom_type == "LineString" and l.length > 0]
own = land["road"]
local = linemerge(MultiLineString([[unplace((p[0] * FT, p[1] * FT)) for p in l] for l in rhino["clLocal"]]))
strip = LineString(STRIP)
left = local.intersection(frame).difference(own.buffer(JOIN)).difference(Polygon(OWN)).difference(strip.buffer(3 * JOIN, cap_style=2))
streets = [strip] + [l for l in lines_of(linemerge(left) if left.geom_type == "MultiLineString" else left) if l.length > 60]
joins = []
for l in streets:
    for end in (Point(l.coords[0]), Point(l.coords[-1])):
        road = nearest_points(own if l is strip else own.union(strip.buffer(STREET_FT / 2)), end)[0]
        if 1 < end.distance(road) < JOIN + 14:
            # run on into the design's road
            k = 1 + 8 / end.distance(road)
            joins.append(LineString([end, (end.x + (road.x - end.x) * k, end.y + (road.y - end.y) * k)]))
net = unary_union(streets + joins)
built = built.buffer(2)
street = net.buffer(STREET_FT / 2, join_style=1).intersection(frame).difference(built)
walks = net.buffer(WALKS_FT / 2, join_style=1).intersection(frame).difference(built)
land["road"] = own.union(street)
land["paving"] = land["paving"].difference(street).union(walks.difference(land["road"]))
for k in ("brick", "bike"):
    land[k] = land[k].difference(street)
home = [box(*k) for k in boxes]
print(f"neighborhood streets: {round(sum(l.length for l in streets))} ft in {len(streets)} pieces, {len(joins)} joined to the design's roads")
print("houses touching a street:", sum(1 for h in home if h.intersection(street).area > 20), "of", len(home), "| deepest overlap sq ft", round(max(h.intersection(street).area for h in home)))
# the model's yard trees were placed without these streets, so the ones standing in a street are left out
trees = [x for x in D["trees"] if not street.contains(Point(x[0], x[1]))]
print("trees left out of the new streets:", len(D["trees"]) - len(trees))
paint = {k: unary_union([solid(pairs(f)).buffer(PAINT_EXTRA, join_style=2) for f in fs]) for k, fs in D["paint"].items()}

flat3 = lambda f: [t(c) for c in f]
data = {
    "turn": {"a": round(a, 5), "x": round(tx, 1), "y": round(ty, 1)},
    "base": [t(c) for c in base],
    "buildings": out,
    "links": links,
    "houses": [c for h in houses for c in h],
    "land": {k: rings(g, 40, 0.5) for k, g in land.items()},
    "paint": {k: rings(g, 1, 0.25) for k, g in paint.items()},
    "solids": {k: [[m, flat3(f)] for m, f in v] for k, v in D["solids"].items()},
    "trees": [c for x, y, z, s, h in trees for c in (round(x), round(y), round(z), t(s), t(h))],
}
(ROOT / "src/data/design.json").write_text(json.dumps(data, separators=(",", ":")))

print(f"fit: turned {math.degrees(a):.2f} degrees, {sum(g < 15 for g in gaps)} of {len(gaps)} houses within 15 ft, middle gap {gaps[len(gaps) // 2]:.1f} ft")
print("house boxes", len(boxes), "sq ft", round(sum((k[2] - k[0]) * (k[3] - k[1]) for k in boxes)), "drawn", len(houses), "| trees", len(trees), "| buildings", sum(1 for r in out if not r.get("deck") and not r.get("lot")), "| decks", sum(1 for r in out if r.get("deck")), "| surface lots", len(D["parking"]), "| side by side", len(links))
print("floor counts against the model:", dict(check))
print("sizes KB", {k: round(len(json.dumps(v, separators=(",", ":"))) / 1024) for k, v in data.items()})
for r in out:
    print(f'  {r["n"]:28} {r["min"]:5} min  {r["h"] / 10:6} ft  {r["fl"]} floors', "deck" if r.get("deck") else "", r.get("stalls", ""))
