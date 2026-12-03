"""Convert the colour Loteria card pack into Playdate 1-bit card images.

Run from the project root:  python tools/slice_loteria.py

Source: art/third_party/mexican-loteria-sprites/  (64 x 86 colour cards)
Every card has the same layout: a 1 px black outline, a white margin, the art,
and a 5 px caption on rows 71-75. A plain threshold or dither wrecks the caption,
so each card is converted in two parts:
  * art (rows above the caption)  -> ordered (Bayer 4x4) dither, with the card's
                                     background tone stretched to white
  * caption band (rows 70-76)     -> white strip with the caption thresholded to
                                     crisp black text
The in-game name comes from the data table (correct Spanish accents), not the
baked caption.

Cards that were fine-tuned in tools/loteria_lab are listed under "written" in
tools/loteria_tuning.json. They are NOT converted here: the lab's PNG is kept, so a
re-run never undoes hand tuning. (The lab's default settings give identical output.)

Writes:
  source/images/loteria/NN_id.png   1-bit cards, NN = classic deck number (01-54)
  source/images/loteria/bonus_elote.png, back.png
  source/data/loteria.lua           ordered table: number, id, name, file
  docs/loteria_preview.png          contact sheet (2x) of all cards
"""
import json
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, "art", "third_party", "mexican-loteria-sprites")
OUT = os.path.join(ROOT, "source", "images", "loteria")
W, H = 64, 86
CAP_TOP, CAP_BOT = 70, 76  # caption band (inclusive); text itself is rows 71-75

# Classic deck (Don Clemente order): number, source file stem, display name.
DECK = [
    ("elgallo", "El Gallo"), ("eldiablito", "El Diablito"), ("ladama", "La Dama"),
    ("elcatrin", "El Catrín"), ("elparaguas", "El Paraguas"), ("lasirena", "La Sirena"),
    ("laescalera", "La Escalera"), ("labotella", "La Botella"), ("elbarril", "El Barril"),
    ("elarbol", "El Árbol"), ("elmelon", "El Melón"), ("elvaliente", "El Valiente"),
    ("elgorrito", "El Gorrito"), ("lamuerte", "La Muerte"), ("lapera", "La Pera"),
    ("labandera", "La Bandera"), ("elbandolon", "El Bandolón"),
    ("elvioloncello", "El Violoncello"), ("lagarza", "La Garza"), ("elpajaro", "El Pájaro"),
    ("lamano", "La Mano"), ("labota", "La Bota"), ("laluna", "La Luna"),
    ("elcotorro", "El Cotorro"), ("elborracho", "El Borracho"), ("elnegrito", "El Negrito"),
    ("elcorazon", "El Corazón"), ("lasandia", "La Sandía"), ("eltambor", "El Tambor"),
    ("elcamaron", "El Camarón"), ("lasjaras", "Las Jaras"), ("elmusico", "El Músico"),
    ("laarana", "La Araña"), ("elsoldado", "El Soldado"), ("laestrella", "La Estrella"),
    ("elcaso", "El Cazo"),  # file is misspelled "elcaso"
    ("elmundo", "El Mundo"), ("elapache", "El Apache"), ("elnopal", "El Nopal"),
    ("elalacran", "El Alacrán"), ("larosa", "La Rosa"), ("lacalavera", "La Calavera"),
    ("lacampana", "La Campana"), ("elcantarito", "El Cantarito"), ("elvenado", "El Venado"),
    ("elsol", "El Sol"), ("lacorona", "La Corona"), ("lachalupa", "La Chalupa"),
    ("elpino", "El Pino"), ("elpescado", "El Pescado"), ("lapalma", "La Palma"),
    ("lamaceta", "La Maceta"), ("elarpa", "El Arpa"), ("larana", "La Rana"),
]
BAYER4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def lum(px):
    r, g, b = px[:3]
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255.0


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def levels(src):
    """(lo, bg): darkest typical tone and the card's background tone (most common
    art colour). The background maps to white so it stays clean, not speckled."""
    from collections import Counter
    sp = src.load()
    cnt = Counter()
    ls = []
    for y in range(3, CAP_TOP):
        for x in range(3, W - 3):
            p = sp[x, y]
            if p[3] >= 128 and p[:3] != (255, 255, 255):
                cnt[p[:3]] += 1
                ls.append(lum(p))
    if not cnt:
        return 0.0, 1.0
    bg = lum(cnt.most_common(1)[0][0])
    ls.sort()
    lo = ls[int(len(ls) * 0.05)]
    return lo, max(bg, lo + 0.2)


def convert(src):
    """RGBA colour card -> mode '1' card."""
    src = src.convert("RGBA")
    lo, bg = levels(src)
    out = Image.new("1", (W, H), 1)
    sp, op = src.load(), out.load()
    for y in range(H):
        for x in range(W):
            p = sp[x, y]
            if p[3] < 128:  # stray transparent pixel (elvenado): treat as white
                op[x, y] = 1
                continue
            l = lum(p)
            if y == 0 or y == H - 1 or x == 0 or x == W - 1:
                op[x, y] = 0 if l < 0.5 else 1  # outline
            elif CAP_TOP <= y <= CAP_BOT:
                # caption: dark text pixels only; everything else is the white strip
                op[x, y] = 0 if (CAP_TOP + 1 <= y <= CAP_BOT - 1 and l < 0.30) else 1
            else:
                # art: dither; lift the curve a little so mid colours stay readable
                t = (BAYER4[y % 4][x % 4] + 0.5) / 16.0
                v = smooth((l - lo) / (bg - lo) * 1.15)  # bg -> white, S-curve for contrast
                op[x, y] = 1 if v > t else 0
    return out


def tuned_keys():
    """Cards the Loteria Lab has written; their PNGs are left alone."""
    try:
        with open(os.path.join(ROOT, "tools", "loteria_tuning.json"), encoding="utf-8") as f:
            return set(json.load(f).get("written", []))
    except (IOError, OSError, ValueError):
        return set()


def build(key, art_png, kept):
    """Convert one card, or load the lab's tuned PNG if it owns this card."""
    path = os.path.join(OUT, key + ".png")
    if key in kept and os.path.exists(path):
        return Image.open(path).convert("1")
    card = convert(Image.open(os.path.join(ART, art_png)))
    card.save(path)
    return card


def main():
    os.makedirs(OUT, exist_ok=True)
    kept = tuned_keys()
    os.makedirs(os.path.join(ROOT, "source", "data"), exist_ok=True)
    entries = []
    sheet_items = []
    for i, (stem, name) in enumerate(DECK, 1):
        fname = "%02d_%s" % (i, stem)
        card = build(fname, stem + ".png", kept)
        entries.append((i, stem, name, fname))
        sheet_items.append((i, card))
    bonus = build("bonus_elote", "elelote.png", kept)
    build("back", "reverso.png", kept)

    lines = [
        "-- GENERATED by tools/slice_loteria.py. Do not edit by hand.",
        "-- The classic 54-card deck, in deck order. file = images/loteria/<file>.png",
        "Loteria = {",
        "  cardW = %d, cardH = %d," % (W, H),
        "  back = 'back', bonus = { id = 'elelote', name = 'El Elote', file = 'bonus_elote' },",
        "  cards = {",
    ]
    for n, stem, name, fname in entries:
        lines.append("    { n = %d, id = '%s', name = '%s', file = '%s' }," % (n, stem, name, fname))
    lines += ["  },", "}", ""]
    with open(os.path.join(ROOT, "source", "data", "loteria.lua"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    # contact sheet: 10 columns, 2x zoom, on a grey background so the outline shows
    Z, cols = 2, 10
    items = sheet_items + [(55, bonus)]
    rows = (len(items) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * (W * Z + 6) + 6, rows * (H * Z + 6) + 6), (110, 110, 110))
    for k, (n, card) in enumerate(items):
        im = card.convert("RGB").resize((W * Z, H * Z), Image.NEAREST)
        sheet.paste(im, (6 + (k % cols) * (W * Z + 6), 6 + (k // cols) * (H * Z + 6)))
    sheet.save(os.path.join(ROOT, "docs", "loteria_preview.png"))
    print("wrote %d cards + bonus + back (kept %d tuned in the lab); preview docs/loteria_preview.png" % (len(entries), len(kept)))


if __name__ == "__main__":
    main()
