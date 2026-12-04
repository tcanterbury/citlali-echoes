"""SEED the first combat cave (M5) into levels/citlali.ldtk.

    python tools/gen_cave2.py [--force]
    python tools/ldtk_to_lua.py

Adds the Boss entity type, opens a west door in the Valle (valle_2x2) with a sign, and adds four
1-screen rooms, cave2_a ... cave2_d. Existing cave2_* rooms are left alone unless --force.

  cave2_a  coyotes (charge, then retreat). Clear the room to open the east gate.
  cave2_b  bats (erratic) and scorpions (sideways). Clear them to open the east gate.
  cave2_c  the boss, Piedra Grande. Hook its glowing arm with the Lazo (B), then hit it while it
           is off balance. Beating it opens the east gate and the sealed alcove door in cave2_a.
  cave2_d  the prize: copper ore on a pedestal (flag found_copper_ore), and an exit door to cave2_a.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ldtk_lib
import gen_cave as g

T = 16


class R(g.Room):
    def enemy(self, tx, ty, img, hp):
        self.add("Enemy", tx * T + 8, ty * T + 16, img=img, hp=hp)

    def boss(self, tx, ty):
        self.ents.append({"kind": "Boss", "x": tx * T + 8, "y": ty * T + 16, "fields": {"kind": "piedra"}})

    def pedestal(self, tx, ty, item):
        self.add("Pedestal", tx * T + 8, ty * T + 16, item=item)


def rooms():
    out = []
    a = R("cave2_a", seed=21)
    a.wall(8, 4, 9, 5); a.wall(8, 9, 9, 10); a.wall(14, 6, 15, 8)       # cover for the coyote dashes
    a.wall(19, 2, 20, 5); a.wall(19, 8, 20, 12)
    a.wall(11, 11, 11, 12); a.wall(14, 11, 14, 12)                      # the sealed alcove (south door)
    a.door("west", 0, 6, 2, 2, "valle_2x2", "cave2")
    a.door("east", 23, 6, 2, 2, "cave2_b", "west")
    a.door("shortcut", 12, 13, 2, 2, "cave2_d", "exit")
    a.gate(19, 6, 2, 2, "clear_cave2_a")
    a.gate(12, 11, 2, 1, "cave2_boss")
    a.enemy(12, 3, "coyote", 3); a.enemy(17, 10, "coyote", 3)
    a.sign(3, 8, "cave2_sealed")
    a.torch(5, 2); a.torch(17, 2)
    out.append(a)

    b = R("cave2_b", seed=22)
    b.wall(6, 4, 7, 5); b.wall(6, 9, 7, 10); b.wall(16, 6, 17, 8)
    b.wall(19, 2, 20, 5); b.wall(19, 8, 20, 12)
    b.door("west", 0, 6, 2, 2, "cave2_a", "east")
    b.door("east", 23, 6, 2, 2, "cave2_c", "west")
    b.gate(19, 6, 2, 2, "clear_cave2_b")
    for p in ((10, 3), (12, 10), (14, 4)):
        b.enemy(p[0], p[1], "bat", 1)
    b.enemy(11, 7, "alacran", 3); b.enemy(15, 11, "alacran", 3)
    b.torch(5, 2); b.torch(15, 2)
    out.append(b)

    c = R("cave2_c", seed=23)
    c.wall(5, 4, 6, 5); c.wall(18, 4, 19, 5); c.wall(5, 9, 6, 10); c.wall(18, 9, 19, 10)   # pillars
    c.door("west", 0, 6, 2, 2, "cave2_b", "east")
    c.door("east", 23, 6, 2, 2, "cave2_d", "west")
    c.wall(21, 2, 22, 5); c.wall(21, 8, 22, 12)
    c.gate(21, 6, 2, 2, "cave2_boss")
    c.boss(12, 6)
    c.sign(3, 8, "cave2_sign_boss")
    c.torch(8, 2); c.torch(16, 2)
    out.append(c)

    d = R("cave2_d", seed=24)
    d.door("west", 0, 6, 2, 2, "cave2_c", "east")
    d.door("exit", 12, 0, 2, 2, "cave2_a", "shortcut")
    d.pedestal(12, 7, "found_copper_ore")
    d.torch(9, 4); d.torch(15, 4)
    out.append(d)
    return out


def main():
    force = "--force" in sys.argv
    doc = json.load(open(g.LDTK, encoding="utf-8"))
    ents = doc["defs"]["entities"]
    if not any(x["identifier"] == "Boss" for x in ents):
        ents.append(ldtk_lib._entity_def("Boss"))
    if any(lv["identifier"].startswith("cave2_") for lv in doc["levels"]) and not force:
        print("cave2_* rooms already exist; pass --force to rebuild them")
        return
    doc["levels"] = [lv for lv in doc["levels"] if not lv["identifier"].startswith("cave2_")]

    # the cave mouth: a west door in the Valle (rows 14-15)
    valle = next(lv for lv in doc["levels"] if lv["identifier"] == "valle_2x2")
    layers = {l["__identifier"]: l for l in valle["layerInstances"]}
    for gt in layers["Tiles"]["gridTiles"]:
        if gt["px"][0] in (0, 16) and gt["px"][1] in (224, 240):
            gt["t"], gt["src"], gt["d"] = 0, [0, 0], [0]
    ve = layers["Entities"]["entityInstances"]
    ve[:] = [e for e in ve if not (e["__identifier"] == "Door" and any(
        f["__identifier"] == "name" and f["__value"] == "cave2" for f in e["fieldInstances"]))]
    proj = ldtk_lib.Project()
    proj._uid = doc["nextUid"] - 1
    tmp = [{"kind": "Door", "x": 0, "y": 224, "w": 32, "h": 32,
            "fields": {"name": "cave2", "target_room": "cave2_a", "target_door": "west"}},
           {"kind": "Sign", "x": 72, "y": 224, "fields": {"text": "cave2_mouth_sign", "img": "k_sign"}}]
    proj.add_level("tmp", 25, 15, [[1] * 25 for _ in range(15)], tmp)
    ve += next(l for l in proj.levels[0]["layerInstances"] if l["__identifier"] == "Entities")["entityInstances"]
    doc["nextUid"] = proj._uid + 1

    proj = ldtk_lib.Project()
    proj._uid = doc["nextUid"] - 1
    proj._wx = max(lv["worldX"] + lv["pxWid"] for lv in doc["levels"]) + 64
    for r in rooms():
        proj.add_level(r.name, g.W, g.H, r.grid(), r.ents, dark=r.dark)
    doc["levels"] += proj.levels
    doc["nextUid"] = proj._uid + 1
    with open(g.LDTK, "w", newline="\n") as f:
        json.dump(doc, f, indent=2)
        f.write("\n")
    print("cave2_a ... cave2_d written; now run: python tools/ldtk_to_lua.py")


if __name__ == "__main__":
    main()
