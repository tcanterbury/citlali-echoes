"""Draw the forge hub's props (M5 slice 2). Our own 1-bit art, placeholders.

Run from the project root:  python tools/gen_forge_art.py
  source/images/props/forge.png      32 x 24 forge with an anvil and a fire (feet = bottom row)
  source/images/props/shutter.png    32 x 24 shuttered, cold stall (before the first ore is found)
  source/images/sprites/smith.png    16 x 16 the smith, from behind a hammer. PLACEHOLDER: Xipe Totec's
                                     real look needs the cultural consultation in spec section 14.
  source/images/items/cacao.png      16 x 16 cacao pod (HUD icon)
  docs/forge_art_preview.png
"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "source", "images")
W, K, C = (255, 255, 255, 255), (0, 0, 0, 255), (0, 0, 0, 0)


def new(w, h):
    im = Image.new("RGBA", (w, h), C)
    return im, ImageDraw.Draw(im)


def r(d, x0, y0, x1, y1, f):
    d.rectangle([x0, y0, x1, y1], fill=f)


def forge():
    im, d = new(32, 24)
    r(d, 0, 10, 31, 23, W)                       # stone hearth
    r(d, 1, 11, 30, 22, K)
    r(d, 2, 12, 29, 21, W)
    r(d, 4, 14, 17, 21, K)                       # firebox
    d.polygon([(7, 20), (8, 15), (10, 18), (11, 14), (13, 18), (14, 16), (15, 20)], fill=W)   # flames
    r(d, 20, 8, 28, 10, W); r(d, 22, 11, 26, 13, W)        # anvil top and waist
    r(d, 21, 14, 27, 15, W)
    r(d, 20, 16, 28, 21, K); r(d, 21, 17, 27, 20, W)
    r(d, 12, 0, 19, 9, W); r(d, 14, 2, 17, 9, K)           # chimney
    return im


def shutter():
    im, d = new(32, 24)
    r(d, 0, 6, 31, 23, W)
    r(d, 1, 7, 30, 22, K)
    for y in range(8, 22, 3):
        r(d, 2, y, 29, y, W)                     # slats
    r(d, 14, 14, 17, 17, W)                      # a padlock
    r(d, 15, 15, 16, 16, K)
    r(d, 0, 4, 31, 6, W)
    return im


def smith():
    im, d = new(16, 16)
    r(d, 5, 1, 10, 5, W)                         # head (a plain cloth wrap)
    r(d, 6, 3, 9, 3, K)
    r(d, 4, 6, 11, 12, W)                        # body, leather apron
    r(d, 6, 8, 9, 12, K); r(d, 7, 9, 8, 12, W)
    r(d, 3, 7, 3, 10, W); r(d, 12, 6, 12, 9, W)
    r(d, 12, 2, 14, 4, W); r(d, 13, 5, 13, 8, W)           # the hammer
    r(d, 5, 13, 6, 15, W); r(d, 9, 13, 10, 15, W)
    return im


def cacao():
    """A cacao pod: an oval with ridges, 16 x 16, white on clear (HUD icon)."""
    im, d = new(16, 16)
    d.ellipse([3, 2, 12, 13], fill=W)
    for x in (5, 7, 9):
        d.line([x, 4, x, 11], fill=K)               # ridges
    d.line([7, 0, 8, 2], fill=W)                    # stem
    return im


os.makedirs(os.path.join(OUT, "sprites"), exist_ok=True)
made = {"props/forge": forge(), "props/shutter": shutter(), "sprites/smith": smith(), "items/cacao": cacao()}
sheet = Image.new("RGB", (32 * 8 * 2 + 40, 24 * 8 + 16), (0, 0, 0))
x = 8
for n, im in made.items():
    im.save(os.path.join(OUT, n + ".png"))
    big = im.resize((im.width * 8, im.height * 8), Image.NEAREST)
    sheet.paste(big, (x, 8), big)
    x += big.width + 8
sheet.save(os.path.join(ROOT, "docs", "forge_art_preview.png"))
print("wrote", len(made), "images")
