import sys
import os
"""Builds web/templates/template_band.json from the 5 stems: drum hits on the 1/16 grid,
playing regions per player, a hand-directed camera plan on bar lines, confetti on chorus hits."""
import json, numpy as np
BPM = 160.0; BEAT = 60 / BPM; BAR = BEAT * 4; S16 = BEAT / 4; DUR = 189.35
an = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'stems_an.json'))
db = {k: np.array(v) for k, v in json.load(open(sys.argv[2] if len(sys.argv) > 2 else 'db.json')).items()}
DT = 0.02

def q(t, g=S16, tol=0.035):
    n = round(t / g); return round(n * g, 4) if abs(n * g - t) <= tol else round(t, 4)

def hits(arr):
    out = sorted({q(t) for t in arr}); return out

drums = an['drums']
T = {'dur': DUR, 'bpm': BPM, 'drums': {'kick': hits(drums['kick']), 'snare': hits(drums['snare']), 'hat': hits(drums['hat']), 'crash': []},
     'parts': {}, 'camera': [], 'fx': {'confetti': []}, 'env': {}, 'env_dt': an['vocal']['env_dt'], 'wave': [], 'fromAudio': True}

def regions(name, thr, smooth, gap, minlen, grid):
    v = db[name]; w = max(1, int(smooth / DT)); sm = np.convolve(v, np.ones(w) / w, 'same')
    on = sm > thr; out = []; s = None
    for i, o in enumerate(list(on) + [False]):
        if o and s is None: s = i
        if not o and s is not None: out.append([s * DT, i * DT]); s = None
    merged = []
    for r in out:
        if merged and r[0] - merged[-1][1] < gap: merged[-1][1] = r[1]
        else: merged.append(r)
    res = []
    for a, b in merged:
        if b - a < minlen: continue
        a = round(round(a / grid) * grid, 4); b = round(round(b / grid) * grid, 4)
        if b > a: res.append([a, min(b, DUR)])
    return res

T['parts']['guitar'] = regions('guitar', -38, 0.3, 1.0, 0.75, BEAT)
T['parts']['bass']   = regions('bass', -38, 0.3, 1.0, 0.75, BEAT)
T['parts']['keys']   = regions('keys', -40, 0.3, 1.0, 0.75, BEAT)
T['parts']['vocal']  = regions('vocal', -30, 0.12, 0.28, 0.25, BEAT / 4)
T['env']['vocal'] = an['vocal']['env']['full']

# crash on the downbeat where the drums come in big
for b in [12, 24, 34, 56, 78, 82, 100]:
    T['drums']['crash'].append(round(b * BAR, 4))
T['drums']['crash'].sort()
T['fx']['confetti'] = [round(b * BAR, 4) for b in [34, 56, 82, 100, 122]]

# hand-directed camera, (bar, shot, who)
CAM = [
 (0,'wide','neko'), (2,'mcu','sora'), (3,'med','kai'), (4,'med','mira'), (5,'crowd','neko'),
 (6.5,'mcu','neko'), (8,'cu','neko'), (10,'med','neko'), (11,'low','riku'),
 (12,'med','riku'), (13,'wide','neko'), (14,'mcu','neko'), (16,'med','kai'), (18,'cu','neko'), (20,'med','mira'), (21,'crowd','neko'), (22,'mcu','neko'),
 (23,'cu','neko'),
 (24,'wide','neko'), (25,'mcu','riku'), (26,'mcu','neko'), (27,'crowd','neko'),
 (28,'med','sora'), (30,'cu','neko'), (32,'mcu','kai'), (33,'low','neko'),
 (34,'wide','neko'), (36,'mcu','neko'), (37,'cu','kai'), (38,'orbit','neko'), (40,'cu','neko'), (41,'med','riku'), (42,'crowd','neko'),
 (44,'mcu','neko'), (46,'mcu','mira'), (47,'low','riku'), (48,'cu','neko'), (50,'wide','neko'),
 (52,'mcu','sora'), (54,'med','kai'), (55,'cu','neko'),
 (56,'wide','neko'), (58,'mcu','neko'), (60,'mcu','riku'), (62,'cu','neko'), (64,'med','kai'), (66,'crowd','neko'), (68,'mcu','neko'), (70,'med','mira'),
 (72,'med','sora'), (74,'cu','neko'), (76,'mcu','kai'), (78,'low','riku'),
 (80,'cu','neko'),
 (82,'wide','neko'), (84,'mcu','neko'), (85,'orbit','neko'), (86,'cu','neko'), (88,'crowd','neko'),
 (90,'mcu','sora'), (92,'mcu','neko'), (94,'med','kai'), (96,'med','mira'), (98,'cu','neko'), (99,'low','riku'),
 (100,'wide','neko'), (102,'mcu','neko'), (103,'med','riku'), (104,'orbit','neko'), (106,'cu','neko'), (108,'mcu','kai'), (109,'mcu','mira'),
 (110,'crowd','neko'), (112,'mcu','neko'), (114,'mcu','riku'), (115,'wide','neko'),
 (116,'orbit','neko'), (120,'mcu','sora'), (122,'wide','neko'),
]
T['camera'] = [{'t': round(b * BAR, 4), 'shot': s, 'target': w} for b, s, w in CAM]
# light colours per section (palette index), strobe only in the choruses, smoke in the quiet parts
LIGHTS = [(0,3),(12,0),(34,2),(52,1),(56,0),(72,1),(80,3),(82,2),(90,3),(100,2),(116,1)]
T['lights'] = [{'t': round(b * BAR, 4), 'pal': p} for b, p in LIGHTS]
T['fx']['strobe'] = [[round(a * BAR, 4), round(b * BAR, 4)] for a, b in [(34,52),(82,90),(100,116)]]
T['fx']['smoke'] = [[round(a * BAR, 4), round(b * BAR, 4)] for a, b in [(0,12),(52,56),(80,82),(90,100),(116,124)]]
# crowd energy: calm intro, up with the drums, peak in the choruses, down in the breaks
T['crowd'] = [[round(b * BAR, 4), v] for b, v in [(0,0.25),(11.5,0.3),(12,0.6),(33.5,0.65),(34,1.0),(51.5,1.0),(52,0.45),(56,0.75),(79.5,0.7),(80,0.25),(82,1.0),(89.5,1.0),(90,0.4),(99.5,0.5),(100,1.0),(115.5,1.0),(116,0.6),(124,0.2)]]

# waveform of the whole mix for the timeline
mix = sum(np.fromfile(f'/tmp/st/{n}.raw', dtype=np.float32) for n in ['drums_RIKU_DRUM','guitar_KAI_GUITAR','bass_MIRA_BASS','vocal_neko_vocal'])
k = np.fromfile('/tmp/st/keys_SORA_PIANO.raw', dtype=np.float32)[:len(mix)]; mix[:len(k)] += k
per = len(mix) // 1500; pk = np.abs(mix[:per * 1500]).reshape(1500, per).max(1); T['wave'] = (pk / pk.max()).round(3).tolist()

files = {'drums':'drums_RIKU_DRUM.flac','guitar':'guitar_KAI_GUITAR.flac','bass':'bass_MIRA_BASS.flac','keys':'keys_SORA_PIANO.flac','vocal':'vocal_neko_vocal.flac'}
P = {'app':'NEKOSTAGE','version':1,'name':'template_band','mode':'stems','aspect':'16:9',
     'tracks': files, 'preview': {k: 'demo/' + v.replace('.flac', '.ogg') for k, v in files.items()},
     'timeline': T,
     'outfits': {'riku':'stage','sora':'default','kai':'default','neko':'default','mira':'default'},
     'crowd': {'preset':'festival','density':72,'energy':0.8,'props':'mix'},
     'fx': {'beams':True,'strobe':True,'smoke':True,'confetti':True,'led':True}, 'palette':0,
     'camera': {'mode':'auto','shot':'wide','target':'neko','trans':'cut','shake':0.3}}
json.dump(P, open(os.path.join(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'), 'web', 'templates', 'template_band.json'),'w'), separators=(',',':'))
print('kick', len(T['drums']['kick']), 'snare', len(T['drums']['snare']), 'hat', len(T['drums']['hat']))
for p in T['parts']: print(p, len(T['parts'][p]), T['parts'][p][:6])
print('cams', len(T['camera']))
