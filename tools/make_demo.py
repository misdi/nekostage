import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from slice import *
SRC = sys.argv[1] if len(sys.argv) > 1 else 'ASSET'
OUT = os.path.join(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'), 'web', 'assets')
EXPR = ['normal','blink','sing_soft','sing','shout','happy','focus','surprised','passion']
log = []
def save(im, rel):
    p = os.path.join(OUT, rel); os.makedirs(os.path.dirname(p), exist_ok=True); im.save(p); log.append((rel, im.size))

def expr(member, f):
    rgba = key(f); bl, lab = blobs(rgba)
    assert len(bl) == 9, (f, len(bl))
    for name, b in zip(EXPR, rows(bl, 3)):
        save(crop(rgba, lab, [b], maxw=400), f'band/{member}/head_{name}.png')

def outfit_default(member, f):
    rgba = key(f); bl, lab = blobs(rgba)
    bl = sorted(bl, key=lambda b: b['cx'])
    save(crop(rgba, lab, [bl[0]], maxw=500), f'band/{member}/outfits/default/body.png')
    save(crop(rgba, lab, [bl[1]], maxw=400), f'band/{member}/outfits/default/legs.png')
    save(crop(rgba, lab, bl[2:], maxw=400), f'band/{member}/outfits/default/shoes.png')

def outfit_var(member, f, names):
    rgba = key(f); bl, lab = blobs(rgba)
    for name, col in zip(names, columns(bl, 3, rgba.shape[1])):
        col = sorted(col, key=lambda b: b['cy'])
        save(crop(rgba, lab, [col[0]], maxw=500), f'band/{member}/outfits/{name}/body.png')
        save(crop(rgba, lab, [col[1]], maxw=400), f'band/{member}/outfits/{name}/legs.png')
        save(crop(rgba, lab, col[2:], maxw=400), f'band/{member}/outfits/{name}/shoes.png')

def single(f, rel, maxw=900):
    rgba = key(f); bl, lab = blobs(rgba)
    save(crop(rgba, lab, bl, maxw=maxw), rel)

def multi(f, names, prefix, nrows=1, maxw=500):
    rgba = key(f); bl, lab = blobs(rgba)
    assert len(bl) == len(names), (f, len(bl))
    for n, b in zip(names, rows(bl, nrows)):
        save(crop(rgba, lab, [b], maxw=maxw), f'{prefix}/{n}.png')

def plain(f, rel, w=1600):
    im = Image.open(f).convert('RGB'); im = im.resize((w, round(im.height*w/im.width)), Image.LANCZOS)
    p = os.path.join(OUT, rel); os.makedirs(os.path.dirname(p), exist_ok=True); im.save(p, quality=88); log.append((rel, im.size))

K = SRC + '/KARAKTER'
for m, e in [('riku','RIKU EXPRESI SHEET'),('kai','KAI EXPRESI'),('mira','MIRA EXPRESI'),('neko','NEKO EXPRESI'),('sora','SORA EXPRESI')]:
    expr(m, f'{K}/{m.upper()}/{e}.jpg')
for m, d in [('kai','KAI DEFAULT OUTFIT'),('mira','MIRA DEFAULT OUTFIT'),('neko','NEKO DEFAULT OUTFIT'),('sora','SORA DEAFULT OUTFIT')]:
    outfit_default(m, f'{K}/{m.upper()}/{d}.jpg')
outfit_var('riku', f'{K}/RIKU/RIKU VARIASI OUTFIT 1.jpg', ['street','hoodie','stage'])
outfit_var('riku', f'{K}/RIKU/RIKU VARIASI OUTFIT 2.jpg', ['sport','denim','camo'])
outfit_var('neko', f'{K}/NEKO/NEKO VARIASI OUTFIT 1.jpg', ['idol','cat_tee','sailor'])
I = SRC + '/INSTRUMENT'
single(f'{I}/GITAR/GITAR ORANGE.jpg', 'instruments/guitar/orange/guitar.png')
single(f'{I}/BASS/BASS NAVY.jpg', 'instruments/bass/navy/bass.png')
multi(f'{I}/DRUM/DRUM CHERRY.jpg', ['kick','snare','hihat','crash','tom1','tom2','floortom','throne'], 'instruments/drums/cherry', 2, maxw=400)
multi(f'{I}/MIC STAND/MIC AND STAND.jpg', ['mic_classic','mic_vintage','mic_wireless','mic_sparkle','stand_straight','stand_boom'], 'instruments/mic', 1, maxw=300)
multi(f'{I}/KEYBOARD/KEYBOARD RED STAGE.jpg', ['keyboard','keyboard_stand'], 'instruments/keyboard/red_stage', 2, maxw=700)
multi(f'{SRC}/CROWD/CROWD TAMPAK BELAKANG.jpg', [f'back_{i:02d}' for i in range(1,9)], 'crowd/festival', 2, maxw=300)
multi(f'{SRC}/IDOL FANS/IDOL TAMPAK BELAKANG.jpg', [f'back_{i:02d}' for i in range(1,9)], 'crowd/idol', 2, maxw=300)
multi(f'{SRC}/PROPS CROWDS/PROPS CROWD.jpg', ['lighter','phone','lightstick_pink','lightstick_blue','sign','foam_hand'], 'crowd/props', 1, maxw=200)
P = SRC + '/PANGGUNG/FESTIVAL'
plain(f'{P}/BACKDROP.jpg', 'stage/festival/backdrop.jpg')
plain(f'{P}/FLOOR.jpg', 'stage/festival/floor.jpg', 1024)
plain(f'{P}/LED SCREENS.jpg', 'stage/festival/led_screen.jpg', 1024)
single(f'{P}/RISER.jpg', 'stage/festival/riser.png', 1000)
rgba = key(f'{P}/SIDES.jpg'); bl, lab = blobs(rgba); bl = sorted(bl, key=lambda b: b['cx'])
save(crop(rgba, lab, [bl[0]], maxw=500), 'stage/festival/side_left.png'); save(crop(rgba, lab, [bl[-1]], maxw=500), 'stage/festival/side_right.png')
single(f'{P}/FRONT PROPS.jpg', 'stage/festival/front_props.png', 1600)
for r, s in log: print(r, s)
