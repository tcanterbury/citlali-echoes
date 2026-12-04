"""SEED the dark cave branch (M5) into levels/citlali.ldtk: four unlit rooms, cave3_a ... cave3_d.

    python tools/gen_cave.py --force     # first: cave1_b gets its south door
    python tools/gen_cave3.py [--force]
    python tools/ldtk_to_lua.py

Every room is dark (no torches): the flashlight is the only light, so the crank matters.
  cave3_a  three glyphs to wake with the beam. East gate.
  cave3_b  two blocks, two plates (the cave1_b layout, in the dark). East gate.
  cave3_c  bats and a snake harry you while you wake three glyphs. East gate.
  cave3_d  the last chamber: a chest with a Loteria card.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ldtk_lib
import gen_cave as g

T = 16


def rooms():
    out = []
    a = g.Room("cave3_a", dark=True, seed=41)
    a.wall(5, 2, 6, 8); a.wall(10, 7, 11, 12); a.wall(14, 2, 15, 7)
    a.wall(19, 2, 20, 5); a.wall(19, 8, 20, 12)
    a.door("north", 11, 0, 2, 2, "cave1_b", "south")
    a.door("east", 23, 6, 2, 2, "cave3_b", "west")
    a.gate(19, 6, 2, 2, "cave3_a")
    a.glyph(3, 12, "cave3_a"); a.glyph(8, 3, "cave3_a"); a.glyph(17, 11, "cave3_a")
    a.sign(8, 11, "cave3_sign_a")
    out.append(a)

    b = g.Room("cave3_b", dark=True, seed=42)
    b.wall(10, 2, 11, 12); b.clear(10, 6, 11, 8)
    b.wall(19, 2, 20, 5); b.wall(19, 9, 20, 12)
    b.door("west", 0, 6, 2, 2, "cave3_a", "east")
    b.door("east", 23, 6, 2, 2, "cave3_c", "west")
    b.gate(19, 6, 2, 3, "cave3_b")
    b.block(6, 4); b.block(6, 10)
    b.switch(14, 6, "cave3_b"); b.switch(14, 8, "cave3_b")
    b.sign(3, 8, "cave3_sign_b")
    out.append(b)

    c = g.Room("cave3_c", dark=True, seed=43)
    c.wall(6, 2, 7, 8); c.wall(12, 7, 13, 12); c.wall(16, 4, 17, 9)
    c.wall(19, 2, 20, 5); c.wall(19, 8, 20, 12)
    c.door("west", 0, 6, 2, 2, "cave3_b", "east")
    c.door("east", 23, 6, 2, 2, "cave3_d", "west")
    c.gate(19, 6, 2, 2, "cave3_c")
    c.glyph(3, 12, "cave3_c"); c.glyph(10, 3, "cave3_c"); c.glyph(15, 12, "cave3_c")
    c.add("Enemy", 9 * T + 8, 9 * T + 16, img="bat", hp=1)
    c.add("Enemy", 14 * T + 8, 3 * T + 16, img="bat", hp=1)
    c.add("Enemy", 4 * T + 8, 6 * T + 16, img="snake", hp=2)
    c.sign(3, 9, "cave3_sign_c")
    out.append(c)

    d = g.Room("cave3_d", dark=True, seed=44)
    d.door("west", 0, 6, 2, 2, "cave3_c", "east")
    d.wall(9, 4, 14, 5); d.wall(9, 6, 9, 8); d.wall(14, 6, 14, 8)
    d.chest(11, 6, "big", card="laluna")
    d.gate(10, 9, 4, 1, "cave3_d")
    d.glyph(4, 3, "cave3_d"); d.glyph(19, 11, "cave3_d")
    d.sign(3, 9, "cave3_sign_d")
    out.append(d)
    return out


def main():
    force = "--force" in sys.argv
    doc = json.load(open(g.LDTK, encoding="utf-8"))
    if any(lv["identifier"].startswith("cave3_") for lv in doc["levels"]) and not force:
        print("cave3_* rooms already exist; pass --force to rebuild them")
        return
    doc["levels"] = [lv for lv in doc["levels"] if not lv["identifier"].startswith("cave3_")]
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
    print("cave3_a ... cave3_d written; now run: python tools/ldtk_to_lua.py")


if __name__ == "__main__":
    main()
