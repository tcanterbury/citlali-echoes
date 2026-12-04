"""Draw the Aztec-style HUD hearts (16x16, 1-bit) into source/images/items/.

Run from the project root:  python tools/make_heart.py

Replaces the Kenney hearts. Built from the geometric motifs of Aztec / Mesoamerican
ornament: two diamond lobes and a diamond point (all 45 degree facets), with a nested
diamond (a hollow ring round a solid core) in the middle. The full heart has the ring as
a gap; the empty heart is the outline with the ring and core solid.
"""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "source", "images", "items")
WHITE = (249, 250, 251, 255)  # the same off-white the other item icons use


def diamond(cx, cy, r, x, y):
    return abs(x - cx) + abs(y - cy) <= r


def body(x, y):
    x, y = x + .5, y + .5
    return (diamond(4.5, 5.5, 4.5, x, y) or diamond(11.5, 5.5, 4.5, x, y)
            or (y >= 5.5 and diamond(8, 5.5, 8.2, x, y)))


def mark(x, y):
    """Nested diamond in the middle: a hollow ring round a solid core."""
    d = abs(x + .5 - 8) + abs(y + .5 - 6.5)
    return 1.5 < d <= 3.1


def core(x, y):
    return abs(x + .5 - 8) + abs(y + .5 - 6.5) <= 1.1


def outline(g):
    out = [[False] * 16 for _ in range(16)]
    for y in range(16):
        for x in range(16):
            if g[y][x] and any(not (0 <= x + dx < 16 and 0 <= y + dy < 16) or not g[y + dy][x + dx]
                               for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                out[y][x] = True
    return out


def save(g, name):
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for y in range(16):
        for x in range(16):
            if g[y][x]:
                im.putpixel((x, y + 1), WHITE)  # +1: sit it in the middle of the 16 px cell
    im.save(os.path.join(OUT, name + ".png"))


solid = [[body(x, y) for x in range(16)] for y in range(16)]
full = [[solid[y][x] and not mark(x, y) for x in range(16)] for y in range(16)]
empty = outline(solid)
for y in range(16):
    for x in range(16):
        if (mark(x, y) or core(x, y)) and solid[y][x]:
            empty[y][x] = True

save(full, "heart")
save(empty, "heart_empty")
for name, g in (("heart", full), ("heart_empty", empty)):
    print(name)
    for r in g:
        print("".join("#" if c else "." for c in r))
