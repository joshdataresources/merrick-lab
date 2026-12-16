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
# Buildings are drawn as simple boxes. The detail belongs in a dynamic massing tool
JOG = 3               # ft. Window bays, piers and steps in a wall up to twice this deep are drawn straight
CUT = 50              # ft. A corner cut off at an angle, up to this long, is squared
SMALL = 6000          # sq ft. A building this small has full floors all the way up, with no partial top floors
ON_LOT = 0.2          # share of a lot, or of a building, that counts as standing on it
ALLEY = 15            # ft. Lots this close or closer can be combined. Their buildings fill the gap
SIDE_BY_SIDE = 10     # ft. Two lots must face each other for at least this long to be combined
# Lots with no new building, where one can be added. T2 lots, parks, public places and the church are not offered
OPEN_ZONES = ("T3", "T4", "T5", "commercial", "deck")
# The two parks between the tracks and Sunrise Hwy can be built on too (the user, 2026-12-16), each by a point in it.
# They come after the other lots, so layouts saved before they were added can be renumbered (src/saved.js)
PARKS = {"Park along Sunrise": (1250, -390), "Festival area": (-650, -390)}
OPEN_LEAST = 1500     # sq ft. Smaller leftovers between streets and buildings are not offered
NARROW = 12           # ft. Strips of a lot narrower than this are not built on
HOUSE_ON = 0.25       # share of a house on a lot that makes it stand in the way
SIDEWALK = 22         # ft. Paving this close to a street is its sidewalk. Paving farther in belongs to the lot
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


# --- simple boxes: straight walls, square corners, whole floors ---
def square(g):
    """Corners that are cut off at an angle, squared. Streets in the design run straight, so walls do too."""
    out = []
    for q in polys(g):
        c = list(q.exterior.coords)[:-1]
        i = 0
        while len(c) > 4 and i < len(c):
            a, b, d, e = (c[(i + k) % len(c)] for k in range(4))
            u, v, w = (b[0] - a[0], b[1] - a[1]), (d[0] - b[0], d[1] - b[1]), (e[0] - d[0], e[1] - d[1])
            off = lambda s: min(abs(s[0]), abs(s[1])) / (math.hypot(*s) or 1)  # 0 along a street, 0.71 halfway between
            cross = u[0] * w[1] - u[1] * w[0]
            if math.hypot(*v) <= CUT and off(v) > 0.17 and off(u) < 0.17 and off(w) < 0.17 and abs(cross) > 0.9 * math.hypot(*u) * math.hypot(*w):
                k = ((d[0] - a[0]) * w[1] - (d[1] - a[1]) * w[0]) / cross
                c[(i + 1) % len(c)] = (a[0] + u[0] * k, a[1] + u[1] * k)
                del c[(i + 2) % len(c)]
                i = 0
            else:
                i += 1
        out.append(Polygon(c).buffer(0))
    return unary_union(out)


def plain(g):
    m = dict(join_style=2, mitre_limit=20)
    g = unary_union([Polygon(q.exterior) if Polygon(q.exterior).area - q.area < 0.02 * q.area else q for q in polys(g)])
    g = g.buffer(JOG, **m).buffer(-2 * JOG, **m).buffer(JOG, **m)
    if g.area < SMALL and g.convex_hull.area < 1.15 * g.area:
        g = g.convex_hull.simplify(2)
    return square(g.simplify(1.5))


before = {id(p): p["foot"] for p in low}
for p in low:
    others = unary_union([f for k, f in before.items() if k != id(p)])
    # squared corners never run into the building next door
    tidy = lambda g: plain(plain(g).difference(others.difference(before[id(p)]).buffer(-0.5, join_style=2)))
    # each height once, and exactly as drawn
    tops = [max(c[1] for c in p["cells"] if round(c[1], 1) == z) for z in sorted({round(c[1], 1) for c in p["cells"]})]
    if p["deck"]:
        # a deck is its outline on every level, with the car ramp's slot closed
        whole = unary_union([q for q in polys(closed(p["foot"], RAMP / 2).difference(others)) if q.area > SLIVER]).simplify(1)
        p["cells"] = [[z0, z1, whole] for z0, z1 in zip([p["z0"], *tops], tops)]
    elif p["foot"].area < SMALL:
        # the floors under the highest point, each on the whole footprint
        z, floors = p["z1"], []
        while z > p["z0"] + 0.5:
            under = [c[0] for c in p["cells"] if abs(c[1] - z) < 0.3 and c[0] < z - 0.5]
            low_z = max([u for u in under if z - u >= REAL_FLOOR] or under)
            floors.insert(0, [low_z, z])
            z = low_z
        p["cells"] = [[z0, z1, tidy(p["foot"])] for z0, z1 in floors]
    else:
        # bigger buildings keep their steps in height, without roof steps lower than a floor
        cs = whole_floors([c for c in p["cells"] if c[2].area > SLIVER])
        by = []
        for z0, z1, q in cs:
            if z1 - z0 >= REAL_FLOOR:
                same = next((b for b in by if abs(b[0][0] - z0) < 0.1 and abs(b[0][1] - z1) < 0.1), None)
                same[1].append(q) if same else by.append(((z0, z1), [q]))
        p["cells"] = [[z0, z1, tidy(unary_union(q).buffer(0.3, join_style=2).buffer(-0.3, join_style=2))] for (z0, z1), q in by]
    p["foot"] = unary_union([c[2] for c in p["cells"]])
# where the model runs one building into another, the bigger one gives way
for p, q in combinations(sorted(low, key=lambda p: -p["foot"].area), 2):
    if p["foot"].intersection(q["foot"]).area > 15:
        p["cells"] = [[z0, z1, plain(c.difference(q["foot"]))] for z0, z1, c in p["cells"]]
        p["foot"] = unary_union([c[2] for c in p["cells"]])
print("boxes: corners in all outlines", sum(len(q.exterior.coords) - 1 for p in low for q in polys(before[id(p)])), "->", sum(len(q.exterior.coords) - 1 for p in low for q in polys(p["foot"])))
print("boxes: ground covered", round(sum(f.area for f in before.values())), "->", round(sum(p["foot"].area for p in low)), "sq ft")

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


# where each painted stall is. A lot or a deck without a count of its own gets the stalls painted on it
painted = [Point(x, y) for x, y, _ in D["stalls"]]
stalls_on = lambda f: sum(f.contains(q) for q in painted)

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
            print("stalls: the model says", stalls, "for the two-level deck, painted on its open level", stalls_on(p["foot"]))
        elif stalls_on(p["foot"]):
            rec["stalls"] = stalls_on(p["foot"])  # on every level
        rec["foot"] = rings(p["foot"])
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
    if stalls_on(f):
        out[-1]["stalls"] = stalls_on(f)
    feet.append(f)

# --- the original lots, traced from the user's regulating plan by trace_lots.py ---
ground = box(*D["base"])
lots = [(l["zone"], Polygon(l["p"])) for l in json.loads((ROOT / "data/merrick-lots.json").read_text())]
# the plan runs a little past the north edge of the model, so the lots there end at the edge
lots = [(z, max(polys(g.intersection(ground)), key=lambda q: q.area)) for z, g in lots if g.intersection(ground).area > 300]
for rec, f in zip(out, feet):
    # a building stands on a lot when it covers a fair part of it, or when a fair part of the building is there
    share = [(f.intersection(g).area, k) for k, (_, g) in enumerate(lots) if f.intersects(g)]
    rec["on"] = [k for a, k in share if a > ON_LOT * min(f.area, lots[k][1].area)] or [k for a, k in sorted(share)[-1:]]
    # its zone in the plan is the one under most of it
    zones = Counter()
    for part, k in share:
        zones[lots[k][0]] += part
    if zones:
        rec["z"] = zones.most_common(1)[0][0]
print("original lots", len(lots), "| off the plan:", [r["n"] for r in out if not r["on"]], "| lots under each:", dict(Counter(len(r["on"]) for r in out)))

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
print("trees left out under squared corners:", sum(1 for x in trees if x[2] < 3 and built.buffer(-2).contains(Point(x[0], x[1]))))
trees = [x for x in trees if x[2] >= 3 or not built.buffer(-2).contains(Point(x[0], x[1]))]
print("trees left out of the new streets:", len(D["trees"]) - len(trees))
paint = {k: unary_union([solid(pairs(f)).buffer(PAINT_EXTRA, join_style=2) for f in fs]) for k, fs in D["paint"].items()}

# --- lots with no new building: what is left of each one beside streets, sidewalks and everything that stays ---
shadow = lambda fs: unary_union([q for q in (Polygon([p[:2] for p in zip(f[::3], f[1::3], f[2::3])]).buffer(0) for _, f in fs) if q.area > 1])
busy = unary_union([shadow(v) for v in D["solids"].values()] + [f.buffer(1, join_style=2) for f in feet] + [land[k] for k in ("road", "paving", "brick", "bike")])
used = {k for r in out for k in r["on"]}
spots = [box(*(c / 10 for c in h[:4])) for h in houses]
opened = []
for k, (z, g) in enumerate(lots):
    if k in used or z not in OPEN_ZONES:
        continue
    f = g.difference(busy).buffer(-NARROW / 2, join_style=2).buffer(NARROW / 2, join_style=2).intersection(g).difference(busy)
    f = max(polys(f) or [Polygon()], key=lambda q: q.area)
    if f.area < OPEN_LEAST:
        print(f"  no room on lot {k} ({z}): {round(f.area)} of {round(g.area)} sq ft")
        continue
    f = Polygon(f.exterior).simplify(2) if Polygon(f.exterior).area < 1.02 * f.area else f.simplify(2)
    c = place(f.centroid.coords[0])
    there = [i for i, h in enumerate(spots) if h.intersection(g).area > HOUSE_ON * h.area]
    opened.append({"n": "Original lot", "open": 1, "min": round(walk(Point(c[0] / FT, c[1] / FT)), 1), "h": 0, "fl": 0, "s": [], "foot": rings(f), "z": z, "houses": there, "on": [k]})
    feet.append(f)
out += opened
print("open lots", len(opened), dict(Counter(r["z"] for r in opened)), "| sq ft", round(sum(f.area for f in feet[-len(opened):])), "| houses on them", len({i for r in opened for i in r["houses"]}))



def side_by_side(feet, first=0, done=0):
    """Pairs of feet that can be combined, with the strip between them. first: the number of feet[0]. done: feet already paired with each other."""
    links = []
    for i, j in combinations(range(len(feet)), 2):
        if j < done:
            continue
        gap = feet[i].distance(feet[j])
        if gap <= ALLEY and feet[i].buffer(gap + 1).intersection(feet[j]).area >= SIDE_BY_SIDE:
            # the strip between them, running a little into both so the two join cleanly
            r = gap + 0.6
            strip = feet[i].buffer(r, join_style=2).intersection(feet[j].buffer(r, join_style=2))
            strip = strip.intersection(closed(feet[i].union(feet[j]), gap / 2 + 0.3))
            if not any(strip.intersection(f).area > SLIVER for k, f in enumerate(feet) if k not in (i, j)):
                links.append([i + first, j + first, rings(strip, 1, 0)])
    return links


# --- the lots under the proposed buildings, for when the board is cleared. Nothing proposed stands in the way there ---
# the model paints the ground under decks and parking like a street. What is left beside the buildings is too thin to be one
street_only = land["road"].difference(unary_union([f.buffer(12, join_style=2) for f in feet[: len(out) - len(opened)]]).difference(street)).buffer(-8, join_style=2).buffer(8, join_style=2)
street_only = unary_union([q for q in polys(street_only) if q.area > 20000]).union(street)
curbs = unary_union([street_only, land["bike"], land["brick"], walks, land["paving"].intersection(street_only.buffer(SIDEWALK)), *[shadow(v) for v in D["solids"].values()]])


def ground_of(g):
    """What can be built on in one lot: all of it that is not a street or a sidewalk, or too narrow."""
    f = g.difference(curbs).buffer(-NARROW / 2, join_style=2).buffer(NARROW / 2, join_style=2).intersection(g).difference(curbs)
    return max(polys(f) or [Polygon()], key=lambda q: q.area)


# the parks along Sunrise. Their own paths go when something is built there
for name, spot in PARKS.items():
    k = next(i for i, (_, g) in enumerate(lots) if g.contains(Point(spot)))
    f = ground_of(lots[k][1]).simplify(2)
    c = place(f.centroid.coords[0])
    opened.append({"n": name, "open": 1, "park": 1, "min": round(walk(Point(c[0] / FT, c[1] / FT)), 1), "h": 0, "fl": 0, "s": [], "foot": rings(f), "z": lots[k][0], "houses": [], "on": [k]})
    out.append(opened[-1])
    feet.append(f)
    print(f"{name}: {round(f.area)} of {round(lots[k][1].area)} sq ft can be built on")
links = side_by_side(feet)
sites, site_feet = [], []
for k in sorted(used):
    z, g = lots[k]
    if z not in OPEN_ZONES:
        continue
    f = ground_of(g)
    if f.area < OPEN_LEAST:
        print(f"  no room on lot {k} ({z}) on a cleared board: {round(f.area)} of {round(g.area)} sq ft")
        continue
    f = Polygon(f.exterior).simplify(2) if Polygon(f.exterior).area < 1.02 * f.area else f.simplify(2)
    c = place(f.centroid.coords[0])
    there = [i for i, h in enumerate(spots) if h.intersection(g).area > HOUSE_ON * h.area]
    sites.append({"min": round(walk(Point(c[0] / FT, c[1] / FT)), 1), "foot": rings(f), "z": z, "houses": there, "on": [k]})
    site_feet.append(f)
print("lots under the buildings", len(sites), dict(Counter(s["z"] for s in sites)), "| sq ft", round(sum(f.area for f in site_feet)))
site_links = side_by_side(feet[len(out) - len(opened) :] + site_feet, len(out) - len(opened), len(opened))
# where a building or parking can be stretched to: every lot and the alleys between them, up to the streets and sidewalks
room = unary_union(feet[len(out) - len(opened) :] + site_feet)
room = room.buffer(ALLEY / 2, join_style=2).buffer(-ALLEY / 2, join_style=2).difference(curbs).buffer(-1, join_style=2).buffer(1, join_style=2)

flat3 = lambda f: [t(c) for c in f]
data = {
    "turn": {"a": round(a, 5), "x": round(tx, 1), "y": round(ty, 1)},
    "base": [t(c) for c in base],
    "buildings": out,
    "links": links,
    # numbered after the buildings
    "sites": sites,
    "siteLinks": site_links,
    "room": rings(room, 100, 0.5),
    "lots": [{"z": z, "p": [t(c) for q in g.exterior.coords[:-1] for c in q]} for z, g in lots],
    "houses": [c for h in houses for c in h],
    "land": {k: rings(g, 40, 0.5) for k, g in land.items()},
    "paint": {k: rings(g, 1, 0.25) for k, g in paint.items()},
    "solids": {k: [[m, flat3(f)] for m, f in v] for k, v in D["solids"].items()},
    "trees": [c for x, y, z, s, h in trees for c in (round(x), round(y), round(z), t(s), t(h))],
}
(ROOT / "src/data/design.json").write_text(json.dumps(data, separators=(",", ":")))

print(f"fit: turned {math.degrees(a):.2f} degrees, {sum(g < 15 for g in gaps)} of {len(gaps)} houses within 15 ft, middle gap {gaps[len(gaps) // 2]:.1f} ft")
print("house boxes", len(boxes), "sq ft", round(sum((k[2] - k[0]) * (k[3] - k[1]) for k in boxes)), "drawn", len(houses), "| trees", len(trees), "| buildings", sum(1 for r in out if r["s"] and not r.get("deck")), "| decks", sum(1 for r in out if r.get("deck")), "| surface lots", len(D["parking"]), "| open lots", len(opened), "| side by side", len(links))
print("floor counts against the model:", dict(check))
print("sizes KB", {k: round(len(json.dumps(v, separators=(",", ":"))) / 1024) for k, v in data.items()})
for r in out:
    print(f'  {r["n"]:28} {r["min"]:5} min  {r["h"] / 10:6} ft  {r["fl"]} floors', "deck" if r.get("deck") else "", r.get("stalls", ""))
