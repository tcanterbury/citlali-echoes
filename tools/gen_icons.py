"""Draw small 16x16 icons and props that no art pack has (white on transparent, black details).

Run from the project root:  python tools/gen_icons.py

Writes:
  source/images/items/huaraches.png   roll item (Huaraches del Viento)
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
