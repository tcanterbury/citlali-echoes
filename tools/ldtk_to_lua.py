"""Convert levels/citlali.ldtk into the Lua room tables the game loads.

Run from the project root:  python tools/ldtk_to_lua.py

Reads   levels/citlali.ldtk   (edit it in LDtk; layout is described in tools/ldtk_lib.py)
Writes  source/rooms/<level>.lua   one table per level, Rooms.<level> = {...}
        source/rooms/index.lua     imports every room and names the start room

Why our own converter and not the community PlaydateLDtkImporter library: we already
have a compact room format, and converting at build time means the game never parses
JSON at runtime (less memory, no startup cost). Re-evaluate if we need LDtk features
the converter does not cover (auto-layers, int grids, world view).

Conventions
  * Tiles layer "Tiles": LDtk tile id t (0-based) -> game tile id t + 1. Cells left empty
    become tile 1 (ground). Tiles with id >= SOLID_FROM are solid (see slice_art.py).
  * Entities layer: Door (rect, in the wall gap on a room edge), Spawn, Prop, Creature,
    Sign (text key), Pedestal (item id), Pit (rect), Vine (rect), Enemy (img, hp), and the
    M4 cave pieces Chest (size, item | card), Block, Switch (flag), Gate (rect, flag),
    Glyph (flag), Hook, Winch (flag). A Door may carry a flag it gives when used.
  * Level field "dark" (Bool): the room is dark (needs the flashlight).
  * A door's "landing" is where the player appears when arriving through it: just inside
    the room, in front of the door, facing away from the wall.
  * Level identifiers are used as-is for room names and file names (lowercase advised).
Validation errors (bad door targets, missing images, doors not on an edge...) stop the
run with exit code 1 and write nothing.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LDTK = os.path.join(ROOT, "levels", "citlali.ldtk")
OUT = os.path.join(ROOT, "source", "rooms")
IMAGES = os.path.join(ROOT, "source", "images")
DATA = os.path.join(ROOT, "source", "data")
T = 16
SOLID_FROM = 17  # keep in step with tools/slice_art.py / gen_room.py

# landing offset from the door's inner edge, per wall: (axis, sign, distance)
LANDING = {"s": ("y", -1, 10), "n": ("y", 1, 18), "e": ("x", -1, 12), "w": ("x", 1, 12)}


def lua_keys(filename):
    """Top-level keys of a data table: lines like '  key = ...' (two-space indent)."""
    path = os.path.join(DATA, filename)
    if not os.path.exists(path):
        return set()
    with open(path, encoding="utf-8") as f:
        return set(re.findall(r"^  (\w+) = ", f.read(), re.M))


STRING_KEYS = lua_keys("strings.lua")
ITEM_IDS = lua_keys("items.lua")


def card_ids():
    path = os.path.join(DATA, "loteria.lua")
    if not os.path.exists(path):
        return set()
    with open(path, encoding="utf-8") as f:
        return set(re.findall(r"\bid = '(\w+)'", f.read()))


CARD_IDS = card_ids()


def fields_of(ent):
    return {f["__identifier"]: f["__value"] for f in ent["fieldInstances"]}


def door_edge(d, pw, ph):
    x, y, w, h = d["x"], d["y"], d["w"], d["h"]
    edges = []
    if x == 0:
        edges.append("w")
    if x + w == pw:
        edges.append("e")
    if y == 0:
        edges.append("n")
    if y + h == ph:
        edges.append("s")
    return edges


def convert_level(lv, errors):
    name = lv["identifier"]
    if not re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", name):
        errors.append("level '%s': name must be a valid Lua identifier" % name)
    pw, ph = lv["pxWid"], lv["pxHei"]
    if pw % T or ph % T:
        errors.append("level %s: size %dx%d is not a multiple of %d" % (name, pw, ph, T))
    w, h = pw // T, ph // T
    layers = {l["__identifier"]: l for l in lv["layerInstances"]}
    if "Tiles" not in layers or "Entities" not in layers:
        errors.append("level %s: needs layers 'Tiles' and 'Entities'" % name)
        return None

    tiles = [1] * (w * h)
    for gt in layers["Tiles"]["gridTiles"]:
        cx, cy = gt["px"][0] // T, gt["px"][1] // T
        if 0 <= cx < w and 0 <= cy < h:
            tiles[cy * w + cx] = gt["t"] + 1

    lvf = {f["__identifier"]: f["__value"] for f in lv.get("fieldInstances", [])}
    room = {"name": name, "w": w, "h": h, "tiles": tiles, "spawns": {}, "props": [],
            "creatures": [], "doors": [], "signs": [], "pedestals": [], "pits": [], "vines": [],
            "enemies": [], "dark": bool(lvf.get("dark")),
            "chests": [], "blocks": [], "switches": [], "gates": [], "glyphs": [], "hooks": [], "winches": [], "bosses": [], "smiths": []}
    for e in layers["Entities"]["entityInstances"]:
        kind, f = e["__identifier"], fields_of(e)
        x, y = e["px"]
        if kind == "Spawn":
            if f.get("name") in room["spawns"]:
                errors.append("level %s: duplicate spawn '%s'" % (name, f.get("name")))
            room["spawns"][f.get("name") or "start"] = (x, y)
        elif kind == "Prop":
            img = f.get("img")
            if not img or not os.path.exists(os.path.join(IMAGES, "props", img + ".png")):
                errors.append("level %s: prop image '%s' not in source/images/props" % (name, img))
            p = {"img": img, "x": x, "y": y}
            if f.get("cw"):
                p["cw"], p["ch"] = f["cw"], f.get("ch") or 6
            room["props"].append(p)
        elif kind == "Creature":
            img = f.get("img")
            if not img or not os.path.exists(os.path.join(IMAGES, "sprites", img + ".png")):
                errors.append("level %s: creature image '%s' not in source/images/sprites" % (name, img))
            room["creatures"].append({"img": img, "x": x, "y": y, "fly": bool(f.get("fly"))})
        elif kind == "Sign":
            key, img = f.get("text"), f.get("img") or "k_sign"
            if key not in STRING_KEYS:
                errors.append("level %s: sign text key '%s' not in data/strings.lua" % (name, key))
            if not os.path.exists(os.path.join(IMAGES, "props", img + ".png")):
                errors.append("level %s: sign image '%s' not in source/images/props" % (name, img))
            room["signs"].append({"text": key, "img": img, "x": x, "y": y})
        elif kind == "Pedestal":
            item = f.get("item")
            if item not in ITEM_IDS:
                errors.append("level %s: pedestal item '%s' not in data/items.lua" % (name, item))
            room["pedestals"].append({"item": item, "x": x, "y": y})
        elif kind in ("Pit", "Vine"):
            r = {"x": x, "y": y, "w": e["width"], "h": e["height"]}
            room["pits" if kind == "Pit" else "vines"].append(r)
        elif kind == "Enemy":
            img = f.get("img")
            if not img or not os.path.exists(os.path.join(IMAGES, "sprites", img + ".png")):
                errors.append("level %s: enemy image '%s' not in source/images/sprites" % (name, img))
            room["enemies"].append({"img": img, "x": x, "y": y, "hp": f.get("hp") or 2})
        elif kind in ("Chest", "Block", "Switch", "Glyph", "Hook", "Gate", "Winch"):
            where = "level %s %s at %d,%d" % (name, kind, x, y)
            if x % T or y % T:
                errors.append("%s: not on the 16 px grid" % where)
            if kind == "Chest":
                size, item, card = f.get("size") or "small", f.get("item"), f.get("card")
                if size not in ("small", "big"):
                    errors.append("%s: size must be small or big" % where)
                if bool(item) == bool(card):
                    errors.append("%s: give exactly one of item or card" % where)
                if item and item not in ITEM_IDS:
                    errors.append("%s: item '%s' not in data/items.lua" % (where, item))
                if card and card not in CARD_IDS:
                    errors.append("%s: card '%s' not in data/loteria.lua" % (where, card))
                room["chests"].append({"x": x, "y": y, "w": e["width"], "size": size,
                                       "item": item or None, "card": card or None})
            elif kind == "Block":
                room["blocks"].append({"x": x, "y": y})
            elif kind == "Hook":
                room["hooks"].append({"x": x, "y": y})
            else:
                flag = f.get("flag")
                if not flag:
                    errors.append("%s: needs a flag" % where)
                if kind == "Switch":
                    room["switches"].append({"x": x, "y": y, "flag": flag})
                elif kind == "Glyph":
                    room["glyphs"].append({"x": x, "y": y, "flag": flag})
                elif kind == "Winch":
                    room["winches"].append({"x": x, "y": y, "flag": flag})
                else:
                    room["gates"].append({"x": x, "y": y, "w": e["width"], "h": e["height"], "flag": flag})
        elif kind == "Smith":
            room["smiths"].append({"x": x, "y": y})
        elif kind == "Boss":
            if f.get("kind") not in ("piedra",):
                errors.append("level %s: unknown boss kind '%s'" % (name, f.get("kind")))
            room["bosses"].append({"x": x, "y": y, "kind": f.get("kind")})
        elif kind == "Door":
            d = {"name": f.get("name"), "x": x, "y": y, "w": e["width"], "h": e["height"],
                 "target_room": f.get("target_room"), "target_door": f.get("target_door"),
                 "flag": f.get("flag") or None}
            if not d["name"]:
                errors.append("level %s: a door has no name" % name)
            edges = door_edge(d, pw, ph)
            if len(edges) != 1:
                errors.append("level %s door '%s': must touch exactly one room edge (touches %s)"
                              % (name, d["name"], ",".join(edges) or "none"))
            else:
                axis, sign, dist = LANDING[edges[0]]
                inner = {"s": y, "n": y + d["h"], "e": x, "w": x + d["w"]}[edges[0]]
                lx = x + d["w"] // 2 if axis == "y" else inner + sign * dist
                ly = y + d["h"] // 2 if axis == "x" else inner + sign * dist
                d["lx"], d["ly"], d["edge"] = lx, ly, edges[0]
                tx, ty = lx // T, (ly - 1) // T
                if tiles[ty * w + tx] >= SOLID_FROM:
                    errors.append("level %s door '%s': landing point is inside a solid tile" % (name, d["name"]))
            room["doors"].append(d)
        else:
            errors.append("level %s: unknown entity '%s'" % (name, kind))
    if not room["spawns"] and not room["doors"]:
        errors.append("level %s: no spawn and no door (unreachable)" % name)
    names = [d["name"] for d in room["doors"]]
    for n in set(names):
        if names.count(n) > 1:
            errors.append("level %s: duplicate door name '%s'" % (name, n))
    return room


def lua_room(r):
    L = ["-- GENERATED by tools/ldtk_to_lua.py from levels/citlali.ldtk. Do not edit by hand.",
         "Rooms = Rooms or {}",
         "Rooms.%s = {" % r["name"],
         '  name = "%s",' % r["name"],
         "  w = %d, h = %d," % (r["w"], r["h"]),
         "  solidFrom = %d," % SOLID_FROM,
         "  dark = %s," % ("true" if r["dark"] else "false"),
         "  spawns = {"]
    for n, (x, y) in sorted(r["spawns"].items()):
        L.append('    ["%s"] = { x = %d, y = %d },' % (n, x, y))
    L += ["  },", "  tiles = {"]
    for y in range(r["h"]):
        L.append("    " + ",".join(str(v) for v in r["tiles"][y * r["w"]:(y + 1) * r["w"]]) + ",")
    L += ["  },", "  props = {"]
    for p in r["props"]:
        extra = (", cw = %d, ch = %d" % (p["cw"], p["ch"])) if "cw" in p else ""
        L.append('    { img = "%s", x = %d, y = %d%s },' % (p["img"], p["x"], p["y"], extra))
    L += ["  },", "  creatures = {"]
    for c in r["creatures"]:
        L.append('    { img = "%s", x = %d, y = %d, fly = %s },'
                 % (c["img"], c["x"], c["y"], "true" if c["fly"] else "false"))
    L += ["  },", "  signs = {"]
    for g in r["signs"]:
        L.append('    { text = "%s", img = "%s", x = %d, y = %d },' % (g["text"], g["img"], g["x"], g["y"]))
    L += ["  },", "  pedestals = {"]
    for g in r["pedestals"]:
        L.append('    { item = "%s", x = %d, y = %d },' % (g["item"], g["x"], g["y"]))
    for key in ("pits", "vines"):
        L += ["  },", "  %s = {" % key]
        for g in r[key]:
            L.append("    { x = %d, y = %d, w = %d, h = %d }," % (g["x"], g["y"], g["w"], g["h"]))
    L += ["  },", "  enemies = {"]
    for g in r["enemies"]:
        L.append('    { img = "%s", x = %d, y = %d, hp = %d },' % (g["img"], g["x"], g["y"], g["hp"]))
    L += ["  },", "  chests = {"]
    for g in r["chests"]:
        L.append('    { x = %d, y = %d, w = %d, size = "%s", %s },' % (
            g["x"], g["y"], g["w"], g["size"],
            ('item = "%s"' % g["item"]) if g["item"] else ('card = "%s"' % g["card"])))
    L += ["  },", "  blocks = {"]
    for g in r["blocks"]:
        L.append("    { x = %d, y = %d }," % (g["x"], g["y"]))
    L += ["  },", "  switches = {"]
    for g in r["switches"]:
        L.append('    { x = %d, y = %d, flag = "%s" },' % (g["x"], g["y"], g["flag"]))
    L += ["  },", "  glyphs = {"]
    for g in r["glyphs"]:
        L.append('    { x = %d, y = %d, flag = "%s" },' % (g["x"], g["y"], g["flag"]))
    L += ["  },", "  gates = {"]
    for g in r["gates"]:
        L.append('    { x = %d, y = %d, w = %d, h = %d, flag = "%s" },' % (g["x"], g["y"], g["w"], g["h"], g["flag"]))
    L += ["  },", "  bosses = {"]
    for g in r["bosses"]:
        L.append('    { x = %d, y = %d, kind = "%s" },' % (g["x"], g["y"], g["kind"]))
    L += ["  },", "  smiths = {"]
    for g in r["smiths"]:
        L.append("    { x = %d, y = %d }," % (g["x"], g["y"]))
    L += ["  },", "  winches = {"]
    for g in r["winches"]:
        L.append('    { x = %d, y = %d, flag = "%s" },' % (g["x"], g["y"], g["flag"]))
    L += ["  },", "  hooks = {"]
    for g in r["hooks"]:
        L.append("    { x = %d, y = %d }," % (g["x"], g["y"]))
    L += ["  },", "  doors = {"]
    for d in r["doors"]:
        flag = (', flag = "%s"' % d["flag"]) if d.get("flag") else ""
        L.append('    { name = "%s", x = %d, y = %d, w = %d, h = %d, targetRoom = "%s", targetDoor = "%s", '
                 'edge = "%s", lx = %d, ly = %d%s },'
                 % (d["name"], d["x"], d["y"], d["w"], d["h"], d["target_room"], d["target_door"],
                    d.get("edge", ""), d.get("lx", 0), d.get("ly", 0), flag))
    L += ["  },", "}", ""]
    return "\n".join(L)


def main():
    with open(LDTK, encoding="utf-8") as f:
        proj = json.load(f)
    errors = []
    rooms = [r for r in (convert_level(lv, errors) for lv in proj["levels"]) if r]
    by_name = {r["name"]: r for r in rooms}
    if len(by_name) != len(rooms):
        errors.append("duplicate level names")
    for r in rooms:
        for d in r["doors"]:
            t = by_name.get(d["target_room"])
            if not t:
                errors.append("level %s door '%s': target_room '%s' does not exist" % (r["name"], d["name"], d["target_room"]))
            elif d["target_door"] not in [x["name"] for x in t["doors"]]:
                errors.append("level %s door '%s': room '%s' has no door '%s'"
                              % (r["name"], d["name"], d["target_room"], d["target_door"]))
    start = next(((r["name"], "start") for r in rooms if "start" in r["spawns"]), None)
    if not start:
        errors.append("no level has a Spawn named 'start' (the game start point)")
    if errors:
        print("ldtk_to_lua: %d problem(s), nothing written:" % len(errors))
        for e in errors:
            print("  -", e)
        sys.exit(1)

    os.makedirs(OUT, exist_ok=True)
    for r in rooms:
        with open(os.path.join(OUT, r["name"] + ".lua"), "w", newline="\n") as f:
            f.write(lua_room(r))
    idx = ["-- GENERATED by tools/ldtk_to_lua.py. Do not edit by hand.", "Rooms = Rooms or {}"]
    idx += ['import "rooms/%s"' % r["name"] for r in rooms]
    idx += ['RoomStart = { room = "%s", spawn = "%s" }' % start, ""]
    with open(os.path.join(OUT, "index.lua"), "w", newline="\n") as f:
        f.write("\n".join(idx))
    print("wrote %d rooms: %s (start: %s)" % (len(rooms), ", ".join(r["name"] for r in rooms), start[0]))


if __name__ == "__main__":
    main()
