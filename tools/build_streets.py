"""Reads data/merrick-osm.json and src/data/design.json and writes src/data/streets.json: the names of the board's streets and
the addresses that are there today.

The map data is from OpenStreetMap, (c) OpenStreetMap contributors, https://www.openstreetmap.org/copyright, under the Open
Database License. So are the two files made from it.

data/merrick-osm.json was read on 2026-12-23. To read it again: python3 tools/build_streets.py --fetch
"""
import json
import math
import re
import sys
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW, DESIGN, OUT = ROOT / "data/merrick-osm.json", ROOT / "src/data/design.json", ROOT / "src/data/streets.json"
FT = 0.3048
# Merrick station ties the model to the map, as in src/view/place.js
STATION, LAT0, LON0 = (387.5, 292), 40.663769, -73.550709
F = math.radians(LAT0)
LAT = 111132.954 - 559.822 * math.cos(2 * F) + 1.175 * math.cos(4 * F)
LON = 111412.84 * math.cos(F) - 93.5 * math.cos(3 * F) + 0.118 * math.cos(5 * F)
# A street of the board has the name of the real one that runs beside at least half of it, no more than so many ft away.
# The straight streets of the design are up to 43 ft from the real ones, and the streets between the houses about 2 ft
FAR, HALF = 45, 0.5
SHORT = {"Avenue": "Ave", "Street": "St", "Highway": "Hwy", "Place": "Pl", "Drive": "Dr", "Lane": "Ln", "Court": "Ct", "Boulevard": "Blvd", "Road": "Rd", "Turnpike": "Tpke"}
# the map has the two ends of Merrick Ave by names that no address has, and one street spelled two ways
SAME = {"Merrick Avenue North": "Merrick Avenue", "Merrick Avenue South": "Merrick Avenue", "Copper Beach Place": "Copper Beech Place"}

design = json.loads(DESIGN.read_text())
turn = design["turn"]
C, S = math.cos(turn["a"]), math.sin(turn["a"])
base = [v / 10 for v in design["base"]]


def short(name):
    """Park Avenue East is Park Ave East, and Court Street is Court St: only the last word of the kind gets short."""
    words = SAME.get(name, name).split()
    last = max((i for i, w in enumerate(words) if w in SHORT), default=-1)
    return " ".join(SHORT[w] if i == last else w for i, w in enumerate(words))


def on_board(lat, lon):
    """Degrees to ft in the design's own axes."""
    x = STATION[0] + (lon - LON0) * LON / FT - turn["x"]
    y = STATION[1] + (lat - LAT0) * LAT / FT - turn["y"]
    return C * x + S * y, C * y - S * x


def fetch():
    """Only the edges of the board go out, and only streets and house numbers come back."""
    x0, y0, x1, y1 = base
    pts = []
    for p, q in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)):
        x, y = C * p - S * q + turn["x"], S * p + C * q + turn["y"]
        pts.append((LAT0 + (y - STATION[1]) * FT / LAT, LON0 + (x - STATION[0]) * FT / LON))
    box = ",".join(f"{v:.5f}" for v in (min(p[0] for p in pts) - 0.001, min(p[1] for p in pts) - 0.001, max(p[0] for p in pts) + 0.001, max(p[1] for p in pts) + 0.001))
    ask = f'[out:json][timeout:40];(way[highway][name]({box});nwr["addr:housenumber"]({box}););out tags geom;'
    r = urllib.request.Request("https://overpass-api.de/api/interpreter", urllib.parse.urlencode({"data": ask}).encode(), {"User-Agent": "map-lookup/1.0"})
    save(json.load(urllib.request.urlopen(r, timeout=60)))


def save(got):
    """Keeps what is used: the lines of the streets, and the place, number, street and ZIP code of each address."""
    streets, places = [], []
    for e in got["elements"]:
        t = e.get("tags", {})
        line = [(p["lat"], p["lon"]) for p in e.get("geometry", []) if p]
        if "highway" in t:
            streets.append({"name": t["name"], "line": [[round(v, 6) for v in p] for p in line]})
        elif t.get("addr:street"):
            pts = [(e["lat"], e["lon"])] if "lat" in e else line or [(p["lat"], p["lon"]) for m in e.get("members", []) for p in m.get("geometry", []) if p]
            if pts:
                places.append({"at": [round(sum(p[k] for p in pts) / len(pts), 6) for k in (0, 1)], "number": t["addr:housenumber"], "street": t["addr:street"], "zip": t.get("addr:postcode")})
    about = "Streets and addresses from OpenStreetMap, (c) OpenStreetMap contributors, https://www.openstreetmap.org/copyright, Open Database License."
    rows = lambda l: ",\n".join(json.dumps(v, separators=(",", ":")) for v in l)
    RAW.write_text(f'{{"about":{json.dumps(about)},"read":{json.dumps(got["osm3s"]["timestamp_osm_base"])},\n"streets":[\n{rows(streets)}\n],\n"addresses":[\n{rows(places)}\n]}}\n')


def across(q, u, a, b):
    """How far q is from the line a to b, when that runs the same way as u."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = math.hypot(dx, dy)
    if n == 0 or abs(u[0] * dx + u[1] * dy) / n < 0.85:
        return None
    t = max(0, min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / n / n))
    e = (q[0] - a[0] - t * dx, q[1] - a[1] - t * dy)
    return math.hypot(*e), e, (-dy / n, dx / n)


def beside(a, b, parts, far):
    """The real streets along a part of a street: [(name, how much of it, how far)], the best one first."""
    n = math.hypot(b[0] - a[0], b[1] - a[1])
    many, u, seen = max(1, int(n / 20)), ((b[0] - a[0]) / n, (b[1] - a[1]) / n), defaultdict(list)
    for i in range(many):
        q = [a[k] + (i + 0.5) / many * (b[k] - a[k]) for k in (0, 1)]
        near = {}
        for name, p, r in parts:
            hit = across(q, u, p, r)
            if hit and hit[0] < min(far, near.get(name, far)):
                near[name] = hit[0]
        for name, v in near.items():
            seen[name].append(v)
    out = [(name, len(v) / many, sum(v) / len(v)) for name, v in seen.items()]
    return sorted(out, key=lambda o: o[2] + (1 - o[1]) * far)


def onto_block(p, blocks, far=20):
    """A door on the sidewalk goes 2 ft over the street edge, onto its lot. The design's sidewalks are not quite the real ones."""
    best = None
    for ring in blocks:
        odd = False
        for a, b in zip(ring, ring[1:] + ring[:1]):
            if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]:
                odd = not odd
            dx, dy = b[0] - a[0], b[1] - a[1]
            t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / ((dx * dx + dy * dy) or 1)))
            e = (a[0] + t * dx - p[0], a[1] + t * dy - p[1])
            if best is None or math.hypot(*e) < best[0]:
                best = (math.hypot(*e), e)
        if odd:
            return p
    n, e = best
    return tuple(p[k] + e[k] * (n + 2) / n for k in (0, 1)) if 0 < n < far else p


def middle(v):
    v = sorted(v)
    return v[len(v) // 2]


def main():
    raw = json.loads(RAW.read_text())
    parts = [(short(s["name"]), on_board(*p), on_board(*q)) for s in raw["streets"] for p, q in zip(s["line"], s["line"][1:])]
    ways = [(w[0], [(w[1][i] / 10, w[1][i + 1] / 10) for i in range(0, len(w[1]), 2)]) for w in design["ways"]]
    # The station's place on the map is only good to some 60 ft. The narrow streets come straight from the model, so they say
    # how far everything has to move: the middle of how far they are off, to the side for those that run north and up for the others
    move = [0, 0]
    for _ in range(3):
        off = ([], [])
        moved = [(n, *((p[0] + move[0], p[1] + move[1]) for p in ab)) for n, *ab in parts]
        for w, pts in ways:
            if w != 26:
                continue
            for a, b in zip(pts, pts[1:]):
                n = math.hypot(b[0] - a[0], b[1] - a[1])
                u, best = ((b[0] - a[0]) / n, (b[1] - a[1]) / n), beside(a, b, moved, 90)
                if n < 100 or not best or best[0][1] < 0.99:
                    continue
                q = [(a[k] + b[k]) / 2 for k in (0, 1)]
                hits = [h for name, p, r in moved if name == best[0][0] and (h := across(q, u, p, r))]
                _, e, side = min(hits, key=lambda h: h[0])
                for k in (0, 1):
                    if abs(side[k]) > 0.95:
                        off[k].append(e[k])
        move = [move[k] + middle(off[k]) for k in (0, 1)]
    parts = [(n, *((p[0] + move[0], p[1] + move[1]) for p in ab)) for n, *ab in parts]
    print("moved by", [round(v, 1) for v in move], "ft")

    names, list_of = [], []
    number = lambda n: names.index(n) if n in names else (names.append(n), len(names) - 1)[1]
    for _, pts in ways:
        row = []
        for a, b in zip(pts, pts[1:]):
            best = next((o for o in beside(a, b, parts, FAR) if o[1] >= HALF), None)
            row.append(number(best[0]) if best else -1)
        list_of.append(row[0] if len(set(row)) == 1 else row)
    known = list(names)
    # the outer edge of each block, up to the back of the sidewalk
    blocks = [[(b[0][i] / 10, b[0][i + 1] / 10) for i in range(0, len(b[0]), 2)] if isinstance(b[0], list) else [(b[i] / 10, b[i + 1] / 10) for i in range(0, len(b), 2)] for b in design["blocks"]]
    zips, at = Counter(), []
    for p in raw["addresses"]:
        x, y = (v + move[k] for k, v in enumerate(on_board(*p["at"])))
        name, no = short(p["street"]), re.sub(r"\s", "", p["number"])
        if not (base[0] < x < base[2] and base[1] < y < base[3]):
            continue
        zips[p["zip"]] += 1
        # South Hewlett Ave is on Hewlett Ave. Numbers like 1930-23 are shops inside the mall
        if re.fullmatch(r"\d+[A-Z]?", no) and any(name == k or name.endswith(" " + k) for k in known):
            x, y = onto_block((x, y), blocks)
            at.append([round(x), round(y), no, number(name)])
    print(sum(w >= 0 for r in list_of for w in (r if isinstance(r, list) else [r])), "parts with a name,", len(known), "names,", len(at), "addresses,", zips)
    about = "Made by tools/build_streets.py. Street names and addresses (c) OpenStreetMap contributors, https://www.openstreetmap.org/copyright, Open Database License."
    rows = ",\n".join(json.dumps(a, separators=(",", ":")) for a in sorted(at, key=lambda a: (a[3], a[0], a[1])))
    OUT.write_text(f'{{"about":{json.dumps(about)},"zip":"{zips.most_common(1)[0][0]}",\n"names":{json.dumps(names)},\n"ways":{json.dumps(list_of, separators=(",", ":"))},\n"addresses":[\n{rows}\n]}}\n')


if __name__ == "__main__":
    if "--fetch" in sys.argv:
        fetch()
    if "--from" in sys.argv:
        save(json.loads(Path(sys.argv[-1]).read_text()))
    main()
