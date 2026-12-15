"""Traces the lots in the Merrick Downtown Regulating Plan and places them on the design.

  python3 tools/trace_lots.py          writes data/merrick-lots.json
  python3 tools/trace_lots.py --fit    also looks for a better placement and prints it

It reads data/regulating-plan.png, a copy of the user's plan. One pixel is about 1.3 ft. The plan has the same
straight streets as the design, but not quite the same widths: Merrick Ave is about 60 ft wider in the Blender
model. So the lots are stretched a little along each axis, the same way for every lot. The stretch was fitted by
putting each house in the model on one lot, and the downtown buildings on theirs.
"""
import json
import sys
from pathlib import Path

import numpy as np
import shapely
from PIL import Image
from scipy import ndimage as ndi
from shapely.geometry import Polygon, box

ROOT = Path(__file__).resolve().parent.parent
ZONES = {
    "T2": (234, 243, 253), "T3": (254, 238, 112), "T4": (250, 143, 55), "T5": (168, 120, 71), "deck": (226, 88, 141),
    "park": (133, 211, 92), "public": (98, 168, 224), "church": (54, 199, 181), "commercial": (248, 82, 61),
    "street": (255, 255, 255), "rail": (100, 100, 100),
}  # fmt: skip
PLAN_X = (702, 3010)  # the plan itself, between the empty margin and the legend, in pixels
LINE = 5              # pixels. Lots grow this far into the drawn lines, so neighbors share one edge
LEAST = 300           # sq ft. Smaller patches are slips between lines
FT = 1.3145           # ft in a pixel, from the block of homes on the park
# a point on the plan and on the design: the corner of Merrick Ave and the station block
PIXEL, DESIGN = (1709, 1100), (30, 81)
# the stretch: at each place along x and y on the plan (ft), how far to move
KX = [-1900, -1270, -850, -560, -330, -17, 30, 654, 700, 1300, 1760]
VX = [10, 10, -43, -60, -58, -58, 6, 24, 12, 43, 64]
KY = [-1250, -900, -700, -530, -444, -293, 81, 118, 733, 780, 1250, 1420]
VY = [-72, -58, -52, -43, 0, 0, 0, 25, 43, 48, 45, 45]

img = np.array(Image.open(ROOT / "data/regulating-plan.png").convert("RGB")).astype(int)[:, : PLAN_X[1]]
names = list(ZONES)
far = np.abs(img[:, :, None, :] - np.array([ZONES[n] for n in names])[None, None]).sum(-1)
kind = np.where(far.min(-1) < 24, far.argmin(-1), -1)

# one number for each closed patch of color
label, zone = np.zeros(kind.shape, int), {}
for i, n in enumerate(names):
    if n in ("street", "rail"):
        continue
    patch, _ = ndi.label(kind == i)
    for j, s in enumerate(ndi.find_objects(patch), 1):
        m = patch[s] == j
        if m.sum() * FT * FT < LEAST or s[1].start < PLAN_X[0] or s[1].stop >= PLAN_X[1] or s[0].start == 0 or s[0].stop >= kind.shape[0]:
            continue  # a slip, or a lot that runs off the plan
        m = ndi.binary_fill_holes(m)  # names written on a lot
        k = len(zone) + 1
        label[s][m & (label[s] == 0)] = k
        zone[k] = n
grown = label.copy()
for _ in range(LINE):
    # one pixel at a time, straight and diagonal alike, so square corners stay square
    grown = np.where(grown, grown, ndi.maximum_filter(grown, 3))
    grown[(kind == names.index("street")) | (kind == names.index("rail"))] = 0


def outline(k, s):
    """The patch as a polygon along its pixel edges."""
    ys, xs = np.nonzero(grown[s] == k)
    rows = {}
    for y, x in zip(ys, xs):
        rows.setdefault(y, []).append(x)
    strips = []
    for y, r in rows.items():
        r = np.array(r)
        for run in np.split(r, np.nonzero(np.diff(r) > 1)[0] + 1):
            strips.append(box(s[1].start + run[0], s[0].start + y, s[1].start + run[-1] + 1, s[0].start + y + 1))
    g = shapely.union_all(strips)
    return max(getattr(g, "geoms", [g]), key=lambda q: q.area)


keys = list(zone)
found = ndi.find_objects(grown)
shapes = shapely.coverage_simplify([outline(k, found[k - 1]) for k in keys], 3.2)
keep = [i for i, g in enumerate(shapes) if not g.buffer(-4).is_empty]
keys, shapes = [keys[i] for i in keep], [Polygon(shapes[i].exterior) for i in keep]


def place(g, vx=VX, vy=VY):
    c = shapely.get_coordinates(g)
    x = DESIGN[0] + (c[:, 0] - PIXEL[0]) * FT
    y = DESIGN[1] - (c[:, 1] - PIXEL[1]) * FT
    return shapely.set_coordinates(g, np.c_[x + np.interp(x, KX, vx), y + np.interp(y, KY, vy)])


def check(vx, vy, say=False):
    """How badly the houses and buildings miss the lots. Lower is better."""
    lots = np.array([place(g, vx, vy) for g in shapes])
    tree = shapely.STRtree(lots)
    i, j = tree.query(HOUSES)
    best = np.zeros(len(HOUSES))
    np.maximum.at(best, i, shapely.area(shapely.intersection(HOUSES[i], lots[j])) / shapely.area(HOUSES)[i])
    on = shapely.area(shapely.intersection(BUILT, shapely.union_all(shapely.buffer(lots, 1)))) / shapely.area(BUILT)
    if say:
        print(f"houses inside the plan {len(HOUSES)}, at least 90% on one lot {(best > 0.9).sum()}, middle share {np.median(best):.2f}")
        print(f"design buildings at least 90% on lots: {(on > 0.9).sum()} of {len(BUILT)}")
    bend = sum(abs(v[k + 1] - v[k]) / (K[k + 1] - K[k]) for K, v in ((KX, vx), (KY, vy)) for k in range(len(K) - 1) if K[k + 1] - K[k] > 100)
    return (1 - best).sum() + 1.5 * ((1 - on) * np.minimum(1, shapely.area(BUILT) / 2500)).sum() + 20 * bend


design = json.loads((ROOT / "src/data/design.json").read_text())
flat = lambda f: [(x / 10, y / 10) for x, y in zip(f[::2], f[1::2])]
HOUSES = np.array([box(*[v / 10 for v in design["houses"][i : i + 4]]) for i in range(0, len(design["houses"]), 15)])
c = shapely.get_coordinates(shapely.centroid(HOUSES))
edge = shapely.union_all([place(g) for g in shapes]).envelope.buffer(-40)
HOUSES = HOUSES[shapely.contains_xy(edge, c)]
BUILT = np.array([shapely.union_all([Polygon(flat(p[0])) for p in b["s"][0][2]]) for b in design["buildings"] if b["s"]])

if "--fit" in sys.argv:
    vx, vy = list(VX), list(VY)
    best = check(vx, vy)
    for step in (8, 4, 2):
        moved = True
        while moved:
            moved = False
            for v in (vx, vy):
                for k in range(len(v)):
                    for d in (step, -step):
                        v[k] += d
                        score = check(vx, vy)
                        if score < best - 1e-6:
                            best, moved = score, True
                        else:
                            v[k] -= d
    print("VX =", vx, "\nVY =", vy)

check(VX, VY, True)
from collections import Counter

print("lots", len(shapes), dict(Counter(zone[k] for k in keys)))
out = [{"zone": zone[k], "p": [[round(x, 1), round(y, 1)] for x, y in list(place(g).exterior.coords)[:-1]]} for k, g in zip(keys, shapes)]
(ROOT / "data/merrick-lots.json").write_text(json.dumps(out, separators=(",", ":")))
