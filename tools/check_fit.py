"""Measures how well the lots, and what stands on them, fit the streets. Changes nothing.

  python3 tools/check_fit.py          one line for each block with something to fix, then the totals
  python3 tools/check_fit.py --all    every lot and every building too

It reads src/data/design.json, and tools/opening_board.mjs gives it what stands on the board when the app opens.
For lots that are not single family (T2):
  in road      ground of a lot that lies in a street or its bike lane, in sq ft
  in walk      ground of a lot that lies on the sidewalk, in sq ft
  gap          where a lot stops short of the back of the sidewalk by more than GAP ft: the widest, and for how many ft.
               Where the train tracks stand in between, the lot ends at the tracks, so that is only counted at the end
  model        paving in the Blender model within SIDEWALK ft of a street that the straight street edge left inside a lot.
               tools/build_design.py lists every jog that was straightened

For buildings and decks: the ground floor that is off the lots they stand on, or in the sidewalk or road. Then the lot
lines that run under one building or deck that covers both sides of them, and whether the app hides them. The buildings
of the Blender model come last. They are as the user drew them, and only on the board after "Load Blender design".
"""
import json
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import Polygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parent.parent
SIDEWALK = 22  # ft. The sidewalk that is looked for in the model, from the first measurement on 2026-12-19
GAP = 2        # ft. A lot edge this close to the sidewalk counts as on it
REACH = 70     # ft. How far from a lot edge its sidewalk is looked for. FAR in fit_lots.py
STEP = 1       # ft between two measurements along an edge
NOISE = 1      # sq ft. Less than this is rounding to tenths of a foot
TOUCH = 0.6    # ft. Two lots this close share a line

pairs = lambda f: [(f[i] / 10, f[i + 1] / 10) for i in range(0, len(f), 2)]
poly = lambda rings: Polygon(pairs(rings[0]), [pairs(r) for r in rings[1:]]).buffer(0)
polys = lambda g: [p for p in shapely.get_parts(g) if p.geom_type == "Polygon" and not p.is_empty]
union = lambda list_: unary_union([poly(p) for p in list_])
area = lambda g: round(g.area) if g.area >= NOISE else 0


def read(path=ROOT / "src/data/design.json"):
    """The ground, the lots and what stands on them, in ft and in the design's own axes."""
    d = json.loads(Path(path).read_text())
    land = {k: union(v) for k, v in d["land"].items()}
    lots = [{"k": k, "zone": l["z"], "block": l["b"], "name": l.get("n"), "g": Polygon(pairs(l["p"])).buffer(0)} for k, l in enumerate(d["lots"])]
    drawn = []
    for i, b in enumerate(d["buildings"]):
        foot = union(b.get("foot") or [p for s in b["s"] if s[0] == 0 for p in s[2]])
        drawn.append({"i": i, "name": b["n"], "type": "deck" if b.get("deck") else "surface parking" if b.get("lot") else "building", "on": b["on"], "g": foot})
    board = json.loads(subprocess.run(["node", str(ROOT / "tools/opening_board.mjs")], capture_output=True, text=True, check=True).stdout)
    built = [{**b, "name": f'{b["name"]}, {lots[b["on"][0]]["zone"]} lot {b["on"][0]}', "g": unary_union([Polygon(p[0], p[1:]).buffer(0) for p in b["foot"]])} for b in board["built"]]
    land["model"] = union(d["inside"]["paving"])
    for l, seen in zip(lots, board["lines"]):
        l["seen"] = shapely.union_all([shapely.linestrings(e) for e in seen]) if seen else Polygon()
    # the ground under the raised tracks
    faces = [Polygon([(f[i] / 10, f[i + 1] / 10) for i in range(0, len(f), 3)]).buffer(0) for _, f in d["rail"]]
    return land, lots, built, drawn, unary_union([q for q in faces if q.area > 1])


def outline(g):
    """Points along the outline of a lot, STEP ft apart, and the way out of it at each."""
    c = shapely.get_coordinates(shapely.geometry.polygon.orient(g).exterior)
    at, out = [], []
    for p, q in zip(c, c[1:]):
        l = np.hypot(*(q - p))
        if l < STEP:
            continue
        u = (q - p) / l
        s = np.arange(STEP / 2, l, STEP)
        at.append(p + s[:, None] * u)
        out.append(np.tile([u[1], -u[0]], (len(s), 1)))
    return np.vstack(at), np.vstack(out)


rays = lambda p, n, a, b: shapely.linestrings(np.stack([p + n * a, p + n * b], axis=1))


def edge(lot, lots, front, street, rail):
    """For each ft of a lot's edge that faces a street: how far out the sidewalk starts. Then the ft where the tracks stand in between."""
    around = lot["g"].buffer(REACH + 5, join_style=2).envelope
    near = lambda g: unary_union(polys(g.intersection(around)))
    front, street = near(front), near(street).buffer(1)
    if street.is_empty:
        return np.zeros(0), 0
    other = unary_union([o["g"] for o in lots if o is not lot and o["g"].intersects(around)])
    p, n = outline(lot["g"])
    way = rays(p, n, 0.05, REACH)
    gap = shapely.distance(shapely.points(p), shapely.intersection(way, front))
    faces = shapely.intersects(way, street) & np.isfinite(gap)
    p, n, gap = p[faces], n[faces], gap[faces]
    # another lot in between faces that street, not this one
    free = ~shapely.intersects(rays(p, n, 0.8, np.maximum(0.9, gap)[:, None]), other)
    p, n, gap = p[free], n[free], gap[free]
    tracks = shapely.intersects(rays(p, n, 0.05, np.maximum(0.1, gap)[:, None]), rail.buffer(0.5)) & (gap > GAP)
    return gap[~tracks], int(tracks.sum())


def check(land, lots, built, rail):
    walk, road = land["walk"], land["road"].union(land["bike"])
    front, model = walk.union(road), land["model"].intersection(land["road"].buffer(SIDEWALK))
    blocks = defaultdict(lambda: defaultdict(list))
    for l in lots:
        gap, l["tracks"] = edge(l, lots, front, land["road"], rail)
        l["road"], l["walk"], l["model"] = (area(l["g"].intersection(g)) for g in (road, walk, model))
        # a hair along an edge is rounding to tenths of a foot
        hair = 0.05 * l["g"].length
        l["road"], l["walk"] = (0 if v < hair else v for v in (l["road"], l["walk"]))
        l["gaps"] = gap[gap > GAP]
        blocks[l["block"]]["T2" if l["zone"] == "T2" else "lots"].append(l)
    tiles = unary_union([l["g"] for l in lots])
    for m in built:
        own = unary_union([lots[k]["g"] for k in m["on"]]) if m["on"] else Polygon()
        hair = 0.05 * m["g"].length
        for k, g in (("off", m["g"].difference(own)), ("none", m["g"].difference(tiles)), ("road", m["g"].intersection(road)), ("walk", m["g"].intersection(walk))):
            m[k] = 0 if area(g) < hair else area(g)
        # lot lines with both sides under it
        inner, lines = m["g"].buffer(-2, join_style=2), []
        on = [l for l in lots if l["g"].intersects(inner)]
        for i, a in enumerate(on):
            for b in on[i + 1 :]:
                if a["g"].distance(b["g"]) < TOUCH:
                    n = a["g"].boundary.intersection(b["g"].buffer(TOUCH)).intersection(inner)
                    if n.length > GAP:
                        lines.append((a["k"], b["k"], round(n.length), round(n.intersection(a["seen"].buffer(0.1)).length)))
        m["lines"] = lines
    return blocks


def line(of):
    """The numbers for some lots together."""
    gaps = np.concatenate([l["gaps"] for l in of]) if of else np.zeros(0)
    return {
        "road": sum(l["road"] for l in of), "walk": sum(l["walk"] for l in of),
        "gap": round(float(gaps.max()), 1) if len(gaps) else 0, "short": round(len(gaps) * STEP), "model": sum(l["model"] for l in of),
    }  # fmt: skip


def where(gs):
    c = unary_union(gs).centroid
    return f"({round(c.x)}, {round(c.y)})"


def stands(built, every):
    print(f'{"no.":>4} {"name":34} {"type":16} {"ground":>7} {"off its lots":>13} {"on no lot":>10} {"in walk":>8} {"in road":>8}')
    for m in sorted(built, key=lambda m: -m["off"]):
        if every or m["off"] or m["walk"] or m["road"]:
            print(f'{m["i"]:>4} {m["name"]:34} {m["type"]:16} {round(m["g"].area):>7} {m["off"]:>13} {m["none"]:>10} {m["walk"]:>8} {m["road"]:>8}')
    for t in ("building", "deck", "surface parking"):
        of = [m for m in built if m["type"] == t]
        if of:
            print(f'total {t}: {sum(1 for m in of if m["off"])} of {len(of)} off their lots, {sum(m["off"] for m in of)} sq ft, on no lot {sum(m["none"] for m in of)}, in walk {sum(m["walk"] for m in of)}, in road {sum(m["road"] for m in of)}')


if __name__ == "__main__":
    land, lots, built, drawn, rail = read()
    blocks = check(land, lots, built + drawn, rail)
    every = "--all" in sys.argv
    some = [l for l in lots if l["zone"] != "T2"]

    print(f"LOTS that are not T2: {len(some)} in {sum(1 for b in blocks.values() if b['lots'])} blocks. Areas in sq ft, the rest in ft")
    show = lambda n: f'{n["road"]:>8} {n["walk"]:>8} {n["gap"]:>11} {n["short"]:>6} {n["model"]:>7}'
    print(f'{"block":>5} {"middle":>14} {"lots":>4} {"in road":>8} {"in walk":>8} {"widest gap":>11} {"along":>6} {"model":>7}  zones')
    for k, b in sorted(blocks.items()):
        n = line(b["lots"])
        if b["lots"] and (every or any(n.values())):
            print(f'{k:>5} {where([l["g"] for l in b["lots"]]):>14} {len(b["lots"]):>4} {show(n)}  {", ".join(f"{c} {z}" for z, c in Counter(l["zone"] for l in b["lots"]).items())}')
    print(f'{"total, not T2":>25} {show(line(some))}')
    print(f'{"total, T2":>25} {show(line([l for l in lots if l["zone"] == "T2"]))}')
    print("at the train tracks and not at a sidewalk:", ", ".join(f'lot {l["k"]} {l["name"] or l["zone"]}, {l["tracks"]} ft' for l in some if l["tracks"] > 5) or "none")
    over = [(a["k"], b["k"], round(a["g"].intersection(b["g"]).area)) for i, a in enumerate(lots) for b in lots[i + 1 :] if a["g"].intersection(b["g"]).area > NOISE]
    print("lots that lie over each other:", over or "none")
    if every:
        for l in some:
            n = line([l])
            if any(n.values()):
                print(f'  lot {l["k"]:>3} {l["zone"]:10} {l["name"] or "":20} {show(n)}')

    print("\nTHE BOARD AS IT OPENS: ground floor off its lot, or in the sidewalk or road, in sq ft")
    stands(built, every)
    print("\nLOT LINES under one building or deck that covers both sides, as the app opens")
    lines = [(m, l) for m in built for l in m["lines"]]
    print(f'{len(lines)} lines, {sum(l[2] for _, l in lines)} ft. Still drawn: {sum(l[3] for _, l in lines)} ft')

    print('\nTHE BLENDER DESIGN, which is off the board until "Load Blender design". Reason: it is kept as the user drew it, on streets and lots of its own')
    stands(drawn, every)
    print(f'lot lines under them, hidden while they stand there: {sum(len(m["lines"]) for m in drawn)} lines, {sum(l[2] for m in drawn for l in m["lines"])} ft, under {sum(1 for m in drawn if m["lines"])} of {len(drawn)}')
