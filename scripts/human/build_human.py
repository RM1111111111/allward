"""
Builds the human figure used by the gym exercise demonstrations.

Source: the MakeHuman base mesh, skeleton, skin weights and body-shape targets,
released under CC0 1.0 (public domain) by the MakeHuman project
(https://github.com/makehumancommunity/makehuman, commit pinned below).

What it does:
  1. Shapes the neutral base mesh into a young, athletic man (MakeHuman targets).
  2. Smooths the face into a clean mannequin head and the shorts area into fabric.
  3. Reduces the 163-bone skeleton to 30 bones the demos drive.
  4. Bakes soft crevice shading (definition between muscles) per vertex.
  5. Marks the shorts and every muscle group as soft per-vertex regions.
  6. Packs it all into src/features/gym/human/humanModel.ts (base64, ~0.6 MB).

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
}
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
    if base.startswith('lowerarm'): return 'forearm' + s
    if base in ('wrist',) or base.startswith('metacarpal'): return 'hand' + s
    if base.startswith('finger1-'): return 'thumb' + s
    if base.startswith('finger') and base.endswith('-1'): return 'fingers' + s
    if base.startswith('finger'): return 'fingerTips' + s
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
        ('hand' + s, 'forearm' + s, head('wrist' + s)),
        ('thumb' + s, 'hand' + s, head('finger1-2' + s)),
        ('fingers' + s, 'hand' + s, mean([head(f'finger{k}-1{s}') for k in range(2, 6)])),
        ('fingerTips' + s, 'fingers' + s, mean([head(f'finger{k}-2{s}') for k in range(2, 6)])),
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

# ── Crevice shading ──────────────────────────────────────────────────────────
cav = np.zeros(nv)
for R in (1, 2, 3):
    Q = P.copy()
    for _ in range(R * 3): Q = neighbour_mean(Q)
    cav += np.einsum('ij,ij->i', Q - P, N)
ao = np.clip(1 - np.maximum(cav, 0) * 3.5, 0.62, 1) * np.clip(1 + np.maximum(-cav, 0), 1, 1.08)
for _ in range(2): ao = (ao + np.array([ao[n].mean() for n in NB])) / 2

# ── Muscle regions ───────────────────────────────────────────────────────────
M = {}
def put(name, val):
    M[name] = np.maximum(M.get(name, np.zeros(nv)), np.clip(val, 0, 1))

torso = sm(0.35, 0.6, torsoW + shW['.L'] + shW['.R']) * (ax < 2.3)
front = sm(0.1, 0.35, nz); back = sm(0.1, 0.35, -nz)
u = ax / 2.0
put('chest', torso * front * band(ax, 0.16, 2.0, 0.06) * sm(5.72 + 0.45 * u * u, 5.86 + 0.45 * u * u, y) * (1 - sm(7.45 - 0.3 * u, 7.6 - 0.3 * u, y)))
put('abs', torso * sm(0.25, 0.5, nz) * (1 - sm(0.74, 0.82, ax)) * band(y, 3.42, 5.78, 0.06))
put('obliques', torso * sm(-0.45, -0.2, nz) * band(ax, 0.86, 1.75, 0.06) * band(y, 3.55, 5.5 + 0.5 * sm(0.4, 0, nz), 0.08) * sm(-0.3, 0, nxo))
put('lowerBack', torso * back * (1 - sm(0.8, 0.9, ax)) * band(y, 3.42, 5.3, 0.08))
put('lats', torso * sm(-0.1, 0.15, -nz + 0.25) * band(ax, 0.62 + 0.5 * sm(6.6, 5.0, y), 2.25, 0.06) * band(y, 4.5 + 0.35 * u, 6.75, 0.1))
diamond = ax < 0.22 + 0.62 * np.clip((y - 5.5) / 2.0, 0, 1)
put('traps', torso * back * diamond * band(y, 5.5, 8.2, 0.06))
put('traps', sm(0.3, 0.6, torsoW + shW['.L'] + shW['.R']) * band(y, 7.5, 8.75, 0.06) * (1 - sm(1.75, 1.9, ax)) * sm(-0.2, 0.2, ny - nz) * (1 - sm(-0.05, 0.15, nz)) * sm(0.32, 0.42, ax))
put('upperBack', torso * back * (~diamond) * band(ax, 0.3, 1.7, 0.06) * band(y, 6.05, 7.55, 0.06))
put('glutes', sm(0.3, 0.6, torsoW + legW['.L'] + legW['.R']) * sm(0.05, 0.3, -nz) * band(y, 1.1, 3.3, 0.07) * band(ax, 0.1, 1.95, 0.05))
put('hipFlexors', torso * sm(0.2, 0.45, nz) * band(y, 1.75, 3.05, 0.07) * band(ax, 0.82, 1.5, 0.06))

for s in ('.L', '.R'):
    g = 1 if s == '.L' else -1
    side = (x * g) > 0
    t, th, _ = thigh_coords(s)
    lw = sm(0.3, 0.6, legW[s]) * side
    put('quads', lw * band(t, 0.1, 0.93, 0.025) * band(th, -62, 100, 8))
    put('adductors', lw * band(t, 0.02, 0.64, 0.04) * band(th, -158, -62, 8))
    put('hamstrings', lw * band(t, 0.14, 0.9, 0.03) * sm(108, 124, np.abs(th)))
    ts, ths, _ = limb(head('lowerleg01' + s), head('foot' + s), np.array([0, 0, 1.0]), g)
    sw = sm(0.3, 0.6, shinW[s]) * side
    put('calves', sw * band(ts, 0.04, 0.64, 0.035) * sm(100, 118, np.abs(ths)))
    # Arms: front of the upper arm is the side the elbow bends towards.
    sh, el, wr = head('upperarm01' + s), head('lowerarm01' + s), head('wrist' + s)
    ta, tha, ra = limb(sh, el, wr - el, g)
    aw = sm(0.3, 0.6, uarmW[s]) * side
    put('biceps', aw * band(ta, 0.3, 0.9, 0.03) * band(tha, -58, 52, 9))
    put('triceps', aw * band(ta, 0.22, 0.9, 0.03) * sm(108, 124, np.abs(tha)))
    # Deltoid: the cap from the collarbone/shoulder blade to halfway down the upper arm.
    cap = sm(0.25, 0.5, uarmW[s] + wsum('shoulder01' + s)) * side * band(ta, -0.35, 0.44, 0.04) * (ra < 1.35) * (ax > 1.25)
    put('frontDelts', cap * band(tha, -95, 30, 10))
    put('sideDelts', cap * band(tha, 30, 118, 10))
    put('rearDelts', cap * sm(118, 134, np.abs(tha)) * (tha > 0) + cap * sm(150, 165, np.abs(tha)))
    tf, thf, _ = limb(el, wr, sh - el, g)
    put('forearms', sm(0.3, 0.6, farmW[s]) * side * band(tf, 0.04, 0.72, 0.04))

# Smooth the regions over the surface. The renderer cuts each one at 0.5 per pixel,
# so outlines come out crisp and smooth whatever the mesh density.
for n in M:
    m = M[n]
    for _ in range(3): m = (m + np.array([m[k].mean() for k in NB])) / 2
    M[n] = m
names = sorted(M)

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
