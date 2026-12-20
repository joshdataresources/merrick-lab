"""Reads the lots and zones in the user's Merrick Downtown Regulating Plan into data/merrick-lots.json.

  python3 tools/read_plan.py

data/regulating-plan.svg is the user's drawing (2026-12-19) without the picture hidden under it. The streets are one
white shape, the lot lines are thin black lines, and the zones are areas of color. What is closed in by streets and
lines is a lot, and the color on top of it is its zone.

The lots come out in ft, roughly where they are on the design: the plan has the same straight streets as the Blender
model but slightly different widths. tools/build_design.py then fits each block to the streets around it.
"""
import json
import re
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Polygon, box
from shapely.ops import polygonize, unary_union

ROOT = Path(__file__).resolve().parent.parent
SVG = ROOT / "data/regulating-plan.svg"
COLORS = {
    "rgb(255,241,95)": "T3", "rgb(255,145,31)": "T4", "rgb(170,121,64)": "T5", "rgb(232,85,141)": "deck",
    "rgb(124,214,79)": "park", "rgb(92,165,228)": "public", "rgb(0,200,181)": "church", "rgb(254,82,51)": "commercial",
    "rgb(100,100,100)": "rail", "rgb(233,243,254)": "T2",
}  # fmt: skip
FRAME = box(0, 0, 3092, 2780)  # the plan itself, without the legend
REACH = 7      # units. A lot line that stops this close to another one is meant to touch it
LEAST = 600    # square units. Smaller patches are slips between a line and the edge of a color
FT = 0.976     # ft in a unit, from the block of homes on the park
# a point on the plan and on the design: the corner of Merrick Ave and the station block
UNIT, DESIGN = (1353, 1464), (30, 81)
# the plan stretched a little along each axis to line up with the design: at each place along x and y (ft), how far to move
KX = [-1900, -1270, -850, -560, -330, -17, 30, 654, 700, 1300, 1760]
VX = [10, 10, -43, -60, -58, -58, 6, 24, 12, 43, 64]
KY = [-1250, -900, -700, -530, -444, -293, 81, 118, 733, 780, 1250, 1420]
VY = [-72, -58, -52, -43, 0, 0, 0, 25, 43, 48, 45, 45]


def matrix(s):
    m = re.match(r"matrix\(([^)]*)\)", s or "")
    if not m:
        return np.eye(3)
    a, b, c, d, e, f = [float(v) for v in re.split(r"[ ,]+", m[1].strip())]
    return np.array([[a, c, e], [b, d, f], [0, 0, 1.0]])


def outlines(d):
    """The lines in a path, as lists of points."""
    tok = re.findall(r"[MLCZ]|-?\d*\.?\d+(?:e-?\d+)?", d)
    out, cur, p, i, cmd = [], None, None, 0, None
    while i < len(tok):
        if tok[i] in "MLCZ":
            cmd, i = tok[i], i + 1
        if cmd == "Z":
            if cur:
                out.append(cur + cur[:1])
                p, cur = cur[0], None
            continue
        n = 6 if cmd == "C" else 2
        v = [float(x) for x in tok[i : i + n]]
        i += n
        if cmd == "M":
            if cur:
                out.append(cur)
            p, cur, cmd = (v[0], v[1]), [(v[0], v[1])], "L"
        elif cmd == "L":
            p = (v[0], v[1])
            cur.append(p)
        else:
            q = [p, (v[0], v[1]), (v[2], v[3]), (v[4], v[5])]
            for t in np.linspace(0, 1, 9)[1:]:
                w = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t**3]
                cur.append(tuple(sum(w[k] * q[k][j] for k in range(4)) for j in (0, 1)))
            p = q[3]
    if cur:
        out.append(cur)
    return out


shapes, words = [], []


def read(e, m):
    m = m @ matrix(e.get("transform"))
    tag = e.tag.split("}")[1]
    if tag in ("defs", "clipPath"):
        return
    if tag in ("path", "rect"):
        st = dict(s.split(":", 1) for s in (e.get("style") or "").split(";") if ":" in s)
        if tag == "rect":
            x, y, w, h = (float(e.get(k, 0)) for k in ("x", "y", "width", "height"))
            lines = [[(x, y), (x + w, y), (x + w, y + h), (x, y + h), (x, y)]]
        else:
            lines = outlines(e.get("d"))
        lines = [[tuple((m @ np.array([x, y, 1]))[:2]) for x, y in l] for l in lines]
        shapes.append((st.get("fill"), st.get("stroke"), float(st.get("stroke-width", "1px")[:-2]) * abs(np.linalg.det(m[:2, :2])) ** 0.5, lines))
    if tag == "text":
        # the corner a word starts from, moved onto the word
        at = [float((e.get(k) or "0").replace("px", "")) for k in ("x", "y")]
        words.append(("".join(e.itertext()).strip(), (m @ np.array([*at, 1]))[:2] + [20, -10]))
    for c in e:
        read(c, m)


read(ET.parse(SVG).getroot(), np.eye(3))

def odd(lines):
    """A shape with holes: inside an odd number of its outlines."""
    g = Polygon()
    for l in lines:
        if len(l) > 3:
            g = g.symmetric_difference(Polygon(l).buffer(0))
    return g


# the colors, from the lowest to the one on top. The stripes mark the block that is commercial and T5 at once
fills, stripes, street, edge = [], [], None, None
for fill, stroke, width, lines in shapes:
    if fill == "white" and stroke == "black":
        street = odd(lines).intersection(FRAME)
    elif fill in COLORS and fill != "rgb(233,243,254)":
        g = odd(lines).intersection(FRAME)
        if g.area > 1:
            fills.append((COLORS[fill], g))
    elif fill == "none" and stroke == "rgb(170,121,64)":
        stripes.append(LineString(lines[0]))
    elif fill is None and stroke is None:
        edge = odd(lines)  # the thick black line around the new transect, drawn as a shape
striped = next(i for i, (z, g) in enumerate(fills) if z == "commercial" and g.length > 1500 and g.intersection(unary_union(stripes)).length > 2000)
fills[striped] = ("mix", fills[striped][1])
top = []  # what shows of each color
for i, (z, g) in enumerate(fills):
    over = unary_union([h for _, h in fills[i + 1 :]])
    top.append((z, g.difference(over)))

# lot lines: the thin black ones, run on a little so they meet, and the edges between two colors
thin = [LineString(l) for fill, stroke, width, lines in shapes if stroke == "black" and fill != "white" and width < 3 for l in lines if len(l) > 1 and LineString(l).length > 0]
ink = unary_union(thin + [street.boundary, FRAME.boundary])


def meet(l):
    """A line with both ends run on over the next line, when one is close."""
    c = list(l.coords)
    for end, back in ((0, 1), (-1, -2)):
        (x, y), (u, v) = c[end], c[back]
        n = np.hypot(x - u, y - v)
        if n < 1e-6:
            continue
        at = lambda d: (x + (x - u) / n * d, y + (y - v) / n * d)
        # from a little before the end: many lines stop a hair short of the next one
        hit = LineString([at(-min(1, n / 2)), at(REACH)]).intersection(ink.difference(l.buffer(1e-3, cap_style=2)))
        far = [np.hypot(p[0] - at(0)[0], p[1] - at(0)[1]) * np.sign((p[0] - x) * (x - u) + (p[1] - y) * (y - v) or 1) for p in shapely.get_coordinates(hit)]
        c[end] = at(max(0, min(far, default=0)) + 0.3)
    return LineString(c)


# two streets drawn a hair apart still keep the blocks on both sides separate
blocks = [g for g in shapely.get_parts(FRAME.difference(street).buffer(-1.5, join_style=2).buffer(1.5, join_style=2)) if g.area > 4 * LEAST]
thin = [meet(l) for l in thin]
zone_of = lambda g: max(((g.intersection(h).area, z) for z, h in top if g.intersects(h)), default=(0, "T2"))


def pieces(block):
    """The lots in one block: [(zone, outline)]."""
    # whole lines, as cutting them at the edge of the block would move their ends off it by a hair
    found = [f for f in polygonize(unary_union([block.boundary] + [l for l in thin if l.intersects(block)])) if f.area > 1 and block.contains(f.representative_point())]
    out = []
    for f in found:
        # a lot drawn in two colors without a line between them is two lots
        parts = [(z, f.intersection(h)) for z, h in top if f.intersects(h)]
        rest = f.difference(unary_union([g for _, g in parts]).buffer(0.01))
        big = [(z, q) for z, g in parts + [("T2", rest)] for q in shapely.get_parts(g) if q.geom_type == "Polygon" and q.area > max(LEAST, min(4000, 0.08 * f.area)) and not q.buffer(-6).is_empty]
        if len(big) < 2:
            a, z = zone_of(f)
            out.append([z if a > 0.4 * f.area else "T2", f])
        else:
            out += [[z, q] for z, q in big]
    # slips between a line and a color go to the lot they share the most edge with
    small = [o for o in out if o[1].area < LEAST or o[1].buffer(-2.5).is_empty]
    out = [o for o in out if not any(o is s for s in small)]
    if not out:
        return []
    gaps = list(shapely.get_parts(block.difference(unary_union([g for _, g in out]).buffer(0.01))))
    for g in gaps:
        if g.area < 0.5:
            continue
        o = max(out, key=lambda o: o[1].buffer(0.1).intersection(g).area)
        o[1] = o[1].union(g.buffer(0.02, join_style=2))
    return [(z, max(shapely.get_parts(g), key=lambda q: q.area)) for z, g in out]


def place(g):
    c = shapely.get_coordinates(g)
    x = DESIGN[0] + (c[:, 0] - UNIT[0]) * FT
    y = DESIGN[1] - (c[:, 1] - UNIT[1]) * FT
    return shapely.set_coordinates(shapely.force_2d(g), np.c_[x + np.interp(x, KX, VX), y + np.interp(y, KY, VY)])


def name_of(g):
    """What is written on a lot. "Fire" and "Dept" are two words on one."""
    return " ".join(w for w, at in words if g.contains(shapely.Point(at)))


ring = lambda g: [[round(x, 1), round(y, 1)] for x, y in list(g.exterior.coords)[:-1]]
if __name__ == "__main__":
    out, count = [], Counter()
    for b in blocks:
        lots = pieces(b)
        lots = [(z, g) for z, g in lots if z != "rail"]
        if not lots:
            continue
        count.update(z for z, _ in lots)
        out.append({"block": ring(place(Polygon(b.exterior))), "lots": [{"zone": z, "name": name_of(g), "p": ring(place(Polygon(g.exterior)))} for z, g in lots]})
    edge = max(shapely.get_parts(edge), key=lambda g: g.area)
    (ROOT / "data/merrick-lots.json").write_text(json.dumps({"blocks": out, "edge": ring(place(Polygon(edge.exterior))), "inner": [ring(place(Polygon(i))) for i in edge.interiors]}, separators=(",", ":")))
    print("names", [l["name"] for b in out for l in b["lots"] if l["name"]])
    print("blocks", len(out), "lots", sum(count.values()), dict(count))
