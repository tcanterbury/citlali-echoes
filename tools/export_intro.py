"""Pack the approved intro previews into native Playdate PNG assets."""

from pathlib import Path

from PIL import Image, ImageChops, ImageOps


ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'output' / 'art'
DESTINATION = ROOT / 'source' / 'images' / 'intro'
LANCZOS = getattr(Image, 'Resampling', Image).LANCZOS


def preview(name):
    return Image.open(ART / ('citlali-' + name + '-preview-v1.png')).convert('RGBA')


def binary(image):
    return image.convert('L').point(lambda value: 255 if value >= 128 else 0, mode='1')


def white_overlay(mask):
    overlay = Image.new('RGBA', mask.size, 'white')
    overlay.putalpha(mask.convert('L'))
    return overlay


def export():
    DESTINATION.mkdir(parents=True, exist_ok=True)

    opening = Image.new('1', (400, 240), 255)
    opening.paste(binary(preview('opening-pose').resize((344, 206), LANCZOS)), (0, 18))
    opening.save(DESTINATION / 'opening.png')

    attack = Image.open(ART / 'citlali-intro-three-poses-black-v1.png').convert('RGB')
    poses = Image.new('1', (720, 240))
    for frame in range(3):
        left = round(frame * attack.width / 3)
        right = round((frame + 1) * attack.width / 3)
        cell = attack.crop((left, 0, right, attack.height))
        poses.paste(binary(cell.resize((240, 240), LANCZOS)), (240 * frame, 0))
    poses.save(DESTINATION / 'slash-poses-table-240-240.png')

    slash = preview('slash-trail').resize((400, 240), LANCZOS)
    coverage = ImageChops.multiply(slash.getchannel('A'), slash.convert('L'))
    white_overlay(binary(coverage)).save(DESTINATION / 'slash-trail.png')

    # Crop to the approved on-screen window. The title crop also excludes the colon.
    title = preview('title').resize((240, 102), LANCZOS).crop((16, 29, 212, 74))
    subtitle = preview('subtitle').resize((224, 75), LANCZOS).crop((8, 27, 218, 44))
    white_overlay(binary(title)).save(DESTINATION / 'title.png')
    white_overlay(binary(subtitle)).save(DESTINATION / 'subtitle.png')

    glints = preview('sword-twinkle').convert('L')
    twinkle = Image.new('1', (64, 16))
    for frame, size in enumerate((2, 7, 13, 5)):
        cell = glints.crop((543 * frame, 0, 543 * (frame + 1), glints.height))
        ink = binary(ImageOps.invert(cell))
        shape = ink.crop(ink.getbbox()).convert('L')
        shape.thumbnail((size, size), LANCZOS)
        twinkle.paste(binary(shape), (16 * frame + (16 - shape.width) // 2,
                                     (16 - shape.height) // 2))
    white_overlay(twinkle).save(DESTINATION / 'twinkle-table-16-16.png')


if __name__ == '__main__':
    export()
