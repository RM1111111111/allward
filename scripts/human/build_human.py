"""
Builds the human figure used by the gym exercise demonstrations.

Source: the MakeHuman base mesh, skeleton, skin weights and body-shape targets,
released under CC0 1.0 (public domain) by the MakeHuman project
(https://github.com/makehumancommunity/makehuman, commit pinned below).

What it does:
  1. Shapes the neutral base mesh into a young, muscular man (MakeHuman targets).
  2. Reduces the 163-bone skeleton to 34 bones the demos drive.
  3. Gives the torso and limbs a finer surface (curved midpoints, averaged weights).
  4. Smooths the face into a clean mannequin head and the shorts area into fabric.
  5. Marks the shorts and every muscle group as soft per-vertex regions.
  6. Carves shallow grooves where muscles meet (six-pack, chest, shoulders, thighs...).
  7. Bakes soft crevice shading per vertex.
  8. Packs it all into src/features/gym/human/humanModel.ts (base64, ~1.1 MB).

Run: python3 scripts/human/build_human.py [cache_dir]
(downloads the assets into cache_dir on first run; needs numpy).
"""
import base64, json, math, os, struct, sys, urllib.request
import numpy as np

COMMIT = 'a8bc2d54ff0ac92e78ff71431b1023eda42bf482'
BASE = f'https://raw.githubusercontent.com/makehumancommunity/makehuman/{COMMIT}/makehuman/data/'
FILES = {
    'base.obj': '3dobjs/base.obj',
    'default.mhskel': 'rigs/default.mhskel',
    'default_weights.mhw': 'rigs/default_weights.mhw',
    'male.target': 'targets/macrodetails/caucasian-male-young.target',
    'muscle-lean.target': 'targets/macrodetails/universal-male-young-maxmuscle-minweight.target',
    'muscle-avg.target': 'targets/macrodetails/universal-male-young-maxmuscle-averageweight.target',
    'height.target': 'targets/macrodetails/height/male-young-maxmuscle-minweight-maxheight.target',
    'muscle-heavy.target': 'targets/macrodetails/universal-male-young-maxmuscle-maxweight.target',
    'ideal.target': 'targets/macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions.target',
}
# Shape details that build a strong, muscular (not bulky-fat) physique.
# name -> weight; each file is targets/<group>/<name>.target
SHAPE = {
    'measure/measure-shoulder-dist-incr': 0.6,
    'measure/measure-bust-circ-incr': 0.5,
    'measure/measure-frontchest-dist-incr': 0.3,
    'measure/measure-upperarm-circ-incr': 0.9,
    'measure/measure-thigh-circ-incr': 0.2,
    'measure/measure-calf-circ-incr': 0.4,
    'measure/measure-waist-circ-decr': 0.5,
    'measure/measure-neck-circ-incr': 0.45,
    'torso/torso-vshape-incr': 0.7,
    'torso/torso-muscle-dorsi-incr': 0.8,
    'torso/torso-muscle-pectoral-incr': 0.8,
    'stomach/stomach-pregnant-decr': 0.5,
    'buttocks/buttocks-volume-incr': 0.3,
}
for side in ('l', 'r'):
    SHAPE.update({
        f'armslegs/{side}-upperarm-muscle-incr': 0.9, f'armslegs/{side}-lowerarm-muscle-incr': 0.8,
        f'armslegs/{side}-upperleg-muscle-incr': 0.5, f'armslegs/{side}-lowerleg-muscle-incr': 0.6,
        f'armslegs/{side}-upperarm-fat-decr': 0.6, f'armslegs/{side}-upperleg-fat-decr': 0.5,
    })
for k in SHAPE:
    FILES[k.replace('/', '__') + '.target'] = f'targets/{k}.target'
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
CACHE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '.cache')
DEBUG_JSON = os.environ.get('HUMAN_DEBUG_JSON')

os.makedirs(CACHE, exist_ok=True)
for name, rel in FILES.items():
    dest = os.path.join(CACHE, name)
    if not os.path.exists(dest):
        print('downloading', rel)
        urllib.request.urlretrieve(BASE + rel, dest)

def path(n): return os.path.join(CACHE, n)

# ── Mesh ──────────────────────────────────────────────────────────────────────
verts, groups, g = [], {}, None
for line in open(path('base.obj')):
    if line.startswith('v '): verts.append([float(x) for x in line.split()[1:4]])
    elif line.startswith('g '): g = line.split()[1]
    elif line.startswith('f '):
        groups.setdefault(g, []).append([int(t.split('/')[0]) - 1 for t in line.split()[1:]])
V = np.array(verts)

def target(name, w):
    for line in open(path(name)):
        if line[0] in '#\n': continue
        i, x, y, z = line.split()
        V[int(i)] += w * np.array([float(x), float(y), float(z)])

target('male.target', 1.0)
target('muscle-lean.target', 1.0)
target('muscle-avg.target', 0.7)
target('height.target', 0.25)
target('muscle-heavy.target', float(os.environ.get('HUMAN_HEAVY', '0.1')))
target('ideal.target', 0.6)
SHAPE_GAIN = float(os.environ.get('HUMAN_SHAPE', '1'))
for k, w in SHAPE.items():
    target(k.replace('/', '__') + '.target', w * SHAPE_GAIN)

sk = json.load(open(path('default.mhskel')))
JOINT = {k: V[v].mean(axis=0) for k, v in sk['joints'].items()}
def head(b): return JOINT[sk['bones'][b]['head']]
def tail(b): return JOINT[sk['bones'][b]['tail']]

body = groups['body']
used = sorted({i for f in body for i in f})
remap = {o: n for n, o in enumerate(used)}
faces = [[remap[i] for i in f] for f in body]
nv = len(used)
P = V[used].copy()
tris = []
for f in faces:
    tris += [f[0], f[1], f[2]] + ([f[0], f[2], f[3]] if len(f) == 4 else [])
T = np.array(tris).reshape(-1, 3)

nb = [set() for _ in range(nv)]
for f in faces:
    for a in range(len(f)):
        nb[f[a]].add(f[a - 1]); nb[f[a]].add(f[(a + 1) % len(f)])
NB = [np.array(sorted(n)) for n in nb]
def neighbour_mean(X):
    return np.array([X[n].mean(axis=0) for n in NB])

# ── Skin weights, reduced to the bones the demos drive ───────────────────────
def drive_of(b):
    if b in ('root', 'pelvis.L', 'pelvis.R'): return 'hips'
    if b.startswith('spine'): return b
    if b.startswith('breast'): return 'spine02'
    if b.startswith('neck'): return 'neck'
    s = b[-2:] if b[-2:] in ('.L', '.R') else ''
    base = b[:-2] if s else b
    if base == 'clavicle': return 'clavicle' + s
    if base == 'shoulder01': return 'shoulder' + s
    if base.startswith('upperarm'): return 'upperArm' + s
    if base == 'lowerarm02': return 'forearmTwist' + s
    if base.startswith('lowerarm'): return 'forearm' + s
    if base in ('wrist',) or base.startswith('metacarpal'): return 'hand' + s
    if base.startswith('finger1-'): return 'thumb' + s
    if base.startswith('finger') and base.endswith('-1'): return 'fingers' + s
    if base.startswith('finger') and base.endswith('-2'): return 'fingerTips' + s
    if base.startswith('finger'): return 'fingerEnds' + s
    if base.startswith('upperleg'): return 'thigh' + s
    if base.startswith('lowerleg'): return 'shin' + s
    if base == 'foot' or base.startswith('toe'): return 'foot' + s
    return 'head'  # every face, jaw, eye and tongue bone

def mean(points): return np.mean(points, axis=0)
DRIVE = [  # name, parent, pivot (rest position the bone turns about)
    ('hips', None, head('pelvis.L') * [0, 1, 1]),
    ('spine05', 'hips', head('spine05')), ('spine04', 'spine05', head('spine04')),
    ('spine03', 'spine04', head('spine03')), ('spine02', 'spine03', head('spine02')),
    ('spine01', 'spine02', head('spine01')), ('neck', 'spine01', head('neck01')), ('head', 'neck', head('head')),
]
for s in ('.L', '.R'):
    DRIVE += [
        ('clavicle' + s, 'spine01', head('clavicle' + s)), ('shoulder' + s, 'clavicle' + s, head('shoulder01' + s)),
        ('upperArm' + s, 'shoulder' + s, head('upperarm01' + s)), ('forearm' + s, 'upperArm' + s, head('lowerarm01' + s)),
        # The far half of the forearm takes part of the wrist's turn, as the radius does.
        ('forearmTwist' + s, 'forearm' + s, head('lowerarm02' + s)),
        ('hand' + s, 'forearm' + s, head('wrist' + s)),
        ('thumb' + s, 'hand' + s, head('finger1-2' + s)),
        ('fingers' + s, 'hand' + s, mean([head(f'finger{k}-1{s}') for k in range(2, 6)])),
        ('fingerTips' + s, 'fingers' + s, mean([head(f'finger{k}-2{s}') for k in range(2, 6)])),
        ('fingerEnds' + s, 'fingerTips' + s, mean([head(f'finger{k}-3{s}') for k in range(2, 6)])),
        ('thigh' + s, 'hips', head('upperleg01' + s)), ('shin' + s, 'thigh' + s, head('lowerleg01' + s)),
        ('foot' + s, 'shin' + s, head('foot' + s)),
    ]
DIDX = {d[0]: i for i, d in enumerate(DRIVE)}

Wraw = json.load(open(path('default_weights.mhw')))['weights']
acc = [dict() for _ in range(nv)]
boneW = {}  # original bone -> per-vertex weights (for regions)
for bn, lst in Wraw.items():
    arr = np.zeros(nv)
    for vi, w in lst:
        if vi in remap:
            arr[remap[vi]] = w
            k = DIDX[drive_of(bn)]
            acc[remap[vi]][k] = acc[remap[vi]].get(k, 0) + w
    boneW[bn] = arr
def wsum(*names):
    out = np.zeros(nv)
    for n in names:
        if n in boneW: out += boneW[n]
    return out
# ── Finer surface on the torso and limbs ─────────────────────────────────────
# The base mesh is about 2 cm per triangle on the torso: too coarse to carve a
# six-pack. Split those triangles in four, placing each new point on a smooth
# curve between its two neighbours (so the surface stays round), and give it
# the average of their skin weights. Neighbouring triangles split in two so
# there are no cracks.
def vnormals(X, TT):
    fn = np.cross(X[TT[:, 1]] - X[TT[:, 0]], X[TT[:, 2]] - X[TT[:, 0]])
    Nn = np.zeros_like(X)
    for k in range(3): np.add.at(Nn, TT[:, k], fn)
    return Nn / (np.linalg.norm(Nn, axis=1)[:, None] + 1e-9)
if os.environ.get('HUMAN_SUBDIV', '1') == '1':
    trunk = ('hips', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck')
    limbs = ('clavicle', 'shoulder', 'upperArm', 'forearm', 'thigh', 'shin')
    fineW = wsum(*[b for b in boneW if drive_of(b) in trunk or drive_of(b).startswith(limbs)])
    pick = (fineW > 0.5)[T].all(axis=1)
    def ek(a, b): return (a, b) if a < b else (b, a)
    def edges(t): return [ek(t[0], t[1]), ek(t[1], t[2]), ek(t[2], t[0])]
    split = set()
    for t in T[pick]: split.update(edges(t))
    changed = True
    while changed:  # a triangle with two split edges gets its third split too
        changed = False
        for t in T:
            es = edges(t)
            if sum(e in split for e in es) == 2: split.update(es); changed = True
    N0 = vnormals(P, T)
    keys = sorted(split)
    EA = np.array([k[0] for k in keys]); EB = np.array([k[1] for k in keys])
    d = P[EB] - P[EA]
    proj = lambda nrm: np.einsum('ij,ij->i', d, nrm)[:, None] * nrm
    newP = (P[EA] + P[EB]) / 2 + (proj(N0[EB]) - proj(N0[EA])) / 8
    mid = {k: nv + i for i, k in enumerate(keys)}
    for a, b in keys:
        acc.append({k: (acc[a].get(k, 0) + acc[b].get(k, 0)) / 2 for k in set(acc[a]) | set(acc[b])})
    for bn in boneW: boneW[bn] = np.concatenate([boneW[bn], (boneW[bn][EA] + boneW[bn][EB]) / 2])
    P = np.concatenate([P, newP])
    out_t = []
    for t in T:
        es = edges(t); c = [e in split for e in es]
        if not any(c): out_t.append(t); continue
        if all(c):
            a, b, cc = t; mab, mbc, mca = mid[es[0]], mid[es[1]], mid[es[2]]
            out_t += [[a, mab, mca], [mab, b, mbc], [mca, mbc, cc], [mab, mbc, mca]]
            continue
        r = c.index(True)  # one split edge: rotate it to (t0, t1)
        t0, t1, t2 = t[r], t[(r + 1) % 3], t[(r + 2) % 3]
        m = mid[ek(t0, t1)]
        out_t += [[t0, m, t2], [m, t1, t2]]
    T = np.array(out_t)
    nv = len(P)
    nb = [set() for _ in range(nv)]
    for t in T:
        for k in range(3): nb[t[k]].update((t[k - 1], t[(k + 1) % 3]))
    NB = [np.array(sorted(n)) for n in nb]
    print('finer surface:', len(keys), 'new points')

skin_i = np.zeros((nv, 4), dtype=np.uint8); skin_w = np.zeros((nv, 4), dtype=np.uint8)
for i, a in enumerate(acc):
    top = sorted(a.items(), key=lambda kv: -kv[1])[:4]
    tot = sum(w for _, w in top) or 1
    q = [int(round(255 * w / tot)) for _, w in top]
    if q: q[0] += 255 - sum(q)
    for k, ((b, _), w) in enumerate(zip(top, q)):
        skin_i[i, k] = b; skin_w[i, k] = w

# ── Mannequin head and fabric shorts (smoothing) ─────────────────────────────
faceW = wsum(*[b for b in Wraw if drive_of(b) == 'head'])
def smooth(mask, iters, k=0.6):
    global P
    for _ in range(iters):
        P += (neighbour_mean(P) - P) * (k * mask)[:, None]

smooth(np.clip((faceW - 0.3) / 0.5, 0, 1), 14)

def normals(X):
    fn = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]])
    N = np.zeros_like(X)
    for k in range(3): np.add.at(N, T[:, k], fn)
    return N / (np.linalg.norm(N, axis=1)[:, None] + 1e-9)

def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def band(x, lo, hi, f): return sm(lo - f, lo + f, x) * (1 - sm(hi - f, hi + f, x))

# Limb coordinates: t along the bone (0 at the top joint, 1 at the bottom one) and
# angle round it (0 = front, +90 = outside, ±180 = back, -90 = inside).
def limb(a, b, front, side_sign):
    u = (b - a); L = np.linalg.norm(u); u = u / L
    f = front - u * np.dot(front, u); f /= np.linalg.norm(f)
    lat = np.cross(u, f)
    if np.dot(lat, [side_sign, 0, 0]) < 0: lat = -lat
    rel = P - a
    t = rel @ u / L
    r = rel - np.outer(rel @ u, u)
    th = np.degrees(np.arctan2(r @ lat, r @ f))
    return t, th, np.linalg.norm(r, axis=1)

x, y, z = P[:, 0], P[:, 1], P[:, 2]
ax = np.abs(x)
torsoW = wsum('root', 'pelvis.L', 'pelvis.R', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'breast.L', 'breast.R', 'clavicle.L', 'clavicle.R', 'neck01')
legW = {s: wsum('upperleg01' + s, 'upperleg02' + s) for s in ('.L', '.R')}
shinW = {s: wsum('lowerleg01' + s, 'lowerleg02' + s) for s in ('.L', '.R')}
uarmW = {s: wsum('upperarm01' + s, 'upperarm02' + s) for s in ('.L', '.R')}
farmW = {s: wsum('lowerarm01' + s, 'lowerarm02' + s) for s in ('.L', '.R')}
shW = {s: wsum('shoulder01' + s, 'clavicle' + s) for s in ('.L', '.R')}

def thigh_coords(s):
    g = 1 if s == '.L' else -1
    return limb(head('upperleg01' + s), head('lowerleg01' + s), np.array([0, 0, 1.0]), g)

def ring(t, w, g):
    """Angle round a limb's own outline (degrees; 0 = front, +90 = outside, +-180 = back),
    measured from the centre of its cross-section at each height, so it follows the flesh
    rather than the bone (which runs off-centre)."""
    sel = (w > 0.5) & (P[:, 0] * g > 0)
    bins = np.clip(np.floor(t * 50).astype(int), -10, 60)
    cx = np.zeros(nv); cz = np.zeros(nv)
    for b in np.unique(bins[sel]):
        k = sel & (bins == b)
        cx[bins == b] = P[k, 0].mean(); cz[bins == b] = P[k, 2].mean()
    return np.degrees(np.arctan2((P[:, 0] - cx) * g, P[:, 2] - cz))

# Shorts: from just under the navel to a third of the way down the thigh.
shorts = np.clip(torsoW * 3, 0, 1) * (1 - sm(3.3, 3.42, y)) * (ax < 2.4)
for s in ('.L', '.R'):
    t, th, _ = thigh_coords(s)
    shorts = np.maximum(shorts, sm(0.25, 0.5, legW[s] + torsoW) * (1 - sm(0.36, 0.39, t)) * (y < 3.4))
smooth(sm(0.3, 0.8, shorts) * 0.8, 6)
N = normals(P)
x, y, z = P[:, 0], P[:, 1], P[:, 2]
ax = np.abs(x)
nz = N[:, 2]; ny = N[:, 1]; nxo = N[:, 0] * np.sign(x + 1e-9)  # outward

# ── Muscle regions ───────────────────────────────────────────────────────────
M = {}
def put(name, val):
    M[name] = np.maximum(M.get(name, np.zeros(nv)), np.clip(val, 0, 1))

torso = sm(0.35, 0.6, torsoW + shW['.L'] + shW['.R']) * (ax < 2.3)
front = sm(0.1, 0.35, nz); back = sm(0.1, 0.35, -nz)
u = ax / 2.0
# Pectoralis major: a fan from the sternum and the inner collarbone to the upper arm.
# Lower border: low at the breastbone, sweeping up to the armpit. Outer border: the
# groove against the front deltoid, running down and out from the collarbone.
def pec_low(a): return 5.76 + 1.0 * np.clip(a / 2.05, 0, 1.2) ** 2.3
def pec_clav(a): return 7.5 - 0.12 * a
def pec_lat(yy): return 1.3 + np.clip(7.34 - yy, 0, 0.6) * (0.75 / 0.49)
pecLat = 1 - sm(pec_lat(y) - 0.05, pec_lat(y) + 0.07, ax)
put('chest', torso * front * band(ax, 0.15, 2.3, 0.05) * sm(pec_low(ax) - 0.06, pec_low(ax) + 0.06, y)
    * (1 - sm(pec_clav(ax) - 0.06, pec_clav(ax) + 0.06, y)) * pecLat)
# Rectus abdominis: two straps either side of the midline, from the pubis up to the
# ribs; the top follows the rib cage's arch, so it is highest at the breastbone.
put('abs', torso * sm(0.25, 0.5, nz) * (1 - sm(0.74, 0.82, ax)) * band(y, 3.42, 5.84 - 0.35 * np.clip(ax / 0.8, 0, 1) ** 2, 0.06))
put('obliques', torso * sm(-0.45, -0.2, nz) * band(ax, 0.86, 1.75, 0.06) * band(y, 3.55, 5.5 + 0.5 * sm(0.4, 0, nz), 0.08) * sm(-0.3, 0, nxo))
# Erector spinae: two columns either side of the spine's groove, narrowing as they rise.
put('lowerBack', torso * back * band(ax, 0.13, 0.86 - 0.28 * sm(4.2, 5.6, y), 0.05) * band(y, 3.42, 5.75, 0.08))
# Latissimus dorsi: a wing. Its inner edge runs from the mid-back (under the lower trapezius)
# down and out to the waist; its top edge rises from below the shoulder blade to the armpit;
# round the side it shows as a wedge under the armpit.
latTop = np.interp(ax, [0, 0.6, 1.2, 1.7, 2.1], [6.1, 6.22, 6.42, 6.78, 7.05])
latIn = 0.2 + 0.6 * np.clip((6.1 - y) / 1.7, 0, 1)
put('lats', torso * sm(-0.1, 0.15, -nz + 0.15 + 0.12 * sm(4.6, 6.4, y)) * band(ax, latIn, 2.25, 0.05) * sm(4.28, 4.44, y) * (1 - sm(latTop - 0.06, latTop + 0.06, y)))
# Trapezius: a kite from the base of the skull down to the twelfth thoracic vertebra, out to
# the tip of the shoulder at the level of the shoulder blade's spine.
trapW = np.interp(y, [4.9, 5.6, 6.4, 7.2, 7.65, 8.05, 8.5, 9.1], [0.0, 0.42, 0.95, 1.55, 1.85, 1.35, 0.62, 0.42])
diamond = ax < trapW
put('traps', torso * back * (1 - sm(trapW - 0.07, trapW + 0.05, ax)) * band(y, 4.9, 8.2, 0.06))
put('traps', sm(0.3, 0.6, torsoW + shW['.L'] + shW['.R']) * band(y, 7.5, 8.75, 0.06) * (1 - sm(1.75, 1.9, ax)) * sm(-0.2, 0.2, ny - nz) * (1 - sm(-0.05, 0.15, nz)) * sm(0.32, 0.42, ax))
# Upper back: the rhomboids between the shoulder blade and the spine (a parallelogram whose
# outer edge is the blade's slanted inner border) and infraspinatus / teres over the blade.
scapIn = 0.95 - 0.2 * np.clip((y - 6.1) / 1.3, 0, 1)
rhomb = band(ax, 0.2, scapIn, 0.05) * band(y, 6.1, 7.4, 0.07)
infra = 1 - sm(0.8, 1.05, np.hypot((ax - 1.32) / 0.62, (y - 6.72) / 0.55))
put('upperBack', torso * back * np.maximum(rhomb, infra))
put('glutes', sm(0.3, 0.6, torsoW + legW['.L'] + legW['.R']) * sm(0.05, 0.3, -nz) * band(y, 1.1, 3.3, 0.07) * band(ax, 0.1, 1.95, 0.05))
put('hipFlexors', torso * sm(0.2, 0.45, nz) * band(y, 1.75, 3.05, 0.07) * band(ax, 0.82, 1.5, 0.06))

for s in ('.L', '.R'):
    g = 1 if s == '.L' else -1
    side = (x * g) > 0
    t, _, _ = thigh_coords(s)
    lw = sm(0.3, 0.6, legW[s]) * side
    th = ring(t, legW[s], g)
    # Quadriceps: the inner teardrop (vastus medialis) reaches lowest, the outer head ends
    # higher, the middle (rectus femoris) narrows to the tendon above the kneecap.
    qEnd = np.interp(th, [-80, -55, -30, -5, 20, 50, 90], [0.8, 0.93, 0.91, 0.85, 0.85, 0.81, 0.7])
    qOut = 92 - 20 * sm(0.55, 0.85, t)
    put('quads', lw * sm(0.07, 0.13, t) * (1 - sm(qEnd - 0.025, qEnd + 0.025, t)) * band(th, -78, qOut, 7))
    # Adductors: the inner thigh, ending about two thirds of the way down.
    put('adductors', lw * band(t, 0.02, 0.6, 0.04) * band(th, -150, -80, 7))
    # Hamstrings: the back of the thigh between the adductors and the outer thigh's line,
    # narrowing near the knee into the inner (semitendinosus) and outer (biceps femoris)
    # cords either side of the knee's hollow.
    hEnd = np.where(th < 0, 0.9, 0.87)
    edge = np.where(th > 0, 118 + 16 * sm(0.6, 0.85, t), 148 + 8 * sm(0.6, 0.85, t))
    hollow = 1 - sm(0.66, 0.78, t) * (1 - sm(8, 16, 180 - np.abs(th)))
    put('hamstrings', lw * sm(0.11, 0.17, t) * (1 - sm(hEnd - 0.03, hEnd + 0.03, t)) * sm(edge - 6, edge + 6, np.abs(th)) * hollow)
    ts, _, _ = limb(head('lowerleg01' + s), head('foot' + s), np.array([0, 0, 1.0]), g)
    sw = sm(0.3, 0.6, shinW[s]) * side
    ths = ring(ts, shinW[s], g)
    # Calves: the two heads of gastrocnemius (the inner one bigger and reaching lower) meeting
    # the Achilles tendon in a curve, with soleus showing either side lower down.
    cEnd = np.interp(np.abs(ths), [95, 130, 165, 180], [0.42, 0.5, 0.56, 0.54]) + 0.07 * sm(-20, -100, ths)
    wide = 100 + 32 * sm(0.3, 0.6, ts)
    gas = sm(0.02, 0.07, ts) * (1 - sm(cEnd - 0.03, cEnd + 0.03, ts)) * sm(wide - 8, wide + 8, np.abs(ths))
    sol = band(ts, 0.4, 0.68 - 0.06 * sm(20, 100, ths), 0.06) * band(np.abs(ths), 88, 124, 9)
    put('calves', sw * np.maximum(gas, sol))
    # Arms: front of the upper arm is the side the elbow bends towards.
    sh, el, wr = head('upperarm01' + s), head('lowerarm01' + s), head('wrist' + s)
    ta, tha, ra = limb(sh, el, wr - el, g)
    aw = sm(0.3, 0.6, uarmW[s]) * side
    # Biceps: an oval belly, widest a little below halfway, narrowing to its tendon at the elbow.
    bw = 30 + 26 * np.sin(np.pi * np.clip((ta - 0.28) / 0.66, 0, 1)) ** 0.8
    put('biceps', aw * band(ta, 0.3, 0.9, 0.03) * band(tha + 3, -bw, bw, 8))
    # Triceps: the horseshoe on the back of the arm; the lower middle is flat tendon.
    put('triceps', aw * band(ta, 0.22, 0.9, 0.03) * sm(108 + 22 * sm(0.6, 0.9, ta), 124 + 22 * sm(0.6, 0.9, ta), np.abs(tha)))
    # Deltoid: the cap from the collarbone/shoulder blade to halfway down the upper arm.
    cap = sm(0.25, 0.5, uarmW[s] + wsum('shoulder01' + s)) * side * band(ta, -0.35, 0.44, 0.04) * (ra < 1.35) * (ax > 1.25)
    # The front deltoid stops at the groove where the chest begins.
    put('frontDelts', cap * band(tha, -95, 30, 10) * (1 - pecLat * front * (y > 6.6) * (ax < 2.15)))
    put('sideDelts', cap * band(tha, 30, 118, 10))
    put('rearDelts', cap * sm(118, 134, np.abs(tha)) * (tha > 0) + cap * sm(150, 165, np.abs(tha)))
    tf, thf, _ = limb(el, wr, sh - el, g)
    # Forearm muscles: bellies in the upper part, giving way to tendons towards the wrist
    # (the thumb-side brachioradialis runs lowest).
    _, thf2, _ = limb(el, wr, np.array([0, 0, 1.0]), g)
    fEnd = 0.6 + 0.1 * np.cos(np.radians(thf2 - 90)) ** 2
    put('forearms', sm(0.3, 0.6, farmW[s]) * side * sm(0.02, 0.07, tf) * (1 - sm(fEnd - 0.04, fEnd + 0.04, tf)))

if os.environ.get('HUMAN_DUMP'):
    tL, _, _ = thigh_coords('.L'); thL = ring(tL, legW['.L'], 1); tsL, _, _ = limb(head('lowerleg01.L'), head('foot.L'), np.array([0, 0, 1.0]), 1); thsL = ring(tsL, shinW['.L'], 1)
    np.savez(os.environ['HUMAN_DUMP'], P=P, N=N, t=tL, th=thL, ts=tsL, ths=thsL, leg=legW['.L'], shin=shinW['.L'], **{'M_' + k: v for k, v in M.items()})
# Smooth the regions over the surface. The renderer cuts each one at 0.5 per pixel,
# so outlines come out crisp and smooth whatever the mesh density.
for n in M:
    m = M[n]
    for _ in range(3): m = (m + np.array([m[k].mean() for k in NB])) / 2
    M[n] = m
names = sorted(M)

# ── Muscle definition (sculpted grooves) ─────────────────────────────────────
# Shallow grooves where muscles meet, carved into the surface so the lighting
# shows them: six-pack, chest line, sternum, shoulder caps, arm and thigh
# separations, calf split, spine. Depths are in model units (1 unit ≈ 9 cm).
DEF = float(os.environ.get('HUMAN_DEFINITION', '1'))
def gauss(d, w): return np.exp(-(d / w) ** 2)
def edge_of(m, w=0.17): return gauss(m - 0.5, w) * sm(0.02, 0.12, m)
D = np.zeros(nv)
def carve(v, depth): D[:] = np.maximum(D, np.clip(v, 0, 1) * depth)
A = sm(0.25, 0.6, M['abs'])
carve(A * gauss(x, 0.11), 0.095)                                   # linea alba
for yk, k in ((4.05, 0.7), (4.62, 1.0), (5.2, 1.0)):              # tendinous intersections
    carve(sm(0.1, 0.45, M['abs']) * gauss(y - yk, 0.1) * (1 - sm(0.55, 0.78, ax)), 0.11 * k)
carve(torso * front * gauss(ax - 0.8, 0.12) * band(y, 3.6, 5.75, 0.25), 0.085)  # outer abs edge
carve(torso * front * gauss(y - pec_low(ax), 0.13) * band(ax, 0.12, 2.0, 0.12), 0.095)  # lower pec
carve(torso * front * gauss(ax - pec_lat(y), 0.1) * band(y, 6.75, 7.4, 0.12), 0.07)  # deltopectoral groove
for k in range(3):                                                  # serratus anterior
    yk = 5.25 + 0.32 * k
    carve(torso * sm(-0.2, 0.15, nxo) * band(nz, -0.35, 0.75, 0.15) * band(ax, 1.45, 2.05, 0.08)
          * gauss(y - yk - 0.55 * (ax - 1.75), 0.07), 0.05)
carve(torso * front * gauss(x, 0.12) * band(y, 5.75, 7.35, 0.15), 0.06)  # sternum
carve(torso * back * gauss(x, 0.14) * band(y, 3.5, 7.4, 0.25), 0.075)   # spine
caps = np.maximum.reduce([M['frontDelts'], M['sideDelts'], M['rearDelts']])
carve(edge_of(caps) * (y < 8.0), 0.07)                             # deltoid outline
for s in ('.L', '.R'):                                               # deltoid heads, triceps heads
    g = 1 if s == '.L' else -1
    sh, el, wr = head('upperarm01' + s), head('lowerarm01' + s), head('wrist' + s)
    ta, tha, ra = limb(sh, el, wr - el, g)
    side = (x * g) > 0
    carve(caps * side * band(ta, 0.0, 0.36, 0.08) * (gauss(tha - 32, 9) + gauss(tha - 116, 10)), 0.035)
    aw = sm(0.3, 0.6, uarmW[s]) * side
    carve(aw * band(ta, 0.32, 0.72, 0.08) * gauss(np.abs(tha) - 150, 10) * (tha > 0), 0.04)  # lateral / long head
    carve(aw * band(ta, 0.62, 0.86, 0.05) * gauss(np.abs(tha) - 165, 22), 0.03)             # triceps tendon
carve(edge_of(M['biceps']), 0.05); carve(edge_of(M['triceps']), 0.045)
carve(edge_of(M['lats']) * (ax > 0.9), 0.04)
carve(edge_of(M['calves']), 0.05)
for s in ('.L', '.R'):
    g = 1 if s == '.L' else -1
    side = (x * g) > 0
    t, th, _ = thigh_coords(s)
    lw = sm(0.3, 0.6, legW[s]) * side * band(t, 0.2, 0.86, 0.06)
    carve(lw * gauss(th - 42, 11), 0.065)       # vastus lateralis / rectus femoris
    carve(lw * gauss(th + 32, 11), 0.055)       # rectus femoris / vastus medialis
    carve(lw * gauss(np.abs(th) - 104, 12), 0.05)  # outer thigh line (IT band)
    ts, ths, _ = limb(head('lowerleg01' + s), head('foot' + s), np.array([0, 0, 1.0]), g)
    carve(sm(0.3, 0.6, shinW[s]) * side * band(ts, 0.08, 0.42, 0.05) * gauss(np.abs(ths) - 180, 13), 0.05)  # calf heads
    carve(sm(0.3, 0.6, shinW[s]) * side * band(ts, 0.1, 0.85, 0.05) * gauss(ths - 25, 12), 0.035)  # shin edge
for _ in range(2): D = (D + np.array([D[n].mean() for n in NB])) / 2
D *= DEF * (1 - sm(0.2, 0.5, shorts)) * (1 - np.clip(faceW, 0, 1))
P -= N * D[:, None]
if DEBUG_JSON: print("carve max", D.max().round(3), "carved verts", int((D > 0.01).sum()))
N = normals(P)

# ── Crevice shading ──────────────────────────────────────────────────────────
cav = np.zeros(nv)
for R in (1, 2, 3):
    Q = P.copy()
    for _ in range(R * 3): Q = neighbour_mean(Q)
    cav += np.einsum('ij,ij->i', Q - P, N)
ao = np.clip(1 - np.maximum(cav, 0) * 3.5, 0.62, 1) * np.clip(1 + np.maximum(-cav, 0), 1, 1.08)
for _ in range(2): ao = (ao + np.array([ao[n].mean() for n in NB])) / 2

# ── Rest landmarks the pose solver aims at ───────────────────────────────────
land = {}
for s in ('.L', '.R'):
    land['hip' + s] = head('upperleg01' + s); land['knee' + s] = head('lowerleg01' + s)
    land['ankle' + s] = head('foot' + s); land['toe' + s] = mean([head(f'toe{k}-1{s}') for k in range(1, 6)])
    land['shoulder' + s] = head('upperarm01' + s); land['elbow' + s] = head('lowerarm01' + s)
    land['wrist' + s] = head('wrist' + s)
    knuck = mean([head(f'finger{k}-1{s}') for k in range(2, 6)])
    land['grip' + s] = (head('wrist' + s) + knuck) / 2
    land['index' + s] = head('finger2-1' + s); land['pinky' + s] = head('finger5-1' + s)
    land['fingerTip' + s] = mean([tail(f'finger{k}-3{s}') for k in range(2, 6)])
    fw = boneW['foot' + s] + sum(boneW[b] for b in boneW if b.startswith('toe') and b.endswith(s))
    on = np.nonzero(fw > 0.5)[0]
    low = on[P[on, 1] < head('foot' + s)[1] - 0.25]
    land['heel' + s] = P[low[np.argmin(P[low, 2])]]
    land['toeTip' + s] = P[on[np.argmax(P[on, 2])]]
land['hipC'] = (land['hip.L'] + land['hip.R']) / 2
land['shoulderC'] = (land['shoulder.L'] + land['shoulder.R']) / 2
land['neck'] = head('neck01'); land['headC'] = (head('head') + tail('head')) / 2; land['headTop'] = tail('head')
land['sole'] = np.array([0, P[:, 1].min(), 0])

# ── Pack ─────────────────────────────────────────────────────────────────────
POS_Q = 2500
chunks = []
def chunk(name, arr):
    b = arr.tobytes(); b += b'\0' * ((-len(b)) % 4)
    chunks.append((name, len(arr), b))
chunk('pos', np.round(P * POS_Q).astype('<i2').flatten())
chunk('nrm', np.round(N * 127).astype('i1').flatten())
chunk('idx', T.astype('<u2').flatten())
chunk('skinIndex', skin_i.flatten())
chunk('skinWeight', skin_w.flatten())
chunk('ao', np.round(np.clip(ao, 0, 1.0) * 255).astype('u1'))
soft = shorts.copy()
for _ in range(3): soft = (soft + np.array([soft[k].mean() for k in NB])) / 2
chunk('shorts', np.round(np.clip(soft, 0, 1) * 255).astype('u1'))
muscles = []
for n in names:
    on = np.nonzero(M[n] > 0.03)[0]
    chunk('m.' + n + '.i', on.astype('<u2')); chunk('m.' + n + '.v', np.round(M[n][on] * 255).astype('u1'))
    muscles.append(n)
blob = b''; layout = {}
for name, count, b in chunks:
    layout[name] = [len(blob), count]; blob += b
r4 = lambda v: [round(float(c), 4) for c in v]
meta = {
    'vertices': nv, 'triangles': len(T), 'posScale': 1 / POS_Q,
    'bones': [{'name': n, 'parent': DIDX[p] if p else -1, 'pivot': r4(pv)} for n, p, pv in DRIVE],
    'landmarks': {k: r4(v) for k, v in land.items()},
    'muscles': muscles, 'layout': layout,
}
out = os.path.join(ROOT, 'src', 'features', 'gym', 'human', 'humanModel.ts')
os.makedirs(os.path.dirname(out), exist_ok=True)
b64 = base64.b64encode(blob).decode()
with open(out, 'w') as f:
    f.write('// Generated by scripts/human/build_human.py — do not edit by hand.\n')
    f.write('// Body, skeleton and weights: MakeHuman assets, CC0 1.0 (public domain).\n')
    f.write('export const HUMAN_META = ' + json.dumps(meta, separators=(',', ':')) + ' as const;\n')
    f.write('export const HUMAN_DATA =\n')
    for i in range(0, len(b64), 4000):
        f.write(('  ' if i == 0 else '  + ') + json.dumps(b64[i:i + 4000]) + '\n')
    f.write(';\n')
print(nv, 'vertices', len(T), 'triangles', len(DRIVE), 'bones', len(blob) // 1024, 'KB binary', os.path.getsize(out) // 1024, 'KB file')
for n in names: print(f'  {n}: {int((M[n] > 0.5).sum())} vertices inside, {int((M[n] > 0.03).sum())} stored')
if DEBUG_JSON:
    json.dump({'pos': np.round(P, 4).flatten().tolist(), 'idx': T.flatten().tolist(), 'ao': np.round(ao, 3).tolist(),
               'shorts': np.round(shorts, 3).tolist(), 'muscles': {n: np.round(M[n], 3).tolist() for n in names}},
              open(DEBUG_JSON, 'w'), separators=(',', ':'))
