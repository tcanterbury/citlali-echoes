"""Draw small 16x16 icons and props that no art pack has (white on transparent, black details).

Run from the project root:  python tools/gen_icons.py

Writes:
  source/images/items/huaraches.png   roll item (Huaraches del Viento)
  source/images/items/machete.png     rusty machete (item icon, HUD, dialog)
  source/images/items/machete_fx_{right,left,down,up}.png  the swing blade effect
  source/images/items/flashlight.png  flashlight item (Linterna)
  source/images/props/pedestal.png    item pedestal (feet = bottom row)
  source/images/props/carving.png     carved stone with unreadable glyphs
  docs/icons_preview.png              8x sheet
('#' white, 'o' black, '.' clear)
"""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B = "................"
ICONS = {
    "items/huaraches": [
        B, ".......#####....", ".......#####....", ".......#####....", ".......#####....",
        ".......#####....", ".......#####....", ".......######...", ".....#########..",
        "..############..", ".#oooooooo####..", ".#############..", ".#############..",
        ".##############.", B, B,
    ],
    # rusty machete, blade up-right (the swing effect rotates it per facing): a broad
    # single-edge blade with a clipped tip, a short guard and a handle with grip dots.
    "items/machete": [
        B, "...........####.", "..........#####.", "..........###o#.", ".........######.",
        "........#######.", ".......###o###..", "......#######...", "....#.#####.....",
        "....######......", "....#o#.........", "...####.........", "..#o#...........",
        ".###............", ".##.............", B,
    ],
    "items/flashlight": [
        B, "....########....", "...##########...", "...#oooooooo#...", "...##########...",
        "....########....", ".....######.....", ".....######.....", ".....#oooo#.....",
        ".....######.....", ".....######.....", ".....######.....", ".....######.....",
        "......####......", B, B,
    ],
    "props/pedestal": [
        B, B, B, B, B, "..############..", "..############..", "...##########...",
        "...##########...", "...##########...", "...#o######o#...", "...##########...",
        "...##########...", "..############..", ".##############.", ".##############.",
    ],
    "props/carving": [
        B, "....########....", "...##########...", "..############..", "..#o#oo#o#o###..",
        "..############..", "..##o#oo#o####..", "..############..", "..#oo#o#oo#o##..",
        "..############..", "..############..", "..############..", "..############..",
        "..############..", ".##############.", ".##############.",
    ],
}


# The swing effect: a straight machete pointing right (handle at the left, spine on top,
# the edge belly dropping then curving up to a clipped tip). The other three directions are
# exact 90-degree turns / a mirror of this, so there are no rotation jaggies in the game.
MACHETE_FX = [
    B, B, B, B, B,
    ".....##########.",   # spine (straight) + top of the guard
    ".###############",   # handle, guard, blade up to the tip
    ".#o#############",   # grip dot
    ".....#########..",   # belly drops...
    ".......#######..",
    ".........####...",
    B, B, B, B,
]
FX = {  # name -> transform of the right-pointing art
    "right": None,
    "left": Image.FLIP_LEFT_RIGHT,
    "down": Image.ROTATE_270,
    "up": Image.ROTATE_90,
}


def render(rows):
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = im.load()
    for y, row in enumerate(rows):
        assert len(row) == 16, (y, row)
        for x, ch in enumerate(row):
            if ch == "#":
                px[x, y] = (255, 255, 255, 255)
            elif ch == "o":
                px[x, y] = (0, 0, 0, 255)
    return im


def main():
    imgs = []
    for name, rows in ICONS.items():
        im = render(rows)
        path = os.path.join(ROOT, "source", "images", name + ".png")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        im.save(path)
        imgs.append(im)
    base = render(MACHETE_FX)
    for name, t in FX.items():
        im = base if t is None else base.transpose(t)
        path = os.path.join(ROOT, "source", "images", "items", "machete_fx_%s.png" % name)
        im.save(path)
        imgs.append(im)
    Z = 8
    sheet = Image.new("RGB", (len(imgs) * (16 * Z + 8) + 8, 16 * Z + 16), (0, 0, 0))
    for i, im in enumerate(imgs):
        big = im.resize((16 * Z, 16 * Z), Image.NEAREST)
        x = 8 + i * (16 * Z + 8)
        sheet.paste((40, 40, 70), (x - 2, 6, x + 16 * Z + 2, 10 + 16 * Z))
        sheet.paste(big, (x, 8), big)
    sheet.save(os.path.join(ROOT, "docs", "icons_preview.png"))
    print("wrote %d icons, docs/icons_preview.png" % len(imgs))


if __name__ == "__main__":
    main()
