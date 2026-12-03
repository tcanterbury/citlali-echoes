"""Playdate button icons for prompts ("Press A to start").

Run from the project root:  python tools/slice_buttons.py

Source: art/ui/PlayDate Buttons.png (a 5 x 12 sheet of 16 x 16 icons, copied from
C:\Loads\Claude\Assets). Writes source/images/ui/buttons-table-16-16.png, an imagetable
with the same cell order; load it with gfx.imagetable.new("images/ui/buttons").
1-based cells: 6 = A button, 7 = B button, 8 = crank (BTN_A in source/ui/intro.lua);
the d-pad is cells 1-5 and the console poses follow.
"""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    src = Image.open(os.path.join(ROOT, "art", "ui", "PlayDate Buttons.png")).convert("RGBA")
    assert src.size == (80, 192), src.size
    out_dir = os.path.join(ROOT, "source", "images", "ui")
    os.makedirs(out_dir, exist_ok=True)
    src.save(os.path.join(out_dir, "buttons-table-16-16.png"))
    print("wrote buttons-table-16-16.png (60 icons; A = cell 6, B = cell 7)")


if __name__ == "__main__":
    main()
