"""Reads the proposed design out of the Blender working model and writes data/merrick-design.json.

It never saves the .blend file. Work on a copy anyway:

  cp ".../Merrick-Current/Merrick-Working-Model.blend" /tmp/design.blend
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --disable-autoexec \
      /tmp/design.blend --python tools/export_from_blender.py -- data/merrick-design.json

Everything stays in the model's own feet and axes (x east, y north, streets straight).
"""
import json
import sys
from collections import Counter, defaultdict

import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

OUT = sys.argv[sys.argv.index("--") + 1]
deps = bpy.context.evaluated_depsgraph_get()
seen = [o for o in bpy.context.view_layer.objects if o.visible_get() and not o.hide_render]
by_name = {o.name: o for o in bpy.data.objects}
r1 = lambda v: round(v, 1)


def faces(o):
    """Every face as (corner points, normal z, area, material name) in world feet."""
    ev = o.evaluated_get(deps)
    me = ev.to_mesh()
    m = o.matrix_world
    v = [m @ x.co for x in me.vertices]
    turn = m.to_3x3().inverted().transposed()
    mats = [x.material.name if x.material else "" for x in o.material_slots]
    for p in me.polygons:
        yield [v[i] for i in p.vertices], (turn @ p.normal).normalized().z, p.area, mats[p.material_index] if mats else ""
    ev.to_mesh_clear()


def plates(objs, sign=1, least=1):
    """Level floor surfaces: [height, outline], outline as x, y pairs."""
    return [
        [round(sum(q.z for q in f) / len(f), 2), [c for q in f for c in (r1(q.x), r1(q.y))]]
        for o in objs
        for f, nz, a, _ in faces(o)
        if nz * sign > 0.95 and a > least
    ]


def simple(f):
    """A face as pieces with at most four corners."""
    return [f] if len(f) < 5 else [[f[i] for i in tri] for tri in tessellate_polygon([f])]


props = lambda o: {k: v for k, v in o.items() if isinstance(v, (int, float, str))}
kids = defaultdict(list)
for o in seen:
    if o.parent and o.type == "MESH":
        kids[o.parent.name].append(o)

# --- buildings: one record for each building in the model, with its floor plates ---
buildings = []
for e in by_name.values():
    if e.type != "EMPTY" or not e.name.startswith("BLD"):
        continue
    floor = [c for c in kids[e.name] if "floor p" in c.name.lower() or "Parking decks" in c.name]
    if floor:
        buildings.append({"name": e.name, "props": props(e), "plates": plates(floor)})

# --- the two decks that are built from many pieces, and the homes along one of them ---
p2 = [c for c in kids["BLD | Parking 2"]]
pick = lambda objs, text: [c for c in objs if text in c.name]
buildings.append(
    {
        "name": "BLD | Parking 2",
        "props": props(by_name["BLD | Parking 2"]),
        "plates": plates(pick(p2, "Structural floor") + pick(p2, "Roof cap"), least=400),
        "homes": [
            [r1(min(c[i] for c in b)) for i in range(3)] + [r1(max(c[i] for c in b)) for i in range(3)]
            for o in pick(p2, "| Walls")
            for b in [[o.matrix_world @ Vector(c) for c in o.bound_box]]
        ],
    }
)
court = kids["SITE | Two-level parking deck"]
buildings.append(
    {
        "name": "SITE | Two-level parking deck",
        "props": {**props(by_name["SITE | Two-level parking deck"]), **props(by_name["SITE | Grocery parking court"])},
        "plates": plates(pick(court, "lower parking floor") + pick(court, "structural deck"), least=400),
    }
)
wing = kids["BLD | West wing retail and upper parking access"]
buildings.append(
    {
        "name": "BASE | West wing shops and parking entry",
        "props": props(by_name["BLD | West wing retail and upper parking access"]),
        "plates": plates(pick(wing, "structural lower story"), least=400),
    }
)
for n in ("Component#4", "Component#5"):
    buildings.append({"name": "BASE | " + n, "props": {}, "plates": plates([by_name[n]], least=400)})

# --- the ground: level surfaces near grade, by material ---
KIND = [
    ("Lawn", "grass"), ("Material10", "grass"), ("Material52", "grass"), ("planted island", "grass"),
    ("charcoal asphalt", "road"), ("Material93", "road"),
    ("warm concrete", "paving"), ("Default", "paving"), ("Path_Paving", "paving"), ("Plaza_Stone", "paving"),
    ("Terrace paving", "paving"), ("Material15", "paving"),
    ("Brick 01", "brick"), ("Material61", "bike"), ("Material66", "bike"), ("Material101", "bike"),
]  # fmt: skip
kind_of = lambda m: next((k for t, k in KIND if m.startswith(t) or (len(t) > 9 and t in m)), None)
GROUND = ("T2 |", "Public realm", "Transit |", "STREETS |", "LANDSCAPE |", "PARKS |", "SITE |", "ACCESS AND SURFACES", "OCT 16")
NOT = ("car", "suit man", "hipster", "tree", "parked", "suburb", "dog park | five", "bench")
land = defaultdict(list)
for o in seen:
    if o.type != "MESH" or not any(c.name.startswith(GROUND) for c in o.users_collection):
        continue
    if any(w in o.name.lower() for w in NOT):
        continue
    for f, nz, a, mat in faces(o):
        z = sum(q.z for q in f) / len(f)
        k = kind_of(mat)
        if k and abs(nz) > 0.95 and -0.5 < z < 2.2 and a > 1:
            land[k].append([r1(z), [c for q in f for c in (r1(q.x), r1(q.y))]])

# --- paint on the roads: lanes, medians, arrows and crosswalks ---
paint = {"white": [], "yellow": []}
for o in seen:
    if o.type == "MESH" and o.name.startswith(("Road paint", "Street paint", "Access paint")):
        for f, nz, a, mat in faces(o):
            if nz > 0.9 and "marking" in mat:
                paint["yellow" if "amber" in mat else "white"].append([c for q in f for c in (round(q.x, 2), round(q.y, 2))])

# --- surface parking: the paved lots with painted stalls next to downtown buildings ---
LOTS = {
    "Courtyard | main parking": "Courtyard parking",
    "Courtyard | west annex parking": "West annex parking",
    "Firehouse v12 | south parking": "Firehouse parking",
    "Office v12 | north frontage": "Office parking, north",
    "Office v12 | west lot": "Office parking, west",
    "Office v12 | south lot": "Office parking, south",
    "Office v12 | east frontage": "Office parking, east",
}
parking = [{"name": title, "plates": plates([by_name[n]])} for n, title in LOTS.items()]

# --- painted stalls: the middle of each one, between two lines side by side ---
STRIPES = ("stall stripe", "parking stripe", "Firehouse v12 | stripe", "Parking bay markings", "bay striping")
rows = defaultdict(set)
for o in seen:
    if o.type == "MESH" and any(k in o.name for k in STRIPES):
        me, home = o.data, list(range(len(o.data.vertices)))

        def root(i):
            while home[i] != i:
                i = home[i]
            return i

        for e in me.edges:
            home[root(e.vertices[0])] = root(e.vertices[1])
        lines = defaultdict(list)
        for v in me.vertices:
            lines[root(v.index)].append(o.matrix_world @ v.co)
        for vs in lines.values():
            (x0, x1), (y0, y1) = [(min(v[i] for v in vs), max(v[i] for v in vs)) for i in (0, 1)]
            z = r1(max(v.z for v in vs))
            # long enough to be the side of a stall. A row is every line of one length and place, next to each other
            if max(x1 - x0, y1 - y0) > 10 and min(x1 - x0, y1 - y0) < 1:
                across = x1 - x0 > y1 - y0
                rows[(across, round(x0 if across else y0), round(x1 if across else y1), z)].add(r1((y0 + y1) / 2 if across else (x0 + x1) / 2))
stalls = []
for (across, lo, hi, z), at in rows.items():
    at = sorted(at)
    for p, q in zip(at, at[1:]):
        if 7.5 < q - p < 13:  # wider than that is an aisle, or an island with a tree
            along, side = (lo + hi) / 2, r1((p + q) / 2)
            stalls.append([along, side, z] if across else [side, along, z])

# --- houses: four walls and a hip roof each ---
wall, roof = [], []
for f, nz, a, mat in faces(by_name["suburb homes"]):
    (roof if mat == "House_Roof" else wall).append([(q.x, q.y, q.z) for q in f])

# --- things drawn as they are: the rail viaduct, the raised park, and the buildings that stay ---
solids = {}
for key, names, least in (
    ("rail", ["Original group 66", "Original group 69", "Original group 79", "Original group 88"], 30),
    ("park", ["Park Space Comunity", "plaza"], 0.5),  # its curved paths are made of very small pieces
    ("stay", ["Original group 48", "Original group 49", "Original group 50", "Original group 65", "Firehouse"], 12),
    ("library", [o.name for o in kids["BLD | Merrick Library photographic reconstruction"] if "hipped metal roof" in o.name or "eaves" in o.name] + ["Original group 78"], 12),
):  # fmt: skip
    solids[key] = [
        [kind_of(mat) or "", [c for q in f for c in (r1(q.x), r1(q.y), r1(q.z))]]
        for n in names
        if n in by_name and by_name[n].visible_get()
        for whole, nz, a, mat in faces(by_name[n])
        if a > least
        for f in simple(whole)
    ]
    print(key, [(n, by_name[n].visible_get()) for n in names], len(solids[key]))

# --- trees: where each stands, how wide and how tall ---
trees = []
for o in seen:
    if o.type == "MESH" and ("Trees | New" in o.users_collection[0].name or "shade tree" in o.name):
        c = [o.matrix_world @ Vector(b) for b in o.bound_box]
        lo, hi = [min(q[i] for q in c) for i in range(3)], [max(q[i] for q in c) for i in range(3)]
        trees.append([r1((lo[0] + hi[0]) / 2), r1((lo[1] + hi[1]) / 2), r1(max(0, lo[2])), r1((hi[0] - lo[0] + hi[1] - lo[1]) / 4), r1(hi[2] - max(0, lo[2]))])

base = [c for o in (by_name["PETRI DISH"],) for f, nz, a, mat in faces(o) if mat.startswith("Lawn") for q in f for c in [(q.x, q.y)]]
out = {
    "file": "Merrick-Working-Model.blend",
    "base": [r1(min(p[0] for p in base)), r1(min(p[1] for p in base)), r1(max(p[0] for p in base)), r1(max(p[1] for p in base))],
    "buildings": buildings,
    "land": land,
    "paint": paint,
    "parking": parking,
    "stalls": sorted(stalls),
    "walls": [[[r1(c) for c in p] for p in f] for f in wall],
    "roofs": [[[r1(c) for c in p] for p in f] for f in roof],
    "solids": solids,
    "trees": trees,
}
with open(OUT, "w") as fh:
    json.dump(out, fh, separators=(",", ":"))
print("EXPORT buildings", len(buildings), "land", {k: len(v) for k, v in land.items()}, "walls", len(wall), "roofs", len(roof), "trees", len(trees), "stalls", len(stalls), "base", out["base"])
print("EXPORT tree sizes", Counter(round(t[3] * 2 / 5) * 5 for t in trees).most_common(8))
