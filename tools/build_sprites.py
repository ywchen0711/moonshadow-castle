"""Build the boss sprite sheets from the open art packs in assets/art (see assets/art/CREDITS.md).

Per sprite: the chosen animations are cut from the pack's sheets, recoloured for the boss's element and theme, trimmed
to the union of each animation's opaque pixels and stacked as rows of one PNG in assets/sprites/. js/spritedata.js gets,
per animation: its row, cell size, frame count, speed, whether it loops, the anchor between the feet (ax, ay), and the
frame where the blow lands (hit), so the game can time an attack's telegraph to the drawing.
Adapted from Moonshadow Castle II's tools/build_sprites.py.

    python tools/build_sprites.py            build
    python tools/build_sprites.py preview    also write shots/sprites_preview.png (every animation, 2x)
"""
import colorsys, json, os, statistics, sys
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, 'assets', 'art')
OUT = os.path.join(ROOT, 'assets', 'sprites')

# an animation: (file, frame_w, frame_h, count, fps, row, first frame, loop, hit = the frame where the blow lands)
# step: (x, y) distance between cells when it is not the cell size (sheets laid out on a fractional grid);
# key: a colour to make transparent (sheets on a magenta background)
def A(file, fw, fh, n, fps=10, row=0, first=0, loop=True, hit=None, frames=None, step=None, key=None):
    return dict(file=file, fw=fw, fh=fh, row=row, first=first, n=n, fps=fps, loop=loop, hit=hit, frames=frames, step=step, key=key)

# ---- recolouring. A rule list: the first rule whose test matches a pixel recolours it; pixels no rule matches stay.
# test: h = (lo, hi) hue range in degrees (may wrap, e.g. (330, 30)), s = minimum saturation, l = (lo, hi) lightness
# op:  ('hue', deg, s_mul, l_add)    set the hue          ('shift', deg, s_mul, l_add)   turn the hue
#      ('ramp', [hex dark .. light], strength)            map the lightness onto a colour ramp
def R(op, h=None, s=0.0, l=None):
    return dict(op=op, h=h, s=s, l=l)

def hx(c):
    c = c.lstrip('#'); return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))

def ramp_at(cols, t):
    t = max(0.0, min(1.0, t)) * (len(cols) - 1); i = min(int(t), len(cols) - 2); f = t - i
    a, b = cols[i], cols[i + 1]
    return tuple(a[k] + (b[k] - a[k]) * f for k in range(3))

def in_hue(h, rng):
    lo, hi = rng
    return lo <= h <= hi if lo <= hi else (h >= lo or h <= hi)

def recolour(img, rules):
    if not rules: return img
    rules = [dict(r, op=('ramp', [hx(c) for c in r['op'][1]], r['op'][2], r['op'][3] if len(r['op']) > 3 else 1.0) if r['op'][0] == 'ramp' else r['op']) for r in rules]
    px = img.load(); w, h = img.size
    cache = {}
    for y in range(h):
        for x in range(w):
            p = px[x, y]
            if p[3] == 0: continue
            key = p[:3]
            if key not in cache:
                r, g, b = (v / 255 for v in key)
                hh, ll, ss = colorsys.rgb_to_hls(r, g, b); deg = hh * 360
                out = key
                for rule in rules:
                    if rule['h'] is not None and (ss < 0.08 or not in_hue(deg, rule['h'])): continue
                    if ss < rule['s']: continue
                    if rule['l'] is not None and not (rule['l'][0] <= ll <= rule['l'][1]): continue
                    op = rule['op']
                    if op[0] == 'hue':
                        nr, ng, nb = colorsys.hls_to_rgb((op[1] % 360) / 360, max(0, min(1, ll + op[3])), max(0, min(1, ss * op[2])))
                    elif op[0] == 'shift':
                        nr, ng, nb = colorsys.hls_to_rgb(((deg + op[1]) % 360) / 360, max(0, min(1, ll + op[3])), max(0, min(1, ss * op[2])))
                    else:   # ramp
                        lum = 0.3 * r + 0.59 * g + 0.11 * b
                        cr, cg, cb = ramp_at(op[1], min(1.0, lum * 1.15) ** op[3])
                        k = op[2]; nr, ng, nb = r + (cr - r) * k, g + (cg - g) * k, b + (cb - b) * k
                    out = (round(nr * 255), round(ng * 255), round(nb * 255))
                    break
                cache[key] = out
            q = cache[key]; px[x, y] = (q[0], q[1], q[2], p[3])
    return img

BONE = ['#1a120c', '#4a3c2c', '#8a7a5c', '#cfc2a0', '#f6efdc']
STONE = ['#101016', '#34343e', '#5e5e6a', '#9a9aa8', '#d6d6e0']
IRON = ['#0c0e14', '#2a2e3c', '#4a5266', '#7c869e', '#c4cadc']
SHADOW = ['#040208', '#140c26', '#30245a', '#5a4496', '#9a86e0']
LM2 = 'luizmelo-monsters-creatures-fantasy-2'
GP = 'gothicvania-patreon'
AN = 'ars-notoria-bosses'

# sprites: key -> anims, float (a flyer: one anchor height so it bobs as drawn), left (drawn facing left),
# col (recolour rules). Keys are the boss kinds in js/data.js.
SPRITES = {
    'greatbat': dict(float=True, col=[R(('hue', 282, 1.2, 0.02), s=0.1)], anims={
        'idle': A(f'{LM2}/bat/fly.png', 87, 87, 11, 16), 'attack': A(f'{LM2}/bat/attack.png', 87, 87, 11, 16, loop=False, hit=6),
        'hurt': A(f'{LM2}/bat/hurt.png', 87, 87, 3, 10, loop=False), 'death': A(f'{LM2}/bat/death.png', 87, 87, 4, 8, loop=False)}),
    'golem': dict(col=[R(('ramp', BONE, 1.0))], anims={
        'walk': A('redshrike-lpc-golem/golem-walk.png', 64, 64, 7, 7, row=3),
        'attack': A('redshrike-lpc-golem/golem-atk.png', 64, 96, 7, 8, row=3, loop=False, hit=4),
        'death': A('redshrike-lpc-golem/golem-die.png', 64, 64, 7, 8, row=0, loop=False)}),
    'witch': dict(float=True, col=[R(('hue', 284, 1.0, -0.02), h=(330, 25), s=0.25, l=(0.0, 0.62))], anims={
        'idle': A('vander96-sorcerer-witch/witch-sheet.png', 56, 56, 5, 8),
        'attack': A('vander96-sorcerer-witch/witch-sheet.png', 56, 56, 4, 8, first=5, loop=False, hit=2),
        'hurt': A('vander96-sorcerer-witch/witch-sheet.png', 56, 56, 1, 8, first=13, loop=False),
        'death': A('vander96-sorcerer-witch/witch-sheet.png', 56, 56, 4, 6, first=13, loop=False)}),
    # the Iron Sentinel: the same golem as the Bone Golem, in blued iron and at half its size (plus a gear drawn on its chest)
    'sentinel': dict(col=[R(('ramp', IRON, 1.0))], anims={
        'walk': A('redshrike-lpc-golem/golem-walk.png', 64, 64, 7, 8, row=3),
        'attack': A('redshrike-lpc-golem/golem-atk.png', 64, 96, 7, 10, row=3, loop=False, hit=4),
        'death': A('redshrike-lpc-golem/golem-die.png', 64, 64, 7, 8, row=0, loop=False)}),
    'count': dict(col=[R(('shift', -12, 1.1, -0.02), h=(220, 330), s=0.12)], anims={
        'idle': A('gothicvania-cemetery/hero-sheet.png', 100, 59, 4, 6, row=0), 'walk': A('gothicvania-cemetery/hero-sheet.png', 100, 59, 6, 12, row=1),
        'attack': A('gothicvania-cemetery/hero-sheet.png', 100, 59, 5, 12, row=3, loop=False, hit=2),
        'hurt': A('gothicvania-cemetery/hero-sheet.png', 100, 59, 1, 8, row=4, loop=False),
        'jump': A('gothicvania-cemetery/hero-sheet.png', 100, 59, 4, 10, row=2, loop=False)}),
    'chimera': dict(left=True, col=[R(('hue', 22, 1.15, 0.04), h=(160, 250), s=0.2)], anims={
        'idle': A(f'{GP}/nightmare/idle.png', 128, 96, 4, 8), 'walk': A(f'{GP}/nightmare/galloping.png', 144, 96, 4, 10)}),
    'arachne': dict(col=[R(('hue', 292, 1.0, 0.0), h=(330, 25), s=0.2)], anims={
        'idle': A('redshrike-lpc-spider/spider04.png', 64, 64, 1, 4, row=3),
        'walk': A('redshrike-lpc-spider/spider04.png', 64, 64, 5, 12, row=3, first=5),
        'attack': A('redshrike-lpc-spider/spider04.png', 64, 64, 4, 9, row=3, first=1, loop=False, hit=3),
        'death': A('redshrike-lpc-spider/spider04.png', 64, 64, 4, 6, row=4, loop=False)}),
    'doppel': dict(col=[R(('ramp', SHADOW, 0.85))], anims={
        'idle': A('luizmelo-hero-knight/idle.png', 180, 180, 11, 10), 'walk': A('luizmelo-hero-knight/run.png', 180, 180, 8, 14),
        'attack': A('luizmelo-hero-knight/attack1.png', 180, 180, 7, 16, loop=False, hit=4),
        'hurt': A('luizmelo-hero-knight/take-hit.png', 180, 180, 4, 12, loop=False), 'death': A('luizmelo-hero-knight/death.png', 180, 180, 11, 12, loop=False)}),
    'treant': dict(col=[], anims={
        'walk': A('reemax-treant/treant.png', 32, 64, 3, 5, row=0, frames=[0, 1, 2, 1]),
        'attack': A('reemax-treant/treant.png', 32, 64, 3, 6, row=0, first=6, loop=False, hit=2),
        'death': A('reemax-treant/treant.png', 32, 64, 3, 5, row=0, first=3, loop=False)}),
    'armorlord': dict(col=[R(('hue', 214, 0.45, 0.04), h=(230, 320), s=0.12), R(('hue', 20, 1.2, 0.04), h=(330, 20), s=0.3)], anims={
        'idle': A('luizmelo-hero-knight-2/idle.png', 140, 140, 11, 10), 'walk': A('luizmelo-hero-knight-2/run.png', 140, 140, 8, 12),
        'attack': A('luizmelo-hero-knight-2/attack.png', 140, 140, 6, 12, loop=False, hit=3),
        'hurt': A('luizmelo-hero-knight-2/take-hit.png', 140, 140, 4, 12, loop=False), 'death': A('luizmelo-hero-knight-2/death.png', 140, 140, 9, 10, loop=False)}),
    'ironmaster': dict(col=[R(('shift', 22, 1.1, 0.03), h=(300, 40), s=0.15)], anims={
        'idle': A(f'{GP}/hell-beast/idle.png', 55, 67, 6, 8), 'attack': A(f'{GP}/hell-beast/breath.png', 64, 64, 4, 8, loop=False, hit=2)}),
    'duke': dict(col=[R(('hue', 350, 1.1, 0.0), h=(250, 330), s=0.35)], anims={
        'idle': A('luizmelo-evil-wizard-2/idle.png', 250, 250, 8, 10), 'walk': A('luizmelo-evil-wizard-2/run.png', 250, 250, 8, 12),
        'attack': A('luizmelo-evil-wizard-2/attack1.png', 250, 250, 8, 14, loop=False, hit=4),
        'attack2': A('luizmelo-evil-wizard-2/attack2.png', 250, 250, 8, 14, loop=False, hit=4),
        'hurt': A('luizmelo-evil-wizard-2/take-hit.png', 250, 250, 3, 10, loop=False), 'death': A('luizmelo-evil-wizard-2/death.png', 250, 250, 7, 9, loop=False)}),
    'gargoylelord': dict(float=True, col=[R(('hue', 24, 1.0, 0.0), h=(165, 215), s=0.3), R(('ramp', ['#2c2c34', '#5c5c68', '#8e8e9c', '#bcbcc8', '#e6e6ee'], 1.0), h=(330, 40), s=0.15), R(('ramp', STONE, 0.92))], anims={
        'idle': A(f'{GP}/demon/idle.png', 160, 144, 6, 10), 'attack': A(f'{GP}/demon/attack.png', 176, 192, 15, 18, loop=False, hit=8)}),
    'seraph': dict(float=True, col=[R(('hue', 44, 1.1, 0.06), h=(330, 20), s=0.3)], anims={
        'idle': A('gothicvania-church/angel-sheet.png', 122, 117, 8, 10), 'attack': A('gothicvania-church/angel-sheet.png', 122, 117, 3, 7, row=1, loop=False, hit=2)}),
    'minotaur': dict(left=True, col=[], anims={
        'idle': A('calciumtrice-minotaur/minotaur-spritesheet.png', 48, 48, 10, 8, row=0), 'walk': A('calciumtrice-minotaur/minotaur-spritesheet.png', 48, 48, 10, 12, row=2),
        'attack': A('calciumtrice-minotaur/minotaur-spritesheet.png', 48, 48, 10, 16, row=3, loop=False, hit=6),
        'death': A('calciumtrice-minotaur/minotaur-spritesheet.png', 48, 48, 10, 10, row=4, loop=False)}),
    'scylla': dict(col=[R(('hue', 176, 1.0, 0.0), h=(40, 140), s=0.1)], anims={
        'idle': A(f'{AN}/andromalius-57x88.png', 57, 88, 8, 8, row=0), 'walk': A(f'{AN}/andromalius-57x88.png', 57, 88, 8, 10, row=1),
        'attack': A(f'{AN}/andromalius-57x88.png', 57, 88, 8, 12, row=2, loop=False, hit=4)}),
    'frostwyrm': dict(float=True, col=[R(('hue', 196, 0.35, 0.18), h=(25, 75), s=0.2), R(('hue', 204, 0.85, 0.06), s=0.12)], anims={
        'idle': A('zapaper-red-dragon/reddragonfly.png', 205, 161, 4, 9, row=0, frames=[(0, 0), (0, 1), (0, 2), (0, 3), (1, 0), (1, 1), (1, 2), (1, 3)]),
        'attack': A('zapaper-red-dragon/reddragonfly.png', 205, 161, 4, 8, row=3, loop=False, hit=1),
        'hurt': A('zapaper-red-dragon/reddragonfly.png', 205, 161, 3, 10, row=2, first=1, loop=False)}),
    'mimicking': dict(col=[R(('hue', 42, 2.2, 0.1), h=(300, 60), s=0.05, l=(0.25, 1.0)), R(('hue', 36, 1.8, 0.02), h=(300, 60), s=0.05)], anims={
        'idle': A(f'{LM2}/mimic/idle_transformed.png', 146, 146, 9, 10), 'walk': A(f'{LM2}/mimic/walk.png', 146, 146, 6, 10),
        'attack': A(f'{LM2}/mimic/attack_1.png', 146, 146, 14, 18, loop=False, hit=7),
        'hurt': A(f'{LM2}/mimic/hurt.png', 146, 146, 3, 10, loop=False), 'death': A(f'{LM2}/mimic/death.png', 146, 146, 6, 9, loop=False)}),
    'kraken': dict(float=True, col=[R(('hue', 48, 1.1, 0.1), h=(330, 30), s=0.35, l=(0.35, 1.0)), R(('ramp', ['#08040e', '#24123a', '#4a2a6a', '#8a5ab8', '#d8a8ff'], 0.8))], anims={
        'idle': A(f'{AN}/mage-3-87x110.png', 87, 110, 4, 7, row=0), 'attack': A(f'{AN}/mage-3-87x110.png', 87, 110, 4, 8, row=1, loop=False, hit=2)}),
    'reaper': dict(float=True, col=[R(('hue', 44, 0.25, 0.22), h=(170, 220), s=0.25)], anims={
        'idle': A(f'{GP}/ghost/idle.png', 64, 80, 7, 8), 'attack': A(f'{GP}/ghost/shriek.png', 64, 80, 4, 8, loop=False, hit=2),
        'vanish': A(f'{GP}/ghost/vanish.png', 64, 64, 7, 12, loop=False)}),
    'moonlord': dict(float=True, col=[R(('shift', -150, 0.9, 0.0), h=(345, 30), s=0.4, l=(0.0, 0.5))], anims={
        'idle': A(f'{AN}/mage-2-122x110.png', 122, 110, 4, 7, row=0), 'attack': A(f'{AN}/mage-2-122x110.png', 122, 110, 4, 8, row=1, loop=False, hit=2)}),
}

# ---- the regular monsters (key m_<kind>): drawn at 1x, anchored at the feet (flyers: centred on their hitbox),
# over the hitboxes the game already had
CT = 'calciumtrice-'
EB = 'emceeflesher-bestiary'
MAGMA = ['#120604', '#2e140c', '#5a2414', '#b8461a', '#ffb040', '#fff0a0']
GOLD = ['#1a1004', '#4a3410', '#8a6a1a', '#d8b040', '#fff0a0']
MONSTERS = {
    'm_bat': dict(float=True, col=[R(('hue', 272, 1.3, 0.0), s=0.05)], anims={
        'idle': A(CT + 'rat-bat/rat-and-bat.png', 32, 32, 10, 16, row=5), 'death': A(CT + 'rat-bat/rat-and-bat.png', 32, 32, 10, 14, row=9, loop=False)}),
    'm_zombie': dict(left=True, col=[R(('hue', 92, 0.55, -0.02), s=0.05, l=(0.12, 1.0))], anims={
        'walk': A(EB + '/shambler-short.png', 32, 32, 4, 6)}),
    'm_skeleton': dict(col=[], anims={
        'idle': A(CT + 'skeleton/skeleton.png', 32, 32, 10, 8, row=0), 'walk': A(CT + 'skeleton/skeleton.png', 32, 32, 10, 12, row=2),
        'attack': A(CT + 'skeleton/skeleton.png', 32, 32, 10, 16, row=3, loop=False, hit=5), 'death': A(CT + 'skeleton/skeleton.png', 32, 32, 10, 14, row=4, loop=False)}),
    'm_miner': dict(col=[R(('ramp', ['#1a120a', '#4a3a24', '#8a7450', '#c8b088', '#ece0c4'], 1.0))], anims={
        'idle': A(CT + 'skeleton/skeleton.png', 32, 32, 10, 8, row=0), 'walk': A(CT + 'skeleton/skeleton.png', 32, 32, 10, 12, row=2),
        'attack': A(CT + 'skeleton/skeleton.png', 32, 32, 10, 16, row=3, loop=False, hit=5), 'death': A(CT + 'skeleton/skeleton.png', 32, 32, 10, 14, row=4, loop=False)}),
    'm_bonethrower': dict(left=True, col=[R(('ramp', BONE, 1.0))], anims={
        'walk': A(EB + '/bonio.png', 32, 32, 4, 6, row=0), 'attack': A(EB + '/bonio.png', 32, 32, 2, 6, row=1, loop=False, hit=1)}),
    'm_priest': dict(left=True, col=[], anims={
        'idle': A('gothicvania-church/skeleton-wizard-sheet.png', 81, 66, 5, 8), 'attack': A('gothicvania-church/skeleton-wizard-sheet.png', 81, 66, 10, 16, row=1, loop=False, hit=6)}),
    'm_ghost': dict(float=True, left=True, col=[R(('hue', 206, 0.5, 0.1), s=0.05)], anims={
        'idle': A('ansimuz-sideview-fantasy/enemy-ghost.png', 64, 64, 6, 10)}),
    'm_lady': dict(float=True, left=True, col=[], anims={
        'idle': A('ansimuz-sideview-fantasy/enemy-ghost.png', 64, 64, 6, 10)}),
    'm_frostspirit': dict(float=True, left=True, col=[R(('hue', 192, 1.0, 0.06), s=0.05)], anims={
        'idle': A('ansimuz-sideview-fantasy/enemy-ghost-particles.png', 64, 64, 6, 10)}),
    'm_eyeball': dict(float=True, left=True, col=[], anims={
        'idle': A(EB + '/eyewasp.png', 36, 36, 4, 14)}),
    'm_spider': dict(col=[], anims={
        'walk': A('gothicvania-swamp/spider-strip.png', 32, 21, 4, 12)}),
    'm_slime': dict(col=[], anims={
        'idle': A(CT + 'slime/slime.png', 32, 32, 10, 10, row=0), 'walk': A(CT + 'slime/slime.png', 32, 32, 10, 12, row=1),
        'jump': A(CT + 'slime/slime.png', 32, 32, 10, 14, row=2, loop=False), 'death': A(CT + 'slime/slime.png', 32, 32, 10, 16, row=4, loop=False)}),
    'm_imp': dict(float=True, col=[], anims={
        'idle': A('umz-red-demons/demon-2-sheet.png', 41, 30, 6, 10, step=(247 / 6, 181 / 6), frames=[(r, 1) for r in range(6)]),
        'attack': A('umz-red-demons/demon-2-sheet.png', 41, 30, 5, 12, step=(247 / 6, 181 / 6), frames=[(r, 3) for r in range(5)], loop=False, hit=2)}),
    'm_frostwolf': dict(col=[R(('ramp', ['#0e1420', '#3a4a64', '#7a90b0', '#bcd4ec', '#f4faff'], 0.7))], anims={
        'walk': A(f'{GP}/wolf/run.png', 56, 32, 4, 10)}),
    'm_merman': dict(left=True, col=[R(('hue', 184, 1.0, 0.02), h=(60, 170), s=0.08)], anims={
        'walk': A(EB + '/frogman.png', 80, 40, 6, 10, row=0), 'attack': A(EB + '/frogman.png', 80, 40, 4, 10, row=1, loop=False, hit=2)}),
}
SPRITES.update(MONSTERS)

# ---- the hand-drawn monsters (tools/draw_monsters.py): their sheets, frame sizes and animations come from there
import draw_monsters as DM
FLYERS = {'bigbat', 'book', 'medusa', 'gargoyle', 'harpy', 'owl', 'angel', 'jelly', 'wraith'}
HIT = {'knight': 2, 'axeknight': 2, 'iceknight': 2, 'gladiator': 1, 'clockman': 2, 'magmagolem': 2, 'goldgolem': 2, 'plant': 1, 'angel': 2, 'skullpile': 1, 'werewolf': 1, 'demon': 1, 'mimic': 2}
FPS = {'idle': 6, 'walk': 9, 'attack': 9, 'closed': 1, 'jump': 1}
for kind, (w, h, mats, anims, fn) in DM.SHEETS.items():
    A_ = {}
    for r, (name, n) in enumerate(anims.items()):
        fps = FPS.get(name, 8) * (2 if kind in ('bigbat', 'book', 'gargoyle', 'harpy', 'owl') and name == 'idle' else 1)
        A_[name] = A(f'handdrawn/{kind}.png', w, h, n, fps, row=r, loop=name not in ('attack', 'jump', 'closed'), hit=HIT.get(kind) if name == 'attack' else None)
    SPRITES['m_' + kind] = dict(float=kind in FLYERS, col=[], anims=A_)
FACE_LEFT = {k for k, s in SPRITES.items() if s.get('left')}

_sheets = {}
def sheet(f, key=None):
    k = (f, key)
    if k not in _sheets:
        im = Image.open(os.path.join(ART, f)).convert('RGBA')
        if key:
            px = im.load()
            for y in range(im.height):
                for x in range(im.width):
                    if px[x, y][:3] == key: px[x, y] = (0, 0, 0, 0)
        _sheets[k] = im
    return _sheets[k]

def frames_of(a, col):
    im = sheet(a['file'], a.get('key')); sx, sy = a.get('step') or (a['fw'], a['fh'])
    idx = a['frames'] or [(a['row'], k) for k in range(a['first'], a['first'] + a['n'])]
    out = []
    for it in idx:
        r, k = it if isinstance(it, tuple) else (a['row'], it)
        cx, cy = round(k * sx), round(r * sy)
        f = im.crop((cx, cy, cx + a['fw'], cy + a['fh']))
        if f.getbbox(): out.append(recolour(f.copy(), col))
    return out

def leg_center(f):
    """horizontal middle of the lowest dozen rows of opaque pixels (the feet and legs)"""
    a = f.split()[3]; bb = a.getbbox()
    if not bb: return f.width / 2
    top = max(bb[1], bb[3] - 12)
    xs = [x for y in range(top, bb[3]) for x in range(bb[0], bb[2]) if a.getpixel((x, y)) > 40]
    return (min(xs) + max(xs)) / 2 if xs else (bb[0] + bb[2]) / 2

def body_center(f):
    """horizontal middle of the opaque pixels, weighted (for flyers and wide bodies)"""
    a = f.split()[3]; bb = a.getbbox()
    if not bb: return f.width / 2
    cols = [sum(1 for y in range(bb[1], bb[3]) if a.getpixel((x, y)) > 40) for x in range(bb[0], bb[2])]
    tot = sum(cols) or 1
    return bb[0] + sum(i * c for i, c in enumerate(cols)) / tot + 0.5

def build(preview=False):
    os.makedirs(OUT, exist_ok=True)
    data, rows_all = {}, []
    for key, S in SPRITES.items():
        rows, meta = [], {}
        first_ax = None
        for name, a in S['anims'].items():
            fr = frames_of(a, S.get('col'))
            if not fr: raise SystemExit(f'{key}.{name}: no frames in {a["file"]}')
            boxes = [f.getbbox() for f in fr]
            x0, y0 = min(b[0] for b in boxes), min(b[1] for b in boxes)
            x1, y1 = max(b[2] for b in boxes), max(b[3] for b in boxes)
            cells = [f.crop((x0, y0, x1, y1)) for f in fr]
            centre = body_center if S.get('float') else leg_center
            ax = statistics.median(centre(f) for f in fr) - x0
            ay = (y1 - y0) if S.get('float') else [b[3] - y0 for b in boxes]
            rows.append((name, cells))
            meta[name] = dict(w=x1 - x0, h=y1 - y0, n=len(cells), fps=a['fps'], loop=a['loop'], ax=round(ax, 1), ay=ay)
            if a.get('hit') is not None: meta[name]['hit'] = a['hit']
        W = max(len(c) * c[0].width for _, c in rows)
        H = sum(c[0].height for _, c in rows)
        out = Image.new('RGBA', (W, H)); y = 0
        for name, cells in rows:
            for i, c in enumerate(cells): out.paste(c, (i * c.width, y))
            meta[name]['y'] = y; y += cells[0].height
        out.save(os.path.join(OUT, key + '.png'), optimize=True)
        first = meta.get('idle') or meta.get('walk') or next(iter(meta.values()))
        data[key] = dict(src=f'assets/sprites/{key}.png', float=bool(S.get('float')), left=key in FACE_LEFT, body=[first['w'], first['h']], anims=meta)
        rows_all.append((key, rows))
        print(f'{key:13s} {W}x{H}  body {first["w"]}x{first["h"]}  ' + ' '.join(f'{n}:{m["n"]}' for n, m in meta.items()))
    js = ('// Built by tools/build_sprites.py from the art packs in assets/art (see assets/art/CREDITS.md). Do not edit.\n'
          '// Per sprite: its sheet, whether it flies, whether it faces left in the sheet, its body size, and per animation the row (y), cell\n'
          '// size (w, h), frame count, speed, whether it loops, the anchor between the feet (ax; ay: one number, or one per frame) and the\n'
          '// frame where an attack lands (hit).\n'
          'export const SPRITES = ' + json.dumps(data, separators=(',', ':')) + ';\n')
    open(os.path.join(ROOT, 'js', 'spritedata.js'), 'w', encoding='utf-8').write(js)
    print('sprites:', len(data), ' total bytes:', sum(os.path.getsize(os.path.join(OUT, k + '.png')) for k in data))
    if preview:
        sc, pad, lines = 2, 6, []
        for key, rows in rows_all:
            for name, cells in rows: lines.append((f'{key}.{name}', cells))
        Wp = 2400; x = 0; y = 0; rh = 0; pos = []
        for lab, cells in lines:
            w = sum(c.width for c in cells) * sc + pad * len(cells); h = cells[0].height * sc + 14
            if x + w > Wp and x: x = 0; y += rh + pad; rh = 0
            pos.append((x, y)); x += w + 16; rh = max(rh, h)
        img = Image.new('RGBA', (Wp, y + rh + pad), (52, 50, 64, 255)); d = ImageDraw.Draw(img)
        for (lab, cells), (px, py) in zip(lines, pos):
            d.text((px, py), lab, fill=(255, 220, 120, 255)); cx = px
            for c in cells:
                img.alpha_composite(c.resize((c.width * sc, c.height * sc), Image.NEAREST), (cx, py + 12)); cx += c.width * sc + pad
        os.makedirs(os.path.join(ROOT, 'shots'), exist_ok=True)
        img.save(os.path.join(ROOT, 'shots', 'sprites_preview.png'))

if __name__ == '__main__':
    build('preview' in sys.argv)
