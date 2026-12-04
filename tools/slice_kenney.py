"""Cut named 16x16 sprites out of Kenney's 1-Bit Pack (monochrome, transparent).

Run from the project root:  python tools/slice_kenney.py

Sheet layout: 49 x 22 cells of 16x16 with 1 px gaps, so cell (c, r) starts at
(c * 17, r * 17). To pick tiles, open art/third_party/kenney-1-bit/ and look at
docs/kenney_picks.png (written by this script) or the labelled sheets.

Writes:
  source/images/sprites/*.png   heroes and creatures
  source/images/props/*.png     static things (chest, sign, cactus...)
  source/images/items/*.png     pickups and HUD icons (not used yet)
  docs/kenney_picks.png         contact sheet of everything picked, with names
"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHEET = Image.open(os.path.join(ROOT, "art", "third_party", "kenney-1-bit",
                                "monochrome_transparent.png")).convert("RGBA")
OUT = os.path.join(ROOT, "source", "images")

# name -> (col, row)
SPRITES = {
    "hero": (25, 0),
    "coyote": (31, 7),
    "alacran": (31, 8),
    "bat": (26, 8),
    "snake": (28, 8),
    "ghost": (27, 8),
}
PROPS = {
    "k_chest": (9, 6),
    "k_sign": (0, 7),
    "k_cactus": (6, 1),
    "k_torch": (3, 15),
    "k_pot": (12, 9),
}
ITEMS = {
    # heart and heart_empty are drawn by tools/make_heart.py (Aztec style), not cut from the sheet
    "sword": (33, 7),
    "key": (32, 11),
    "potion": (40, 11),
    "cheese": (34, 16),
    "apple": (33, 18),
}


def cell(c, r):
    return SHEET.crop((c * 17, r * 17, c * 17 + 16, r * 17 + 16))


groups = [("sprites", SPRITES), ("props", PROPS), ("items", ITEMS)]
for folder, table in groups:
    os.makedirs(os.path.join(OUT, folder), exist_ok=True)
    for name, (c, r) in table.items():
        cell(c, r).save(os.path.join(OUT, folder, name + ".png"))

# contact sheet (3x zoom, names underneath)
Z = 3
names = [(f, n, rc) for f, t in groups for n, rc in t.items()]
cols = 8
rows = (len(names) + cols - 1) // cols
cw, ch = 16 * Z + 24, 16 * Z + 22
sheet = Image.new("RGB", (cols * cw, rows * ch), (40, 0, 60))
d = ImageDraw.Draw(sheet)
for i, (folder, name, (c, r)) in enumerate(names):
    x, y = (i % cols) * cw + 12, (i // cols) * ch + 4
    t = cell(c, r).resize((16 * Z, 16 * Z), Image.NEAREST)
    sheet.paste((0, 0, 0), (x, y, x + 16 * Z, y + 16 * Z))
    sheet.paste(t, (x, y), t)
    d.text((x - 8, y + 16 * Z + 2), "%s %d,%d" % (name[:11], c, r), fill=(255, 200, 0))
out = os.path.join(ROOT, "docs", "kenney_picks.png")
sheet.save(out)
print("wrote", len(names), "sprites;", out)
