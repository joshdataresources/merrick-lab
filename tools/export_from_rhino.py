"""Reads the open Merrick model and writes data/merrick-rhino.json. Read only: it never changes the model.

Run it inside Rhino 8 with Merrick-DT-rhino8.3dm open (through the Rhino connector, or the script editor).
Set OUT to this repo's data folder first. The file is labeled millimeters but is drawn in meters (the two
rails are 1.45 units apart), so every number here is a meter. Then run: npm run data
"""
import json
import math

import Rhino

OUT = "/path/to/merrick-lab/data/merrick-rhino.json"
try:
    doc = __rhino_doc__  # through the connector
except NameError:
    doc = Rhino.RhinoDoc.ActiveDoc
L = {l.FullPath.split("::")[-1]: l.Index for l in doc.Layers if not l.IsDeleted}
R = lambda v: round(float(v), 3)


def objs(name):
    s = Rhino.DocObjects.ObjectEnumeratorSettings()
    s.HiddenObjects = s.LockedObjects = s.NormalObjects = True
    s.LayerIndexFilter = L[name]
    return list(doc.Objects.GetObjectList(s))


def poly(c):
    ok, p = c.TryGetPolyline()
    if not ok:
        ok, p = c.ToPolyline(0, 0, 0.1, 0, 0, 0.05, 0, 0, True).TryGetPolyline()
    return [[R(q.X), R(q.Y), R(q.Z)] for q in p]


def loops(face):
    out = []
    for lp in face.Loops:
        p = [a[:2] for a in poly(lp.To3dCurve())]
        p = p[:-1] if len(p) > 1 and p[0] == p[-1] else p
        if str(lp.LoopType) == "Outer":
            out.insert(0, p)
        elif str(lp.LoopType) == "Inner":
            out.append(p)
    return out


faces = lambda o: [poly(f.OuterLoop.To3dCurve())[:-1] for f in o.Geometry.Faces]
out = {"source": doc.Name, "unitInModel": "m (file labelled %s)" % doc.ModelUnitSystem, "buildings": []}
for o in objs("05 Buildings"):
    bb = o.Geometry.GetBoundingBox(True)
    for f in o.Geometry.Faces:
        c = f.GetBoundingBox(True)
        if c.Max.Z - c.Min.Z < 0.01 and abs(c.Min.Z - bb.Min.Z) < 0.01:
            out["buildings"].append({"id": str(o.Id), "z0": R(bb.Min.Z), "z1": R(bb.Max.Z), "p": loops(f)})
            break
out["roofs"] = [faces(o) for o in objs("06 Roofs - Pitched")]
for key, name in {
    "green": "02 Green Space", "water": "03 Water", "parking": "04 Parking", "stHighway": "07 Street - Highway",
    "stSecondary": "08 Street - Secondary", "stLocal": "09 Street - Local", "stService": "10 Street - Service",
    "sidewalks": "11 Sidewalks", "base": "01 Base Plate",
}.items():
    out[key] = [loops(f) for o in objs(name) for f in o.Geometry.Faces]
for key, name in {
    "rail": "15 Railway (LIRR)", "waterway": "16 Waterway", "paths": "17 Park Paths",
    "clHighway": "90 Centreline - Highway", "clSecondary": "91 Centreline - Secondary",
    "clLocal": "92 Centreline - Local", "clService": "93 Centreline - Service",
}.items():
    out[key] = [[q[:2] for q in poly(o.Geometry)] for o in objs(name)]
out["trees"] = []
for o in objs("12 Trees"):
    x = o.InstanceXform
    out["trees"].append([R(x.M03), R(x.M13), R(x.M23), R(math.hypot(x.M00, x.M10)), R(x.M22)])
for key, name in {
    "viaduct": "30 Station - Viaduct", "platform": "31 Station - Platform", "canopy": "32 Station - Canopy",
    "headhouse": "33 Station - Head House", "track": "34 Station - Track",
}.items():
    out[key] = [faces(o) for o in objs(name)]
out["markers"] = [
    {"text": o.Geometry.Text, "p": [R(o.Geometry.Point.X), R(o.Geometry.Point.Y)]}
    for o in objs("20 Site Marker")
    if hasattr(o.Geometry, "Text")
]
with open(OUT, "w") as f:
    f.write(json.dumps(out, separators=(",", ":")))
print({k: len(v) for k, v in out.items()})
