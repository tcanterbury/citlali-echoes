"""Original code-drawn 1-bit bestiary. Python 3.7 + Pillow; no runtime drawing.

Eight cells per species: four locomotion, four anticipation/action/recovery.
The second row is animation art, not an implementation of combat mechanics.
Run: python tools/gen_enemies.py
"""
from pathlib import Path
import math
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'source/images/enemies'
PREVIEW = ROOT / 'output/bestiary'
NAMES = ['snake', 'crow', 'coyote', 'alacran', 'bat', 'cave_crawler',
         'stone_guardian', 'shade', 'gentle_spirit', 'night_mischief',
         'tarantula', 'horned_lizard', 'beetle', 'owl']
WHITE = (255, 255, 255, 255)
BLACK = (0, 0, 0, 255)


def frame(name, phase, action=False):
    size = 24 if name in ('coyote', 'stone_guardian', 'owl') else 16
    im = Image.new('RGBA', (size, size))
    d = ImageDraw.Draw(im)
    step = (0, 1, 0, -1)[phase]
    strike = action and phase == 2
    def line(points, width=1, color=WHITE):
        d.line(points, fill=color, width=width)
    def poly(points, color=WHITE):
        d.polygon(points, fill=color)
    def box(coords, color=WHITE):
        d.rectangle(coords, fill=color)
    def oval(coords, color=WHITE):
        d.ellipse(coords, fill=color)

    if name == 'snake':
        points = [(x, 12 + round(2 * math.sin(x * .7 + phase * math.pi / 2))) for x in range(2, 12)]
        line(points, 3)
        hy = 7 if action and phase < 2 else 10 + step
        line([(10, points[-1][1]), (12, hy)], 3)
        oval((10, hy-2, 14, hy+1)); box((13, hy-1, 13, hy-1), BLACK)
        if strike or phase == 1: line([(14, hy+1), (15, hy+1)])
        for x, y in points[1::3]: box((x,y,x,y), BLACK)
    elif name in ('crow', 'bat', 'owl'):
        cx = size // 2; cy = size // 2 + step
        spread = (2, 0, 4, 6)[phase] if not action else (4, 1, 6, 3)[phase]
        poly([(cx-2,cy), (1,cy-spread), (3,cy+3), (cx-2,cy+4)])
        poly([(cx+2,cy), (size-2,cy-spread), (size-4,cy+3), (cx+2,cy+4)])
        if name == 'bat':
            poly([(cx-3,cy), (cx-3,cy-5), (cx,cy-2), (cx+3,cy-5), (cx+3,cy+3), (cx,cy+5)])
            box((cx-2,cy,cx-2,cy),BLACK); box((cx+2,cy,cx+2,cy),BLACK)
            line([(3,cy+1),(cx-3,cy+2)], color=BLACK)
        elif name == 'owl':
            oval((cx-4,cy-5,cx+4,cy+6)); poly([(cx-4,cy-3),(cx-5,cy-7),(cx-1,cy-5)])
            poly([(cx+4,cy-3),(cx+5,cy-7),(cx+1,cy-5)])
            oval((cx-3,cy-3,cx-1,cy),BLACK); oval((cx+1,cy-3,cx+3,cy),BLACK)
            line([(cx,cy+1),(cx,cy+2)],color=BLACK)
            for x in (-2,0,2): box((cx+x,cy+4,cx+x,cy+4),BLACK)
        else:
            oval((cx-2,cy-3,cx+3,cy+4)); poly([(cx+2,cy-2),(cx+6,cy),(cx+2,cy+1)])
            box((cx+1,cy-2,cx+1,cy-2),BLACK)
            line([(cx-1,cy+4),(cx-3,cy+6)],2)
        line([(cx-2,cy+5),(cx-2,cy+6)]); line([(cx+2,cy+5),(cx+2,cy+6)])
    elif name == 'coyote':
        y = 12 + (1 if action and phase < 2 else step)
        poly([(4,y),(8,y-3),(16,y-2),(19,y-5),(21,y-3),(23,y),(20,y+2),(16,y+2),(7,y+3)])
        poly([(16,y-3),(16,y-8),(19,y-4)]); poly([(19,y-4),(21,y-7),(21,y-2)])
        poly([(5,y),(1,y-3),(2,y+2),(6,y+3)])
        for x, delta in ((7,step*2),(10,-step),(15,-step*2),(18,step)):
            line([(x,y+2),(x+delta,y+6),(x+delta+1,y+6)],2)
        box((20,y-2,20,y-2),BLACK); line([(20,y+1),(22,y+1)],color=BLACK)
        line([(8,y-1),(12,y)],color=BLACK)
    elif name in ('alacran','cave_crawler','tarantula','beetle','horned_lizard'):
        for side in (-1,1):
            for j in range(3 if name != 'tarantula' else 4):
                y = 7+j*2; shift = step if j%2 else -step
                line([(8+side*3,y),(8+side*5,y-1+shift),(8+side*6,y+1+shift)])
        if name == 'horned_lizard':
            poly([(5,7),(4,4),(7,5),(9,3),(11,6),(13,7),(12,11),(9,13),(6,12)])
            line([(7,12),(4,14),(1,14)],2)
            box((11,7,11,7),BLACK)
            for x,y in ((7,7),(9,9),(7,11)): box((x,y,x,y),BLACK)
        else:
            oval((4,6,11,13)); oval((6,4,10,8))
            if name in ('beetle','cave_crawler'):
                line([(8,8),(8,12)],color=BLACK)
                line([(5,9),(10,9)],color=BLACK)
                if name == 'beetle': poly([(7,5),(6,1),(8,3),(10,1),(9,5)])
                else: line([(6,5),(4,3)]); line([(10,5),(12,3)])
            elif name == 'tarantula':
                oval((5,9,10,13),BLACK); line([(6,5),(5,3+step)],2); line([(10,5),(11,3-step)],2)
            else:
                tail = [(8,12),(12,11),(13,7),(12,3),(9,2)]
                if strike: tail = [(8,12),(12,9),(11,5),(8,4),(7,6)]
                line(tail,2); box((tail[-1][0],tail[-1][1],tail[-1][0]+1,tail[-1][1]+1))
                for x in (3,12):
                    line([(x,8),(x,5),(x-1,3+step)],2)
                    line([(x,5),(x+1,3-step)])
            box((7,5,7,5),BLACK); box((9,5,9,5),BLACK)
    elif name == 'stone_guardian':
        y = 4 + (0 if action else max(0,step))
        box((7,y,16,y+7)); box((6,y+8,17,y+14))
        for x in (3,18):
            box((x,y+8-(3 if strike else 0),x+2,y+15-(3 if strike else 0)))
        box((7,y+15,10,22-max(0,step))); box((13,y+15,16,22-max(0,-step)))
        box((9,y+3,10,y+4),BLACK); box((13,y+3,14,y+4),BLACK)
        line([(10,y+6),(13,y+6)],color=BLACK)
        poly([(12,y+9),(15,y+11),(12,y+13),(9,y+11)],BLACK)
        line([(8,y),(8,y+1),(10,y+2)],color=BLACK)
    else:
        y = 3 + step
        if name == 'night_mischief':
            poly([(3,y+4),(2,y),(6,y+2),(10,y+2),(13,y),(12,y+7),(9,y+10),(5,y+10)])
            line([(11,y+9),(14,y+8),(14,y+5)],2)
            line([(5,y+10),(4-step,15)]); line([(10,y+10),(11+step,15)])
        else:
            oval((4,y,11,y+8))
            poly([(4,y+5),(11,y+5),(13,y+11),(10,y+10),(8,y+12),(6,y+10),(3,y+11)])
            if name == 'gentle_spirit':
                line([(3,y+6),(1,y+5-step)]); line([(12,y+6),(14,y+4+step)])
        box((5,y+4,6,y+5),BLACK); box((9,y+4,10,y+5),BLACK)
        if name == 'shade':
            for yy in range(y+7,min(16,y+12)):
                for xx in range(4,12):
                    if (xx+yy+phase)%3 == 0: box((xx,yy,xx,yy),BLACK)
        if name == 'gentle_spirit': line([(7,y+7),(8,y+7)],color=BLACK)
        if action: # wisps / disappearance accents, still strictly binary
            for x in (1,14): box((x,2+phase,x,2+phase))
    return im


def main():
    OUT.mkdir(parents=True, exist_ok=True); PREVIEW.mkdir(parents=True, exist_ok=True)
    sprites = {}
    for name in NAMES:
        cells = [frame(name,p,a) for a in (False,True) for p in range(4)]
        size = cells[0].width
        sheet = Image.new('RGBA',(size*4,size*2))
        for i,cell in enumerate(cells):
            assert all(c in ((0,0,0,0),WHITE,BLACK) for c in cell.getdata())
            sheet.paste(cell,((i%4)*size,(i//4)*size))
        sheet.save(str(OUT / ('%s-table-%d-%d.png' % (name,size,size))))
        sprites[name] = cells
    # Both actual-size and nearest-neighbour enlargement, in a 400x240 panel.
    previews = []
    for p in range(8):
        panel = Image.new('RGB',(800,480),'black'); d = ImageDraw.Draw(panel)
        d.text((12,8),'CITLALI / BESTIARY   -   1-BIT   /   MOVE + ACTION STUDIES',fill='white')
        for i,name in enumerate(NAMES):
            x = (i%7)*114; y = 40+(i//7)*210
            cell = sprites[name][p]
            panel.paste(cell,(x+48,y+16),cell)
            large = cell.resize((cell.width*4,cell.height*4),Image.NEAREST)
            panel.paste(large,(x+(114-large.width)//2,y+55),large)
            d.text((x+4,y+157),name.replace('_',' '),fill='white')
            d.text((x+4,y+174),'%dx%d' % cell.size,fill='white')
        d.text((12,460),'Locomotion' if p<4 else 'Action studies (mechanics not yet implemented)',fill='white')
        previews.append(panel)
    previews[0].save(str(PREVIEW/'bestiary.png'))
    previews[0].save(str(PREVIEW/'bestiary.gif'),save_all=True,append_images=previews[1:],duration=180,loop=0)
    print('Generated 14 species, 112 frames, and output/bestiary previews.')


if __name__ == '__main__':
    main()
