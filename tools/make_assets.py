"""Cut every green-screen sheet in ASSET/ into the files web/assets expects."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from slice import *
SRC = sys.argv[1] if len(sys.argv) > 1 else 'ASSET'
OUT = os.path.join(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'), 'web', 'assets')
EXPR = ['normal','blink','sing_soft','sing','shout','happy','focus','surprised','passion']
log = []
def save(im, rel):
    p = os.path.join(OUT, rel); os.makedirs(os.path.dirname(p), exist_ok=True); im.save(p, optimize=True); log.append(rel)
def plain(f, rel, w=1600):
    im = Image.open(f).convert('RGB'); im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    p = os.path.join(OUT, rel); os.makedirs(os.path.dirname(p), exist_ok=True); im.save(p, quality=88); log.append(rel)
def expr(member, f):
    rgba = key(f); bl, lab = blobs(rgba); assert len(bl) == 9, (f, len(bl))
    for name, b in zip(EXPR, rows(bl, 3)): save(crop(rgba, lab, [b], maxw=400), f'band/{member}/head_{name}.png')
def outfit_default(member, f):
    rgba = key(f); bl, lab = blobs(rgba); bl = sorted(bl, key=lambda b: b['cx'])
    assert len(bl) >= 3, (f, len(bl))
    save(crop(rgba, lab, [bl[0]], maxw=500), f'band/{member}/outfits/default/body.png')
    save(crop(rgba, lab, [bl[1]], maxw=400), f'band/{member}/outfits/default/legs.png')
    save(crop(rgba, lab, bl[2:], maxw=400), f'band/{member}/outfits/default/shoes.png')
def outfit_var(member, f, names):
    rgba = key(f); bl, lab = blobs(rgba)
    for name, col in zip(names, columns(bl, 3, rgba.shape[1])):
        col = sorted(col, key=lambda b: b['cy']); assert len(col) >= 3, (f, name, len(col))
        save(crop(rgba, lab, [col[0]], maxw=500), f'band/{member}/outfits/{name}/body.png')
        save(crop(rgba, lab, [col[1]], maxw=400), f'band/{member}/outfits/{name}/legs.png')
        save(crop(rgba, lab, col[2:], maxw=400), f'band/{member}/outfits/{name}/shoes.png')
def single(f, rel, maxw=900):
    rgba = key(f); bl, lab = blobs(rgba); save(crop(rgba, lab, bl, maxw=maxw), rel)
def multi(f, names, prefix, nrows=1, maxw=500):
    rgba = key(f); bl, lab = blobs(rgba); assert len(bl) == len(names), (f, len(bl))
    for n, b in zip(names, rows(bl, nrows)): save(crop(rgba, lab, [b], maxw=maxw), f'{prefix}/{n}.png')
def topbottom(f, prefix, names, maxw=800):
    rgba = key(f); bl, lab = blobs(rgba); bl = sorted(bl, key=lambda b: b['cy'])
    save(crop(rgba, lab, [bl[0]], maxw=maxw), f'{prefix}/{names[0]}.png'); save(crop(rgba, lab, bl[1:], maxw=maxw), f'{prefix}/{names[1]}.png')

K = SRC + '/KARAKTER'
OUTFITS = {'riku':[['street','hoodie','stage'],['sport','denim','camo']], 'kai':[['leather','aloha','cozy'],['track','punk','velvet']],
           'mira':[['moon','overall','varsity'],['goth','sporty','cardigan']], 'neko':[['idol','cat_tee','sailor'],['yukata','rocker','cheer']],
           'sora':[['suit','turtleneck','tux'],['polo','zip_hoodie','vest']]}
EXPRF = {'riku':'RIKU EXPRESI SHEET','kai':'KAI EXPRESI','mira':'MIRA EXPRESI','neko':'NEKO EXPRESI','sora':'SORA EXPRESI'}
DEF = {'kai':'KAI DEFAULT OUTFIT','mira':'MIRA DEFAULT OUTFIT','neko':'NEKO DEFAULT OUTFIT','sora':'SORA DEAFULT OUTFIT'}
for m in OUTFITS:
    expr(m, f'{K}/{m.upper()}/{EXPRF[m]}.jpg')
    if m in DEF: outfit_default(m, f'{K}/{m.upper()}/{DEF[m]}.jpg')
    for i, names in enumerate(OUTFITS[m]): outfit_var(m, f'{K}/{m.upper()}/{m.upper()} VARIASI OUTFIT {i+1}.jpg', names)
I = SRC + '/INSTRUMENT'
for v, fn in [('cherry','DRUM CHERRY'),('midnight','DRUM MIDNIGHT'),('pearl','DRUM PEARL'),('electronic','DRUM ELECTRONIC')]:
    multi(f'{I}/DRUM/{fn}.jpg', ['kick','snare','hihat','crash','tom1','tom2','floortom','throne'], f'instruments/drums/{v}', 2, maxw=400)
for v, fn in [('orange','GITAR ORANGE'),('singlecut','GITAR SINGLECUT'),('metal_v','GITAR METALV'),('pink_strat','GITAR PINKFLOYD'),('acoustic','GITAR ACCOUSTIC')]:
    single(f'{I}/GITAR/{fn}.jpg', f'instruments/guitar/{v}/guitar.png')
for v, fn in [('navy','BASS NAVY'),('red_classic','BASS RED CLASSIC'),('white_jazz','BASS WHITE JAZZ'),('black_5string','BASS 5STRING')]:
    single(f'{I}/BASS/{fn}.jpg', f'instruments/bass/{v}/bass.png')
multi(f'{I}/MIC STAND/MIC AND STAND.jpg', ['mic_classic','mic_vintage','mic_wireless','mic_sparkle','stand_straight','stand_boom'], 'instruments/mic', 1, maxw=300)
topbottom(f'{I}/KEYBOARD/KEYBOARD RED STAGE.jpg', 'instruments/keyboard/red_stage', ['keyboard','keyboard_stand'], 700)
topbottom(f'{I}/KEYBOARD/KEYBOARD BLACK SYNTH.jpg', 'instruments/keyboard/black_synth', ['keyboard','keyboard_stand'], 700)
single(f'{I}/KEYBOARD/KEYBOARD KEYTAR.jpg', 'instruments/keyboard/keytar/keyboard.png', 900)
single(f'{I}/KEYBOARD/KEYBOARD GRAND PIANO.jpg', 'instruments/keyboard/grand_piano/keyboard.png', 900)
for cname, folder, fn in [('festival','CROWD','CROWD TAMPAK BELAKANG'),('idol','IDOL FANS','IDOL TAMPAK BELAKANG'),('metal','METAL CROWD','METAL TAMPAK BELAKANG')]:
    multi(f'{SRC}/{folder}/{fn}.jpg', [f'back_{i:02d}' for i in range(1, 9)], f'crowd/{cname}', 2, maxw=300)
multi(f'{SRC}/PROPS CROWDS/PROPS CROWD.jpg', ['lighter','phone','lightstick_pink','lightstick_blue','sign','foam_hand'], 'crowd/props', 1, maxw=200)
for st, folder, led in [('festival','FESTIVAL','LED SCREENS'),('club','CLUB','LED SCREEN'),('idol','IDOL ARENA','LED SCREEN')]:
    P = f'{SRC}/PANGGUNG/{folder}'
    plain(f'{P}/BACKDROP.jpg', f'stage/{st}/backdrop.jpg'); plain(f'{P}/FLOOR.jpg', f'stage/{st}/floor.jpg', 1024); plain(f'{P}/{led}.jpg', f'stage/{st}/led_screen.jpg', 1024)
    single(f'{P}/RISER.jpg', f'stage/{st}/riser.png', 1000)
    rgba = key(f'{P}/SIDES.jpg'); bl, lab = blobs(rgba); bl = sorted(bl, key=lambda b: b['cx'])
    save(crop(rgba, lab, [bl[0]], maxw=500), f'stage/{st}/side_left.png'); save(crop(rgba, lab, [bl[-1]], maxw=500), f'stage/{st}/side_right.png')
    single(f'{P}/FRONT PROPS.jpg', f'stage/{st}/front_props.png', 1600)
print(len(log), 'files')
