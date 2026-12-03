# Citlali Loteria Lab

Fine-tune how each Loteria card is dithered for the Playdate's 1-bit screen, one card at a time.
No install step: it only needs Node 22+.

## Start it

- VS Code: **Run and Debug -> "Loteria Lab: Run"**, or Terminal -> Run Task -> "Citlali: Loteria Lab".
- Or double-click **`tools/loteria_lab/Loteria Lab.cmd`**.
- Or: `powershell -NoProfile -File tools/loteria_lab/start.ps1`

It opens in its own app-style window at `http://127.0.0.1:4710/` (next free port if busy).

## How to work

Every card starts from the automatic conversion (the same one `tools/slice_loteria.py` makes), so you only
touch the cards you don't like. Pick a card on the left, then:

1. **Sliders** (default scope "This card only"): dither type, contrast, S-curve, brightness, mid-tones, sharpen,
   *colour vs light* (helps pale subjects on pale backgrounds, e.g. El Gallo), black point, background, caption text.
   A gold row means that value is changed for this card; the circular arrow puts it back.
2. **Pick background** then click the original: for cards where the auto-detected background is wrong.
3. **Pixel pencil**: paint black or white pixels on the Result, or Restore the dithered pixel. Hand touch-ups are
   kept on top of the sliders. Ctrl+Z undoes.
4. **Save card to game** (Ctrl+S) writes `source/images/loteria/<NN_id>.png`. **Done & next** (Enter) saves,
   ticks the card green and moves on. "Starting point for all cards" changes the defaults every card inherits.
5. **Save all cards & contact sheet** writes every card and rebuilds `docs/loteria_preview.png`.

Hold **C** to flip the Result panel to the original colour card. The third panel is the file the game is using now.
The five cards known to be weak (pale subject on pale background) have a filter button.

## Where things go

| What | File |
|---|---|
| Tuned 1-bit cards | `source/images/loteria/<NN_id>.png` (same format as the Python converter writes) |
| Your settings, touch-ups and "done" ticks | `tools/loteria_tuning.json` (autosaved; commit it) |
| Contact sheet | `docs/loteria_preview.png` |

`tools/slice_loteria.py` **skips any card the lab has saved**, so re-running it never undoes your tuning.
To start a card over, delete its entry from `written` in the JSON (and its overrides), then run the script.

With the default settings the lab's converter is pixel-identical to `slice_loteria.py` (checked on all 56 images).
Run the tests with `node --test tools/loteria_lab/test.mjs`.

## Zooming in to edit

- **Zoom slider**: 2x to 16x (remembered next time). At 10x+ each pixel is a big square, easy to click.
- **Ctrl + mouse wheel** over the panels zooms toward the pixel under the cursor. **+** and **-** keys also work.
- **Focus on Result** (key **F**) hides the other two panels so the Result uses the whole width.
- **Pixel grid** draws lines between pixels; the Result caption shows the x, y under the cursor.

## Tracing, and pinning cards

- **Draw on the Original**: with a pencil tool on (Black, White or Restore), drag on the *Original* panel. The strokes are painted into the source colour image and the 1-bit Result redraws live, so you can trace next to it. **White** paints the card background colour; **Restore** puts the original pixels back. A rose box marks the same pixel on both panels as you hover.
- Painting on the **Result** still sets single 1-bit pixels (touch-ups). The two layers are separate: **Clear ink** and **Clear touch-ups**. Ctrl+Z undoes both.
- With ink on a card, the automatic black point and background stay fixed to the untouched art, so a big black stroke does not change the contrast elsewhere.
- **Pin for later** (key **P**) marks a card to come back to: a pin on its thumbnail, a "pinned" filter, and **Next pinned** to jump between them. Pins are saved in `tools/loteria_tuning.json` (`pinned`, `inks`).
- **Pick black**: click the button, then click the Original on the ink colour. Every art pixel close to that colour is forced to pure black in the Result. You can pick several colours if the ink varies (swatches appear; click one to remove it), and the **Tolerance** slider sets how close counts. Esc stops picking. It works per card, undoes with Ctrl+Z, and is saved as `blacks` in `tools/loteria_tuning.json`. Like ink, it keeps the automatic black point and background fixed to the untouched art.
- **Pick colour to remove** (next to Pick black): click a colour on the Original and every art pixel close to it becomes background (white). Same swatches, tolerance, undo and saving (`removes` in the tuning file). Where it overlaps a Pick black colour, black wins.
- **Select & move** (in the pixel-pencil row): drag a box on the **Result**, then drag inside the box to move those pixels, or nudge them with the arrow keys (Shift = 8 px). The picture follows live while you drag and is stored when you let go. What the box leaves behind turns white, the moved pixels replace whatever they land on, and the box stops at the card edge. The move is saved as hand touch-ups (like the pencil), so Ctrl+Z undoes it one move at a time. Esc, another tool or another card drops the selection. It works on the 1-bit Result only; it does not move the colour Original.
- **Pick colour to dither**: click a colour on the Original and every art pixel close to it gets its own flat shade (a Bayer 4x4 pattern; the slider beside each swatch sets the share of black pixels, 0-100%, default 50%) instead of the card's normal dither. **Outline** (on by default) draws a 1 px black line just inside the edge of each dithered colour, so it stays separate from its neighbours; in 1-bit the only ink is black, so the outline is always black. Same swatches, tolerance, undo and saving (`dithers` in the tuning file). It runs after the dither, so it leaves the source pixels alone; pixels forced black (Pick black, black ink) are skipped, and hand touch-ups on the Result still win.
- **Edits on the Original always show on the Result.** A stroke or pick is the newest word for those pixels, so an older touch-up on the Result is dropped rather than hiding it. White ink and removed colours use the background the conversion is really using (a picked one if you set it). The Black pencil is on when the Lab opens, so you can draw straight away.
