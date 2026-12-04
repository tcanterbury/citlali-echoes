"""SEED the first cave (M4) into levels/citlali.ldtk.

Run from the project root (needs Python 3; PIL is not used):
    python tools/gen_cave.py [--force]
    python tools/ldtk_to_lua.py          # then regenerate the Lua rooms

What it does to levels/citlali.ldtk (your other rooms are left alone):
  * adds the M4 entity types (Chest, Block, Switch, Gate, Glyph, Hook) and the optional Door.flag
    field to the project definitions, if they are not there yet;
  * opens a second door in the Valle nook (valle_east, east wall) with a sign: the cave mouth;
  * adds five 1-screen rooms, cave1_a ... cave1_e (see docs/GAME_SPEC.md, "First cave").

Like gen_room.py it will NOT touch cave rooms that already exist (so hand edits in LDtk are safe)
unless you pass --force, which deletes and rebuilds all cave1_* rooms.

The rooms (each 25 x 15 tiles, 2-tile stone border; doors are gaps in it):
  cave1_a  lit   entrance. Push a block onto a plate to open the gap in the divider. A sealed
                 door (south) opens later as a shortcut.
  cave1_b  lit   two blocks, two plates, a divider you must route them through.
  cave1_c  dark  three glyphs wake when the flashlight beam rests on them. Crank if it runs low.
  cave1_d  lit   the midpoint: the big chest (the Lazo) behind a gate. Turn the CRANK at the winch to
                 raise the gate. Two snakes.
  cave1_e  lit   a chasm only the Lazo crosses (hook posts), the small chest (a Loteria card),
                 and the exit that opens the shortcut into cave1_a.
"""
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ldtk_lib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LDTK = os.path.join(ROOT, "levels", "citlali.ldtk")
T = 16
W, H = 25, 15
GROUND, ROCKS = 1, [12, 13, 14, 15, 16]
F_TL, F_T, F_TR, F_L, F_C, F_R, F_BL, F_B, F_BR, FILL = 17, 18, 19, 20, 21, 22, 23, 24, 25, 26


class Room:
    """One cave room: a solid mask, entities, and the tile grid derived from them."""

    def __init__(self, name, dark=False, seed=1):
        self.name, self.dark = name, dark
        self.rng = random.Random(seed)
        self.solid = [[(y < 2 or y >= H - 2 or x < 2 or x >= W - 2) for x in range(W)] for y in range(H)]
        self.ents = []

    # --- tiles (all arguments in tile coordinates) ---
    def wall(self, x0, y0, x1, y1):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.solid[y][x] = True

    def clear(self, x0, y0, x1, y1):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.solid[y][x] = False

    def grid(self):
        def s(x, y):
            return not (0 <= x < W and 0 <= y < H) or self.solid[y][x]
        g = [[GROUND] * W for _ in range(H)]
        for y in range(H):
            for x in range(W):
                if not self.solid[y][x]:
                    if self.rng.random() < 0.05:
                        g[y][x] = self.rng.choice(ROCKS)
                    continue
                u, d, l, r = not s(x, y - 1), not s(x, y + 1), not s(x - 1, y), not s(x + 1, y)
                if u and l: t = F_TL
                elif u and r: t = F_TR
                elif d and l: t = F_BL
                elif d and r: t = F_BR
                elif u: t = F_T
                elif d: t = F_B
                elif l: t = F_L
                elif r: t = F_R
                elif any(not s(x + i, y + j) for i in (-1, 1) for j in (-1, 1)): t = F_C
                else: t = FILL
                g[y][x] = t
        return g

    # --- entities (px; tile helpers below) ---
    def add(self, kind, x, y, w=None, h=None, **fields):
        e = {"kind": kind, "x": x, "y": y, "fields": fields}
        if w is not None: e["w"] = w
        if h is not None: e["h"] = h
        self.ents.append(e)

    def door(self, name, tx, ty, tw, th, target_room, target_door, flag=""):
        self.clear(tx, ty, tx + tw - 1, ty + th - 1)
        self.add("Door", tx * T, ty * T, tw * T, th * T, name=name, target_room=target_room,
                 target_door=target_door, flag=flag)

    def sign(self, tx, ty, text):
        self.add("Sign", tx * T + 8, ty * T + 16, text=text, img="k_sign")

    def torch(self, tx, ty):
        self.add("Prop", tx * T + 8, ty * T + 16, img="k_torch", cw=0, ch=0)

    def block(self, tx, ty): self.add("Block", tx * T, ty * T)
    def switch(self, tx, ty, flag): self.add("Switch", tx * T, ty * T, flag=flag)
    def glyph(self, tx, ty, flag): self.add("Glyph", tx * T, ty * T, flag=flag)
    def hook(self, tx, ty): self.add("Hook", tx * T, ty * T)
    def winch(self, tx, ty, flag): self.add("Winch", tx * T, ty * T, flag=flag)
    def gate(self, tx, ty, tw, th, flag): self.add("Gate", tx * T, ty * T, tw * T, th * T, flag=flag)
    def pit(self, tx, ty, tw, th): self.add("Pit", tx * T, ty * T, tw * T, th * T)
    def snake(self, tx, ty): self.add("Enemy", tx * T + 8, ty * T + 16, img="snake", hp=2)

    def chest(self, tx, ty, size, item="", card=""):
        self.add("Chest", tx * T, ty * T, (32 if size == "big" else 16), 16, size=size, item=item, card=card)


def cave_rooms():
    rooms = []

    # ---- A: entrance, the first block and plate -------------------------------------------
    a = Room("cave1_a", seed=11)
    a.wall(12, 2, 13, 12)                       # divider, gap on rows 6-7
    a.clear(12, 6, 13, 7)
    a.wall(15, 11, 15, 12); a.wall(18, 11, 18, 12)   # the shortcut alcove (south door)
    a.door("west", 0, 6, 2, 2, "valle_east", "cave")
    a.door("east", 23, 6, 2, 2, "cave1_b", "west")
    a.door("shortcut", 16, 13, 2, 2, "cave1_e", "exit")
    a.gate(12, 6, 2, 2, "cave1_a")              # opens when the plate is pressed
    a.gate(16, 11, 2, 1, "cave1_shortcut")      # opens once you have come through the cave
    a.block(5, 4); a.switch(9, 8, "cave1_a")
    a.sign(3, 8, "cave1_sign_block")
    a.sign(17, 9, "cave1_sealed")
    a.torch(5, 2); a.torch(19, 2)
    rooms.append(a)

    # ---- B: two blocks, two plates -----------------------------------------------------------
    b = Room("cave1_b", seed=12)
    b.wall(10, 2, 11, 12); b.clear(10, 6, 11, 8)     # divider, a 3-tile gap
    b.wall(19, 2, 20, 5); b.wall(19, 9, 20, 12)      # the east passage
    b.door("west", 0, 6, 2, 2, "cave1_a", "east")
    b.door("east", 23, 6, 2, 2, "cave1_c", "west")
    b.door("south", 13, 13, 2, 2, "cave3_a", "north")  # the dark branch (gen_cave3.py)
    b.gate(19, 6, 2, 3, "cave1_b")
    b.block(6, 4); b.block(6, 10)
    b.switch(14, 6, "cave1_b"); b.switch(14, 8, "cave1_b")
    b.sign(3, 8, "cave1_sign_blocks2")
    b.torch(5, 2); b.torch(15, 2)
    rooms.append(b)

    # ---- C: dark room, three glyphs ------------------------------------------------------------
    c = Room("cave1_c", dark=True, seed=13)
    c.wall(4, 4, 11, 5)                              # a long wall in the north-west
    c.wall(9, 8, 10, 12)                             # and a pillar wall in the south
    c.wall(14, 4, 15, 8)                             # a wall in the middle
    c.wall(19, 2, 20, 5); c.wall(19, 8, 20, 12)      # the east passage
    c.door("west", 0, 6, 2, 2, "cave1_b", "east")
    c.door("east", 23, 6, 2, 2, "cave1_d", "west")
    c.gate(19, 6, 2, 2, "cave1_c")
    c.glyph(3, 2, "cave1_c"); c.glyph(17, 2, "cave1_c"); c.glyph(13, 12, "cave1_c")
    c.sign(3, 8, "cave1_sign_dark")
    rooms.append(c)

    # ---- D: the midpoint chest ----------------------------------------------------------------
    d = Room("cave1_d", seed=14)
    d.door("west", 0, 6, 2, 2, "cave1_c", "east")
    d.door("east", 23, 6, 2, 2, "cave1_e", "west")
    d.wall(9, 4, 14, 5); d.wall(9, 6, 9, 8); d.wall(14, 6, 14, 8)   # the alcove round the chest
    d.chest(11, 6, "big", item="lazo")
    d.gate(10, 9, 4, 1, "cave1_d")                   # its door: the winch raises it
    d.winch(5, 8, "cave1_d")
    d.sign(3, 8, "cave1_sign_winch")
    d.torch(7, 3); d.torch(16, 3)
    d.snake(6, 11); d.snake(19, 4)
    rooms.append(d)

    # ---- E: the chasm, the hook posts, the small chest, the way out -----------------------------------
    e = Room("cave1_e", seed=15)
    e.door("west", 0, 6, 2, 2, "cave1_d", "east")
    e.door("exit", 20, 0, 2, 2, "cave1_a", "shortcut", flag="cave1_shortcut")
    e.pit(9, 2, 6, 11)                               # the chasm: cols 9-14 (96 px), wall to wall
    e.hook(16, 7)                                    # east post: you are pulled to the east ledge
    e.hook(7, 10)                                    # west post: the way back
    e.chest(20, 10, "small", card="lamano")
    e.sign(5, 4, "cave1_sign_hook")
    e.torch(18, 3)
    rooms.append(e)
    return rooms


def merge_defs(doc):
    """Add the entity types and the Door.flag field to the project's definitions."""
    ents = doc["defs"]["entities"]
    have = {x["identifier"] for x in ents}
    for kind in ldtk_lib.ENTITY_DEFS:
        if kind not in have:
            ents.append(ldtk_lib._entity_def(kind))
    door = next(x for x in ents if x["identifier"] == "Door")
    if not any(f["identifier"] == "flag" for f in door["fieldDefs"]):
        door["fieldDefs"].append(ldtk_lib._field_def(ldtk_lib.UID_E["Door"] * 100 + 3, "flag", "String"))


def main():
    force = "--force" in sys.argv
    with open(LDTK, encoding="utf-8") as f:
        doc = json.load(f)
    merge_defs(doc)
    names = [lv["identifier"] for lv in doc["levels"]]
    old = [n for n in names if n.startswith("cave1_")]
    if old and not force:
        print("cave1_* rooms already exist in %s; pass --force to rebuild them" % LDTK)
        return
    doc["levels"] = [lv for lv in doc["levels"] if not lv["identifier"].startswith("cave1_")]

    # the cave mouth in the Valle nook
    nook = next(lv for lv in doc["levels"] if lv["identifier"] == "valle_east")
    layers = {l["__identifier"]: l for l in nook["layerInstances"]}
    for gt in layers["Tiles"]["gridTiles"]:           # open the east wall on rows 16-17
        if gt["px"][0] in (368, 384) and gt["px"][1] in (256, 272):
            gt["t"], gt["src"], gt["d"] = 0, [0, 0], [0]
    ents = layers["Entities"]["entityInstances"]
    if not any(e["__identifier"] == "Door" and any(
            f["__identifier"] == "name" and f["__value"] == "cave" for f in e["fieldInstances"]) for e in ents):
        proj = ldtk_lib.Project()
        proj._uid = doc["nextUid"] - 1
        probe = proj
        probe.add_level("tmp", 25, 15, [[1] * 25 for _ in range(15)], [
            {"kind": "Door", "x": 368, "y": 256, "w": 32, "h": 32,
             "fields": {"name": "cave", "target_room": "cave1_a", "target_door": "west"}},
            {"kind": "Sign", "x": 344, "y": 256, "fields": {"text": "cave_mouth_sign", "img": "k_sign"}},
        ])
        ents += next(l for l in probe.levels[0]["layerInstances"] if l["__identifier"] == "Entities")["entityInstances"]
        doc["nextUid"] = proj._uid + 1

    # the cave rooms, placed to the right of the last level in the world view
    proj = ldtk_lib.Project()
    proj._uid = doc["nextUid"] - 1
    proj._wx = max(lv["worldX"] + lv["pxWid"] for lv in doc["levels"]) + 64
    for r in cave_rooms():
        proj.add_level(r.name, W, H, r.grid(), r.ents, dark=r.dark)
    doc["levels"] += proj.levels
    doc["nextUid"] = proj._uid + 1
    with open(LDTK, "w", newline="\n") as f:
        json.dump(doc, f, indent=2)
        f.write("\n")
    print("cave1_a ... cave1_e written to levels/citlali.ldtk; now run: python tools/ldtk_to_lua.py")


if __name__ == "__main__":
    main()
