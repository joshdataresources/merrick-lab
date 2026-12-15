"""Walking time from the station along the streets in the Rhino model. Shared by build_data.py and build_design.py."""
import heapq
import json
import math
from collections import defaultdict
from pathlib import Path

from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parent.parent
FT = 3.280839895013123
WALK_FT_PER_MIN = 264  # 3 mph, the walking speed in Hub Massing Lab
raw = json.loads((ROOT / "data/merrick-rhino.json").read_text())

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
    """Minutes on foot from the station to a point given in the Rhino model's meters."""
    i = int(tree.nearest(p))
    return minutes(dist[reached[i]] + p.distance(Point(reached[i])))


ring_at = lambda m: 1 if m <= 5 else 2 if m <= 10 else 3
