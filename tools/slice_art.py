"""Slice the 1-bit Oracles sheet into Playdate-ready images.

Run from the project root:  python tools/slice_art.py

Writes:
  source/images/tiles-table-16-16.png   imagetable of 16x16 tiles (opaque)
  source/images/props/*.png             irregular objects (trees), transparent
"""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, "art", "third_party", "1-bit-oracles")
OUT = os.path.join(ROOT, "source", "images")

solid = Image.open(os.path.join(ART, "tilesets_black_bg.png")).convert("RGB")
trans = Image.open(os.path.join(ART, "tilesets_transparent.png")).convert("RGBA")

T = 16
BLACK = Image.new("RGB", (T, T), (0, 0, 0))

# (id, name, source x, source y). Ids are 1-based tilemap ids; order matters.
# Source cells are 16px-aligned cells on the sheet (see docs/GAME_SPEC.md 13.1).
TILES = [("ground", None, None)]
for i in range(5):
    TILES.append(("grass%d" % (i + 1), 304 + 16 * i, 16))
for i in range(5):
    TILES.append(("flower%d" % (i + 1), 304 + 16 * i, 32))
for i in range(5):
    TILES.append(("rock%d" % (i + 1), 304 + 16 * i, 48))
# boulder frame (3x3): TL T TR / L C R / BL B BR
for name, cx, cy in [
    ("frame_tl", 512, 320), ("frame_t", 528, 320), ("frame_tr", 544, 320),
    ("frame_l", 512, 336), ("frame_c", 528, 336), ("frame_r", 544, 336),
    ("frame_bl", 512, 352), ("frame_b", 528, 352), ("frame_br", 544, 352),
]:
    TILES.append((name, cx, cy))
TILES.append(("boulder_fill", 624, 368))

COLS = 13
rows = (len(TILES) + COLS - 1) // COLS
sheet = Image.new("RGB", (COLS * T, rows * T), (0, 0, 0))
for idx, (name, sx, sy) in enumerate(TILES):
    tile = BLACK if sx is None else solid.crop((sx, sy, sx + T, sy + T))
    sheet.paste(tile, ((idx % COLS) * T, (idx // COLS) * T))

os.makedirs(os.path.join(OUT, "props"), exist_ok=True)
sheet.save(os.path.join(OUT, "tiles-table-16-16.png"))

# tile id table for gen_room.py / Lua (printed so it stays in sync)
ids = {name: i + 1 for i, (name, _, _) in enumerate(TILES)}

# props: canopies cut from the sheet (the pack only has tree TOPS), with a
# trunk drawn underneath so the tree has something to stand on.
# (name, x0, y0, x1, y1, trunk_w, trunk_h). Boxes are the canopy cells on the sheet.
PROPS = [
    ("pine_big", 720, 16, 752, 48, 6, 9),
    ("round_big", 720, 48, 752, 80, 6, 9),
    ("round_big2", 720, 80, 752, 112, 6, 9),
    ("tree_small", 672, 22, 688, 47, 4, 5),
    ("tree_small2", 693, 21, 715, 47, 4, 5),
]
WHITE = (255, 255, 255, 255)
BLACK_A = (0, 0, 0, 255)


def make_trunk(tw, th):
    t = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    px = t.load()
    for y in range(th):
        for x in range(tw):
            px[x, y] = WHITE
    for y in range(1, th - 2):          # bark line down the middle
        px[tw // 2, y] = BLACK_A
    px[0, th - 1] = px[tw - 1, th - 1] = (0, 0, 0, 0)  # rounded foot
    return t


for name, x0, y0, x1, y1, tw, th in PROPS:
    canopy = trans.crop((x0, y0, x1, y1))
    box = canopy.getchannel("A").getbbox()          # trim empty margin
    canopy = canopy.crop(box)
    cw, ch = canopy.size
    overlap = 2
    img = Image.new("RGBA", (cw, ch + th - overlap), (0, 0, 0, 0))
    img.alpha_composite(make_trunk(tw, th), ((cw - tw) // 2, ch - overlap))
    img.alpha_composite(canopy, (0, 0))              # canopy over the trunk top
    img.save(os.path.join(OUT, "props", name + ".png"))
    print("prop", name, img.size)

# remove props from earlier versions of this script
for old in ("tree_round.png",):
    p = os.path.join(OUT, "props", old)
    if os.path.exists(p):
        os.remove(p)

print("tiles:", len(TILES), "in", COLS, "x", rows, "grid")
print(ids)
