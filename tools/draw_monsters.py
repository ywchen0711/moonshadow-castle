"""Hand-made pixel art for the monsters that no open sprite fits (and for the magma and gold golems and the vampire bat).

Each monster is drawn at one game pixel per pixel from simple shapes (polygons, ellipses, thick lines) in flat
"materials", then shaded: a dark outline around the silhouette, a lit edge where a material faces up-left, a shadow and
a deeper shadow where it faces down-right, and dark seams between materials, so every material gets 4 tones, the detail
level of the open-licence sprites the game uses (Calciumtrice, Gothicvania, LuizMelo). Limbs, wings and weapons are
posed per frame, so each monster has a multi-frame idle or walk and an attack.

The sheets go to assets/art/handdrawn/<kind>.png (rows: the animations listed in SHEETS), and tools/build_sprites.py
turns them into game sprites like any pack. This art is made for the game and is CC0.

    python tools/draw_monsters.py [preview]
"""
import math, os, sys
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'art', 'handdrawn')

def hx(c):
    c = c.lstrip('#'); return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))
def mix(a, b, k): return tuple(int(round(a[i] + (b[i] - a[i]) * k)) for i in range(3))
def lighter(c, k): return mix(c, (255, 250, 236), k)
def darker(c, k): return mix(c, (8, 4, 18), k)

class Pix:
    """a small canvas of material ids; materials are colours, plus flags: glow (not shaded), flat (no bevel)"""
    def __init__(self, w, h, mats):
        self.w, self.h = w, h
        self.m = [[None] * w for _ in range(h)]
        self.mats = {k: (hx(v[0]) if isinstance(v, tuple) else hx(v), (v[1] if isinstance(v, tuple) else '')) for k, v in mats.items()}
    def put(self, x, y, mat):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < self.w and 0 <= y < self.h: self.m[y][x] = mat
    def poly(self, pts, mat):
        im = Image.new('L', (self.w, self.h), 0); ImageDraw.Draw(im).polygon([(round(x), round(y)) for x, y in pts], fill=1)
        px = im.load()
        for y in range(self.h):
            for x in range(self.w):
                if px[x, y]: self.m[y][x] = mat
    def ell(self, cx, cy, rx, ry, mat):
        for y in range(int(cy - ry - 1), int(cy + ry + 2)):
            for x in range(int(cx - rx - 1), int(cx + rx + 2)):
                if rx > 0 and ry > 0 and ((x + 0.5 - cx - 0.5) / rx) ** 2 + ((y + 0.5 - cy - 0.5) / ry) ** 2 <= 1.0: self.put(x, y, mat)
    def rect(self, x, y, w, h, mat):
        for yy in range(int(round(y)), int(round(y + h))):
            for xx in range(int(round(x)), int(round(x + w))): self.put(xx, yy, mat)
    def line(self, x0, y0, x1, y1, w, mat):
        n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
        for i in range(n + 1):
            t = i / n; x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            if w <= 1: self.put(x, y, mat)
            else: self.ell(x - 0.5, y - 0.5, w / 2, w / 2, mat)
    def limb(self, x0, y0, ang, length, w, mat, end=None, endw=None):
        """a limb from (x0, y0) at angle ang (degrees, 0 = straight down, positive = forward/right): returns its end"""
        a = math.radians(ang); x1, y1 = x0 + math.sin(a) * length, y0 + math.cos(a) * length
        self.line(x0, y0, x1, y1, w, mat)
        if end: self.ell(x1 - 0.5, y1 - 0.5, (endw or w) / 2 + 0.3, (endw or w) / 2 + 0.3, end)
        return x1, y1
    def render(self, outline=(10, 6, 18)):
        im = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0)); px = im.load(); m = self.m
        get = lambda x, y: m[y][x] if 0 <= x < self.w and 0 <= y < self.h else None
        # volume: in each column, the lower part of a run of one material is in shade, its top catches the light
        vol = [[0.0] * self.w for _ in range(self.h)]
        for x in range(self.w):
            y = 0
            while y < self.h:
                k = m[y][x]
                if k is None: y += 1; continue
                y1 = y
                while y1 < self.h and m[y1][x] == k: y1 += 1
                L = y1 - y
                if L >= 5:
                    for yy in range(y, y1):
                        t = (yy - y) / (L - 1)
                        vol[yy][x] = 0.1 if t < 0.22 else (-0.13 if t > 0.6 else 0.0)
                y = y1
        for y in range(self.h):
            for x in range(self.w):
                k = m[y][x]
                if k is None: continue
                base, flags = self.mats[k]
                if 'glow' in flags.split(): px[x, y] = base + (255,); continue
                up, lf, dn, rt = get(x, y - 1), get(x - 1, y), get(x, y + 1), get(x + 1, y)
                dn2, rt2 = get(x, y + 2), get(x + 2, y)
                c = lighter(base, vol[y][x]) if vol[y][x] > 0 else darker(base, -vol[y][x])
                if 'flat' not in flags:
                    if up != k or lf != k: c = lighter(base, 0.34)
                    elif dn != k or rt != k: c = darker(base, 0.36)
                    elif dn2 != k or rt2 != k: c = darker(c, 0.14)
                # seams: a darker line where this material meets another below/right of it
                if (dn is not None and dn != k and self.mats[dn][0] != base) or (rt is not None and rt != k and self.mats[rt][0] != base):
                    c = darker(c, 0.25)
                al = 255
                for fl in flags.split():
                    if fl.startswith('a') and fl[1:].isdigit(): al = int(int(fl[1:]) * 2.55)
                px[x, y] = c + (al,)
        # the outline: empty pixels touching the silhouette
        out = im.copy(); po = out.load()
        for y in range(self.h):
            for x in range(self.w):
                if px[x, y][3]: continue
                if any(0 <= x + dx < self.w and 0 <= y + dy < self.h and px[x + dx, y + dy][3] > 160 and 'glow' not in self.mats[m[y + dy][x + dx]][1].split() and 'nool' not in self.mats[m[y + dy][x + dx]][1].split() for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    po[x, y] = outline + (255,)
        return out

# ------------------------------------------------------------------ the monsters
# each: (frame w, h, materials, {anim: (frames, draw function(P, frame index, frame count))})
S = math.sin
def bob(i, n, a=1): return round(S(i / n * 2 * math.pi) * a)

ARMOR = lambda metal, dark, trim, plume: {'m': metal, 'd': dark, 't': trim, 'p': plume, 'v': '#0c0a14', 'w': '#d8dce8', 'h': '#7a5030', 's': '#5a4030'}

def knight_body(P, x, y, step, lean=0, helm='plume', far_arm=True):
    """an armoured knight standing on (x, y) (the point between the feet), facing right; step: -1..1 leg swing"""
    # the far leg (behind) and the near leg: thigh, greave, sabaton
    for d, mat, sg in ((-1, 'd', 1), (1, 'm', -1)):
        hx0, hy0 = x + d * 2, y - 13
        kx, ky = P.limb(hx0, hy0, sg * step * 24, 6, 3, mat)
        fx, fy = P.limb(kx, ky, sg * step * 8, 6, 3, mat)
        P.ell(kx - 0.5, ky - 0.5, 1.6, 1.4, 't' if mat == 'm' else 'd')
        P.rect(fx - 1, y - 2, 4, 2, 'd')
    # the far arm, behind the body
    if far_arm: P.limb(x - 4 + lean, y - 23, -15, 8, 3, 'd', 'd', 3)
    # hips, belt, breastplate (wide chest, narrow waist)
    P.poly([(x - 4, y - 16), (x + 4, y - 16), (x + 5, y - 12), (x - 5, y - 12)], 'd')
    P.rect(x - 4, y - 17, 9, 1, 't')
    P.poly([(x - 5 + lean, y - 26), (x + 5 + lean, y - 26), (x + 6 + lean, y - 22), (x + 4, y - 17), (x - 4, y - 17), (x - 5 + lean, y - 22)], 'm')
    P.line(x + 1 + lean, y - 25, x + 1, y - 18, 1, 't')
    # gorget and helmet with a visor slit
    hx0, hy0 = x + lean + 1, y - 27
    P.rect(hx0 - 3, hy0, 6, 2, 'd')
    P.poly([(hx0 - 3, hy0), (hx0 - 4, hy0 - 4), (hx0 - 2, hy0 - 7), (hx0 + 2, hy0 - 7), (hx0 + 4, hy0 - 5), (hx0 + 4, hy0)], 'm')
    P.rect(hx0, hy0 - 4, 4, 1, 'v'); P.put(hx0 + 3, hy0 - 2, 'v')
    if helm == 'plume': P.poly([(hx0 - 1, hy0 - 7), (hx0 - 6, hy0 - 10), (hx0 - 7, hy0 - 7), (hx0 - 3, hy0 - 6)], 'p')
    elif helm == 'horns': P.line(hx0 - 3, hy0 - 6, hx0 - 5, hy0 - 10, 1, 't'); P.line(hx0 + 2, hy0 - 7, hx0 + 4, hy0 - 11, 1, 't')
    elif helm == 'crest': P.poly([(hx0 - 4, hy0 - 6), (hx0 + 2, hy0 - 7), (hx0 + 1, hy0 - 11), (hx0 - 5, hy0 - 10)], 'p')
    elif helm == 'spike': P.poly([(hx0 - 1, hy0 - 7), (hx0 + 1, hy0 - 7), (hx0, hy0 - 11)], 't')
    # pauldron on the near shoulder
    P.ell(x + 4 + lean, y - 25, 2.6, 2.2, 'm')
    return hx0

def draw_knight(kind):
    def f(P, anim, i, n):
        x, y = 13, P.h - 1
        if kind == 'clockman':   # a brass automaton: a wind-up key and a gear on its chest
            step = S(i / n * 2 * math.pi) if anim == 'walk' else 0
            knight_body(P, x, y, step, helm='spike')
            P.rect(x - 9, y - 23, 3, 2, 't'); P.rect(x - 10, y - 25, 1, 6, 't')
            gear(P, x + 1, y - 20, 3, 'g')
            up = anim == 'attack' and i < 2
            P.limb(x + 5, y - 24, 150 if up else 40, 6, 3, 'm', 'd', 3)
            if anim == 'attack': gear(P, x + 9, y - 30 if up else y - 18, 3, 'g')
            return
        if anim == 'walk': step = S(i / n * 2 * math.pi)
        else: step = 0
        lean = 1 if anim == 'attack' and i >= 1 else 0
        helm = {'knight': 'plume', 'axeknight': 'horns', 'iceknight': 'spike', 'gladiator': 'crest'}[kind]
        knight_body(P, x, y + (bob(i, n) if anim == 'idle' else 0), step, lean, helm)
        sy = y - 24 + (bob(i, n) if anim == 'idle' else 0)
        # the far arm: a shield (knight, gladiator) or a fist
        if kind in ('knight', 'gladiator', 'iceknight'):
            P.poly([(x - 9, sy), (x - 4, sy), (x - 4, sy + 9), (x - 6.5, sy + 12), (x - 9, sy + 9)], 'h' if kind != 'iceknight' else 'd')
            P.rect(x - 7, sy + 2, 1, 7, 't')
        # the weapon arm
        if kind == 'axeknight':
            ang = [160, 100, 30][min(i, 2)] if anim == 'attack' else 140
            hx1, hy1 = P.limb(x + 5, sy, 50 if anim != 'attack' else ang - 100, 5, 3, 'm', 'd', 3)
            a = math.radians(ang); ex, ey = hx1 + S(a) * 11, hy1 + math.cos(a) * 11
            P.line(hx1, hy1, ex, ey, 2, 'h')
            P.poly([(ex, ey), (ex + math.cos(a) * 5 - S(a) * 2, ey - S(a) * 5 - math.cos(a) * 2), (ex + math.cos(a) * 5 + S(a) * 3, ey - S(a) * 5 + math.cos(a) * 3), (ex - S(a) * 2, ey - math.cos(a) * 2)], 'w')
        else:
            if anim == 'attack': ang = [200, 150, 60, 40][min(i, 3)]
            else: ang = 175
            hx1, hy1 = P.limb(x + 5, sy, 30 if ang > 150 else 70, 5, 3, 'm', 'd', 3)
            a = math.radians(ang); L = 13 if kind != 'gladiator' else 11
            P.line(hx1, hy1, hx1 + S(a) * L, hy1 + math.cos(a) * L, 2 if kind == 'iceknight' else 1, 'w')
            P.line(hx1 - math.cos(a) * 2, hy1 + S(a) * 2, hx1 + math.cos(a) * 2, hy1 - S(a) * 2, 1, 't')
    return f

def gear(P, cx, cy, r, mat):
    for k in range(8):
        a = k / 8 * 2 * math.pi; P.put(cx + math.cos(a) * (r + 1), cy + math.sin(a) * (r + 1), mat)
    P.ell(cx - 0.5, cy - 0.5, r, r, mat); P.put(cx, cy, 'v')

def draw_golem(P, anim, i, n):
    """a hulking humanoid of rock (or gold): small head with glowing eyes, broad shoulders, long arms, glowing cracks"""
    x, y = 16, P.h - 1
    step = S(i / n * 2 * math.pi) if anim == 'walk' else 0
    by = round(abs(step))
    up = anim == 'attack'
    # the far arm (behind)
    P.limb(x - 8, y - 27 + by, 8 - step * 12, 9, 4, 'd', 'd', 6)
    # legs
    for d, mat, sg in ((-1, 'd', 1), (1, 'r', -1)):
        kx, ky = P.limb(x + d * 4, y - 13, sg * step * 20, 6, 6, mat)
        fx, fy = P.limb(kx, ky, sg * step * 6, 6, 5, mat)
        P.rect(fx - 3, y - 2, 7, 2, mat)
    # hips and torso: broad shoulders, narrower waist, a slight hunch forward
    P.poly([(x - 6, y - 16), (x + 6, y - 16), (x + 6, y - 12), (x - 6, y - 12)], 'd')
    P.poly([(x - 10, y - 29 + by), (x + 9, y - 31 + by), (x + 11, y - 25 + by), (x + 7, y - 16), (x - 7, y - 16), (x - 10, y - 23 + by)], 'r')
    P.ell(x - 9, y - 28 + by, 3.5, 3, 'r'); P.ell(x + 8, y - 30 + by, 4, 3, 'r')
    # the head, low and forward, with glowing eyes
    hx0, hy0 = x + 3, y - 32 + by
    P.poly([(hx0 - 4, hy0 + 2), (hx0 - 4, hy0 - 3), (hx0 - 2, hy0 - 5), (hx0 + 3, hy0 - 5), (hx0 + 5, hy0 - 2), (hx0 + 5, hy0 + 2)], 'r')
    P.put(hx0 + 1, hy0 - 2, 'e'); P.put(hx0 + 3, hy0 - 2, 'e')
    # glowing cracks across the chest
    for (a0, b0, a1, b1) in ((-6, -26, -3, -22), (-3, -22, -4, -18), (2, -28, 4, -24), (4, -24, 2, -20), (-1, -24, 1, -23)):
        P.line(x + a0, y + b0 + by, x + a1, y + b1 + by, 1, 'c')
    # the near arm: hanging to the knee, or raised for a slam
    if up: ang = [165, 185, 60, 30][min(i, 3)]
    else: ang = 12 + step * 14
    ex, ey = P.limb(x + 8, y - 28 + by, ang, 7, 5, 'a')
    a2 = ang - (20 if up and i < 2 else -10)
    fx, fy = P.limb(ex, ey, a2, 5, 5, 'a')
    P.ell(fx - 0.5, fy - 0.5, 3.6, 3.2, 'a')
    P.line(ex - 1, ey, ex + 1, ey + 2, 1, 'c')

def draw_bat(P, anim, i, n):
    cx, cy = P.w // 2, P.h // 2 + 1
    ph = i / n * 2 * math.pi
    f = S(ph)   # wing beat: 1 up, -1 down
    for d in (-1, 1):
        tip = (cx + d * 15, cy - 2 - f * 7)
        elbow = (cx + d * 8, cy - 4 - f * 5)
        P.poly([(cx + d * 2, cy - 2), elbow, tip, (cx + d * 12, cy + 2 - f * 3), (cx + d * 9, cy + 1 - f * 2), (cx + d * 6, cy + 3 - f * 1), (cx + d * 3, cy + 2)], 'w')
        P.line(cx + d * 2, cy - 2, elbow[0], elbow[1], 1, 'b'); P.line(elbow[0], elbow[1], tip[0], tip[1], 1, 'b')
    P.ell(cx - 3, cy - 3, 3, 4, 'f')
    P.ell(cx - 2.5, cy - 7, 2.5, 2.5, 'f')
    P.put(cx - 4, cy - 10, 'f'); P.put(cx - 1, cy - 10, 'f'); P.put(cx - 4, cy - 9, 'f'); P.put(cx - 1, cy - 9, 'f')
    P.put(cx - 3, cy - 7, 'e'); P.put(cx - 1, cy - 7, 'e')
    P.put(cx - 2, cy - 5, 't')


def wing(P, x, y, d, f, span, mat, bone, feather=False):
    """a wing from the shoulder (x, y), d = -1 back / 1 front, f = beat (-1 down .. 1 up)"""
    tip = (x + d * span, y - 2 - f * span * 0.5); elbow = (x + d * span * 0.5, y - 3 - f * span * 0.35)
    if feather:
        P.poly([(x, y - 1), elbow, tip, (x + d * span * 0.8, y + 2 - f * 2), (x + d * span * 0.45, y + 4 - f), (x, y + 3)], mat)
        for k in range(3): P.line(x + d * span * (0.35 + k * 0.2), y + 1 - f * (1 + k), x + d * span * (0.45 + k * 0.2), y + 4 - f * (1 + k * 0.5), 1, bone)
    else:
        P.poly([(x, y - 1), elbow, tip, (x + d * span * 0.75, y + 2 - f * 2), (x + d * span * 0.55, y + 0.5 - f), (x + d * span * 0.35, y + 3 - f), (x, y + 2)], mat)
        P.line(x, y - 1, elbow[0], elbow[1], 1, bone); P.line(elbow[0], elbow[1], tip[0], tip[1], 1, bone)

def draw_book(P, anim, i, n):
    cx, cy = P.w // 2, P.h // 2 + 2; f = S(i / n * 2 * math.pi)
    for d in (-1, 1):   # covers and pages flap like wings
        P.poly([(cx, cy), (cx + d * 8, cy - 3 - f * 4), (cx + d * 8, cy + 3 - f * 2), (cx, cy + 4)], 'c')
        P.poly([(cx, cy), (cx + d * 7, cy - 2 - f * 4), (cx + d * 7, cy + 2 - f * 2), (cx, cy + 3)], 'p')
        for k in range(2): P.line(cx + d * 2, cy + k * 1.5 - 0.5, cx + d * 6, cy - 1.5 - f * 3.4 + k * 1.5, 1, 'l')
    P.rect(cx - 1, cy - 1, 2, 6, 'c'); P.put(cx, cy - 2, 'g'); P.put(cx - 1, cy + 1, 'e'); P.put(cx, cy + 1, 'e')

def draw_medusa(P, anim, i, n):
    cx, cy = P.w // 2, P.h - 3
    for k in range(-2, 3):   # snakes
        ph = i / n * 2 * math.pi + k
        pts = [(cx + k * 2, cy - 9)]
        for j in range(1, 5): pts.append((cx + k * 2.6 + S(ph + j) * 1.5, cy - 9 - j * 1.6 - abs(k) * 0.3))
        for a_, b_ in zip(pts, pts[1:]): P.line(a_[0], a_[1], b_[0], b_[1], 2, 's')
        P.put(pts[-1][0] + 1, pts[-1][1], 'e')
    P.ell(cx, cy - 5, 5, 5, 'f')   # face
    P.rect(cx - 3, cy - 6, 2, 1, 'r'); P.rect(cx + 1, cy - 6, 2, 1, 'r')
    P.rect(cx - 2, cy - 3, 4, 1, 'm'); P.put(cx - 2, cy - 2, 'w'); P.put(cx + 1, cy - 2, 'w')

def draw_gargoyle(P, anim, i, n):
    cx, cy = P.w // 2, P.h // 2 + 3; dive = anim == 'attack'
    f = -0.6 if dive else S(i / n * 2 * math.pi)
    wing(P, cx - 2, cy - 5, -1, f, 10, 'w', 'b'); 
    P.ell(cx - 4, cy - 5, 4, 4, 's')                     # body crouched
    P.limb(cx - 4, cy - 2, 30, 4, 2, 'd', 'k', 2); P.limb(cx, cy - 2, -20 if not dive else 40, 4, 2, 's', 'k', 2)
    P.poly([(cx - 9, cy - 3), (cx - 13, cy + 1), (cx - 12, cy + 2), (cx - 7, cy - 1)], 'd')   # tail
    P.ell(cx + 1, cy - 9, 3, 3, 's'); P.poly([(cx + 3, cy - 10), (cx + 7, cy - 8), (cx + 3, cy - 6)], 's')   # head, snout
    P.line(cx - 1, cy - 11, cx - 3, cy - 14, 1, 'h'); P.line(cx + 2, cy - 12, cx + 2, cy - 15, 1, 'h')
    P.put(cx + 3, cy - 9, 'e'); P.put(cx + 6, cy - 7, 't')
    wing(P, cx, cy - 6, 1, f, 9, 'w', 'b')

def draw_homunculus(P, anim, i, n):
    x, y = P.w // 2, P.h - 1; st = S(i / n * 2 * math.pi)
    P.limb(x - 1, y - 7, st * 20, 6, 2, 'd', 'd', 2); P.limb(x + 1, y - 7, -st * 20, 6, 2, 's', 's', 2)
    P.poly([(x - 3, y - 14), (x + 3, y - 14), (x + 2, y - 6), (x - 2, y - 6)], 's')     # thin body
    P.limb(x + 2, y - 13, 30 - st * 15, 5, 1, 's', 's', 2)
    P.ell(x, y - 18, 4, 4, 's')                                                       # big head
    P.poly([(x - 2, y - 21), (x - 4, y - 25), (x, y - 22)], 'd')                        # ear
    P.put(x + 1, y - 19, 'e'); P.put(x + 3, y - 19, 'e'); P.rect(x + 1, y - 16, 3, 1, 'm')
    P.line(x - 3, y - 8, x - 6, y - 5, 1, 'd')                                          # tail

def draw_harpy(P, anim, i, n):
    cx, cy = P.w // 2, P.h // 2 + 2; dive = anim == 'attack'
    f = -0.5 if dive else S(i / n * 2 * math.pi)
    wing(P, cx - 1, cy - 5, -1, f, 11, 'w', 'b', True)
    P.poly([(cx - 3, cy - 6), (cx + 2, cy - 6), (cx + 2, cy + 1), (cx - 2, cy + 2)], 'k')   # torso
    P.poly([(cx - 3, cy), (cx + 3, cy), (cx + 2, cy + 3), (cx - 2, cy + 3)], 'w')          # feathered hips
    P.limb(cx - 1, cy + 3, 15 if not dive else 50, 3, 1, 'y', 'y', 2); P.limb(cx + 1, cy + 3, -5 if not dive else 60, 3, 1, 'y', 'y', 2)
    P.ell(cx - 2, cy - 9, 2.5, 2.5, 'k'); P.poly([(cx - 4, cy - 12), (cx + 1, cy - 12), (cx - 5, cy - 4)], 'r')   # head, hair
    P.put(cx + 1, cy - 9, 'e')
    wing(P, cx + 1, cy - 6, 1, f, 10, 'w', 'b', True)

def draw_plant(P, anim, i, n):
    x, y = P.w // 2, P.h - 1; open_ = anim == 'attack' and i > 0
    sw = S(i / n * 2 * math.pi) * (1 if anim == 'idle' else 0.3)
    P.ell(x - 7, y - 3, 5, 2, 'l'); P.ell(x + 2, y - 4, 5, 2, 'l')                  # leaves
    P.line(x, y - 2, x + sw, y - 12, 2, 'g'); P.line(x + sw, y - 12, x + 2 + sw, y - 16, 2, 'g')
    hx0, hy0 = x + 3 + sw, y - 20
    for k in range(6): a_ = k / 6 * 2 * math.pi + 0.3; P.ell(hx0 - 1 + math.cos(a_) * 5, hy0 + S(a_) * 5, 2.4, 2.4, 'q')
    P.ell(hx0 - 1, hy0, 5, 5, 'p')                                                     # the bloom
    if open_:
        P.poly([(hx0 + 1, hy0 - 3), (hx0 + 7, hy0 - 5), (hx0 + 7, hy0 + 4), (hx0 + 1, hy0 + 2)], 'm')
        for k in range(3): P.put(hx0 + 2 + k * 2, hy0 - 3 + k * 0, 't'); P.put(hx0 + 2 + k * 2, hy0 + 2, 't')
    else: P.line(hx0, hy0, hx0 + 5, hy0, 1, 'm')
    P.put(hx0 - 2, hy0 - 2, 'e'); P.put(hx0 - 3, hy0 - 2, 'e')

def draw_werewolf(P, anim, i, n):
    x, y = P.w // 2 - 1, P.h - 1; wind = anim == 'attack'
    st = S(i / n * 2 * math.pi) if anim == 'walk' else 0; lean = 3 if wind else 1
    for d, mat, sg in ((-1, 'd', 1), (1, 'f', -1)):    # digitigrade legs
        kx, ky = P.limb(x + d * 2, y - 12, sg * st * 25 + 15, 5, 3, mat)
        ax, ay = P.limb(kx, ky, sg * st * 10 - 30, 4, 2, mat)
        P.rect(ax - 1, y - 1, 4, 1, 'c')
    P.limb(x - 3 + lean, y - 21, -20 + st * 15, 8, 2, 'd', 'c', 2)                   # far arm
    P.poly([(x - 5 + lean, y - 23), (x + 4 + lean, y - 24), (x + 4, y - 12), (x - 4, y - 12)], 'f')   # hairy torso
    P.poly([(x - 1 + lean, y - 21), (x + 3 + lean, y - 21), (x + 2, y - 14), (x - 1, y - 15)], 'b')  # chest fur
    hx0, hy0 = x + 3 + lean, y - 25
    P.ell(hx0 - 1, hy0 - 2, 3.5, 3.5, 'f'); P.poly([(hx0 + 1, hy0 - 3), (hx0 + 6, hy0 - 1), (hx0 + 5, hy0 + 1), (hx0, hy0 + 1)], 'f')   # head, muzzle
    P.poly([(hx0 - 3, hy0 - 5), (hx0 - 2, hy0 - 9), (hx0, hy0 - 5)], 'd'); P.put(hx0 + 1, hy0 - 3, 'e'); P.put(hx0 + 4, hy0 + 1, 't')
    P.poly([(x - 4, y - 14), (x - 9, y - 18 + st), (x - 8, y - 15), (x - 4, y - 12)], 'd')   # tail
    ang = 80 if wind else 20 - st * 15
    ex, ey = P.limb(x + 3 + lean, y - 21, ang, 5, 2, 'f'); P.limb(ex, ey, ang + 30, 4, 2, 'f', 'c', 2)

def draw_owl(P, anim, i, n):
    cx, cy = P.w // 2, P.h // 2 + 2; dive = anim == 'attack'
    f = -0.6 if dive else S(i / n * 2 * math.pi)
    wing(P, cx - 1, cy - 3, -1, f, 9, 'w', 'b', True)
    P.ell(cx, cy - 2, 4, 5, 'w'); P.ell(cx + 1, cy - 1, 2.5, 3, 'c')                   # body, pale breast
    P.ell(cx, cy - 8, 3.5, 3, 'w'); P.put(cx - 3, cy - 11, 'b'); P.put(cx + 3, cy - 11, 'b')
    P.ell(cx - 1.5, cy - 8.5, 1.2, 1.2, 'e'); P.ell(cx + 1.5, cy - 8.5, 1.2, 1.2, 'e'); P.put(cx, cy - 7, 'k')
    P.line(cx - 2, cy + 2, cx - 3, cy + 4 + (2 if dive else 0), 1, 'k'); P.line(cx, cy + 2, cx + 1, cy + 4 + (2 if dive else 0), 1, 'k')
    wing(P, cx + 1, cy - 4, 1, f, 8, 'w', 'b', True)

def draw_angel(P, anim, i, n):
    cx, y = P.w // 2, P.h - 2; f = S(i / n * 2 * math.pi) * (0.5 if anim == 'idle' else 0.2); cast = anim == 'attack'
    wing(P, cx - 1, y - 18, -1, f, 11, 'w', 'b', True)
    P.poly([(cx - 3, y - 18), (cx + 3, y - 18), (cx + 6, y), (cx - 6, y)], 'r')            # robe
    P.line(cx, y - 17, cx, y - 2, 1, 'g')
    P.ell(cx, y - 22, 2.5, 3, 'k'); P.poly([(cx - 2, y - 25), (cx + 2, y - 25), (cx - 3, y - 18)], 'h')   # head, hair
    P.put(cx + 1, y - 22, 'e')
    for k in range(-3, 4): P.put(cx + k, y - 27 + (0 if abs(k) < 3 else 1), 'g')             # halo
    ang = [60, 100, 120][min(i, 2)] if cast else 30
    ex, ey = P.limb(cx + 2, y - 17, ang, 6, 1, 'k', 'k', 2)
    if cast and i >= 1: P.ell(ex - 1, ey - 1, 2, 2, 'o')
    wing(P, cx + 1, y - 19, 1, f, 10, 'w', 'b', True)

def draw_lizardman(P, anim, i, n):
    x, y = P.w // 2 - 1, P.h - 1; st = S(i / n * 2 * math.pi) if anim == 'walk' else 0
    P.poly([(x - 3, y - 12), (x - 9, y - 4 + st), (x - 11, y - 3 + st), (x - 4, y - 9)], 's')   # tail
    for d, mat, sg in ((-1, 'd', 1), (1, 's', -1)):
        kx, ky = P.limb(x + d * 2, y - 12, sg * st * 25 + 10, 5, 3, mat); ax, ay = P.limb(kx, ky, sg * st * 10 - 20, 5, 2, mat); P.rect(ax - 1, y - 1, 4, 1, 'c')
    P.limb(x - 2, y - 21, -10, 7, 2, 'd', 'd', 2)
    P.poly([(x - 4, y - 23), (x + 4, y - 23), (x + 4, y - 12), (x - 3, y - 12)], 's'); P.poly([(x, y - 22), (x + 4, y - 22), (x + 3, y - 13), (x, y - 13)], 'b')   # belly
    hx0, hy0 = x + 2, y - 25
    P.ell(hx0 - 1, hy0 - 1, 3, 2.5, 's'); P.poly([(hx0 + 1, hy0 - 2), (hx0 + 7, hy0 - 1), (hx0 + 7, hy0 + 1), (hx0 + 1, hy0 + 1)], 's')
    P.put(hx0 + 1, hy0 - 2, 'e'); P.line(hx0 - 3, hy0 - 4, hx0 - 1, hy0 - 6, 1, 'r')
    ex, ey = P.limb(x + 4, y - 21, 40 - st * 10, 6, 2, 's', 's', 2)
    P.line(ex, ey - 9, ex, ey + 4, 1, 'w'); P.rect(ex - 2, ey + 1, 4, 1, 'h')                 # scimitar held up

def draw_jelly(P, anim, i, n):
    cx, cy = P.w // 2, 7; pulse = S(i / n * 2 * math.pi)
    for k in range(-2, 3):
        pts = [(cx + k * 2.4, cy + 3)]
        for j in range(1, 4): pts.append((cx + k * 2.6 + S(i / n * 6.28 + j + k) * 1.2, cy + 4 + j * 2.2 + pulse))
        for a_, b_ in zip(pts, pts[1:]): P.line(a_[0], a_[1], b_[0], b_[1], 1, 't')
    P.ell(cx - 0.5, cy + 0.5, 6 + pulse * 0.5, 5 - pulse * 0.3, 'b')
    P.ell(cx - 2, cy - 1, 2.5, 2, 'c'); P.rect(cx - 6, cy + 4, 12, 1, 'r')

def draw_mimic(P, anim, i, n):
    x, y = P.w // 2, P.h - 1
    P.rect(x - 8, y - 8, 16, 8, 'w'); P.rect(x - 8, y - 8, 16, 1, 'g'); P.rect(x - 8, y - 1, 16, 1, 'g')
    P.rect(x - 6, y - 8, 1, 8, 'g'); P.rect(x + 5, y - 8, 1, 8, 'g')
    if anim == 'closed':
        lift = 1 if i == 2 else 0
        P.poly([(x - 8, y - 9 - lift), (x + 8, y - 9 - lift), (x + 8, y - 13 - lift), (x + 6, y - 15 - lift), (x - 6, y - 15 - lift), (x - 8, y - 13 - lift)], 'w')   # domed lid
        P.rect(x - 8, y - 10 - lift, 16, 1, 'g'); P.rect(x - 6, y - 15 - lift, 1, 6, 'g'); P.rect(x + 5, y - 15 - lift, 1, 6, 'g')
        P.line(x - 7, y - 12 - lift, x + 7, y - 12 - lift, 1, 'k')
        for k in range(3): P.line(x - 7, y - 6 + k * 2, x + 7, y - 6 + k * 2, 1, 'k')                       # planks
        P.rect(x - 2, y - 10 - lift, 4, 4, 'g'); P.put(x, y - 8 - lift, 'k')                                # lock
        if i == 2: P.rect(x - 6, y - 9, 12, 1, 'm'); P.put(x - 3, y - 9, 't'); P.put(x + 2, y - 9, 't')        # a crack of a maw, teeth
        if i == 3: P.put(x, y - 8, 'e')                                                                        # an eye in the keyhole
        return
    lid = [5, 8, 11, 7][i % 4] if anim == 'attack' else [4, 6][i % 2]
    P.poly([(x - 8, y - 9), (x + 8, y - 9 - lid), (x + 8, y - 14 - lid), (x - 8, y - 14)], 'w')   # lid, hinged at the back
    P.line(x - 8, y - 14, x + 8, y - 14 - lid, 1, 'g')
    P.poly([(x - 7, y - 9), (x + 7, y - 9 - lid + 1), (x + 7, y - 8), (x - 7, y - 8)], 'm')         # the maw
    for k in range(4): P.put(x - 5 + k * 3, y - 9, 't'); P.put(x - 4 + k * 3, y - 10 - lid * (k + 1) / 5, 't')
    P.line(x + 2, y - 8, x + 8 + (3 if anim == 'attack' else 0), y - 6, 2, 'q')                       # tongue
    P.put(x - 3, y - 11, 'e'); P.put(x + 1, y - 12, 'e')

def draw_frogman(P, anim, i, n):
    x, y = P.w // 2, P.h - 1; air = anim == 'jump'; squat = 0 if air else (i % 2)
    P.limb(x - 5, y - 5, 60 if not air else 20, 4, 2, 'd', 'd', 3); P.limb(x + 3, y - 5, -60 if not air else -20, 4, 2, 's', 's', 3)
    P.ell(x, y - 6 + squat, 7, 5, 's'); P.ell(x + 1, y - 4 + squat, 5, 2.5, 'b')
    P.ell(x - 2, y - 11 + squat, 2.2, 2.2, 's'); P.ell(x + 3, y - 11 + squat, 2.2, 2.2, 's')
    P.put(x - 2, y - 12 + squat, 'e'); P.put(x + 3, y - 12 + squat, 'e'); P.rect(x - 1, y - 7 + squat, 7, 1, 'm')
    P.limb(x + 4, y - 8 + squat, 40, 4, 2, 's', 's', 2)

def draw_skullpile(P, anim, i, n):
    x, y = P.w // 2, P.h - 1; fire = anim == 'attack' and i == 1
    for k in range(4):
        sx, sy = x + (1 if k % 2 else -1), y - 4 - k * 7
        P.ell(sx, sy - 3, 5, 4, 'b'); P.rect(sx - 3, sy, 6, 2, 'b')
        P.ell(sx - 2, sy - 3, 1.3, 1.3, 'k'); P.ell(sx + 2, sy - 3, 1.3, 1.3, 'k')
        P.put(sx - 2, sy - 3, 'e' if k == 3 else 'k'); P.put(sx + 2, sy - 3, 'e' if k == 3 else 'k')
        for t in range(3): P.put(sx - 2 + t * 2, sy + 1, 'k')
    if fire: P.ell(x + 3, y - 29, 2.5, 2, 'o')
    P.rect(x - 7, y - 1, 14, 1, 'd')

def draw_wraith(P, anim, i, n):
    cx, y = P.w // 2, P.h - 2; wv = S(i / n * 2 * math.pi)
    P.poly([(cx - 4, y - 20), (cx + 3, y - 21), (cx + 6, y - 12), (cx + 5 + wv, y), (cx + 2, y - 3), (cx - 1 - wv, y + 1), (cx - 4, y - 3), (cx - 7 + wv, y), (cx - 6, y - 12)], 'c')
    P.poly([(cx - 4, y - 20), (cx + 4, y - 21), (cx + 5, y - 15), (cx - 3, y - 14)], 'h')         # hood
    P.ell(cx - 2, y - 19, 3, 3, 'k'); P.put(cx - 1, y - 18, 'e'); P.put(cx + 2, y - 18, 'e')
    P.limb(cx + 3, y - 14, 70 + wv * 10, 5, 1, 'c', 'k', 2)
    P.line(cx + 7, y - 24, cx + 7, y - 2, 1, 's'); P.poly([(cx + 7, y - 24), (cx + 1, y - 22), (cx - 3, y - 25), (cx + 3, y - 26)], 'w')   # scythe

def draw_demon(P, anim, i, n):
    x, y = P.w // 2 - 1, P.h - 1; wind = anim == 'attack'; st = S(i / n * 2 * math.pi) if anim == 'walk' else 0
    lean = 3 if wind else 0
    wing(P, x - 3 + lean, y - 24, -1, S(i / n * 6.28) * 0.4 + (0.6 if wind else 0), 9, 'w', 'b')
    for d, mat, sg in ((-1, 'd', 1), (1, 's', -1)):
        kx, ky = P.limb(x + d * 2, y - 13, sg * st * 25 + 12, 6, 3, mat); ax, ay = P.limb(kx, ky, sg * st * 8 - 25, 6, 2, mat); P.rect(ax - 2, y - 1, 4, 1, 'k')
    P.poly([(x - 3, y - 12), (x - 8, y - 6), (x - 10, y - 8)], 'd')                           # tail
    P.poly([(x - 5 + lean, y - 25), (x + 5 + lean, y - 26), (x + 4, y - 13), (x - 4, y - 13)], 's')
    P.poly([(x - 1 + lean, y - 24), (x + 4 + lean, y - 24), (x + 3, y - 16), (x, y - 16)], 'b')
    hx0, hy0 = x + 2 + lean, y - 27
    P.ell(hx0 - 1, hy0 - 3, 3, 3.5, 's'); P.poly([(hx0 - 3, hy0 - 6), (hx0 - 7, hy0 - 11), (hx0 - 1, hy0 - 7)], 'h'); P.poly([(hx0 + 1, hy0 - 6), (hx0 + 3, hy0 - 11), (hx0 + 3, hy0 - 6)], 'h')
    P.put(hx0 + 1, hy0 - 3, 'e'); P.put(hx0 + 2, hy0, 't')
    ang = 85 if wind else 25 - st * 15
    ex, ey = P.limb(x + 4 + lean, y - 23, ang, 5, 3, 's'); P.limb(ex, ey, ang + 20, 4, 2, 's', 'k', 3)
    wing(P, x + 3 + lean, y - 25, 1, S(i / n * 6.28) * 0.4 + (0.6 if wind else 0), 8, 'w', 'b')

def draw_bat_mats(): return {'w': '#7a1a2a', 'b': '#4a0a16', 'f': '#5a1020', 'e': ('#ffea60', 'glow'), 't': ('#f0f0f0', 'glow')}


# ------------------------------------------------------------------ round 3: bigger, more detailed small monsters
def draw_book3(P, anim, i, n):
    """a flying grimoire: two covers that flap open and shut, the pages and a glowing sigil between them"""
    cx, cy = P.w // 2, P.h // 2 + 2
    th = 0.3 + (0.5 + 0.5 * S(i / n * 2 * math.pi + math.pi)) * 0.65   # 0.3 (spread flat) .. 0.95 rad (pages up): always open, never a sliver
    L, half = 12, 6
    w = L * math.cos(th); lift = L * S(th) * 0.75
    for d in (-1, 1):
        P.poly([(cx, cy - half), (cx, cy + half), (cx + d * w, cy + half - lift), (cx + d * w, cy - half - lift)], 'c')
        if w > 3:
            iw = w - 1.5
            P.poly([(cx, cy - half + 1), (cx, cy + half - 1), (cx + d * iw, cy + half - 1 - lift * iw / w), (cx + d * iw, cy - half + 1 - lift * iw / w)], 'p')
            for k in range(3):
                yy = cy - half + 3 + k * 2
                P.line(cx + d * 2, yy, cx + d * (iw - 1), yy - lift * (iw - 1) / w, 1, 'l')
        P.put(cx + d * (w - 0.5), cy - lift, 'g')
    P.rect(cx - 1, cy - half - 1, 2, half * 2 + 2, 'k')
    if th > 0.6: P.ell(cx, cy - 1, 1.5, 1.5, 'r')
    P.put(cx - 1, cy - half - 2, 'g'); P.put(cx, cy - half - 2, 'g')

def draw_owl3(P, anim, i, n):
    """a horned owl: big glowing eyes, ear tufts, feathered chest; wings spread wide and talons out when it dives"""
    cx, cy = P.w // 2, P.h // 2 + 2; dive = anim == 'attack'
    f = 0.9 if dive else S(i / n * 2 * math.pi)
    for d in (-1, 1):
        wing(P, cx + d * 3, cy - 2, d, f, 13 if dive else 11, 'w', 'b', True)
    P.ell(cx, cy + 1, 5.5, 6.5, 'w')
    P.ell(cx, cy + 2, 3.5, 4.5, 'c')
    for k in range(3): P.line(cx - 2 + k * 2, cy + 1 + k, cx - 1 + k * 2, cy + 2 + k, 1, 'b')
    P.ell(cx, cy - 6, 5, 4.5, 'w')
    P.poly([(cx - 5, cy - 9), (cx - 4, cy - 13), (cx - 2, cy - 9)], 'b'); P.poly([(cx + 5, cy - 9), (cx + 4, cy - 13), (cx + 2, cy - 9)], 'b')
    P.ell(cx, cy - 6, 4, 3, 'f')
    for d in (-1, 1):
        P.ell(cx + d * 2, cy - 6.5, 1.8, 1.8, 'e'); P.put(cx + d * 2, cy - 6, 'k')
    P.poly([(cx - 1, cy - 4), (cx + 1, cy - 4), (cx, cy - 2)], 'y')
    ty = cy + 7 + (2 if dive else 0)
    for d in (-1, 1): P.line(cx + d * 2, cy + 6, cx + d * (3 if dive else 2), ty, 1, 'y'); P.put(cx + d * (4 if dive else 3), ty, 'y')

def draw_gargoyle3(P, anim, i, n):
    """a stone gargoyle: horns, a snout, segmented stone wings, a spiked tail; hovering, or swooping with claws out"""
    cx, cy = P.w // 2 - 1, P.h // 2 + 3; dive = anim == 'attack'
    f = -0.75 if dive else S(i / n * 2 * math.pi) * 0.9
    def stone_wing(x, y, d, span, mat):
        tip = (x + d * span, y - 4 - f * span * 0.55); elbow = (x + d * span * 0.45, y - 6 - f * span * 0.4)
        P.poly([(x, y - 2), elbow, tip, (x + d * span * 0.85, y + 1 - f * 3), (x + d * span * 0.62, y - 1 - f * 2), (x + d * span * 0.45, y + 2 - f * 1.5), (x + d * span * 0.25, y), (x, y + 2)], mat)
        P.line(x, y - 2, elbow[0], elbow[1], 1, 'b'); P.line(elbow[0], elbow[1], tip[0], tip[1], 1, 'b')
        P.line(elbow[0], elbow[1], x + d * span * 0.62, y - 1 - f * 2, 1, 'b')
    stone_wing(cx - 2, cy - 6, -1, 15, 'w')
    P.poly([(cx - 6, cy - 2), (cx - 12, cy + 1), (cx - 15, cy - 1), (cx - 13, cy + 2), (cx - 7, cy + 1)], 'd'); P.poly([(cx - 15, cy - 1), (cx - 17, cy - 3), (cx - 16, cy + 1)], 'h')
    P.ell(cx - 2, cy - 4, 5, 4.5, 's')
    P.ell(cx + 1, cy - 2, 2.5, 3, 'l')
    leg = 50 if dive else 20
    for d, mat in ((-1, 'd'), (1, 's')):
        kx, ky = P.limb(cx + d * 2 - 1, cy, leg if d > 0 else leg - 25, 4, 3, mat)
        P.line(kx, ky + 1, kx + 2, ky + 2, 1, 'h'); P.line(kx, ky + 1, kx - 1, ky + 2, 1, 'h')
    hx0, hy0 = cx + 3, cy - 10
    P.ell(hx0, hy0, 3.5, 3.5, 's'); P.poly([(hx0 + 2, hy0 - 1), (hx0 + 7, hy0 + 1), (hx0 + 6, hy0 + 3), (hx0 + 1, hy0 + 3)], 's')
    P.poly([(hx0 - 2, hy0 - 2), (hx0 - 6, hy0 - 7), (hx0 - 1, hy0 - 3)], 'h'); P.poly([(hx0 + 1, hy0 - 3), (hx0 + 1, hy0 - 8), (hx0 + 3, hy0 - 3)], 'h')
    P.put(hx0 + 2, hy0 - 1, 'e'); P.put(hx0 + 3, hy0 - 1, 'e'); P.put(hx0 + 6, hy0 + 3, 't'); P.put(hx0 + 4, hy0 + 3, 't')
    P.limb(cx + 2, cy - 6, 70 if dive else 40, 4, 2, 's', 'h', 2)
    stone_wing(cx, cy - 7, 1, 13, 'w')

def draw_harpy3(P, anim, i, n):
    """a harpy: a woman's head and torso, wild hair, great feathered wings, bird legs with talons"""
    cx, cy = P.w // 2, P.h // 2 + 2; dive = anim == 'attack'
    f = -0.6 if dive else S(i / n * 2 * math.pi)
    wing(P, cx - 2, cy - 6, -1, f, 14, 'w', 'b', True)
    P.poly([(cx - 3, cy - 7), (cx + 3, cy - 7), (cx + 3, cy), (cx - 3, cy + 1)], 'k')
    P.poly([(cx - 3, cy - 4), (cx + 3, cy - 4), (cx + 3, cy - 1), (cx - 3, cy - 1)], 'v')
    P.poly([(cx - 4, cy), (cx + 4, cy), (cx + 3, cy + 4), (cx - 3, cy + 4)], 'w')
    for d in (-1, 1):
        kx, ky = P.limb(cx + d * 1.5, cy + 4, (60 if dive else 10) + d * 5, 4, 2, 'y')
        P.line(kx, ky, kx + 2, ky + 1, 1, 'y'); P.line(kx, ky, kx - 1, ky + 2, 1, 'y'); P.line(kx, ky, kx + 1, ky + 2, 1, 'y')
    P.ell(cx, cy - 10, 3, 3.2, 'k')
    P.poly([(cx - 3, cy - 14), (cx + 2, cy - 14), (cx + 4, cy - 11), (cx - 1, cy - 12), (cx - 5, cy - 4), (cx - 6, cy - 9)], 'r')
    P.put(cx + 1, cy - 10, 'e'); P.put(cx + 2, cy - 8, 'm')
    wing(P, cx + 2, cy - 7, 1, f, 13, 'w', 'b', True)

def draw_jelly3(P, anim, i, n):
    """a shock jelly: a translucent bell with a glowing core, trailing tendrils, sparks crackling along them"""
    cx, cy = P.w // 2, 8; ph = i / n * 2 * math.pi; pulse = S(ph)
    for k in range(-3, 4):
        pts = [(cx + k * 1.8, cy + 4)]
        for j in range(1, 6): pts.append((cx + k * 2.0 + S(ph + j * 0.9 + k) * 1.6, cy + 4 + j * 2.6 + pulse * 0.6))
        for a_, b_ in zip(pts, pts[1:]): P.line(a_[0], a_[1], b_[0], b_[1], 1, 't')
        if (i + k) % 3 == 0: P.put(pts[3][0], pts[3][1], 'z'); P.put(pts[4][0] + 1, pts[4][1], 'z')
    rx, ry = 7 + pulse * 0.7, 5.5 - pulse * 0.4
    P.ell(cx - 0.5, cy, rx, ry, 'b')
    P.ell(cx - 0.5, cy + 1, rx - 2, ry - 2, 'i')
    P.ell(cx - 0.5, cy, 2.2, 2, 'g')
    P.rect(cx - rx + 1, cy + ry - 1, rx * 2 - 1, 1, 'r')
    P.put(cx - 4, cy - 3, 'h'); P.put(cx - 3, cy - 4, 'h')

def draw_imp3(P, anim, i, n):
    """an imp: a little red devil with bat wings, horns, a pointed tail; it raises a fireball to cast"""
    cx, cy = P.w // 2, P.h - 4; f = S(i / n * 2 * math.pi); cast = anim == 'attack'
    wing(P, cx - 2, cy - 11, -1, f, 8, 'w', 'b')
    P.poly([(cx - 3, cy - 4), (cx - 8, cy - 1 + f), (cx - 10, cy - 3 + f), (cx - 9, cy + f)], 'd'); P.poly([(cx - 10, cy - 3 + f), (cx - 12, cy - 4 + f), (cx - 11, cy - 1 + f)], 'd')
    for d, mat in ((-1, 'd'), (1, 's')): P.limb(cx + d * 1.5, cy - 4, d * 10, 4, 2, mat, 'k', 2)
    P.ell(cx, cy - 7, 3.5, 4, 's'); P.ell(cx + 1, cy - 6, 1.8, 2.5, 'l')
    P.ell(cx + 1, cy - 13, 3.5, 3.2, 's')
    P.poly([(cx - 1, cy - 15), (cx - 3, cy - 19), (cx + 0, cy - 16)], 'h'); P.poly([(cx + 2, cy - 16), (cx + 4, cy - 19), (cx + 4, cy - 15)], 'h')
    P.put(cx + 2, cy - 13, 'e'); P.put(cx + 4, cy - 13, 'e'); P.rect(cx + 2, cy - 11, 3, 1, 'm'); P.put(cx + 4, cy - 10, 't')
    ang = [60, 140, 170][min(i, 2)] if cast else 30 + f * 10
    ex, ey = P.limb(cx + 3, cy - 9, ang, 5, 2, 's', 's', 2)
    if cast and i >= 1: P.ell(ex, ey - 1, 2.2, 2.2, 'o'); P.put(ex, ey - 1, 'y')
    wing(P, cx + 1, cy - 11, 1, f, 7, 'w', 'b')

def draw_bat3(P, anim, i, n):
    """a small cave bat: spread wings with finger bones that flap, ears, glowing eyes; folded when it hangs"""
    cx, cy = P.w // 2, P.h // 2 + 1
    if anim == 'hang':   # upside down: the feet at the top, the head at the bottom
        top = 1
        P.line(cx - 1, top, cx - 1, top + 2, 1, 'b'); P.line(cx + 1, top, cx + 1, top + 2, 1, 'b')       # feet on the ceiling
        P.poly([(cx - 4, top + 3), (cx + 4, top + 3), (cx + 5, top + 8), (cx + 3, top + 12), (cx, top + 13), (cx - 3, top + 12), (cx - 5, top + 8)], 'w')   # wrapped wings
        P.line(cx - 4, top + 4, cx - 3, top + 11, 1, 'b'); P.line(cx + 4, top + 4, cx + 3, top + 11, 1, 'b')
        P.ell(cx, top + 9, 2.5, 3, 'f')                                                                   # the face peeking out
        P.put(cx - 2, top + 13, 'f'); P.put(cx + 2, top + 13, 'f'); P.put(cx - 2, top + 14, 'f'); P.put(cx + 2, top + 14, 'f')   # ears (down)
        P.put(cx - 1, top + 10, 'e'); P.put(cx + 1, top + 10, 'e'); P.put(cx, top + 8, 't'); return
    f = S(i / n * 2 * math.pi)
    for d in (-1, 1):
        tip = (cx + d * 12, cy - 1 - f * 5); elbow = (cx + d * 6, cy - 3 - f * 4)
        P.poly([(cx + d * 2, cy - 1), elbow, tip, (cx + d * 10, cy + 2 - f * 2), (cx + d * 7, cy + 1 - f), (cx + d * 5, cy + 3 - f), (cx + d * 2, cy + 2)], 'w')
        P.line(cx + d * 2, cy - 1, elbow[0], elbow[1], 1, 'b'); P.line(elbow[0], elbow[1], tip[0], tip[1], 1, 'b'); P.line(elbow[0], elbow[1], cx + d * 7, cy + 1 - f, 1, 'b')
    P.ell(cx, cy, 2.5, 3, 'f'); P.ell(cx, cy - 3, 2.2, 2, 'f')
    P.put(cx - 2, cy - 6, 'f'); P.put(cx + 2, cy - 6, 'f'); P.put(cx - 2, cy - 5, 'f'); P.put(cx + 2, cy - 5, 'f')
    P.put(cx - 1, cy - 3, 'e'); P.put(cx + 1, cy - 3, 'e'); P.put(cx, cy - 1, 't')

def draw_homunculus3(P, anim, i, n):
    """a homunculus: a pale, big-headed flask-born creature, hunched, veined, with long arms and glowing eyes"""
    x, y = P.w // 2 - 1, P.h - 1; st = S(i / n * 2 * math.pi)
    for d, mat, sg in ((-1, 'd', 1), (1, 's', -1)):
        kx, ky = P.limb(x + d * 1.5, y - 8, sg * st * 22 + 8, 4, 2, mat); P.limb(kx, ky, sg * st * 6 - 12, 4, 2, mat); P.rect(kx - 1 + (2 if d > 0 else 0), y - 1, 3, 1, mat)
    P.limb(x - 2, y - 15, -10 - st * 15, 9, 2, 'd', 'd', 2)
    P.ell(x, y - 11, 3.5, 4.5, 's'); P.line(x - 1, y - 14, x + 1, y - 9, 1, 'v')
    P.ell(x + 2, y - 19, 5, 4.5, 's')
    P.line(x - 1, y - 22, x + 1, y - 20, 1, 'v'); P.line(x + 3, y - 23, x + 4, y - 21, 1, 'v')
    P.ell(x + 4, y - 18, 1.4, 1.4, 'e'); P.ell(x + 6, y - 18, 1, 1, 'e')
    P.rect(x + 4, y - 15, 3, 1, 'm'); P.put(x + 5, y - 14, 't')
    P.limb(x + 2, y - 15, 25 + st * 15, 9, 2, 's', 's', 2)
    P.rect(x - 1, y - 7, 3, 1, 'g')

def draw_plant3(P, anim, i, n):
    """a man-eating plant: a thick vine with leaves and thorns, a flytrap head with teeth that opens to spit"""
    x, y = P.w // 2 - 2, P.h - 1; sw = S(i / n * 2 * math.pi) * (1.2 if anim == 'idle' else 0.4)
    gape = [0, 4, 7][min(i, 2)] if anim == 'attack' else 1 + (1 + S(i / n * 2 * math.pi)) * 0.8
    P.ell(x - 5, y - 2, 6, 2.2, 'l'); P.ell(x + 6, y - 3, 5, 2, 'l'); P.ell(x - 3, y - 10, 4, 1.6, 'l')
    pts = [(x, y - 1), (x + 1 + sw * 0.4, y - 7), (x - 1 + sw * 0.8, y - 13), (x + 1 + sw, y - 18)]
    for a_, b_ in zip(pts, pts[1:]): P.line(a_[0], a_[1], b_[0], b_[1], 3, 'g')
    for (tx, ty) in pts[1:3]: P.put(tx + 2, ty, 'h'); P.put(tx - 2, ty - 1, 'h')
    hx0, hy0 = pts[-1][0] + 2, pts[-1][1] - 4
    P.poly([(hx0 - 4, hy0), (hx0 + 7, hy0 - 1 - gape * 0.7), (hx0 + 6, hy0 - 4 - gape), (hx0 - 2, hy0 - 6)], 'p')
    P.poly([(hx0 - 4, hy0), (hx0 + 7, hy0 + 1 + gape * 0.5), (hx0 + 5, hy0 + 4 + gape * 0.5), (hx0 - 2, hy0 + 4)], 'p')
    if gape > 2: P.poly([(hx0 - 2, hy0), (hx0 + 6, hy0 - 1 - gape * 0.7), (hx0 + 6, hy0 + 1 + gape * 0.5)], 'm')
    for k in range(4):
        tx = hx0 - 1 + k * 2
        P.put(tx, hy0 - 1 - gape * 0.6 * (k + 1) / 4, 't'); P.put(tx, hy0 + 1 + gape * 0.4 * (k + 1) / 4, 't')
    P.put(hx0 - 1, hy0 - 4, 'q'); P.put(hx0 + 1, hy0 - 5, 'q'); P.put(hx0 + 2, hy0 + 3, 'q')
    P.put(hx0, hy0 - 3, 'e')

def draw_werewolf3(P, anim, i, n):
    """a werewolf: a hulking wolf on its hind legs, shaggy fur, a long snout full of teeth, claws"""
    x, y = P.w // 2 - 2, P.h - 1; wind = anim == 'attack'
    st = S(i / n * 2 * math.pi) if anim == 'walk' else 0; lean = 4 if wind else 2
    P.poly([(x - 5, y - 15), (x - 11, y - 18 + st), (x - 12, y - 15 + st), (x - 9, y - 13), (x - 5, y - 12)], 'd')
    for d, mat, sg in ((-1, 'd', 1), (1, 'f', -1)):
        kx, ky = P.limb(x + d * 2.5, y - 13, sg * st * 25 + 18, 6, 4, mat)
        ax, ay = P.limb(kx, ky, sg * st * 10 - 35, 5, 3, mat)
        P.rect(ax - 1, y - 1, 5, 1, mat); P.put(ax + 4, y - 1, 'c')
    P.limb(x - 3 + lean, y - 24, -25 + st * 15, 6, 3, 'd'); P.limb(x - 6 + lean, y - 19, -5 + st * 10, 6, 3, 'd', 'c', 3)
    P.poly([(x - 7 + lean, y - 26), (x + 5 + lean, y - 27), (x + 6 + lean, y - 20), (x + 4, y - 12), (x - 5, y - 12), (x - 7, y - 19)], 'f')
    P.poly([(x - 1 + lean, y - 24), (x + 4 + lean, y - 24), (x + 3, y - 15), (x, y - 16)], 'b')
    for k in range(4): P.put(x - 6 + lean + k * 3, y - 27 - (k % 2), 'd')
    hx0, hy0 = x + 4 + lean, y - 28
    P.ell(hx0, hy0, 4, 3.5, 'f'); P.poly([(hx0 + 2, hy0 - 1), (hx0 + 9, hy0 + 1), (hx0 + 8, hy0 + 3), (hx0 + 1, hy0 + 3)], 'f')
    P.poly([(hx0 - 2, hy0 - 2), (hx0 - 2, hy0 - 7), (hx0 + 1, hy0 - 3)], 'd'); P.poly([(hx0 + 1, hy0 - 3), (hx0 + 2, hy0 - 7), (hx0 + 3, hy0 - 3)], 'd')
    P.put(hx0 + 2, hy0 - 1, 'e'); P.put(hx0 + 8, hy0 + 1, 'k'); P.line(hx0 + 3, hy0 + 3, hx0 + 8, hy0 + 3, 1, 'm'); P.put(hx0 + 5, hy0 + 2, 't'); P.put(hx0 + 7, hy0 + 2, 't')
    ang = 85 if wind else 20 - st * 15
    ex, ey = P.limb(x + 4 + lean, y - 24, ang, 6, 3, 'f'); fx, fy = P.limb(ex, ey, ang + 35, 5, 3, 'f')
    for k in range(3): P.put(fx + 1 + (k if wind else 0), fy + k - 1, 'c')

def draw_lizardman3(P, anim, i, n):
    """a lizardman warrior: scaled hide, a crest, a long tail, a round shield and a curved blade"""
    x, y = P.w // 2 - 2, P.h - 1; st = S(i / n * 2 * math.pi) if anim == 'walk' else 0; air = anim == 'jump'
    P.poly([(x - 4, y - 14), (x - 11, y - 6 + st), (x - 14, y - 4 + st), (x - 12, y - 7 + st), (x - 5, y - 10)], 's')
    for d, mat, sg in ((-1, 'd', 1), (1, 's', -1)):
        a1 = (40 + d * 10) if air else (sg * st * 25 + 12)
        kx, ky = P.limb(x + d * 2.5, y - 13, a1, 6, 3, mat); ax, ay = P.limb(kx, ky, (-50 if air else sg * st * 10 - 25), 5, 3, mat); P.rect(ax - 1, (ay - 1) if air else (y - 1), 4, 1, 'c')
    sx, sy = P.limb(x - 3, y - 24, -20, 6, 2, 'd'); P.ell(sx - 1, sy, 4, 4.5, 'h'); P.ell(sx - 1, sy, 1.3, 1.3, 'g')
    P.poly([(x - 5, y - 26), (x + 4, y - 26), (x + 5, y - 20), (x + 3, y - 12), (x - 4, y - 12), (x - 5, y - 18)], 's')
    P.poly([(x, y - 25), (x + 4, y - 25), (x + 4, y - 14), (x, y - 14)], 'b')
    for k in range(3): P.line(x + 1, y - 22 + k * 3, x + 3, y - 22 + k * 3, 1, 'd')
    P.rect(x - 5, y - 15, 10, 1, 'h')
    hx0, hy0 = x + 3, y - 28
    P.ell(hx0, hy0, 3.5, 3, 's'); P.poly([(hx0 + 2, hy0 - 1), (hx0 + 9, hy0), (hx0 + 9, hy0 + 2), (hx0 + 2, hy0 + 2)], 's')
    for k in range(3): P.put(hx0 - 3 + k * 2, hy0 - 4 + (k % 2), 'r')
    P.put(hx0 + 2, hy0 - 1, 'e'); P.line(hx0 + 3, hy0 + 1, hx0 + 8, hy0 + 1, 1, 'm')
    ex, ey = P.limb(x + 4, y - 24, 45 - st * 10, 6, 2, 's', 's', 2)
    P.line(ex, ey, ex + 2, ey - 10, 1, 'w'); P.line(ex + 2, ey - 10, ex + 4, ey - 12, 1, 'w'); P.rect(ex - 2, ey, 4, 1, 'g')

def draw_medusa3(P, anim, i, n):
    """a medusa head: a woman's face with burning eyes, a crown of hissing snakes, each with a head"""
    cx, cy = P.w // 2, P.h - 6; ph = i / n * 2 * math.pi
    for k in range(-3, 4):
        base = (cx + k * 1.6, cy - 8)
        pts = [base]
        for j in range(1, 5): pts.append((cx + k * (1.6 + j * 0.9) + S(ph + j * 1.1 + k) * 1.4, cy - 8 - j * 1.8 + abs(k) * 0.5 * j / 4))
        mat = 's' if k % 2 else 'S'
        for a_, b_ in zip(pts, pts[1:]): P.line(a_[0], a_[1], b_[0], b_[1], 2, mat)
        hx0, hy0 = pts[-1]; d = 1 if k >= 0 else -1
        P.ell(hx0 + d * 0.5, hy0, 1.6, 1.3, mat); P.put(hx0 + d * 1.5, hy0, 'r'); P.put(hx0 + d * 2.5, hy0 + 1, 'q')
    P.ell(cx, cy - 4, 5.5, 5.5, 'f')
    P.poly([(cx - 5, cy - 7), (cx - 6, cy + 1), (cx - 4, cy - 3)], 'S'); P.poly([(cx + 5, cy - 7), (cx + 6, cy + 1), (cx + 4, cy - 3)], 'S')
    for d in (-1, 1): P.rect(cx + d * 2 - (1 if d < 0 else 0), cy - 5, 2, 1, 'r'); P.put(cx + d * 2, cy - 6, 'k')
    P.put(cx, cy - 3, 'n'); P.rect(cx - 2, cy - 1, 4, 1, 'm'); P.put(cx - 1, cy, 'w'); P.put(cx + 1, cy, 'w')
    P.rect(cx - 2, cy + 1, 4, 2, 'f')

def draw_slime3(P, anim, i, n):
    """a slime: a translucent wobbling blob with a highlight, eyes and a little mouth; it squashes and stretches"""
    x, y = P.w // 2, P.h - 1
    sq = [-0.35, 0.3, 0.1][min(i, 2)] if anim == 'jump' else S(i / n * 2 * math.pi) * 0.12
    rx, ry = 7.5 * (1 + sq * 0.6), 5 * (1 - sq * 0.8)
    P.ell(x - 0.5, y - ry, rx, ry, 'b'); P.ell(x - 0.5, y - ry + 1, rx - 2, ry - 2, 'i')
    P.ell(x + 1, y - ry - 1, 1.6, 1.6, 'c')
    P.put(x - 4, y - ry * 1.6, 'h'); P.put(x - 3, y - ry * 1.7, 'h'); P.put(x - 5, y - ry * 1.3, 'h')
    P.put(x + 1, y - ry * 1.2, 'e'); P.put(x + 4, y - ry * 1.2, 'e'); P.rect(x + 2, y - ry * 0.7, 2, 1, 'm')
    P.rect(x - rx + 1, y - 1, rx * 2 - 1, 1, 'r')

def draw_frogman3(P, anim, i, n):
    """a frogman: a squat humanoid frog standing on bent legs, big eyes on top, a wide mouth; its tongue lashes out"""
    x, y = P.w // 2 - 2, P.h - 1; air = anim == 'jump'; tongue = anim == 'attack'
    sq = 0 if air else (i % 2)
    for d, mat in ((-1, 'd'), (1, 's')):
        if air:
            kx, ky = P.limb(x + d * 3, y - 9, d * 30, 5, 3, mat); P.limb(kx, ky, d * 20 + 10, 5, 2, mat, 'y', 3)
        else:
            P.ell(x + d * 4, y - 5, 3, 2.5, mat)
            P.line(x + d * 4, y - 3, x + d * 5, y - 1, 2, mat); P.rect(x + d * 5 - 1, y - 1, 4, 1, 'y')
    P.ell(x, y - 9 + sq, 6, 6.5, 's')
    P.ell(x + 1, y - 7 + sq, 4, 4.5, 'b')
    P.limb(x - 4, y - 12 + sq, -20, 5, 2, 'd', 'y', 2)
    for d in (-1, 1): P.ell(x + 1 + d * 3, y - 16 + sq, 2.4, 2.4, 's'); P.ell(x + 1 + d * 3, y - 16.5 + sq, 1.3, 1.3, 'e'); P.put(x + 1 + d * 3, y - 16 + sq, 'k')
    P.line(x - 1, y - 12 + sq, x + 6, y - 12 + sq, 1, 'm')
    for k in range(3): P.put(x - 3 + k * 2, y - 9 + sq + (k % 2), 'd')
    if tongue:
        L = [3, 9, 6][min(i, 2)]
        P.line(x + 6, y - 12 + sq, x + 6 + L, y - 12 + sq, 2, 'q'); P.ell(x + 6 + L, y - 12 + sq, 1.3, 1.3, 'q')
    else: P.limb(x + 5, y - 11 + sq, 40, 4, 2, 's', 'y', 2)

SHEETS = {
    # kind: (w, h, materials, {anim: frames})
    'knight': (28, 38, ARMOR('#8a90a8', '#5a6078', '#d8b060', '#3a5ac8'), dict(idle=4, walk=6, attack=4), draw_knight('knight')),
    'axeknight': (32, 40, ARMOR('#7a8098', '#4a5068', '#c89a40', '#a83a2a'), dict(idle=4, attack=3), draw_knight('axeknight')),
    'iceknight': (28, 40, ARMOR('#8ab8d8', '#4a7aa8', '#e0f4ff', '#2a6aa8'), dict(idle=4, walk=6, attack=4), draw_knight('iceknight')),
    'gladiator': (28, 40, ARMOR('#c89a5a', '#8a6030', '#e8d090', '#c82a2a'), dict(idle=4, walk=6, attack=4), draw_knight('gladiator')),
    'clockman': (28, 40, dict(ARMOR('#b8904a', '#7a5a28', '#e8d090', '#6a4a20'), g='#e8c060'), dict(idle=4, walk=6, attack=3), draw_knight('clockman')),
    'magmagolem': (36, 42, {'r': '#5a3228', 'a': '#4e2c24', 'd': '#3a1e18', 'c': ('#ff9a2a', 'glow'), 'e': ('#ffe86a', 'glow')}, dict(walk=6, attack=4), draw_golem),
    'goldgolem': (36, 42, {'r': '#d0a030', 'a': '#c08e26', 'd': '#9a6e1c', 'c': ('#fff6c0', 'glow'), 'e': ('#7af0ff', 'glow')}, dict(walk=6, attack=4), draw_golem),
    'bigbat': (36, 22, draw_bat_mats(), dict(idle=6), draw_bat),
    'book': (28, 20, {'c': '#6a1420', 'k': '#3a0a10', 'p': '#f0e4c4', 'l': '#9a8a6a', 'g': ('#ffd84a', 'glow'), 'r': ('#ff6a2a', 'glow')}, dict(idle=6), draw_book3),
    'medusa': (26, 26, {'s': '#4a9a3a', 'S': '#2e7a2a', 'f': '#d8c088', 'r': ('#ff3a2a', 'glow'), 'q': '#e83a5a', 'k': '#3a2a10', 'n': '#b89860', 'm': '#6a2a20', 'w': '#f0f0e0'}, dict(idle=6), draw_medusa3),
    'gargoyle': (38, 28, {'w': '#6a6a78', 'b': '#3e3e4a', 's': '#8a8a98', 'd': '#5e5e6c', 'l': '#a8a8b4', 'h': '#d0d0d8', 'e': ('#ff6a2a', 'glow'), 't': '#f0f0f0'}, dict(idle=6, attack=2), draw_gargoyle3),
    'homunculus': (20, 28, {'s': '#e0b0a8', 'd': '#b07878', 'v': '#9a5a8a', 'm': '#5a1a1a', 't': '#f8f0e0', 'g': '#5ad86a', 'e': ('#ffe85a', 'glow')}, dict(walk=6), draw_homunculus3),
    'harpy': (36, 28, {'w': '#c8945a', 'b': '#7a5430', 'k': '#f0d0b0', 'v': '#a87040', 'r': '#7a2a18', 'y': '#e0b040', 'e': '#1a1a1a', 'm': '#a83a3a'}, dict(idle=6, attack=2), draw_harpy3),
    'plant': (28, 34, {'l': '#3a8a3a', 'g': '#2e6e2a', 'h': '#c8e070', 'p': '#c82a5a', 'q': '#f088a8', 'm': '#3a0a14', 't': '#f8f4e8', 'e': ('#ffe85a', 'glow')}, dict(idle=4, attack=3), draw_plant3),
    'werewolf': (32, 36, {'f': '#7a5432', 'd': '#553820', 'b': '#c8a070', 'c': '#e8e0d0', 'k': '#1a0a0a', 'm': '#3a0a0a', 't': '#f8f8f0', 'e': ('#ffd84a', 'glow')}, dict(walk=6, attack=2), draw_werewolf3),
    'owl': (34, 26, {'w': '#7a5a3a', 'b': '#4a341e', 'c': '#e8d0a0', 'f': '#c8a878', 'e': ('#ffd84a', 'glow'), 'k': '#1a0a00', 'y': '#e89a2a'}, dict(idle=6, attack=2), draw_owl3),
    'angel': (28, 32, {'w': '#f4f4ff', 'b': '#b8b8d8', 'r': '#e0d8ec', 'g': ('#ffd84a', 'glow'), 'k': '#f0d8c8', 'h': '#e8c860', 'e': '#3a3a8a', 'o': ('#fff8b0', 'glow')}, dict(idle=4, attack=3), draw_angel),
    'lizardman': (32, 34, {'s': '#3a7a4a', 'd': '#285a34', 'b': '#c8d890', 'c': '#e8e0c0', 'r': '#d84a2a', 'w': '#e0e4f0', 'h': '#8a6a3a', 'g': '#d8b040', 'm': '#1a2a1a', 'e': ('#ffe85a', 'glow')}, dict(walk=6, jump=1), draw_lizardman3),
    'jelly': (22, 28, {'b': ('#9a90ff', 'a70'), 'i': ('#c8c0ff', 'a45'), 'g': ('#fff6a0', 'glow'), 'r': ('#7a70e0', 'a85'), 't': ('#b8b0ff', 'a80 nool'), 'z': ('#ffffa0', 'glow'), 'h': ('#ffffff', 'glow')}, dict(idle=6), draw_jelly3),
    'mimic': (24, 26, {'w': '#8a5a2a', 'g': '#e8c050', 'k': '#3a2410', 'm': '#4a0a14', 't': '#f8f4e8', 'q': '#e85a7a', 'e': ('#ffe85a', 'glow')}, dict(closed=4, idle=2, attack=4), draw_mimic),
    'frogman': (28, 24, {'s': '#4a8a3a', 'd': '#2e6a28', 'b': '#e0d070', 'y': '#c8b040', 'm': '#1a1008', 'q': '#e85a7a', 'k': '#1a1a1a', 'e': ('#ffe85a', 'glow')}, dict(idle=2, jump=1, attack=3), draw_frogman3),
    'skullpile': (18, 34, {'b': '#e8e0cc', 'k': '#2a1a14', 'e': ('#ff6a2a', 'glow'), 'o': ('#ffb040', 'glow'), 'd': '#6a5a4a'}, dict(idle=2, attack=2), draw_skullpile),
    'wraith': (22, 28, {'c': '#3a2a4a', 'h': '#2a1a3a', 'k': '#05030a', 'e': ('#b87aff', 'glow'), 's': '#8a8a9a', 'w': '#d8d8e8'}, dict(idle=4), draw_wraith),
    'imp': (24, 26, {'s': '#c8302a', 'd': '#8a1a18', 'l': '#e86a4a', 'w': '#5a1010', 'b': '#3a0808', 'h': '#e8d8b0', 'k': '#2a0a0a', 'm': '#2a0a0a', 't': '#f0f0f0', 'e': ('#ffe85a', 'glow'), 'o': ('#ff9a2a', 'glow'), 'y': ('#fff0a0', 'glow')}, dict(idle=4, attack=3), draw_imp3),
    'bat': (28, 18, {'w': '#4a2a64', 'b': '#2a1440', 'f': '#3a2050', 'e': ('#ff4a3a', 'glow'), 't': ('#f0f0f0', 'glow')}, dict(idle=6, hang=1), draw_bat3),
    'slime': (20, 16, {'b': ('#5ad84a', 'a80'), 'i': ('#9aff7a', 'a60'), 'c': ('#d8ffb0', 'glow'), 'h': ('#ffffff', 'glow'), 'e': '#0a2a0a', 'm': '#0a2a0a', 'r': ('#2a8a2a', 'a90')}, dict(idle=4, jump=3), draw_slime3),
    'demon': (30, 36, {'s': '#9a2020', 'd': '#6a1414', 'b': '#c84a2a', 'w': '#5a0a10', 'h': '#e8d8b0', 'k': '#2a0a0a', 'e': ('#ffe85a', 'glow'), 't': '#f0f0f0'}, dict(walk=6, attack=2), draw_demon),
}

def build(preview=False):
    os.makedirs(OUT, exist_ok=True)
    rows_all = []
    for kind, (w, h, mats, anims, fn) in SHEETS.items():
        rows = []
        for anim, n in anims.items():
            frames = []
            for i in range(n):
                P = Pix(w, h, mats); fn(P, anim, i, n); frames.append(P.render())
            rows.append(frames)
        sheet = Image.new('RGBA', (w * max(len(r) for r in rows), h * len(rows)))
        for r, frames in enumerate(rows):
            for i, f in enumerate(frames): sheet.paste(f, (i * w, r * h))
        sheet.save(os.path.join(OUT, kind + '.png'))
        rows_all.append((kind, sheet))
        print(f'{kind:12s} {w}x{h}  ' + ' '.join(f'{a}:{n}' for a, n in anims.items()))
    if preview:
        sc = 4; W = max(s.width for _, s in rows_all) * sc + 120; H = sum(s.height * sc + 8 for _, s in rows_all)
        img = Image.new('RGBA', (W, H), (52, 46, 66, 255)); d = ImageDraw.Draw(img); y = 0
        for kind, s in rows_all:
            d.text((4, y + 4), kind, fill=(255, 220, 120, 255)); img.alpha_composite(s.resize((s.width * sc, s.height * sc), Image.NEAREST), (110, y)); y += s.height * sc + 8
        img.save(os.path.join(ROOT, 'shots', 'handdrawn_preview.png'))

if __name__ == '__main__':
    build('preview' in sys.argv)
