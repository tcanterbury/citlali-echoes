"""Draw the small props and icons the first cave (M4) needs. Our own art, 1-bit.

Run from the project root:  python tools/gen_cave_art.py

White ink on transparent, black details (the game draws on a black floor).
Writes:
  source/images/items/lazo.png             the lasso (item icon, dialog, HUD)
  source/images/items/card.png             a Loteria card (the icon shown when you find one)
  source/images/props/chest_small_closed.png / chest_small_open.png    16 x 16
  source/images/props/chest_big_closed.png   / chest_big_open.png      24 x 16
  source/images/props/block.png            push block (a full tile)
  source/images/props/switch_up.png / switch_down.png   floor switch, raised / pressed
  source/images/props/glyph_off.png / glyph_on.png      light-sensitive glyph stone
  source/images/props/hook.png             hook post the lazo catches
  source/images/props/winch_0..3.png       crank winch: the handle at four positions
  source/images/items/copper_ore.png       copper ore (M5 prize)
  source/images/enemies/piedra_grande.png  the stone giant boss, 32 x 32 (M5)
  docs/cave_art_preview.png                8x sheet of all of it
Pure PIL; runs on any Python 3.
"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "source", "images")
W, K, C = (255, 255, 255, 255), (0, 0, 0, 255), (0, 0, 0, 0)

made = {}


def new(w=16, h=16):
    im = Image.new("RGBA", (w, h), C)
    return im, ImageDraw.Draw(im)


def save(name, im):
    path = os.path.join(OUT, name + ".png")
    im.save(path)
    made[name] = im


def rect(d, x0, y0, x1, y1, fill):
    d.rectangle([x0, y0, x1, y1], fill=fill)


def chest(w, opened):
    """A chest w px wide (16 small, 24 big), 16 high. Feet = bottom row."""
    im, d = new(w, 16)
    x1 = w - 2
    if not opened:
        rect(d, 1, 3, x1, 14, W)                       # whole body
        rect(d, 1, 8, x1, 8, K)                        # lid seam
        rect(d, 1, 3, 1, 3, C); rect(d, x1, 3, x1, 3, C)   # rounded lid corners
        for x in (3, x1 - 3):                          # iron bands
            rect(d, x, 3, x, 14, K)
        cx = w // 2
        rect(d, cx - 1, 7, cx, 10, K)                  # the lock
        rect(d, cx - 1, 9, cx, 10, W)
        rect(d, 1, 14, 2, 14, K); rect(d, x1 - 1, 14, x1, 14, K)   # feet shadow
    else:
        rect(d, 1, 0, x1, 3, W)                        # lid thrown back
        rect(d, 2, 1, x1 - 1, 2, K)
        rect(d, 1, 5, x1, 14, W)                       # body
        rect(d, 2, 5, x1 - 1, 8, K)                    # dark inside
        for x in range(3, x1 - 1, 2):                  # a glint of treasure
            rect(d, x, 7, x, 7, W)
        rect(d, 3, 10, 3, 14, K); rect(d, x1 - 2, 10, x1 - 2, 14, K)
    return im


def block():
    im, d = new()
    rect(d, 0, 0, 15, 15, W)
    rect(d, 1, 1, 14, 14, K)
    rect(d, 2, 2, 13, 13, W)
    for (x, y) in ((5, 5), (9, 5), (5, 9), (9, 9), (7, 7)):     # chipped marks
        rect(d, x, y, x + 1, y, K)
    rect(d, 2, 13, 13, 13, K)                                    # bottom edge shadow
    return im


def switch(pressed):
    im, d = new()
    rect(d, 1, 4, 14, 14, W)
    rect(d, 2, 5, 13, 13, K)
    if pressed:
        rect(d, 3, 7, 12, 12, W)
        for x in range(3, 13, 2):
            rect(d, x, 9, x, 10, K)
    else:
        rect(d, 3, 6, 12, 10, W)
        rect(d, 3, 11, 12, 11, K)
        rect(d, 7, 8, 8, 8, K)
    return im


def glyph(lit):
    im, d = new()
    rect(d, 1, 0, 14, 15, W)                    # stone slab
    rect(d, 2, 1, 13, 14, K)
    rect(d, 4, 4, 11, 11, W)                    # an eye
    rect(d, 5, 5, 10, 10, K)
    rect(d, 7, 6, 8, 9, W if lit else K)
    if lit:
        for (x, y) in ((1, 7), (14, 7), (7, 0), (7, 15), (3, 3), (12, 3), (3, 12), (12, 12)):
            rect(d, x, y, x, y, W)
        rect(d, 6, 7, 9, 8, W)
    else:
        rect(d, 7, 7, 8, 8, W)
        rect(d, 7, 8, 8, 8, K)
    return im


def hook():
    im, d = new()
    rect(d, 7, 7, 8, 15, W)                     # post
    rect(d, 5, 14, 10, 15, W)                   # base
    d.ellipse([3, 0, 12, 9], outline=W, width=2)  # iron ring
    rect(d, 7, 10, 8, 10, K)
    return im


def lazo():
    im, d = new()
    d.ellipse([1, 4, 12, 14], outline=W, width=1)       # coiled rope
    d.ellipse([3, 6, 10, 12], outline=W, width=1)
    d.ellipse([4, 7, 9, 11], outline=W, width=1)
    rect(d, 11, 5, 14, 5, W); rect(d, 13, 2, 14, 5, W)  # the loop end
    rect(d, 11, 1, 14, 1, W); rect(d, 10, 2, 10, 4, W)
    rect(d, 11, 2, 12, 4, K)
    return im


def winch(k):
    """A stone drum with an iron handle; k = 0..3 turns the handle a quarter each."""
    im, d = new()
    d.ellipse([2, 2, 13, 13], outline=W, width=2)       # the drum
    rect(d, 6, 6, 9, 9, W)                              # the axle
    ex, ey = [(8, 0), (15, 8), (8, 15), (0, 8)][k]
    d.line([8, 8, ex, ey], fill=W, width=2)             # the handle arm
    rect(d, max(0, ex - 1), max(0, ey - 1), min(15, ex + 1), min(15, ey + 1), W)   # the grip
    return im


def ore():
    im, d = new()
    d.polygon([(2, 12), (3, 6), (7, 3), (12, 5), (14, 10), (11, 14), (5, 14)], fill=W)
    for (x, y) in ((5, 8), (9, 6), (10, 11), (6, 11)):
        rect(d, x, y, x + 1, y, K)          # copper veins
    rect(d, 8, 8, 8, 10, K)
    return im


def piedra():
    """Piedra Grande: a stone giant, 32 x 32, feet on the bottom row. White stone, black cracks."""
    im, d = new(32, 32)
    rect(d, 8, 4, 23, 13, W)                    # head
    rect(d, 10, 7, 13, 9, K); rect(d, 18, 7, 21, 9, K)      # eyes
    rect(d, 11, 8, 12, 8, W); rect(d, 19, 8, 20, 8, W)
    rect(d, 12, 11, 19, 11, K)                  # mouth slit
    rect(d, 6, 14, 25, 26, W)                   # body
    rect(d, 14, 16, 17, 24, K); rect(d, 15, 17, 16, 23, W)  # the glowing core, as a lozenge
    rect(d, 0, 12, 6, 28, W); rect(d, 25, 12, 31, 28, W)    # arms
    rect(d, 1, 17, 5, 17, K); rect(d, 26, 21, 30, 21, K)    # cracks
    rect(d, 8, 27, 14, 31, W); rect(d, 17, 27, 23, 31, W)  # legs
    rect(d, 9, 29, 13, 29, K); rect(d, 18, 29, 22, 29, K)
    d.line([8, 15, 11, 18], fill=K); d.line([22, 15, 20, 19], fill=K)
    return im


def card():
    im, d = new()
    rect(d, 3, 1, 12, 14, W)
    rect(d, 4, 2, 11, 13, K)
    rect(d, 5, 3, 10, 12, W)
    rect(d, 6, 4, 9, 8, K)
    rect(d, 7, 5, 8, 7, W)
    rect(d, 6, 10, 9, 10, K)
    rect(d, 6, 11, 9, 11, K)
    return im


os.makedirs(os.path.join(OUT, "props"), exist_ok=True)
save("items/card", card())
save("items/copper_ore", ore())
save("enemies/piedra_grande", piedra())
for k in range(4):
    save("props/winch_%d" % k, winch(k))
save("items/lazo", lazo())
save("props/chest_small_closed", chest(16, False))
save("props/chest_small_open", chest(16, True))
save("props/chest_big_closed", chest(24, False))
save("props/chest_big_open", chest(24, True))
save("props/block", block())
save("props/switch_up", switch(False))
save("props/switch_down", switch(True))
save("props/glyph_off", glyph(False))
save("props/glyph_on", glyph(True))
save("props/hook", hook())

# preview sheet: 8x, on black
Z = 8
names = list(made)
cols = 4
cw = 24 * Z + 16
sheet = Image.new("RGB", (cols * cw, ((len(names) + cols - 1) // cols) * (16 * Z + 16)), (0, 0, 0))
for i, n in enumerate(names):
    im = made[n].resize((made[n].width * Z, made[n].height * Z), Image.NEAREST)
    x, y = (i % cols) * cw + 8, (i // cols) * (16 * Z + 16) + 8
    sheet.paste(im, (x, y), im)
sheet.save(os.path.join(ROOT, "docs", "cave_art_preview.png"))
print("wrote %d images" % len(made))
