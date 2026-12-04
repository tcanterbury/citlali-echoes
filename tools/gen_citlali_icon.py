"""Build the Playdate launcher art and browser favicon from the intro artwork."""

import base64
import json
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
INTRO = ROOT / 'source' / 'images' / 'intro'
RESAMPLING = getattr(Image, 'Resampling', Image)


def make_card(title, launcher):
    with Image.open(launcher / 'citlali-launcher-card.png') as exported:
        card = exported.convert('RGBA')
    palette = {(0, 0, 0, 255), (255, 255, 255, 255)}
    if card.size != (350, 155) or not set(card.getdata()) <= palette:
        raise ValueError('The launcher export must be 350×155 with opaque black and white pixels')
    card.convert('1', dither=0).save(launcher / 'card.png')

    portrait = Image.open(ROOT / 'output/art/citlali-launcher-pose-preview-v1.png').convert('L')
    subtitle = Image.open(INTRO / 'subtitle.png').convert('RGBA')
    return [
        ('portrait', portrait, (28, 4, 97)),
        ('title', title.getchannel('A'), (146, 46, 183)),
        ('subtitle', subtitle.getchannel('A'), (146, 100, 183)),
    ]


def write_tuner_assets(layers):
    assets = {}
    for name, mask, (left, top, width) in layers:
        bounds = mask.point(lambda pixel: 255 if pixel >= 128 else 0).getbbox()
        mask = mask.crop(bounds)
        mask.thumbnail((400, 400), RESAMPLING.LANCZOS)
        overlay = Image.new('LA', mask.size, (255, 0))
        overlay.putalpha(mask)
        buffer = BytesIO()
        overlay.save(buffer, format='PNG', optimize=True)
        assets[name] = {
            'image': 'data:image/png;base64,' + base64.b64encode(buffer.getvalue()).decode('ascii'),
            'x': left,
            'y': top,
            'width': width,
        }
    tuner = ROOT / 'output' / 'launcher-tuner'
    tuner.mkdir(parents=True, exist_ok=True)
    (tuner / 'art.js').write_text('const launcherArt = ' + json.dumps(assets) + ';\n', encoding='ascii')


def main():
    title = Image.open(INTRO / 'title.png').convert('RGBA')
    # The first blank column in the title is the gap after the C.
    alpha = title.getchannel('A')
    end = next(x for x in range(alpha.width) if not alpha.crop((x, 0, x + 1, alpha.height)).getbbox())
    letter = alpha.crop((0, 0, end, alpha.height))

    icon = Image.new('1', (32, 32))
    draw = ImageDraw.Draw(icon)
    draw.polygon([(12, 13), (6, 9), (5, 5), (8, 5), (12, 8), (15, 12)], fill=1)
    draw.polygon([(15, 12), (12, 6), (13, 2), (16, 1), (18, 4), (18, 11)], fill=1)
    draw.polygon([(19, 12), (20, 6), (24, 3), (27, 3), (27, 6), (24, 10), (22, 13)], fill=1)
    draw.line([(8, 7), (12, 10)], fill=0)
    draw.line([(15, 4), (16, 8)], fill=0)
    draw.line([(25, 5), (22, 9)], fill=0)

    letter = letter.resize((21, 21), RESAMPLING.LANCZOS).point(lambda pixel: 255 if pixel >= 128 else 0, '1')
    icon.paste(1, (6, 10), letter)

    launcher = ROOT / 'source' / 'launcher'
    launcher.mkdir(parents=True, exist_ok=True)
    icon.save(launcher / 'icon.png')
    write_tuner_assets(make_card(title, launcher))
    favicon = icon.convert('L').resize((16, 16), RESAMPLING.BOX)
    favicon.point(lambda pixel: 255 if pixel >= 110 else 0, '1').save(ROOT / 'output/intro-demo/favicon.png')


if __name__ == '__main__':
    main()
