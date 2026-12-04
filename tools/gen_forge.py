"""SEED the forge hub (M5 slice 2) into levels/citlali.ldtk.

    python tools/gen_forge.py [--force]
    python tools/ldtk_to_lua.py

Adds the Smith entity type, opens a north door in the Valle (valle_2x2, at x 384..415) with a sign,
and adds one 1-screen lit room, tianguis: the market with the forge at the back. The stall is
shuttered until the copper ore is found (see source/world/forge.lua).
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ldtk_lib
import gen_cave as g

T = 16


def room():
    r = g.Room("tianguis", seed=31)
    r.door("south", 11, 13, 2, 2, "valle_2x2", "north")
    r.add("Smith", 12 * T + 8, 7 * T)
    r.wall(3, 4, 4, 5); r.wall(20, 4, 21, 5)             # empty stalls along the walls
    r.sign(8, 10, "forge_sign")
    r.torch(7, 3); r.torch(17, 3)
    return r


def main():
    force = "--force" in sys.argv
    doc = json.load(open(g.LDTK, encoding="utf-8"))
    ents = doc["defs"]["entities"]
    if not any(x["identifier"] == "Smith" for x in ents):
        ents.append(ldtk_lib._entity_def("Smith"))
    if any(lv["identifier"] == "tianguis" for lv in doc["levels"]) and not force:
        print("tianguis already exists; pass --force to rebuild it")
        return
    doc["levels"] = [lv for lv in doc["levels"] if lv["identifier"] != "tianguis"]

    # the way in: a north door in the Valle (tiles x 24..25, rows 0..1)
    valle = next(lv for lv in doc["levels"] if lv["identifier"] == "valle_2x2")
    layers = {l["__identifier"]: l for l in valle["layerInstances"]}
    for gt in layers["Tiles"]["gridTiles"]:
        if gt["px"][0] in (384, 400) and gt["px"][1] in (0, 16):
            gt["t"], gt["src"], gt["d"] = 0, [0, 0], [0]
    ve = layers["Entities"]["entityInstances"]
    ve[:] = [e for e in ve if not (e["__identifier"] == "Door" and any(
        f["__identifier"] == "name" and f["__value"] == "north" for f in e["fieldInstances"]))]
    ve[:] = [e for e in ve if not (e["__identifier"] == "Sign" and any(
        f["__identifier"] == "text" and f["__value"] == "forge_sign" for f in e["fieldInstances"]))]
    proj = ldtk_lib.Project()
    proj._uid = doc["nextUid"] - 1
    tmp = [{"kind": "Door", "x": 384, "y": 0, "w": 32, "h": 32,
            "fields": {"name": "north", "target_room": "tianguis", "target_door": "south"}},
           {"kind": "Sign", "x": 360, "y": 72, "fields": {"text": "forge_sign", "img": "k_sign"}}]
    proj.add_level("tmp", 25, 15, [[1] * 25 for _ in range(15)], tmp)
    ve += next(l for l in proj.levels[0]["layerInstances"] if l["__identifier"] == "Entities")["entityInstances"]
    doc["nextUid"] = proj._uid + 1

    proj = ldtk_lib.Project()
    proj._uid = doc["nextUid"] - 1
    proj._wx = max(lv["worldX"] + lv["pxWid"] for lv in doc["levels"]) + 64
    r = room()
    proj.add_level(r.name, g.W, g.H, r.grid(), r.ents, dark=r.dark)
    doc["levels"] += proj.levels
    doc["nextUid"] = proj._uid + 1
    with open(g.LDTK, "w", newline="\n") as f:
        json.dump(doc, f, indent=2)
        f.write("\n")
    print("tianguis written; now run: python tools/ldtk_to_lua.py")


if __name__ == "__main__":
    main()
