"""Draw the animated hero princess (16 x 16, white on transparent, black details).

Run from the project root:  python tools/gen_hero.py

Hand-drawn pixel maps below ('#' white, 'o' black detail, '.' clear). The game world
is black, so the figure is a white silhouette with black facial/dress details, like the
Kenney characters. Right-facing frames are the left ones mirrored at load time.

Writes:
  source/images/hero/hero-table-16-16.png   one imagetable, 16 x 16 cells:
        row 0: down  walk 0..3     (cells  1- 4)  cell 1 is also the idle pose
        row 1: up    walk 0..3     (cells  5- 8)
        row 2: left  walk 0..3     (cells  9-12)
        row 3: roll  0..3          (cells 13-16)
  docs/hero_preview.png             8x sheet of every frame
Frame numbers are 1-based imagetable indexes, see source/entities/player.lua.
"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ---- upper body (rows 0-9) per facing --------------------------------------
UP_DOWN = [
    ".....#.##.#.....",
    ".....######.....",
    "....########....",
    "....##o##o##....",
    "....##o##o##....",
    ".....######.....",
    "....#......#....",
    "...##.####.##...",
    "...##.####.##...",
    "....#.####.#....",
]
UP_UP = [
    ".....#.##.#.....",
    ".....######.....",
    "....########....",
    "....########....",
    "....########....",
    ".....######.....",
    "....#..##..#....",
    "...##.#oo#.##...",
    "...##.####.##...",
    "....#.#oo#.#....",
]
UP_LEFT = [
    "....#.##.#......",
    "....######......",
    "...########.....",
    "...#o####.#.....",
    "...#o####..#....",
    "....####..#.....",
    "....#..#.#......",
    ".....####.#.....",
    ".....####.##....",
    ".....####..#....",
]
SKIRT = ["....########....", "...##########...", "..############.."]
SKIRT_SIDE = ["....#######.....", "...#########....", "..###########..."]


def lower(feet, hem, side):
    """Skirt (3 rows, hem dots on the last) + legs (3 rows)."""
    rows = list(SKIRT_SIDE if side else SKIRT)
    r = list(rows[2])
    for x in range(2 + hem, 14, 2):  # papel-picado dots along the hem
        if r[x] == "#":
            r[x] = "o"
    rows[2] = "".join(r)
    if side:
        legs = {"stand": [".....#..#.......", ".....#..#.......", "....##..##......"],
                "a": [".....#..#.......", "....#....#......", "...##....##....."],
                "b": [".....#..#.......", "......#.#.......", "......##.##....."]}[feet]
    else:
        legs = {"stand": ["......#..#......", "......#..#......", ".....##..##....."],
                "a": ["......#..#......", "......#...#.....", ".....##....##..."],
                "b": ["......#..#......", ".....#...#......", "....##....##...."]}[feet]
    return rows + legs


PHASES = [("stand", 0, 0), ("a", 1, 1), ("stand", 0, 0), ("b", 1, 1)]  # feet, hem, bob(px down)


def frame(upper, side, phase):
    feet, hem, bob = PHASES[phase]
    low = lower(feet, hem if phase in (1, 3) else 0, side)
    rows = upper + low
    if bob:  # body dips a pixel on the contact frames: shift down, drop one leg row
        rows = ["................"] + upper + low[:3] + low[4:]
    return (rows + ["................"] * 16)[:16]


def render(rows):
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = im.load()
    for y, row in enumerate(rows):
        assert len(row) == 16, (y, row, len(row))
        for x, ch in enumerate(row):
            if ch == "#":
                px[x, y] = (255, 255, 255, 255)
            elif ch == "o":
                px[x, y] = (0, 0, 0, 255)
    return im


def roll_frame(i):
    """Curled-up spinning princess: a white ball with a dress band and a crown dot
    that turn 90 degrees per frame (a half turn of the band repeats, the dot doesn't)."""
    import math
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx, cy, r = 7.5, 8.5, 6
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, 255))
    px = im.load()
    ang = i * math.pi / 4  # band angle: 45 degrees per frame
    for t in range(-5, 6):  # black band through the centre
        x, y = int(round(cx + t * math.cos(ang))), int(round(cy + t * math.sin(ang)))
        if math.hypot(x - cx, y - cy) < r - 0.5:
            px[x, y] = (0, 0, 0, 255)
    dot = (ang + math.pi / 2) * 2  # crown dot orbits twice as fast
    dx, dy = int(round(cx + 4 * math.cos(dot))), int(round(cy + 4 * math.sin(dot)))
    for ox, oy in ((0, 0), (1, 0)):
        px[dx + ox, dy + oy] = (0, 0, 0, 255)
    return im


def main():
    frames = []
    for upper, side in ((UP_DOWN, False), (UP_UP, False), (UP_LEFT, True)):
        for ph in range(4):
            frames.append(render(frame(upper, side, ph)))
    for i in range(4):
        frames.append(roll_frame(i))

    out_dir = os.path.join(ROOT, "source", "images", "hero")
    os.makedirs(out_dir, exist_ok=True)
    sheet = Image.new("RGBA", (16 * 4, 16 * 4), (0, 0, 0, 0))
    for n, f in enumerate(frames):
        sheet.paste(f, ((n % 4) * 16, (n // 4) * 16))
    sheet.save(os.path.join(out_dir, "hero-table-16-16.png"))

    Z = 8
    prev = Image.new("RGB", (4 * (16 * Z + 8) + 8, 4 * (16 * Z + 8) + 8), (0, 0, 0))
    for n, f in enumerate(frames):
        big = f.resize((16 * Z, 16 * Z), Image.NEAREST)
        x, y = 8 + (n % 4) * (16 * Z + 8), 8 + (n // 4) * (16 * Z + 8)
        prev.paste((40, 40, 70), (x - 2, y - 2, x + 16 * Z + 2, y + 16 * Z + 2))
        prev.paste(big, (x, y), big)
    prev.save(os.path.join(ROOT, "docs", "hero_preview.png"))
    print("wrote hero table (16 frames) and docs/hero_preview.png")


if __name__ == "__main__":
    main()
