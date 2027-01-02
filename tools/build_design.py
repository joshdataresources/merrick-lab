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

import numpy as np
import shapely
from shapely import affinity, set_precision
from shapely.geometry import LineString, MultiLineString, MultiPolygon, Point, Polygon, box
from shapely.ops import linemerge, nearest_points, unary_union
from shapely.strtree import STRtree

from corners import round_off
from fit_lots import fit, REACH, street_edge
from walking import FT, ROOT, raw as rhino, walk

# --- choices, all in one place -------------------------------------------------------------------
FIT_START = (math.radians(17), (-23, -328), (-54, 177))  # a first guess, then fitted: turn, design point, map point
REAL_FLOOR = 7        # ft. A layer lower than this is a roof step or an attic, not a floor to count
SLIVER = 25           # sq ft. Smaller leftovers between two floor outlines are dropped
# the design's own roads, from end to end, for centerlines(). Their middle and width are measured
ROADS = [((-1852, -493), (2210, -493)), ((-1852, 770), (2210, 770)), ((-545, 340), (-22, 340)), ((-388, -12), (-22, -12)), ((-1852, -152), (-22, -152)), ((-1852, -303), (1900, -303)), ((-22, 117), (696, 117)), ((-22, -834), (650, -834)), ((-615, 142), (-388, 142)), ((-22, -1742), (-22, 1386)), ((-388, -152), (-388, 340)), ((696, -1742), (696, 1386)), ((-720, -303), (-720, -152)), ((-720, -152), (-400, 770))]
BACK = (13, 2.2)      # ft. How far past its lot line the back of the main park is looked for, and how far it moves in to stand on it
DEEP = (20, 6, 26)    # ft. In the main park a floor under 20 ft with ground 6 ft or more over it is buried, and so is a wall up to 26 ft with ground on both sides
LOW = 12.4            # ft. The floor between the two levels of parking under it: over the way in, which is 11.8 ft high
DROP, POST = 4, 8     # ft. A railing goes where the main park drops by more than this, with a post about every 8 ft as in the model
YARD_GAP = 3          # ft. From a tree that goes into a yard to the street, a sidewalk or a driveway
SCHOOL_GAP = 4        # ft. Between the school and its lot line where the lot was grown to hold all of it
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
RAMP = 36             # ft. Openings in a deck up to this wide are for its ramp. The outline closes over them and the opening is kept apart
# The openings themselves, measured in the plates of the two decks that have one: x0, y0, x1, y1, and 1 where the top level has it too
RAMPS = {"Two-level": (307, 209, 336, 400, 1), "Parking 2": (-202, 61, -174, 267, 0)}
# Buildings are drawn as simple boxes. The detail belongs in a dynamic massing tool
JOG = 3               # ft. Window bays, piers and steps in a wall up to twice this deep are drawn straight
CUT = 50              # ft. A corner cut off at an angle, up to this long, is squared
SMALL = 6000          # sq ft. A building this small has full floors all the way up, with no partial top floors
ON_LOT = 0.2          # share of a lot, or of a building, that counts as standing on it
# The two parks between the tracks and Sunrise Hwy can be built on too (the user, 2026-12-16), each by a point in it
PARKS = {"Park along Sunrise": (1250, -390), "Festival area": (-650, -390)}
LONG_GARAGE = (-1316, -230)  # the long garage by the tracks runs 600 ft past the west edge of the plan. So does its lot
MAIN_PARK = (415, -90)  # a point in the main park, the one area that is protected (the user, 2026-12-20)
EDGE = 72             # ft. Half the widest street that the line around the transect runs across: Sunrise Hwy with its sidewalks is 142 ft
# what the existing buildings are, each by a point in it. src/look/landmarks.js draws them after the user's pictures (2026-12-27)
NAMED = {"school": (125, 1100), "clinic": (-200, -625), "plain": (-270, 860), "chapel": (-412, 830), "firehouse": (-420, 480), "church": (-495, 890), "library": (100, -960)}
STAY_GAP = 1          # ft. Parts of an existing building closer than this are one building
HOUSE_ON = 0.25       # share of a house on a lot that makes it stand in the way
LIBRARY_LOT = (30, -817, 166, -700)  # the parking lot beside the library. The model paints it like a street and joins it to one
# --- what the user marked on pictures of the board (2026-12-27): "Open the closed roads, fill in the sidewalk gaps" ---
NARWOOD = (0, -855, 52, -817)  # x0, y0, x1, y1. Narwood Ave stopped 45 ft short of Merrick Ave. It is open there in the user's picture
# where the drive in front of the school meets the avenue. The model has its ways in 90 ft farther north, where the T3 lots are now, and at its south end
SCHOOL_DRIVE = [(0, 881, 40, 910), (0, 1138, 40, 1166)]
CURVE = 4             # ft. How far the curb opens on both sides of a way in
# asphalt that went into the sidewalk and led nowhere, or left none
NOTCHES = [(-64, -624, -47.2, -600), (398, -284.6, 468, -254), (720, 789.6, 728, 1386), (-712, -285.5, -705.8, -171.2)]
BARE = [(650, -494, 663, -482), (729, -505, 743, -494)]  # grass in the middle of a crossing
BIKE_GAPS = [(-59, -624, -49, -600), (5, 1228, 14, 1259)]  # and the bike path is in one piece again there
# the library's parking in the user's picture: two rows across Narwood Ave with grass between, and a few spaces beside the building.
# Each row: the way a car points, its middle, and from where to where. A picture, not a count
SPACES = [((0, 1), -748, 40.5, 94.5), ((0, 1), -748, 103.5, 157.5), ((0, -1), -792, 42, 69), ((0, -1), -792, 94, 139), ((1, 0), 151.5, -936, -891)]
SPACE_WIDE, SPACE_DEEP, LINE = 9, 18, 0.6  # ft. As in src/layout/stalls.js
ISLANDS = [(94.5, -757, 103.5, -738), (72, -802, 92, -783)]
ARROWS = [(-90, 124, -765), (90, 112, -775), (180, 146, -796), (0, 155.5, -798), (180, 146, -872), (0, 156, -872)]  # turned so many degrees from straight up, and where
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
        rec.update({"ramp": r for k, r in RAMPS.items() if k in p["name"]})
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
# one tree at the west edge hangs 87 ft up in the model, higher than anything a tree could stand on there, so it goes on the ground
trees = [[*x[:2], 0, *x[3:]] if x[2] > 40 else x for x in trees]
print("trees left out of the new streets:", len(D["trees"]) - len(trees))
paint = {k: unary_union([solid(pairs(f)).buffer(PAINT_EXTRA, join_style=2) for f in fs]) for k, fs in D["paint"].items()}

# --- the buildings that stay, one by one, so one can go when its lot is built on ---
shadow = lambda fs: unary_union([q for q in (Polygon([p[:2] for p in zip(f[::3], f[1::3], f[2::3])]).buffer(0) for _, f in fs) if q.area > 1])
stays = []
for key in ("stay", "library", "park"):
    fs = D["solids"][key]
    grounds = polys(shadow(fs).buffer(STAY_GAP))
    if key == "park":
        # the main park, and the small one at the corner of Merrick Ave. Each is drawn in pieces
        grounds = [unary_union([q for q in grounds if (q.centroid.x > 0) == main]) for main in (True, False)]
    held = [[] for _ in grounds]
    for m, f in fs:
        c = LineString(list(zip(f[::3], f[1::3]))).centroid
        held[min(range(len(grounds)), key=lambda i: grounds[i].distance(c))].append([m, f])
    for g, f in zip(grounds, held):
        if f:
            stays.append({"key": key, "ground": unary_union([g.buffer(-STAY_GAP)]), "faces": f})
stays = [s for s in stays if s["ground"].area > 100]

# --- the lots in the user's regulating plan, fitted to the streets block by block (read_plan.py, fit_lots.py) ---
# the model paints the ground under decks and parking like a street. What is left beside the buildings is too thin to be one
street_only = land["road"].difference(unary_union([f.buffer(12, join_style=2) for f in feet]).difference(street)).buffer(-8, join_style=2).buffer(8, join_style=2)
street_only = unary_union([q for q in polys(street_only) if q.area > 20000]).union(street).difference(box(*LIBRARY_LOT))
tracks = shadow(D["solids"]["rail"])
hard = unary_union([street_only, land["bike"], tracks]).buffer(0.3, join_style=2)
plan = json.loads((ROOT / "data/merrick-lots.json").read_text())
blocks = [Polygon(b["block"]) for b in plan["blocks"]]
grounds, jogs = street_edge(frame, hard, land["paving"], street_only, unary_union(blocks))
fitted, skipped = fit(blocks, [[(l, max(polys(solid(l["p"])), key=lambda q: q.area)) for l in b["lots"]] for b in plan["blocks"]], grounds, [Point(LONG_GARAGE)], lambda a, b: a["zone"] == b["zone"])
print("the back of the sidewalk:", len(grounds), "outlines. Straightened:", len(jogs), "jogs")
for at, d, l in jogs:
    print(f"  at {at}, {d} ft deep, {l} ft long")
print("plan blocks with no ground in the design:", [round(c) for i in skipped for c in Polygon(plan["blocks"][i]["block"]).centroid.coords[0]])
spots = [box(*(c / 10 for c in h[:4])) for h in houses]
lots, tiles = [], []
MAIN = next(g for l, _, g in fitted if g.contains(Point(MAIN_PARK)))
assert next(l for l, _, g in fitted if g is MAIN)["zone"] == "park"
for l, block, g in fitted:
    c = place(g.centroid.coords[0])
    park = next((n for n, at in PARKS.items() if g.contains(Point(at))), None)
    rec = {"z": l["zone"], "b": block, "min": round(walk(Point(c[0] / FT, c[1] / FT)), 1), "p": [t(v) for q in list(g.exterior.coords)[:-1] for v in q]}
    there = [i for i, h in enumerate(spots) if h.intersection(g).area > HOUSE_ON * h.area]
    here = [i for i, s in enumerate(stays) if s["ground"].intersection(g).area > HOUSE_ON * s["ground"].area]
    name = park or (l["name"][:1] + l["name"][1:].lower() if l["name"] else None)
    lots.append({**rec, **({"h": there} if there else {}), **({"s": here} if here else {}), **({"n": name} if name else {}), **({"park": 1} if park else {}), **({"main": 1} if g is MAIN else {})})
    tiles.append(g)


def whole_school():
    """The School lot, grown to all the ground of its school (the user, 2026-12-22). In the plan four T3 lots on Merrick Ave
    and the corner of a T2 lot run under the north wing. The T3 lots keep their front on the avenue, up to the school, in
    four equal parts. No lot is added or taken out, so every lot keeps its number."""
    at = next(k for k, l in enumerate(lots) if l.get("n") == "School")
    wing = stays[lots[at]["s"][0]]["ground"]
    # the wing past the lot, and the lots under it
    past = wing.difference(box(*tiles[at].bounds)).bounds
    under = [k for k, g in enumerate(tiles) if k != at and g.intersection(wing).area > 1]
    front = sorted((k for k in under if lots[k]["z"] == "T3"), key=lambda k: tiles[k].centroid.y)
    west, top, east = wing.bounds[0] - SCHOOL_GAP, past[3] + SCHOOL_GAP, past[2] + SCHOOL_GAP
    t3 = unary_union([tiles[k] for k in front])
    x0, y0, x1, y1 = t3.bounds
    ground = box(west, y0, east, top)
    back = t3.difference(box(x0 - 1, y0 - 1, west, y1 + 1))
    strip = t3.difference(back)
    # a band behind the school goes to the T3 lot north of it
    band = back.difference(box(x0 - 1, y0 - 1, x1 + 1, top))
    north = max((k for k, l in enumerate(lots) if l["z"] == "T3" and k not in front), key=lambda k: tiles[k].buffer(1).intersection(band).area)
    new = {at: unary_union([tiles[at], back.difference(band), ground]), north: unary_union([tiles[north], band])}
    for k in under:
        if k not in front:
            new[k] = tiles[k].difference(ground)
    n = len(front)
    for i, k in enumerate(front):
        new[k] = strip.intersection(box(x0 - 1, y0 + (y1 - y0) * i / n, west + 1, y0 + (y1 - y0) * (i + 1) / n))
    for k, g in new.items():
        g = set_precision(g.buffer(0.05, join_style=2).buffer(-0.05, join_style=2), 0.1)
        g = max(polys(g), key=lambda q: q.area)
        print("  lot", k, lots[k]["z"], round(tiles[k].area), "to", round(g.area), "sq ft")
        tiles[k] = Polygon(g.exterior)
        lots[k]["p"] = [t(v) for q in list(tiles[k].exterior.coords)[:-1] for v in q]


print("the whole school on its lot:")
whole_school()


def open_narwood():
    """Narwood Ave runs into Merrick Ave. The lot on its corner went around the end of the street, so it loses that arm."""
    global street_only
    at = Point(NARWOOD[0] + 40, NARWOOD[1] + 10)
    k = next(k for k, g in enumerate(tiles) if g.contains(at))
    row = max(y for x, y in tiles[k].exterior.coords if y < NARWOOD[3] + 20)  # where the lots beside it end
    arm = box(NARWOOD[0], NARWOOD[1], NARWOOD[2] - 2, row)
    was = tiles[k].area
    tiles[k] = max(polys(tiles[k].difference(arm).simplify(0.05)), key=lambda q: q.area)
    lots[k]["p"] = [t(v) for q in list(tiles[k].exterior.coords)[:-1] for v in q]
    i = next(i for i, g in enumerate(grounds) if g.contains(at))
    grounds[i] = max(polys(grounds[i].difference(arm).simplify(0.05)), key=lambda q: q.area)
    street_only = street_only.union(box(*NARWOOD))
    print("  lot", k, lots[k]["z"], round(was), "to", round(tiles[k].area), "sq ft, as Narwood Ave runs on to Merrick Ave")


open_narwood()
tree = STRtree(tiles)
for rec, f in zip(out, feet):
    # a building stands on a lot when it covers a fair part of it, or when a fair part of the building is there
    share = [(f.intersection(tiles[k]).area, int(k)) for k in tree.query(f)]
    rec["on"] = sorted(k for a, k in share if a > ON_LOT * min(f.area, tiles[k].area)) or [k for a, k in sorted(share)[-1:]]
    # its zone in the plan is the one under most of it
    zones = Counter()
    for part, k in share:
        zones[lots[k]["z"]] += part
    if zones:
        rec["z"] = zones.most_common(1)[0][0]
print("lots", len(lots), dict(Counter(l["z"] for l in lots)), "| off the plan:", [r["n"] for r in out if not r["on"]])
print("existing buildings:", [(s["key"], round(s["ground"].area), [k for k, l in enumerate(lots) if i in l.get("s", [])]) for i, s in enumerate(stays)])
# the thick line around the transect in the plan, around the same lots here and the streets between them
inner = unary_union([Polygon(i).buffer(0) for i in plan["inner"]])  # the line is drawn as a ring, and what it closes in is the transect
within = unary_union([g for (l, _, _), g in zip(fitted, tiles) if inner.contains(solid(l["p"]).representative_point())])
wide = lambda g, d: g.buffer(d, join_style=2, mitre_limit=3)
edge = unary_union([Polygon(q.exterior) for q in polys(wide(wide(within, EDGE), 8 - EDGE))])
print("lots inside the transect:", sum(1 for l, _, _ in fitted if inner.contains(solid(l["p"]).representative_point())), "in", len(polys(edge)), "pieces")

# --- the ground as the board shows it: streets, one clean sidewalk up to the lots, and nothing left over from the model on a lot that can be built on ---
OPEN = ("T2", "public", "park", "church")  # lots that keep the paths and paving drawn on them
# without hairlines. One piece at a time: all of them together in one buffer lost the sidewalk around two blocks
tidy = lambda g: unary_union([q for p in polys(g) for q in polys(p.buffer(-0.3, join_style=2).buffer(0.3, join_style=2)) if q.area > 1])
cut = lambda a, b: shapely.difference(set_precision(a, 0.1), set_precision(b, 0.1), grid_size=0.1)
build_on = unary_union([g for l, g in zip(lots, tiles) if l["z"] not in OPEN or l.get("main")])
every = set_precision(unary_union(tiles), 0.1)
edges = unary_union(grounds)
core = unary_union([street_only, land["bike"]]).intersection(frame)
# everything between a street and the lots beside it is sidewalk
beside = [q for q in polys(cut(edges.buffer(REACH, join_style=2, mitre_limit=2).intersection(street_only.buffer(REACH)).intersection(frame), unary_union([core, edges, tracks, land["brick"]]))) if q.distance(edges) < 1]
raw = land
walk = cut(unary_union([raw["paving"].difference(edges), raw["road"].difference(edges).difference(street_only), *beside]).buffer(0.2, join_style=2), unary_union([core, every]))
land = {
    "road": cut(core.difference(raw["bike"]), every),  # streets
    "drive": cut(raw["road"].intersection(edges), build_on),  # driveways and parking on the lots that keep theirs
    "walk": cut(tidy(walk).simplify(0.1), unary_union([core, every, edges])),
    "paving": cut(raw["paving"].intersection(edges), build_on),
    "brick": raw["brick"],
    "bike": raw["bike"],
}
assert land["walk"].area > 0.99 * walk.area, "a piece of sidewalk got lost"


def mend():
    """Opens the ends of the school's drive, and closes the holes in the sidewalk and in the bike path."""
    fine = lambda g: set_precision(g, 0.1)
    opened = lambda x0, y0, x1, y1: Polygon([(x0, y0 - CURVE), (EDGE_OF_AVE, y0 - CURVE), (EDGE_OF_AVE + CURVE, y0), (x1, y0), (x1, y1), (EDGE_OF_AVE + CURVE, y1), (EDGE_OF_AVE, y1 + CURVE), (x0, y1 + CURVE)])
    # the curb of the avenue, on the side of the school
    EDGE_OF_AVE = land["road"].intersection(box(-20, 1000, 40, 1010)).bounds[2]
    ways_in = unary_union([opened(*b) for b in SCHOOL_DRIVE]).difference(every)
    holes = unary_union([box(*b) for b in NOTCHES]).intersection(land["road"])
    bike = []
    for b in BIKE_GAPS:
        # as wide as the path on both sides of the gap
        x0, _, x1, _ = land["bike"].intersection(box(b[0], b[1] - 9, b[2], b[3] + 9)).bounds
        bike.append(box(x0, b[1], x1, b[3]))
    land["bike"] = fine(unary_union([land["bike"], *bike]).difference(ways_in))
    land["road"] = fine(land["road"].difference(holes).union(ways_in))
    # one street stopped a little before the edge of the board
    end = [box(*b) for b in BARE] + [box(2205, 751.8, 2210, 789.6)]
    land["road"] = fine(land["road"].union(end.pop()))
    land["walk"] = cut(unary_union([land["walk"], holes, *end]).buffer(0.1, join_style=2), unary_union([land["road"], land["bike"], land["brick"], every, edges]))
    # the library's parking has grass in it
    grass = unary_union([box(*b) for b in ISLANDS])
    path = box(70, -784, 94, -770)  # and the path from the library ends at the row, not in the way of the cars
    land["drive"], land["paving"] = fine(land["drive"].difference(grass)), fine(land["paving"].difference(path.intersection(box(*LIBRARY_LOT))))
    # no tree stands in a way in: it goes to the next place along the curb
    for x in trees:
        for x0, y0, x1, y1 in SCHOOL_DRIVE:
            if x0 < x[0] < x1 and y0 - CURVE < x[1] < y1 + CURVE and x[2] < 3:
                print("  a street tree moved from", (round(x[0]), round(x[1])), "to", round(y1 + CURVE + 6))
                x[1] = y1 + CURVE + 6
    print("sidewalk filled in:", round(holes.area), "sq ft. Ways in to the school:", len(polys(ways_in)))


mend()
inside = {k: g.intersection(build_on) for k, g in {"road": raw["road"], "paving": raw["paving"], **paint}.items()}
paint = {k: g.difference(build_on) for k, g in paint.items()}


def markings():
    """Lines around the library's parking spaces and arrows in between, and crossings where Narwood Ave and the school's drive
    cross the sidewalk. Returns the shapes for the parking and its spaces: each its middle and the way a car points."""
    arrow = next(p for p in polys(paint["white"].intersection(box(-19, -715, -10, -695))))
    arrow = affinity.translate(arrow, -arrow.envelope.centroid.x, -arrow.envelope.centroid.y)
    lines, at = [], []
    for (dx, dy), mid, a, b in SPACES:
        n = round((b - a) / SPACE_WIDE)
        for i in range(n + 1):
            c = a + i * SPACE_WIDE
            lines.append(box(c - LINE / 2, mid - SPACE_DEEP / 2, c + LINE / 2, mid + SPACE_DEEP / 2) if dy else box(mid - SPACE_DEEP / 2, c - LINE / 2, mid + SPACE_DEEP / 2, c + LINE / 2))
            if i < n:
                at.append((c + SPACE_WIDE / 2, mid, dx, dy) if dy else (mid, c + SPACE_WIDE / 2, dx, dy))
    lines += [affinity.translate(affinity.rotate(affinity.scale(arrow, 0.62, 0.62, origin=(0, 0)), -turned, origin=(0, 0)), x, y) for turned, x, y in ARROWS]
    # bars like those of the crossing at the library, with a line where cars stop
    bars = [box(10.6, y, 21.4, y + 2.8) for y in [NARWOOD[1] + 0.8 + 4 * i for i in range(9)]] + [box(26, -834, 27.2, -818.5)]
    for _, y0, _, y1 in SCHOOL_DRIVE:
        n = int((y1 - y0 - 2) // 4)
        first = (y0 + y1 - 4 * n + 1.2) / 2
        bars += [box(16, first + 4 * i, 26, first + 4 * i + 2.8) for i in range(n)]
    paint["white"] = unary_union([paint["white"], *bars])
    return lines, at


spaces_drawn, spaces_at = markings()
print("the library's parking:", len(spaces_at), "spaces drawn")


def centerlines():
    """The middle of every street, for the cars and the people that only make the board look alive. The design's own roads are
    followed from a point on each of them, and the neighborhood streets are the lines they were made from. Returns
    [(line, width)], cut where they meet."""
    paved = unary_union([land["road"], land["bike"]]).buffer(0.5, join_style=2)
    found = []
    for p, q in ROADS:
        p, q = np.array(p, float), np.array(q, float)
        run = float(np.hypot(*(q - p)))
        u = (q - p) / run
        n = np.array([-u[1], u[0]])
        off, wide = [], []
        for k in range(5, int(run), 10):
            at = p + u * k
            across = LineString([at - n * 70, at + n * 70]).intersection(paved)
            here = next((g for g in getattr(across, "geoms", [across]) if g.length > 0 and g.distance(Point(at)) < 8), None)
            if here is not None and here.length < 130:  # wider than that is a crossing
                off.append(float((np.array(here.centroid.coords[0]) - at) @ n))
                wide.append(here.length)
        d = n * float(np.median(off))
        found.append((LineString([p + d, q + d]).intersection(frame), float(np.median(wide))))
    main = unary_union([l.buffer(6) for l, _ in found])
    small = [(l, STREET_FT) for l in lines_of(linemerge(unary_union(streets + joins))) if l.length > 60 and l.intersection(main).length < 0.6 * l.length]
    every = found + small
    # an end that stops short of another street runs on into its middle
    out = []
    for i, (l, w) in enumerate(every):
        pts = list(l.coords)
        for k in (0, -1):
            e = Point(pts[k])
            near = min((o for j, (o, _) in enumerate(every) if j != i), key=lambda o: o.distance(e))
            if 0.01 < near.distance(e) < 60:
                pts[k if k == 0 else len(pts) - 1] = nearest_points(near, e)[0].coords[0]
        out.append((LineString(pts).simplify(1), w))
    parts = []
    whole = unary_union([l for l, _ in out])
    for l in lines_of(whole):
        if l.length > 25:
            m = l.interpolate(0.5, normalized=True)
            parts.append((l, max((w for o, w in out if o.distance(m) < 1), default=STREET_FT)))
    return parts


def beside(line, width):
    """The widest sidewalk on each side of a piece of street, as [from, to] in ft from its middle: [right, left], or None."""
    ends = min(40, line.length / 4)
    part = LineString([line.interpolate(ends + (line.length - 2 * ends) * k / 20) for k in range(21)])
    walks = land["walk"].union(land["brick"])
    out = []
    for side in (-1, 1):
        best = run = None
        for d in range(math.ceil(width / 2) + 1, math.ceil(width / 2) + 35):
            at = part.offset_curve(side * d)
            on = not at.is_empty and at.intersection(walks).length > 0.8 * at.length
            run = None if not on else [run[0], d] if run else [d, d]
            if run and (best is None or run[1] - run[0] > best[1] - best[0]):
                best = run
        out.append(best if best and best[1] - best[0] >= 2 else None)
    return out


ways = [(l, w, beside(l, w)) for l, w in centerlines()]
print("centerlines:", len(ways), "pieces,", round(sum(l.length for l, _, _ in ways)), "ft,", sum(1 for _, _, s in ways for q in s if q), "sidewalks")

# the corners get round, with ramps (the user, 2027-01-01). All of it is in corners.py
trees = [list(x) for x in trees]
asphalt = land["road"]
land, ramps = round_off(land, paint["white"], ways, [(-4, y0 - 21, 14, y1 + 25) for _, y0, _, y1 in SCHOOL_DRIVE], frame, unary_union([every, edges]), trees)
paint = {k: g.difference(unary_union([asphalt.difference(land["road"]), land["ramp"]]).buffer(0.1)) for k, g in paint.items()}  # no line of the street goes on over a curb


def trim(faces, lot):
    """Faces of a park, cut off where its lot ends."""
    out = []
    for m, f in faces:
        pts = list(zip(f[::3], f[1::3], f[2::3]))
        flat = Polygon([p[:2] for p in pts]).buffer(0)
        if flat.area < 0.5:  # a wall
            if lot.buffer(0.5).contains(LineString([p[:2] for p in pts]).centroid):
                out.append([m, f])
            continue
        if lot.contains(flat):
            out.append([m, f])
            continue
        # the plane through the face gives the height of its new corners
        a0 = np.array(pts)
        k, *_ = np.linalg.lstsq(np.c_[a0[:, :2], np.ones(len(a0))], a0[:, 2], rcond=None)
        out += [[m, [c for x, y in list(q.exterior.coords)[:-1] for c in (x, y, float(k @ (x, y, 1)))]] for q in polys(flat.intersection(lot)) if q.area > 0.5]
    return out


def stretch(s, lot):
    """The main park, as drawn, is smaller than its lot in the plan. The user wants it to take up its lot (2026-12-20), so its
    drawing and its trees are stretched to the lot, each way on its own, with the corner at the station where it was."""
    global trees
    (px0, py0, px1, py1), (lx0, ly0, lx1, ly1) = s["ground"].intersection(lot).bounds, lot.bounds
    m = [(lx1 - lx0) / (px1 - px0), 0, 0, (ly1 - ly0) / (py1 - py0), lx0 - px0 * (lx1 - lx0) / (px1 - px0), ly0 - py0 * (ly1 - ly0) / (py1 - py0)]
    to = lambda x, y: (m[0] * x + m[4], m[3] * y + m[5])
    drawn = s["ground"].buffer(1)
    trees = [[*to(x[0], x[1]), *x[2:]] if drawn.contains(Point(x[0], x[1])) else x for x in trees]
    s["faces"] = [[k, [c for x, y, z in zip(f[::3], f[1::3], f[2::3]) for c in (*to(x, y), z)]] for k, f in s["faces"]]
    s["ground"] = affinity.affine_transform(s["ground"], m)
    print("main park stretched to its lot:", round(m[0], 3), "wide and", round(m[3], 3), "deep")


def fronts(faces, lot):
    """The back of the main park, which stands 1 to 11 ft past its lot line in the model: the wall with the way in for cars, the
    terrace with its own wall over the sidewalk, and the posts beside the way in. All of it moves in as one, so the wall is on
    the lot line. The sidewalk under it is the board's own."""
    x0, y0, x1, _ = lot.bounds
    out = []
    for m, f in faces:
        x, y, z = f[::3], f[1::3], f[2::3]
        if max(y) < y0 and min(y) > y0 - BACK[0] and max(z) > 2:
            out.append([m or "paving", [c for a, b, h in zip(x, y, z) for c in (min(x1, max(x0, a)), b + BACK[1], h)]])
    # one of the two posts has no outer side in the model, so one would see into it from beside it
    span = lambda f, k: (min(f[k::3]), max(f[k::3]))
    sides = [f for _, f in out if span(f, 0)[1] - span(f, 0)[0] < 0.3 and span(f, 2)[0] < 1 and span(f, 2)[1] > 10]
    posts = [f for _, f in out if span(f, 1)[1] - span(f, 1)[0] < 0.1 and span(f, 1)[0] < y0 - 3 and 0.5 < span(f, 0)[1] - span(f, 0)[0] < 3 and span(f, 2)[0] < 1]
    for a, b in {span(f, 0) for f in posts}:
        y, top = posts[0][1], max(span(f, 2)[1] for f in posts)
        for x in (a, b):
            if not any(abs(span(f, 0)[0] - x) < 0.3 for f in sides):
                print("a post at the back of the main park gets the side it has not got in the model, at", round(x, 1))
                out.append(["paving", [x, y, 0.7, x, y0, 0.7, x, y0, top, x, y, top]])
    return out


def under(faces, lot):
    """What is buried in the main park: a floor far under another one, or a wall with higher ground on both sides. The parking is
    there. Gives the faces without it, and the ground that is high enough for two levels of parking: [outline, its lowest ft]."""
    flat, planes = [], []
    for _, f in faces:
        pts = np.array(f).reshape(-1, 3)
        q = Polygon(pts[:, :2]).buffer(0)
        if q.area > 0.5:
            flat.append(q)
            planes.append(np.linalg.lstsq(np.c_[pts[:, :2], np.ones(len(pts))], pts[:, 2], rcond=None)[0])
    tree = STRtree(flat)
    high = lambda x, y: max([float(planes[i] @ (x, y, 1)) for i in tree.query(Point(x, y), predicate="intersects")], default=0)
    kept = []
    for m, f in faces:
        pts = np.array(f).reshape(-1, 3)
        (x, y, _), low, top = pts.mean(0), pts[:, 2].min(), pts[:, 2].max()
        n = np.cross(pts[1] - pts[0], pts[2] - pts[0])
        n = n / (np.linalg.norm(n) or 1)
        if abs(n[2]) > 0.3 or Polygon(pts[:, :2]).buffer(0).area > 0.5:
            gone = top < DEEP[0] and high(x, y) > top + DEEP[1]
        else:
            gone = low < DEEP[0] and top < DEEP[2] and all(high(x + n[0] * k, y + n[1] * k) > top - 0.5 for k in (1.5, -1.5))
        if not gone:
            kept.append([m, f])
    x0, y0, x1, y1 = lot.bounds
    row = lambda y: min(max(high(x + k, y + k) for k in (0, 1.5, -1.5)) for x in np.arange(x0 + 3, x1 - 3, 5))  # a point can fall between two faces
    north, roof = y0 + 1, row(y0 + 1)
    while north < y1 and row(north + 1) > DEEP[0]:
        north += 1
        roof = min(roof, row(north))
    print("main park:", len(faces) - len(kept), "buried faces taken out. Room for parking under it:", round(x1 - x0), "by", round(north - y0), "ft, and the lowest ground over it is at", round(roof, 1), "ft")
    return kept, [box(x0 + 1.6, y0 + 0.9, x1 - 1.6, north), roof]


def guards(faces):
    """Where people could fall off the raised ground of the main park: lines along the edges with a drop, a foot inside of them, as
    [x, y, the ground, …]. In the model a railing runs along the back. Here the sides and the way down in the middle have it too."""
    flat, planes = [], []
    for _, f in faces:
        pts = np.array(f).reshape(-1, 3)
        q = Polygon(pts[:, :2]).buffer(0)
        if q.area > 0.2:
            flat.append(q)
            planes.append(np.linalg.lstsq(np.c_[pts[:, :2], np.ones(len(pts))], pts[:, 2], rcond=None)[0])
    tree = STRtree(flat)
    x0, y0, x1, y1 = unary_union(flat).bounds
    xs, ys = np.arange(x0 - 22, x1 + 23), np.arange(y0 - 22, y1 + 23)
    H = np.array([[max([float(planes[i] @ (x, y, 1)) for i in tree.query(Point(x, y), predicate="intersects")], default=0) for x in xs] for y in ys])
    out = []
    for dx, dy in ((1, 0), (-1, 0), (0, -1)):
        runs = []
        for j in range(21, len(ys) - 21):
            for i in range(21, len(xs) - 21):
                here = lambda k: H[j + dy * k, i + dx * k]
                a = here(0)
                # it drops right there and nothing is in the way, and behind it is ground to walk on and not only the top of a wall
                if a > DROP and max(here(1), here(2)) < a - DROP and max(here(-1), here(-2)) < a + 1.2 and abs(here(-20) - a) < DROP:
                    along, at = (ys[j], xs[i]) if dx else (xs[i], ys[j])
                    p = (along, at, here(-2))
                    run = next((r for r in runs if 0 < along - r[-1][0] < 3 and abs(at - r[-1][1]) < 5 and abs(p[2] - r[-1][2]) < 1.5), None)
                    run.append(p) if run else runs.append([p])
        for r in runs:
            if r[-1][0] - r[0][0] < 10:
                continue
            n = max(1, round((r[-1][0] - r[0][0]) / POST))
            line = [r[round(k * (len(r) - 1) / n)] for k in range(n + 1)]
            out.append([c for along, at, z in line for c in ((at - dx, along, z) if dx else (along, at - dy, z))])
    return out


def door(back, y):
    """The way in for cars in that wall: between the two posts on the sidewalk, as [x, x, y]."""
    sides = sorted({min(f[::3]) for _, f in back if max(f[::3]) - min(f[::3]) < 0.2 and max(f[1::3]) - min(f[1::3]) > 4 and min(f[2::3]) < 2 and max(f[2::3]) < 15})
    gap = max(zip(sides, sides[1:]), key=lambda p: p[1] - p[0])
    return [t(gap[0]), t(gap[1]), t(y)]


for s in stays:
    if s["key"] == "park":
        lot = next(g for l, g in zip(lots, tiles) if l["z"] == "park" and g.contains(s["ground"].centroid))
        if lot is MAIN:
            stretch(s, lot)
        back = fronts(s["faces"], lot) if lot is MAIN else []
        was, s["faces"] = s["ground"], trim(s["faces"], lot)
        s["ground"] = s["ground"].intersection(lot)
        if lot is MAIN:
            # what the stretched drawing leaves open along its edge is lawn, at the height of its lowest lawn
            low = min(min(f[2::3]) for m, f in s["faces"] if m == "grass")
            bare = [q for q in polys(lot.difference(s["ground"])) if q.area > 1]
            s["faces"] += [["grass", [c for x, y in list(q.exterior.coords)[:-1] for c in (x, y, low)]] for q in bare]
            s["ground"] = unary_union([s["ground"], *bare])
            print("lawn laid where the stretched park left its lot open:", round(sum(q.area for q in bare)), "sq ft")
            s["faces"], s["under"] = under(s["faces"], lot)
            s["door"] = door(back, lot.bounds[1])
            # the terrace past the lot line has a solid wall of its own
            s["rails"] = [r for r in guards(s["faces"] + back) if r[1] > lot.bounds[1]]
            print("railings in the main park:", [[round(v) for v in (r[0], r[1], r[2], r[-3], r[-2], r[-1])] for r in s["rails"]])
            s["faces"] += back
            print("the back of the main park:", len(back), "faces")
        s["main"] = lot is MAIN
        print("park", round(lot.area), "sq ft. Drawn in the model:", round(was.area), "and cut off outside the lot:", round(was.area - s["ground"].area))


def into_yards(trees):
    """The model has some yard trees standing on the roofs of houses. The user wants them in the yards (2026-12-26), so each goes
    to the nearest place in its block where its crown is clear of the houses, the buildings and the other trees, and its trunk
    is on grass."""
    houses = unary_union(home)
    up = [i for i, x in enumerate(trees) if x[2] > 3 and houses.distance(Point(x[0], x[1])) < 1]  # two stand right at the edge of a roof
    trees = [list(x) for x in trees]
    paved = unary_union([*land.values(), tracks]).buffer(YARD_GAP)
    full = unary_union([houses, built, *(s["ground"] for s in stays)])
    went = []
    for i in up:
        x, y, _, r, h = trees[i]
        # not over a street
        near = min(polys(Point(x, y).buffer(150).difference(land["road"])), key=lambda q: q.distance(Point(x, y)))
        taken = [full.intersection(Point(x, y).buffer(150 + r)).buffer(r), paved.intersection(near)]
        taken += [Point(q[0], q[1]).buffer(r + q[3]) for j, q in enumerate(trees) if j != i and math.hypot(q[0] - x, q[1] - y) < 150 + r + q[3]]
        free = near.intersection(frame.buffer(-r)).difference(unary_union(taken)).buffer(-0.5)  # its place is saved in whole feet
        spot = nearest_points(free, Point(x, y))[0]
        went.append(math.hypot(spot.x - x, spot.y - y))
        trees[i] = [spot.x, spot.y, 0, r, h]
    print("trees moved from roofs into yards:", len(up), "| ft each went:", sorted(round(v) for v in went))
    return trees


trees = into_yards(trees)

flat3 = lambda f: [t(c) for c in f]
data = {
    "turn": {"a": round(a, 5), "x": round(tx, 1), "y": round(ty, 1)},
    "base": [t(c) for c in base],
    "buildings": out,
    "lots": lots,
    "edge": rings(edge, 3000, 3),
    "houses": [c for h in houses for c in h],
    "land": {k: rings(g, 10 if k in ("walk", "bike", "ramp") else 40, 0.3 if k in ("drive", "paving", "brick") else 0) for k, g in land.items()},
    # faces as [x, y, how far up from the street to the sidewalk in hundredths, …], and the lines where the bollards stand
    "ramps": {k: [[c for p in f for c in (t(p[0]), t(p[1]), *(round(100 * h) for h in p[2:]))] for f in v] for k, v in ramps.items()},
    "paint": {k: rings(g, 1, 0.25) for k, g in paint.items()},
    "inside": {k: rings(g, 1 if k in paint else 40, 0.25 if k in paint else 0.5) for k, g in inside.items()},
    "blocks": [[[c for q in list(r.coords)[:-1] for c in (t(q[0]), t(q[1]))] for r in (g.exterior, *g.interiors)] for g in grounds],
    "ways": [[round(w), [t(c) for q in l.coords for c in q], side] for l, w, side in ways],
    "parking": {"p": [q for l in spaces_drawn for q in rings(l, 1, 0)], "at": [c for x, y, dx, dy in spaces_at for c in (t(x), t(y), dx, dy)]},
    "rail": [[m, flat3(f)] for m, f in D["solids"]["rail"]],
    "stays": [{"p": rings(s["ground"], 1, 0.5), "f": [[m, flat3(f)] for m, f in s["faces"]], **{"is": n for n, at in NAMED.items() if s["key"] != "park" and s["ground"].buffer(5).contains(Point(at))}, **({"park": 1} if s["key"] == "park" else {}), **({"main": 1, "under": {"p": rings(s["under"][0], 1, 0.5), "h": t(s["under"][1]), "low": t(LOW), "door": s["door"]}, "rails": [flat3(r) for r in s["rails"]]} if s.get("main") else {})} for s in stays],
    "trees": [c for x, y, z, s, h in trees for c in (round(x), round(y), round(z), t(s), t(h))],
}
(ROOT / "src/data/design.json").write_text(json.dumps(data, separators=(",", ":")))

print(f"fit: turned {math.degrees(a):.2f} degrees, {sum(g < 15 for g in gaps)} of {len(gaps)} houses within 15 ft, middle gap {gaps[len(gaps) // 2]:.1f} ft")
print("house boxes", len(boxes), "sq ft", round(sum((k[2] - k[0]) * (k[3] - k[1]) for k in boxes)), "drawn", len(houses), "| trees", len(trees), "| buildings", sum(1 for r in out if r["s"] and not r.get("deck")), "| decks", sum(1 for r in out if r.get("deck")), "| surface lots", len(D["parking"]))
print("floor counts against the model:", dict(check))
print("sizes KB", {k: round(len(json.dumps(v, separators=(",", ":"))) / 1024) for k, v in data.items()})
for r in out:
    print(f'  {r["n"]:28} {r["min"]:5} min  {r["h"] / 10:6} ft  {r["fl"]} floors', "deck" if r.get("deck") else "", r.get("stalls", ""))
