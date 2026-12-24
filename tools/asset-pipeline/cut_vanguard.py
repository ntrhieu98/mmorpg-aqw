"""Cuts the vanguard picture into overlapping rig layers.
usage: python cut_vanguard.py <apps/client dir> [debug dir]
Writes public/assets/heroes/vanguard_rig_{diffuse,mask}.png and src/spine/rigs/vanguard-rig.ts."""
import json, sys, os
import numpy as np
from PIL import Image, ImageDraw

KEY = 'vanguard'
app = sys.argv[1]
debug = sys.argv[2] if len(sys.argv) > 2 else None
heroes = f'{app}/public/assets/heroes'
D = np.array(Image.open(f'{heroes}/{KEY}_diffuse.png').convert('RGBA'))
M = np.array(Image.open(f'{heroes}/{KEY}_mask.png').convert('RGBA'))
H, W = D.shape[:2]

def poly(pts):
    im = Image.new('1', (W, H), 0)
    ImageDraw.Draw(im).polygon(pts, fill=1, outline=1)
    return np.array(im)

# Ownership polygons, front-most first: a visible pixel belongs to the first one containing it.
OWN = [
    ('pauldronL', [(150,135),(165,100),(190,82),(208,73),(226,80),(236,105),(226,125),(222,145),(215,154),(205,166),(190,173),(162,169),(153,152)]),
    ('forearmL', [(142,195),(148,188),(170,184),(178,195),(190,208),(197,235),(197,250),(192,262),(188,282),(192,292),(188,303),(178,309),(166,304),(156,292),(153,270),(148,242),(143,215)]),
    ('sword', [(114,252),(126,247),(190,284),(212,261),(225,261),(226,274),(213,292),(236,301),(316,346),(396,395),(423,411),(440,437),(420,436),(385,426),(325,395),(240,343),(202,319),(190,342),(176,343),(175,329),(188,305),(130,272),(115,259)]),
    ('upperArmL', [(155,170),(216,153),(214,176),(202,198),(196,214),(178,200),(166,190),(158,186)]),
    ('pauldronR', [(299,86),(322,90),(345,112),(352,145),(348,172),(338,188),(321,190),(316,165),(322,145),(312,122),(300,104)]),
    ('shieldArm', [(320,188),(343,170),(381,162),(392,180),(429,244),(418,260),(397,306),(376,327),(352,343),(336,346),(331,328),(342,300),(340,288),(342,268),(330,240),(318,205)]),
    ('footL', [(166,459),(183,456),(204,462),(208,482),(202,500),(188,509),(162,507),(153,492),(157,476)]),
    ('shinL', [(194,354),(222,339),(233,350),(238,374),(232,394),(227,420),(211,442),(208,466),(186,458),(164,468),(174,448),(181,420),(177,390),(187,378),(187,362)]),
    ('footR', [(292,454),(306,458),(320,470),(340,454),(356,465),(370,479),(369,493),(346,498),(318,494),(291,486),(289,470)]),
    ('shinR', [(314,344),(330,335),(342,356),(340,376),(332,386),(334,420),(337,445),(348,456),(320,470),(302,466),(290,455),(296,420),(283,396),(300,384),(306,364)]),
    ('body', [(222,0),(322,0),(322,86),(300,92),(318,125),(322,145),(318,188),(332,245),(340,300),(338,345),(325,372),(300,388),(285,406),(262,382),(246,345),(232,342),(222,336),(196,345),(192,336),(205,300),(215,245),(224,222),(222,190),(212,160),(226,130),(236,105),(230,85),(225,40)]),
    ('body', [(228,384),(256,378),(268,392),(262,432),(232,434)]),  # cape tip between the legs stays put
    ('thighL', [(196,310),(245,310),(240,362),(232,385),(194,380),(192,345)]),
]
# Back-to-front.
DRAW = ['cape','thighR','footR','shinR','thighL','footL','shinL','body','shieldArm','pauldronR','upperArmL','sword','forearmL','pauldronL']

# The source cut-out left see-through slits inside the blade; close them so the sword stays solid when it moves.
blade = poly(dict(OWN)['sword'])
for _ in range(2):
    blade[1:-1, 1:-1] &= blade[:-2, 1:-1] & blade[2:, 1:-1] & blade[1:-1, :-2] & blade[1:-1, 2:]
holes = blade & (D[..., 3] < 255)
alpha = D[..., 3:4] / 255.0
D[..., :3][holes] = (D[..., :3] * alpha + np.array((150, 170, 184)) * (1 - alpha))[holes]
D[..., 3][holes] = 255
M[holes] = (0, 0, 0, 255)

owner = np.full((H, W), '', dtype=object)
opaque = D[..., 3] > 0
for name, pts in OWN:
    owner[poly(pts) & opaque & (owner == '')] = name
rest = opaque & (owner == '')
xs = np.arange(W)[None, :].repeat(H, 0)
ys0 = np.arange(H)[:, None].repeat(W, 1)

def grow(a, n):
    for _ in range(n):
        a = a | np.roll(a, 1, 0) | np.roll(a, -1, 0) | np.roll(a, 1, 1) | np.roll(a, -1, 1)
    return a

# The blade's soft edge sits just outside its outline; left behind it would float where the sword used to be.
fringe = rest & grow(owner == 'sword', 4) & (xs > 316)
owner[fringe] = 'sword'
rest &= ~fringe
capeSide = (xs < 268) & (ys0 >= 122)
owner[rest & capeSide] = 'cape'
owner[rest & ~capeSide] = 'body'
# Scraps the sword polygon swept up off the skirt along the blade (cloth and trim are mask R/G, the guard is not).
red, green, blue = M[..., 0] > 127, M[..., 1] > 127, M[..., 2] > 127
armour = red & ~blue | green & ~red & ~blue
owner[(owner == 'sword') & (xs > 232) & armour] = 'body'
owner[(owner == 'sword') & (xs >= 205) & (xs <= 232) & (ys0 > 262) & red & ~green & ~blue] = 'body'
# The pommel's dark red surround is cape lining.
lining = (D[..., 0] > 40) & (D[..., 0] < 130) & (D[..., 1] < 45) & (D[..., 2] < 55)
owner[(owner == 'sword') & (xs < 150) & lining] = 'cape'
# Thin slivers of the cape layer beside the rear leg are that leg's own outline.
cape = owner == 'cape'
thin = cape & ~grow(~grow(~cape, 5), 5) & grow((owner == 'shinL') | (owner == 'footL'), 9)
owner[thin & (ys0 < 455)] = 'shinL'
owner[thin & (ys0 >= 455)] = 'footL'
print('thin cape pixels', int(thin.sum()))

# Stray bits outside every polygon would float on their own: give small islands to the neighbour they touch.
for name in DRAW:
    todo = owner == name
    while todo.any():
        y0, x0 = map(int, np.argwhere(todo)[0])
        todo[y0, x0] = False
        island, stack, near = [(y0, x0)], [(y0, x0)], {}
        while stack:
            y, x = stack.pop()
            for ny, nx in ((y-1,x), (y+1,x), (y,x-1), (y,x+1), (y-1,x-1), (y+1,x+1), (y-1,x+1), (y+1,x-1)):
                if not (0 <= ny < H and 0 <= nx < W):
                    continue
                if todo[ny, nx]:
                    todo[ny, nx] = False; island.append((ny, nx)); stack.append((ny, nx))
                elif owner[ny, nx] not in ('', name, 'sword'):
                    near[owner[ny, nx]] = near.get(owner[ny, nx], 0) + 1
        if len(island) < 400 and near:
            best = max(near, key=near.get)
            for y, x in island:
                owner[y, x] = best

# Small pale/gold slivers inside the red lining are outline scraps of whatever lies over the cape: paint them
# as lining. Blobs are measured whole, so the cape's long pale outer edge is never clipped into a small one.
pale = (owner == 'cape') & ((D[..., 0] >= 130) | (D[..., 1] >= 45))
slivers = []
while pale.any():
    y0, x0 = map(int, np.argwhere(pale)[0])
    pale[y0, x0] = False
    blob, stack = [(y0, x0)], [(y0, x0)]
    while stack:
        y, x = stack.pop()
        for ny in (y-1, y, y+1):
            for nx in (x-1, x, x+1):
                if 0 <= ny < H and 0 <= nx < W and pale[ny, nx]:
                    pale[ny, nx] = False; blob.append((ny, nx)); stack.append((ny, nx))
    ys_, xs_ = np.array(blob).T
    if len(blob) < 300 and xs_.min() > 130 and ys_.max() < 340:
        D[ys_, xs_, :3] = D[235, 205, :3]; M[ys_, xs_] = M[235, 205]
        slivers.append((int(xs_.min()), int(ys_.min()), len(blob)))
print('lining slivers', tuple(D[235, 205]), len(slivers), slivers)

# Hidden paint: (extra polygons, source, underlap px). Source: a mirror direction, a picture pixel to stamp
# flat (mask included), or 'flat' for the dark under-cloth colour.
FILL = {
    'cape':      ([[(215,120),(262,125),(262,400),(232,400),(180,385),(150,330),(128,312),(110,285),(118,240),(150,185),(180,160)]], (205,235), 5),
    'thighR':    ([[(288,285),(314,285),(320,350),(316,385),(300,390),(294,340)]], 'flat', 4),
    'thighL':    ([[(212,285),(250,285),(238,362),(230,385),(196,382),(200,340)]], 'flat', 4),
    'shinR':     ([[(308,358),(330,350),(340,374),(334,392),(302,392)]], 'flat', 3),
    'shinL':     ([[(196,352),(224,340),(234,356),(232,380),(194,380)]], (0,1), 4),
    'footR':     ([[(296,448),(342,448),(346,468),(300,470)]], (0,1), 3),
    'footL':     ([[(170,450),(202,452),(204,470),(168,472)]], (0,1), 3),
    'body':      ([[(222,235),(318,235),(336,300),(334,345),(322,368),(296,385),(262,380),(246,342),(222,338),(206,320),(212,270)],
                   [(296,120),(332,170),(338,250),(300,250)]], (0,1), 4),
    'shieldArm': ([[(318,190),(345,175),(345,340),(326,320),(322,250)]], (1,0), 4),
    'upperArmL': ([[(180,152),(212,148),(212,175),(188,200),(168,188),(170,168)]], 'flat', 4),
    'sword':     ([[(142,262),(156,268),(200,286),(196,304),(178,298),(140,276)]], (0.89,0.45), 2),
    'forearmL':  ([], (0,1), 3),
}

def dilate(a, n):
    for _ in range(n):
        b = a.copy()
        b[1:] |= a[:-1]; b[:-1] |= a[1:]; b[:, 1:] |= a[:, :-1]; b[:, :-1] |= a[:, 1:]
        a = b
    return a

def mirror_source(own, x, y, d):
    """Reflects (x, y) across the nearest edge of the layer's own pixels along +-d."""
    inside = lambda px, py: 0 <= px < W and 0 <= py < H and own[py, px]
    for k in range(1, 140):
        for s in (1, -1):
            ex, ey = round(x + s*k*d[0]), round(y + s*k*d[1])
            if inside(ex, ey):
                for back in range(k + 2, 0, -1):
                    qx, qy = round(ex + s*back*d[0]), round(ey + s*back*d[1])
                    if inside(qx, qy) and D[qy, qx, 3] == 255:
                        return qx, qy
                return ex, ey
    return None

layers = {}
for i, name in enumerate(DRAW):
    own = owner == name
    d = np.where(own[..., None], D, 0).astype(np.uint8)
    m = np.where(own[..., None], M, 0).astype(np.uint8)
    filled = np.zeros((H, W), bool)
    if name in FILL:
        polys, direction, under = FILL[name]
        # Only paint where a later-drawn layer is fully opaque, so the rest pose is unchanged.
        later = np.isin(owner, DRAW[i+1:]) & (D[..., 3] >= 200)
        want = dilate(own, under)
        for p in polys:
            want |= poly(p)
        want &= later & ~own
        solid = own & (D[..., 3] == 255)
        if len(direction) == 2 and abs(direction[0]) <= 1:
            direction = np.array(direction, float) / np.hypot(*direction)
        for y, x in zip(*np.nonzero(want)):
            if isinstance(direction, str):
                d[y, x] = (43, 37, 50, 255); m[y, x] = 0
            elif abs(direction[0]) > 1:
                d[y, x] = D[direction[1], direction[0]]; m[y, x] = M[direction[1], direction[0]]
                d[y, x, 3] = 255
            else:
                src = mirror_source(solid, x, y, direction)
                if src is None:
                    continue
                d[y, x] = D[src[1], src[0]]; m[y, x] = M[src[1], src[0]]
                d[y, x, 3] = 255
            filled[y, x] = True
        # Ink line where painted fill forms the layer's own silhouette.
        have = d[..., 3] > 0
        edge = filled & dilate(~have, 2)
        d[edge] = (48, 16, 22, 255); m[edge] = 0
    layers[name] = (d, m, filled)

# Gate: stacking the layers in draw order must give back the original picture.
cd = np.zeros_like(D); cm = np.zeros_like(M)
for name in DRAW:
    d, m, _ = layers[name]
    on = d[..., 3] > 0
    cd[on] = d[on]; cm[on] = m[on]
assert np.array_equal(cd[opaque], D[opaque]), 'rest diffuse differs'
assert np.array_equal(cm[opaque], M[opaque]), 'rest mask differs'

# Shelf-pack the cropped layers; both atlases share the layout so the mask stays pixel-aligned.
PAD, AW = 4, 768
boxes = {}
for n in DRAW:
    ys, xx = np.nonzero(layers[n][0][..., 3])
    boxes[n] = (xx.min(), ys.min(), xx.max() + 1 - xx.min(), ys.max() + 1 - ys.min())
place = {}; cx = cy = shelf = PAD
shelf = 0
for n in sorted(DRAW, key=lambda n: -boxes[n][3]):
    w, h = int(boxes[n][2]), int(boxes[n][3])
    if cx + w + PAD > AW:
        cx = PAD; cy += shelf + PAD; shelf = 0
    place[n] = (cx, cy); cx += w + PAD; shelf = max(shelf, h)
AH = cy + shelf + PAD
ad = np.zeros((AH, AW, 4), np.uint8); am = np.zeros((AH, AW, 4), np.uint8)
quads = {}
for n in DRAW:
    x, y, w, h = map(int, boxes[n]); px, py = place[n]
    ad[py:py+h, px:px+w] = layers[n][0][y:y+h, x:x+w]
    am[py:py+h, px:px+w] = layers[n][1][y:y+h, x:x+w]
    quads[n] = [x, y, w, h, px, py]
Image.fromarray(ad).save(f'{heroes}/{KEY}_rig_diffuse.png', optimize=True)
Image.fromarray(am).save(f'{heroes}/{KEY}_rig_mask.png', optimize=True)

# Joints in picture pixels: name, parent, x, y. Order matters (parents first).
BONES = [
    ('root', None, 252, 491), ('hips', 'root', 265, 265), ('torso', 'hips', 265, 232), ('head', 'torso', 272, 98), ('hair', 'head', 268, 50),
    ('capeA', 'torso', 215, 140), ('capeB', 'capeA', 160, 235), ('capeC', 'capeB', 100, 310),
    ('upperArmL', 'torso', 195, 148), ('forearmL', 'upperArmL', 166, 192), ('sword', 'forearmL', 173, 292),
    ('shieldArm', 'torso', 328, 165),
    ('thighL', 'hips', 232, 290), ('shinL', 'thighL', 213, 368), ('footL', 'root', 186, 462),
    ('thighR', 'hips', 305, 290), ('shinR', 'thighR', 318, 366), ('footR', 'root', 320, 462),
]
# Skinning: rigid layers name one bone; bent layers blend along an axis through [position, bone] stops.
SKIN = {
    'cape': {'axis': [-0.59, 0.81], 'stops': [[20,'torso'],[75,'capeA'],[150,'capeB'],[225,'capeC']]},
    'body': {'axis': [0, 1], 'stops': [[24,'hair'],[56,'head'],[90,'head'],[112,'torso'],[222,'torso'],[262,'hips']]},
    'pauldronL': 'torso', 'pauldronR': 'torso',
}
# axis positions are dot(pixel, axis) measured from the first joint of the chain
SKIN['cape']['origin'] = [225, 130]
SKIN['body']['origin'] = [0, 0]

def num(v):
    return int(v)

ts = ['// Generated by anim-work/cut_vanguard.py: joints, atlas rectangles and skinning of the vanguard rig.',
      "import type { RigData } from '../skeleton.js';", '',
      'export const VANGUARD_RIG: RigData = {',
      f"  diffuse: '/assets/heroes/{KEY}_rig_diffuse.png',",
      f"  mask: '/assets/heroes/{KEY}_rig_mask.png',",
      f'  width: {W},', f'  height: {H},', '  bones: [']
for n, p, x, y in BONES:
    ts.append(f"    ['{n}', {'null' if p is None else repr(p)}, {x}, {y}],")
ts += ['  ],', '  // Back to front: [x, y, w, h] in the picture, then [x, y] in the atlas.', '  layers: [']
for n in DRAW:
    x, y, w, h, px, py = quads[n]
    skin = SKIN.get(n, n)
    if isinstance(skin, str):
        s = repr(skin)
    else:
        stops = ', '.join(f"[{a}, '{b}']" for a, b in skin['stops'])
        s = f"{{ origin: [{skin['origin'][0]}, {skin['origin'][1]}], axis: [{skin['axis'][0]}, {skin['axis'][1]}], stops: [{stops}] }}"
    ts.append(f"    {{ src: [{x}, {y}, {w}, {h}], at: [{px}, {py}], skin: {s} }}, // {n}")
ts += ['  ],', '};', '']
open(f'{app}/src/spine/rigs/{KEY}-rig.ts', 'w', newline='\n').write('\n'.join(ts))

if debug:
    pal = [(230,25,75),(60,180,75),(255,225,25),(0,130,200),(245,130,48),(145,30,180),(70,240,240),(240,50,230),(210,245,60),(250,190,212),(0,128,128),(220,190,255),(170,110,40),(128,0,0)]
    o = np.zeros((H, W, 3), np.uint8) + 40
    for i, n in enumerate(DRAW):
        o[owner == n] = pal[i]
    a = (D[..., 3:] / 255.0)
    vis = np.where(opaque[..., None], 0.55*o + 0.45*D[..., :3], o).astype(np.uint8)
    Image.fromarray(vis).resize((W*3, H*3), Image.NEAREST).save(f'{debug}/owner.png')
    # Each layer on its own, painted fill visible.
    sheet = Image.new('RGBA', (W*7, H*2), (90,110,130,255))
    for i, n in enumerate(DRAW):
        sheet.alpha_composite(Image.fromarray(layers[n][0]), ((i % 7)*W, (i // 7)*H))
    sheet.save(f'{debug}/layers.png')
    for n in ('body', 'cape'):
        bg = Image.new('RGBA', (W, H), (0,200,90,255)); bg.alpha_composite(Image.fromarray(layers[n][0]))
        bg.resize((W*3, H*3), Image.NEAREST).crop((540, 660, 1140, 1260)).save(f'{debug}/layer_{n}.png')
print('atlas', AW, AH)
