"""Generate the 2x2 test room ("Valle") as Lua data plus a preview PNG.

Run from the project root (after tools/slice_art.py):
    python tools/gen_room.py

Writes:
  source/rooms/valle_2x2.lua        tile ids, props, doors, spawn
  docs/valle_2x2_preview.png        what the room looks like (screen grid in red)

This is a stand-in for the LDtk pipeline (milestone M2). The Lua format is
deliberately close to what an LDtk exporter will produce.
"""
import os
import random
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = 16
W, H = 50, 30  # tiles: 2 x 2 screens of 25 x 15

# tile ids (must match tools/slice_art.py)
GROUND = 1
GRASS = [2, 3, 4, 5, 6]
FLOWER = [7, 8, 9, 10, 11]
ROCK = [12, 13, 14, 15, 16]
F_TL, F_T, F_TR, F_L, F_C, F_R, F_BL, F_B, F_BR = range(17, 26)
FILL = 26
SOLID_FROM = 17  # ids >= this are solid

rng = random.Random(7)
grid = [[GROUND] * W for _ in range(H)]

# --- door gaps (cleared after the border is drawn) -------------------------
# name, tile rect (x, y, w, h), target room
DOORS = [
    ("south", (24, 28, 2, 2), "room_a"),
    ("east", (48, 14, 2, 2), "valle_east"),
]


def frame(x0, y0, w, h, hole_solid=True):
    """Boulder frame: 1-tile border using the frame tiles, interior = hole."""
    for yy in range(y0, y0 + h):
        for xx in range(x0, x0 + w):
            top, bot = yy == y0, yy == y0 + h - 1
            left, right = xx == x0, xx == x0 + w - 1
            if top and left:
                t = F_TL
            elif top and right:
                t = F_TR
            elif bot and left:
                t = F_BL
            elif bot and right:
                t = F_BR
            elif top:
                t = F_T
            elif bot:
                t = F_B
            elif left:
                t = F_L
            elif right:
                t = F_R
            else:
                t = F_C
            grid[yy][xx] = t


# --- outer wall: ring 0 filled boulders, ring 1 frame ----------------------
for x in range(W):
    for y in (0, H - 1):
        grid[y][x] = FILL
for y in range(H):
    for x in (0, W - 1):
        grid[y][x] = FILL
frame(1, 1, W - 2, H - 2)
# interior of ring-1 frame must stay open ground, not "hole" tiles
for y in range(2, H - 2):
    for x in range(2, W - 2):
        if grid[y][x] == F_C:
            grid[y][x] = GROUND

# --- ruins (frame blocks) to give each screen a landmark -------------------
RUINS = [
    (31, 5, 6, 4),    # NE screen
    (6, 4, 4, 3),     # NW screen
    (36, 20, 5, 4),   # SE screen
    (22, 12, 6, 6),   # dead centre, where the four screens meet
]
for rx, ry, rw, rh in RUINS:
    frame(rx, ry, rw, rh)

# --- carve door gaps -------------------------------------------------------
for _, (dx, dy, dw, dh), _t in DOORS:
    for yy in range(dy, dy + dh):
        for xx in range(dx, dx + dw):
            grid[yy][xx] = GROUND
# clear a landing strip inside each door
for yy in range(24, 28):
    for xx in range(23, 27):
        if grid[yy][xx] >= SOLID_FROM:
            grid[yy][xx] = GROUND
for yy in range(13, 17):
    for xx in range(45, 48):
        if grid[yy][xx] >= SOLID_FROM:
            grid[yy][xx] = GROUND

# --- floor decoration (only on open ground, after walls and doors) ----------
for y in range(H):
    for x in range(W):
        if grid[y][x] != GROUND:
            continue
        r = rng.random()
        if r < 0.20:
            grid[y][x] = rng.choice(GRASS)
        elif r < 0.26:
            grid[y][x] = rng.choice(FLOWER)
        elif r < 0.29:
            grid[y][x] = rng.choice(ROCK)

# --- props (trees) ---------------------------------------------------------
PROP_NAMES = ["pine_big", "round_big", "round_big2", "tree_small", "tree_small2",
              "k_chest", "k_sign", "k_cactus", "k_torch", "k_pot"]
PROP_SIZES = {}
for _n in PROP_NAMES:  # read real sizes so they never drift from slice_art.py
    PROP_SIZES[_n] = Image.open(os.path.join(ROOT, "source", "images", "props", _n + ".png")).size
props = []
creatures = []


def free(px, py, name):
    """py is the base (feet) y. Keep clear of solid tiles, doors, spawn, other props."""
    w, h = PROP_SIZES.get(name, (16, 16))
    x0, x1 = px - w // 2 - 4, px + w // 2 + 4
    y0, y1 = py - 14, py + 4
    for ty in range(max(0, y0 // T), min(H, y1 // T + 1)):
        for tx in range(max(0, x0 // T), min(W, x1 // T + 1)):
            if grid[ty][tx] >= SOLID_FROM:
                return False
    # doors lanes
    if 22 * T <= px <= 28 * T and py >= 22 * T:
        return False
    if px >= 44 * T and 12 * T <= py <= 18 * T:
        return False
    # spawn
    if abs(px - 12 * T) < 40 and abs(py - 22 * T) < 40:
        return False
    for p in props + creatures:
        if abs(p["x"] - px) < 26 and abs(p["y"] - py) < 18:
            return False
    return True


def scatter(name, count, region, tries=4000):
    placed = 0
    x0, y0, x1, y1 = region
    for _ in range(tries):
        if placed >= count:
            break
        px = rng.randint(x0, x1)
        py = rng.randint(y0, y1)
        if free(px, py, name):
            props.append({"img": name, "x": px, "y": py})
            placed += 1


def put(name, px, py, cw=None, ch=None):
    """Fixed placement (before trees, so trees avoid it)."""
    p = {"img": name, "x": px, "y": py}
    if cw:
        p["cw"], p["ch"] = cw, ch
    props.append(p)


# --- hand-placed set dressing (Kenney 1-Bit Pack) -------------------------
put("k_sign", 224, 344, 8, 4)                         # beside the spawn
put("k_chest", 544, 176, 14, 8)                       # below the NE ruin
put("k_pot", 506, 190, 10, 8)
put("k_pot", 584, 190, 10, 8)
put("k_torch", 376, 440, 6, 4)                        # flank the south door
put("k_torch", 424, 440, 6, 4)
for cx, cy in [(680, 400), (706, 424), (662, 436), (722, 382)]:   # a little nopalera
    put("k_cactus", cx, cy, 8, 6)

# creatures: name, x, y, flies. Idle only (no AI yet).
for name, cx, cy, fly in [("coyote", 300, 330, False), ("alacran", 640, 300, False),
                          ("snake", 420, 340, False), ("ghost", 700, 120, True),
                          ("bat", 150, 120, True)]:
    creatures.append({"img": name, "x": cx, "y": cy, "fly": fly})

# dense grove in the NW, loose trees everywhere else
scatter("pine_big", 5, (3 * T, 8 * T, 20 * T, 14 * T))
scatter("round_big", 3, (3 * T, 8 * T, 20 * T, 14 * T))
scatter("round_big2", 2, (3 * T, 8 * T, 20 * T, 14 * T))
scatter("pine_big", 3, (30 * T, 16 * T, 46 * T, 27 * T))
scatter("round_big", 2, (30 * T, 14 * T, 46 * T, 27 * T))
scatter("round_big2", 2, (3 * T, 4 * T, 46 * T, 27 * T))
scatter("tree_small", 8, (3 * T, 4 * T, 46 * T, 27 * T))
scatter("tree_small2", 8, (3 * T, 4 * T, 46 * T, 27 * T))

SPAWN = (12 * T, 22 * T)  # feet position, SW screen

# --- write Lua -------------------------------------------------------------
lua_path = os.path.join(ROOT, "source", "rooms", "valle_2x2.lua")
os.makedirs(os.path.dirname(lua_path), exist_ok=True)
lines = []
lines.append("-- GENERATED by tools/gen_room.py. Do not edit by hand.")
lines.append("-- A 2x2-screen room: 50 x 30 tiles = 800 x 480 px.")
lines.append("Rooms = Rooms or {}")
lines.append("Rooms.valle_2x2 = {")
lines.append('  name = "valle_2x2",')
lines.append("  w = %d, h = %d," % (W, H))
lines.append("  solidFrom = %d," % SOLID_FROM)
lines.append("  spawn = { x = %d, y = %d }," % SPAWN)
lines.append("  tiles = {")
for y in range(H):
    lines.append("    " + ",".join(str(v) for v in grid[y]) + ",")
lines.append("  },")
lines.append("  props = {")
for p in props:
    extra = (", cw = %d, ch = %d" % (p["cw"], p["ch"])) if "cw" in p else ""
    lines.append('    { img = "%s", x = %d, y = %d%s },' % (p["img"], p["x"], p["y"], extra))
lines.append("  },")
lines.append("  creatures = {")
for c in creatures:
    lines.append('    { img = "%s", x = %d, y = %d, fly = %s },' % (c["img"], c["x"], c["y"], "true" if c["fly"] else "false"))
lines.append("  },")
lines.append("  doors = {")
for name, (dx, dy, dw, dh), tgt in DOORS:
    lines.append('    { name = "%s", x = %d, y = %d, w = %d, h = %d, target = "%s" },'
                 % (name, dx * T, dy * T, dw * T, dh * T, tgt))
lines.append("  },")
lines.append("}")
with open(lua_path, "w", newline="\n") as f:
    f.write("\n".join(lines) + "\n")

# --- preview ---------------------------------------------------------------
tiles_img = Image.open(os.path.join(ROOT, "source", "images", "tiles-table-16-16.png")).convert("RGB")
COLS = tiles_img.size[0] // T
prev = Image.new("RGB", (W * T, H * T), (0, 0, 0))
for y in range(H):
    for x in range(W):
        i = grid[y][x] - 1
        tx, ty = (i % COLS) * T, (i // COLS) * T
        prev.paste(tiles_img.crop((tx, ty, tx + T, ty + T)), (x * T, y * T))
for p in sorted(props, key=lambda q: q["y"]):
    im = Image.open(os.path.join(ROOT, "source", "images", "props", p["img"] + ".png")).convert("RGBA")
    prev.paste(im, (p["x"] - im.size[0] // 2, p["y"] - im.size[1]), im)
for c in creatures:
    im = Image.open(os.path.join(ROOT, "source", "images", "sprites", c["img"] + ".png")).convert("RGBA")
    prev.paste(im, (c["x"] - 8, c["y"] - 16 - (6 if c["fly"] else 0)), im)
hero = Image.open(os.path.join(ROOT, "source", "images", "sprites", "hero.png")).convert("RGBA")
prev.paste(hero, (SPAWN[0] - 8, SPAWN[1] - 16), hero)
d = ImageDraw.Draw(prev)
d.line([(0, 240), (W * T, 240)], fill=(255, 0, 0))
d.line([(400, 0), (400, H * T)], fill=(255, 0, 0))
big = prev.resize((W * T * 2, H * T * 2), Image.NEAREST)
out = os.path.join(ROOT, "docs", "valle_2x2_preview.png")
big.save(out)
print("wrote", lua_path, "and", out, "| props:", len(props), "creatures:", len(creatures))
