"""Citlali's gameplay sprite sheet (16 x 16): walk, roll, swing, push, pull, reach.

Run from the project root:  python tools/gen_citlali_actions.py

Built on the in-game hero (tools/gen_hero.py) so every action keeps her readable
structure: crown, eyes, a neck gap, a separate torso, a skirt and a real stride.
  * walk + roll rows are the shipped hero cells, unchanged
  * rows (first cell, 0-based): swing 16/20/24 (down/up/left), push 28.., pull 40.., reach
    52.., hurt 64/68/72, item get 76. The game uses swing, hurt and item get.
  * action rows reuse her head, torso and skirt; only the arms change (plain white arms,
    outlined fists where a hand crosses the body). No blade is drawn: the game draws its
    own blade effect in front of her during a swing
Right-facing frames are the left ones mirrored at load time (as in player.lua).

Writes
  source/images/hero/actions-table-16-16.png   what the game loads (swing rows are used now)
  output/art/citlali-actions-table-16-16.png   16 rows x 4 frames (row order: ROWS below)
  output/art/citlali-actions-preview.png       enlarged, labelled review sheet
"""
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_hero  # noqa: E402  (pixel maps of the in-game hero)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "output", "art")

# ---- bodies without arms (rows 0-9), taken from gen_hero's maps ---------------------
FRONT = [
    ".....#.##.#.....",
    ".....######.....",
    "....########....",
    "....##o##o##....",
    "....##o##o##....",
    ".....######.....",
    "................",
    "......####......",
    "......####......",
    "......####......",
]
BACK = [
    ".....#.##.#.....",
    ".....######.....",
    "....########....",
    "....########....",
    "....########....",
    ".....######.....",
    ".......##.......",
    "......#oo#......",
    "......####......",
    "......#oo#......",
]
SIDE = gen_hero.UP_LEFT  # the side view has no free-standing arm: the arm is drawn on top

# the hero's hanging arms (front/back views), as pixel lists
ARM_L = [(4, 6), (3, 7), (4, 7), (3, 8), (4, 8), (4, 9)]
ARM_R = [(11, 6), (11, 7), (12, 7), (11, 8), (12, 8), (11, 9)]
SHOULDER = {"L": (4, 7), "R": (11, 7), "side": (6, 7)}


class Cell:
    """16 x 16 grid of '.', '#' (white), 'o' (black)."""

    def __init__(self, rows):
        self.g = [list(r) for r in rows]

    def get(self, x, y):
        return self.g[y][x] if 0 <= x < 16 and 0 <= y < 16 else "."

    def put(self, x, y, c):
        if 0 <= x < 16 and 0 <= y < 16:
            self.g[y][x] = c

    def rows(self):
        return ["".join(r) for r in self.g]


def line(a, b):
    """Bresenham points from a to b (inclusive)."""
    (x0, y0), (x1, y1) = a, b
    dx, dy = abs(x1 - x0), -abs(y1 - y0)
    sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
    err, pts = dx + dy, []
    while True:
        pts.append((x0, y0))
        if (x0, y0) == (x1, y1):
            return pts
        e2 = 2 * err
        if e2 >= dy:
            err += dy
            x0 += sx
        if e2 <= dx:
            err += dx
            y0 += sy


def outline(cell, pts, keep=()):
    """Cut a 1 px black outline into the white pixels around pts (so they read over the
    white body). Pixels next to `keep` are skipped so a limb stays attached."""
    shape = set(pts)
    for (x, y) in pts:
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                n = (x + ox, y + oy)
                if n in shape or cell.get(*n) != "#":
                    continue
                if any(abs(n[0] - k[0]) <= 1 and abs(n[1] - k[1]) <= 1 for k in keep):
                    continue
                cell.put(n[0], n[1], "o")


def arm(cell, shoulder, hand, fist=False):
    """A 2 px arm from the shoulder to the hand, plain white (no outline, so it never eats
    the torso). fist=True ends in a 2 x 2 fist with a black outline, for hands in front
    of the body."""
    pts = line(shoulder, hand)
    vertical = abs(hand[1] - shoulder[1]) >= abs(hand[0] - shoulder[0])
    shape = set(pts)
    for (x, y) in pts:
        shape.add((x + 1, y) if vertical else (x, y + 1))
    hx, hy = hand
    block = {(hx, hy), (hx + 1, hy), (hx, hy + 1), (hx + 1, hy + 1)}
    if fist:
        outline(cell, sorted(block))
    for (x, y) in shape | block:
        cell.put(x, y, "#")


def hang(cell, side):
    for (x, y) in (ARM_L if side == "L" else ARM_R):
        cell.put(x, y, "#")


def body(view, feet="stand", lean=0, bob=0):
    """Head + torso (no arms) + skirt and legs. lean shifts the upper body sideways,
    bob moves it down a pixel (step contact)."""
    upper = {"down": FRONT, "up": BACK, "left": SIDE}[view]
    side = view == "left"
    low = gen_hero.lower(feet, 1 if feet != "stand" else 0, side)
    up = []
    for r in upper:
        if lean > 0:
            up.append("." * lean + r[:-lean])
        elif lean < 0:
            up.append(r[-lean:] + "." * -lean)
        else:
            up.append(r)
    rows = up + low
    if bob:
        rows = ["." * 16] + up + low[:3] + low[4:]
    return Cell(rows[:16])


# ---- the actions ---------------------------------------------------------------------
# Each pose: body(...) then the arms. Coordinates are (x, y) in the 16 x 16 cell.
# The blade is NOT drawn here: the game draws a blade effect 14 px in front of her during
# a swing (source/entities/player.lua), so these poses only place the arm that carries it.

def swing(view, f):
    """ready (arm back, low) -> wind-up (arm raised) -> strike (arm out toward the facing)
    -> follow-through (arm low across the body)."""
    if view == "left":
        c = body("left", "a" if f == 2 else "stand", lean=-1 if f == 2 else 0)
        hand = [(9, 9), (10, 3), (0, 7), (1, 10)][f]
        arm(c, (6 if f != 2 else 5, 7), hand)
        return c
    c = body(view, "a" if f == 2 else "stand", bob=f == 2)
    if view == "down":
        hang(c, "L")
        if f == 0:
            arm(c, SHOULDER["R"], (12, 9))
        elif f == 1:
            arm(c, SHOULDER["R"], (13, 2))
        elif f == 2:  # the strike sweeps out to her right (our left side of the sprite)
            arm(c, SHOULDER["R"], (14, 11))
        else:  # follow-through: the other arm sweeps back across to the left
            c = body("down", "stand")
            hang(c, "R")
            arm(c, SHOULDER["L"], (0, 11))
    else:  # up: seen from behind
        hang(c, "L")
        if f == 0:
            arm(c, SHOULDER["R"], (12, 9))
        elif f == 1:
            arm(c, SHOULDER["R"], (13, 2))
        elif f == 2:  # strike away from us: both arms up past the head
            c = body("up", "a")
            arm(c, SHOULDER["L"], (3, 1)); arm(c, SHOULDER["R"], (12, 1))
        else:
            c = body("up", "stand")
            hang(c, "R")
            arm(c, SHOULDER["L"], (0, 11))
    return c


def push(view, f):
    """Hands on the block, leaning in, feet stepping."""
    feet = ("a", "stand", "b", "stand")[f]
    bob = f % 2 == 0
    y = 8 + (1 if bob else 0)
    if view == "left":
        c = body("left", feet, lean=-1, bob=bob)
        arm(c, (5, 7), (0, 7))   # one arm straight out at chest height, above the skirt
        return c
    c = body(view, feet, bob=bob)
    if view == "down":  # pushing toward us: both fists in front of the chest
        arm(c, SHOULDER["L"], (6, y + 1), fist=True)
        arm(c, SHOULDER["R"], (8, y + 1), fist=True)
    else:  # from behind: arms stretch up and out against the block
        arm(c, (4, y - 1), (2, y - 4)); arm(c, (11, y - 1), (13, y - 4))
    return c


def pull(view, f):
    """Gripping low, leaning back, stepping backwards."""
    feet = ("b", "stand", "a", "stand")[f]
    bob = f % 2 == 0
    y = 9 + (1 if bob else 0)
    if view == "left":
        c = body("left", feet, lean=1, bob=bob)
        arm(c, (6, 8), (1, 8 + (1 if bob else 0)))  # hauling: lower than the push, leaning back
        return c
    c = body(view, feet, bob=bob)
    if view == "down":  # both fists low and wide, gripping the handle
        arm(c, SHOULDER["L"], (2, y + 2), fist=True)
        arm(c, SHOULDER["R"], (12, y + 2), fist=True)
    else:  # from behind: elbows out, hands low (heaving back)
        arm(c, (4, y - 2), (2, y + 2)); arm(c, (11, y - 2), (13, y + 2))
    return c


def reach(view, f):
    """One arm stretches up to grab (frames: raise, stretch, grab, lower)."""
    if view == "left":
        c = body("left", "stand")
        hand = [(2, 5), (1, 2), (1, 1), (2, 5)][f]
        arm(c, SHOULDER["side"], hand)
        if f == 2:
            c.put(0, 0, "#"); c.put(2, 0, "#")  # open fingers
        return c
    c = body(view, "stand")
    hang(c, "L")
    hand = [(12, 5), (13, 2), (13, 1), (12, 5)][f]
    arm(c, SHOULDER["R"], hand)
    if f == 2:
        c.put(13, 0, "#"); c.put(15, 0, "#")
    return c


def hurt(view, f):
    """Flinch: eyes squeezed shut, arms flung out, then a recoil (frame 0 = the hit,
    frame 1 = reeling back). The game shows frame 0, then 1, while she is hurt."""
    f = min(f, 1)  # columns 2-3 repeat the recoil
    if view == "left":
        c = body("left", "stand", lean=1, bob=f == 1)
        arm(c, (7, 7), (11, 2 + 2 * f))      # arm thrown up and back
        return c
    c = body(view, "stand", bob=f == 1)
    if view == "down":                        # eyes squeezed into two dashes
        for x in (6, 9):
            c.put(x, 3, "#")
        for x in (5, 6, 9, 10):
            c.put(x, 4, "o")
    arm(c, (4, 7), (1, 2 + 2 * f)); arm(c, (11, 7), (14, 2 + 2 * f))
    return c


def itemget(f):
    """Holding a new item up with both hands (the game draws the item above her head)."""
    c = body("down", "stand", bob=f == 2)
    up = (3, 3 if f == 0 else 0)  # frame 0: arms half raised; 1-3: fully up
    arm(c, (4, 7), (2, up[1])); arm(c, (11, 7), (13, up[1]))
    return c


ROWS = []  # (label, [4 images])


def to_img(cell):
    return gen_hero.render(cell.rows())


def build():
    hero = Image.open(os.path.join(ROOT, "source", "images", "hero", "hero-table-16-16.png")).convert("RGBA")

    def hero_row(r):
        return [hero.crop((i * 16, r * 16, (i + 1) * 16, (r + 1) * 16)) for i in range(4)]

    ROWS.append(("Walk down", hero_row(0)))
    ROWS.append(("Walk up", hero_row(1)))
    ROWS.append(("Walk left", hero_row(2)))
    ROWS.append(("Roll", hero_row(3)))
    for name, fn in (("Swing", swing), ("Push", push), ("Pull", pull), ("Reach", reach),
                     ("Hurt", hurt)):
        for view in ("down", "up", "left"):
            ROWS.append(("%s %s" % (name, view), [to_img(fn(view, f)) for f in range(4)]))
    ROWS.append(("Item get", [to_img(itemget(f)) for f in range(4)]))


def export():
    os.makedirs(OUT, exist_ok=True)
    sheet = Image.new("RGBA", (64, 16 * len(ROWS)))
    for r, (_, frames) in enumerate(ROWS):
        for c, im in enumerate(frames):
            sheet.paste(im, (16 * c, 16 * r))
    sheet.save(os.path.join(OUT, "citlali-actions-table-16-16.png"))
    game = os.path.join(ROOT, "source", "images", "hero")  # the game loads it from here
    os.makedirs(game, exist_ok=True)
    sheet.save(os.path.join(game, "actions-table-16-16.png"))

    zoom, gap = 5, 5
    tile = 16 * zoom
    panel_w = 90 + 4 * (tile + gap) + 20
    per_panel = (len(ROWS) + 1) // 2
    prev = Image.new("RGB", (2 * panel_w + 12, per_panel * (tile + 7) + 40), (28, 29, 26))
    d = ImageDraw.Draw(prev)
    d.text((12, 12), "CITLALI  /  GAMEPLAY SPRITES  /  16 x 16  (redrawn on the in-game hero)", fill="white")
    for i, (label, frames) in enumerate(ROWS):
        panel, row = divmod(i, per_panel)
        left, top = 12 + panel * panel_w, 32 + row * (tile + 7)
        d.text((left, top + 34), label, fill="white")
        for c, im in enumerate(frames):
            x = left + 90 + c * (tile + gap)
            d.rectangle((x, top, x + tile - 1, top + tile - 1), fill="black")
            big = im.resize((tile, tile), Image.NEAREST)
            prev.paste(big, (x, top), big)
    prev.save(os.path.join(OUT, "citlali-actions-preview.png"))
    print("wrote citlali-actions-table-16-16.png (%d rows) and citlali-actions-preview.png" % len(ROWS))


if __name__ == "__main__":
    build()
    export()
