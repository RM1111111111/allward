/**
 * Animated exercise demonstrations — how the figure is drawn.
 *
 * demoRig.ts works out where every joint is; this file turns those joints into
 * an anatomical figure: muscular outlines built from per-bone width profiles,
 * soft light and shade, a head in profile, hands, trainers and a floor
 * shadow, plus detailed equipment. The muscles an exercise trains are painted
 * as their real areas (the front of the thigh for quads, the back for
 * hamstrings, the chest, the lats and so on): main muscles bright, helping
 * muscles soft. Original ALLWARD artwork, not traced from any app or video.
 *
 * Output is a list of plain shapes, back to front, that any renderer can draw.
 */
import {
  add, BONES, DEFAULT_BOX, dir, dist, FLOOR_Y, poseAt, polyPath, r1, scale, solvePose, sub, wrap,
  type Anchor, type Demo, type Joints, type Kit, type Layer, type Pt, type Tone,
} from './demoRig';
import type { Muscle } from './guides';

export type Shape =
  | { type: 'path'; d: string; tone: Tone; stroke?: number; strokeTone?: Tone; fill?: boolean; opacity?: number }
  | { type: 'circle'; cx: number; cy: number; r: number; tone: Tone; opacity?: number }
  | { type: 'ellipse'; cx: number; cy: number; rx: number; ry: number; rot: number; tone: Tone; opacity?: number }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; w: number; tone: Tone; opacity?: number };

export interface DemoMuscles { primary: Muscle[]; secondary: Muscle[] }

const RAD = Math.PI / 180;
const norm = (v: Pt): Pt => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};
const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
/** Rotate a direction by −90° (screen coordinates): the "front" of a limb pointing along v. */
const frontOf = (v: Pt): Pt => [v[1], -v[0]];
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/** Light falls from the upper left. */
const LIGHT: Pt = norm([-0.5, -0.86]);
const HI_OPACITY = 0.17;
const SHADE_OPACITY = 0.2;

// ── Smooth outlines ─────────────────────────────────────────────────────────

/** A closed, smooth (Catmull-Rom) curve through the points. */
export function smoothClosed(pts: Pt[]): string {
  const n = pts.length;
  if (n < 3) return polyPath(pts);
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1 = add(p1, scale(sub(p2, p0), 1 / 6));
    const c2 = sub(p2, scale(sub(p3, p1), 1 / 6));
    d += `C${r1(c1[0])} ${r1(c1[1])} ${r1(c2[0])} ${r1(c2[1])} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return d + 'Z';
}

/** An open smooth curve through the points. */
function smoothOpen(pts: Pt[]): string {
  const n = pts.length;
  if (n < 2) return '';
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    const c1 = add(p1, scale(sub(p2, p0), 1 / 6));
    const c2 = sub(p2, scale(sub(p3, p1), 1 / 6));
    d += `C${r1(c1[0])} ${r1(c1[1])} ${r1(c2[0])} ${r1(c2[1])} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return d;
}

// ── Body part profiles ──────────────────────────────────────────────────────

/**
 * Width of a body part along its bone: at each `t` (0 = start joint, 1 = end
 * joint) the distance from the bone to its front edge (`f`) and back edge (`b`).
 */
interface Profile { t: number[]; f: number[]; b: number[] }

const PROFILES: Record<'torso' | 'upperArm' | 'forearm' | 'thigh' | 'shin', Profile> = {
  // Hip (0) to shoulder (1): glutes and lower belly, waist, ribcage, chest and shoulder blades.
  torso: { t: [-0.16, 0, 0.2, 0.4, 0.58, 0.75, 0.9, 1], f: [5.5, 9.4, 9.4, 9, 9.6, 11.2, 11, 8], b: [7.5, 11.6, 9.6, 8.2, 9.2, 10.6, 10.6, 8] },
  // Shoulder to elbow: the deltoid cap, then biceps (front) and triceps (back).
  upperArm: { t: [-0.14, 0.04, 0.3, 0.55, 0.8, 1], f: [4.6, 6.2, 5.5, 5.5, 4.6, 4], b: [4.6, 6.4, 6.1, 5.3, 4.6, 4] },
  forearm: { t: [0, 0.2, 0.45, 0.75, 1], f: [4.1, 4.6, 4, 3.2, 2.8], b: [4.1, 4.3, 3.7, 3, 2.7] },
  // Hip to knee: quads (front), hamstrings (back).
  thigh: { t: [-0.06, 0.2, 0.45, 0.7, 0.9, 1], f: [8.6, 8.9, 8.3, 7.1, 6, 5.4], b: [8.4, 7.8, 7, 6, 5.3, 5.1] },
  // Knee to ankle: shin bone (front), calf (back).
  shin: { t: [0, 0.15, 0.32, 0.55, 0.8, 1], f: [5.2, 4.7, 4.3, 3.8, 3.3, 3.1], b: [5.1, 6.4, 6.5, 4.6, 3.4, 3.1] },
};

/** Front-view parts are seen face-on, so both edges share the average width. */
function symmetric(p: Profile): Profile {
  const m = p.f.map((f, i) => (f + p.b[i]) / 2);
  return { t: p.t, f: m, b: m };
}

function sampleProfile(p: Profile, t: number): { f: number; b: number } {
  const ts = p.t;
  if (t <= ts[0]) return { f: p.f[0], b: p.b[0] };
  for (let i = 1; i < ts.length; i++) {
    if (t <= ts[i]) {
      const u = (t - ts[i - 1]) / (ts[i] - ts[i - 1]);
      return { f: lerp(p.f[i - 1], p.f[i], u), b: lerp(p.b[i - 1], p.b[i], u) };
    }
  }
  return { f: p.f[ts.length - 1], b: p.b[ts.length - 1] };
}

/** A body part laid along a bone. */
interface Part {
  a: Pt; b: Pt; prof: Profile;
  /** Unit vector from the bone towards the part's front edge. */
  n: Pt;
}

function partFrame(a: Pt, b: Pt, prof: Profile, n?: Pt): Part {
  const along = norm(sub(b, a));
  return { a, b, prof, n: n ?? frontOf(along) };
}

/** Point on a part: `t` along the bone, `s` across it (+1 = front edge, −1 = back edge). */
function partPoint(p: Part, t: number, s: number): Pt {
  const w = sampleProfile(p.prof, t);
  const axis = add(p.a, scale(sub(p.b, p.a), t));
  return add(axis, scale(p.n, s >= 0 ? s * w.f : s * w.b));
}

/** The outline of a part, with rounded ends. */
function partOutline(p: Part): string {
  const ts = p.prof.t;
  const len = dist(p.a, p.b) || 1;
  const t0 = ts[0], t1 = ts[ts.length - 1];
  const w0 = sampleProfile(p.prof, t0), w1 = sampleProfile(p.prof, t1);
  const pts: Pt[] = [];
  // Round cap beyond the end joint.
  const capEnd = (w1.f + w1.b) / 2 / len;
  for (const t of ts) pts.push(partPoint(p, t, 1));
  pts.push(partPoint(p, t1 + capEnd * 0.62, 0.62), partPoint(p, t1 + capEnd * 0.9, 0), partPoint(p, t1 + capEnd * 0.62, -0.62));
  for (let i = ts.length - 1; i >= 0; i--) pts.push(partPoint(p, ts[i], -1));
  const capStart = (w0.f + w0.b) / 2 / len;
  pts.push(partPoint(p, t0 - capStart * 0.62, -0.62), partPoint(p, t0 - capStart * 0.9, 0), partPoint(p, t0 - capStart * 0.62, 0.62));
  return smoothClosed(pts);
}

/**
 * The edge of a part from `from` down to its end and back up the other side,
 * left open at the top: where a thigh joins the hip the line fades into the body.
 */
function partContour(p: Part, from: number): string {
  const ts = p.prof.t;
  const len = dist(p.a, p.b) || 1;
  const t1 = ts[ts.length - 1];
  const w1 = sampleProfile(p.prof, t1);
  const cap = (w1.f + w1.b) / 2 / len;
  const inner = [from, ...ts.filter((t) => t > from + 0.02)];
  const pts: Pt[] = inner.map((t) => partPoint(p, t, 1));
  pts.push(partPoint(p, t1 + cap * 0.62, 0.62), partPoint(p, t1 + cap * 0.9, 0), partPoint(p, t1 + cap * 0.62, -0.62));
  for (let i = inner.length - 1; i >= 0; i--) pts.push(partPoint(p, inner[i], -1));
  return smoothOpen(pts);
}

/**
 * A lens-shaped band across a part from t0 to t1, between offsets `sa` and `sb`
 * (same units as partPoint). Its ends pinch towards `pin` so it reads as a
 * muscle belly rather than a stripe.
 */
function band(p: Part, t0: number, t1: number, sa: number, sb: number, pin: number): string {
  const N = 7;
  const outer: Pt[] = [], inner: Pt[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const t = lerp(t0, t1, u);
    const w = Math.pow(Math.sin(Math.PI * u), 0.55);
    outer.push(partPoint(p, t, lerp(pin, sa, w)));
    inner.push(partPoint(p, t, lerp(pin, sb, w)));
  }
  return smoothClosed([...outer.slice(0, N), ...inner.reverse().slice(0, N)]);
}

// ── Muscle areas ────────────────────────────────────────────────────────────

type PartName = 'torso' | 'upperArm' | 'forearm' | 'thigh' | 'shin';

/** A muscle's area on a part: t-range along it, offsets across it, and where its ends pinch to. */
interface Area { part: PartName; t: [number, number]; s: [number, number]; pin?: number }

/** Muscle areas for side views (front of the body = +1). */
const SIDE_AREAS: Record<Muscle, Area[]> = {
  chest: [{ part: 'torso', t: [0.6, 0.97], s: [0.96, 0.02] }],
  abs: [{ part: 'torso', t: [0.1, 0.62], s: [0.96, 0.42] }],
  obliques: [{ part: 'torso', t: [0.14, 0.58], s: [0.5, -0.4], pin: 0.05 }],
  hipFlexors: [{ part: 'torso', t: [-0.06, 0.16], s: [0.96, 0.4] }, { part: 'thigh', t: [0, 0.24], s: [0.96, 0.3] }],
  lowerBack: [{ part: 'torso', t: [0.04, 0.46], s: [-0.96, -0.42] }],
  lats: [{ part: 'torso', t: [0.38, 0.86], s: [-0.96, 0.12] }],
  upperBack: [{ part: 'torso', t: [0.62, 0.98], s: [-0.96, -0.32] }],
  traps: [{ part: 'torso', t: [0.84, 1.02], s: [-0.96, -0.1] }],
  glutes: [{ part: 'torso', t: [-0.17, 0.17], s: [-0.96, -0.04] }, { part: 'thigh', t: [-0.06, 0.2], s: [-0.96, -0.1] }],
  quads: [{ part: 'thigh', t: [0.05, 0.95], s: [0.96, -0.12] }],
  hamstrings: [{ part: 'thigh', t: [0.1, 0.93], s: [-0.96, 0.05] }],
  adductors: [{ part: 'thigh', t: [0.02, 0.55], s: [0.35, -0.5], pin: -0.05 }],
  calves: [{ part: 'shin', t: [0.05, 0.64], s: [-0.96, 0.2] }],
  frontDelts: [{ part: 'upperArm', t: [-0.13, 0.36], s: [0.96, 0.05] }],
  sideDelts: [{ part: 'upperArm', t: [-0.13, 0.38], s: [0.72, -0.72], pin: 0 }],
  rearDelts: [{ part: 'upperArm', t: [-0.13, 0.36], s: [-0.96, -0.05] }],
  biceps: [{ part: 'upperArm', t: [0.22, 0.92], s: [0.96, -0.05] }],
  triceps: [{ part: 'upperArm', t: [0.14, 0.92], s: [-0.96, 0.05] }],
  forearms: [{ part: 'forearm', t: [0.04, 0.76], s: [0.9, -0.9], pin: 0 }],
  heart: [],
};

/** Front-view limb areas (the limb is seen face-on; `inner` areas sit on the side towards the body's midline). */
const FRONT_LIMB_AREAS: Partial<Record<Muscle, (Area & { inner?: boolean })[]>> = {
  quads: [{ part: 'thigh', t: [0.05, 0.95], s: [0.9, -0.9], pin: 0 }],
  hamstrings: [{ part: 'thigh', t: [0.1, 0.93], s: [0.9, -0.9], pin: 0 }],
  adductors: [{ part: 'thigh', t: [0.02, 0.6], s: [0.96, 0.05], inner: true }],
  hipFlexors: [{ part: 'thigh', t: [0, 0.24], s: [0.6, -0.6], pin: 0 }],
  calves: [{ part: 'shin', t: [0.06, 0.62], s: [0.85, -0.85], pin: 0 }],
  biceps: [{ part: 'upperArm', t: [0.22, 0.92], s: [0.85, -0.85], pin: 0 }],
  triceps: [{ part: 'upperArm', t: [0.16, 0.92], s: [0.85, -0.85], pin: 0 }],
  forearms: [{ part: 'forearm', t: [0.04, 0.76], s: [0.85, -0.85], pin: 0 }],
  frontDelts: [{ part: 'upperArm', t: [-0.13, 0.36], s: [0.92, -0.92], pin: 0 }],
  sideDelts: [{ part: 'upperArm', t: [-0.13, 0.38], s: [0.92, -0.92], pin: 0 }],
  rearDelts: [{ part: 'upperArm', t: [-0.13, 0.36], s: [0.92, -0.92], pin: 0 }],
};

/** Which muscles can be seen from the front and from behind. */
const SEEN_FROM: Record<'front' | 'back', Muscle[]> = {
  front: ['chest', 'abs', 'obliques', 'hipFlexors', 'quads', 'adductors', 'calves', 'biceps', 'forearms', 'frontDelts', 'sideDelts', 'traps'],
  back: ['lats', 'upperBack', 'traps', 'lowerBack', 'glutes', 'hamstrings', 'adductors', 'calves', 'triceps', 'forearms', 'rearDelts', 'sideDelts'],
};

/**
 * Front-view torso, in torso units: x across the body (half-widths, right side
 * only; mirrored), s along it (0 = hips, 1 = shoulders).
 */
const FRONT_TORSO: [number, number][] = [[0, -0.2], [9.5, -0.14], [11.8, 0.04], [10.3, 0.3], [10.9, 0.5], [13.4, 0.74], [15, 0.9], [13.8, 1.0], [7, 1.04], [3.4, 1.09]];

const FRONT_TORSO_AREAS: Record<'front' | 'back', Partial<Record<Muscle, [number, number][]>>> = {
  front: {
    chest: [[1.2, 0.64], [9, 0.65], [13.2, 0.79], [11.8, 0.93], [5, 0.95], [1.2, 0.93]],
    abs: [[1.2, 0.13], [4.8, 0.15], [5.3, 0.4], [5, 0.62], [1.2, 0.63]],
    obliques: [[6.2, 0.12], [9.6, 0.2], [10.2, 0.4], [10, 0.55], [7.2, 0.6], [6.4, 0.38]],
    hipFlexors: [[4, -0.02], [9.4, 0.05], [7.4, 0.16], [4.6, 0.1]],
    traps: [[3, 1.05], [8, 1.0], [12.4, 0.95], [7, 0.94]],
  },
  back: {
    traps: [[0, 1.07], [7, 1.01], [11.5, 0.95], [6, 0.8], [1, 0.56], [0, 0.55]],
    upperBack: [[1.4, 0.66], [8.6, 0.7], [11.2, 0.86], [8, 0.93], [2.6, 0.92]],
    lats: [[3, 0.4], [9.6, 0.46], [13.6, 0.76], [11.6, 0.9], [6.4, 0.66]],
    lowerBack: [[1, 0.06], [4.6, 0.08], [4.8, 0.3], [4.4, 0.46], [1, 0.47]],
    glutes: [[0.6, -0.19], [10.4, -0.13], [11.6, 0.06], [6, 0.13], [0.6, 0.1]],
  },
};

// ── Drawing helpers ─────────────────────────────────────────────────────────

const path = (d: string, tone: Tone, extra: Partial<Extract<Shape, { type: 'path' }>> = {}): Shape => ({ type: 'path', d, tone, ...extra });
const circle = (c: Pt, r: number, tone: Tone, opacity?: number): Shape => ({ type: 'circle', cx: r1(c[0]), cy: r1(c[1]), r: r1(r), tone, ...(opacity !== undefined ? { opacity } : {}) });
const line = (a: Pt, b: Pt, w: number, tone: Tone, opacity?: number): Shape => ({ type: 'line', x1: r1(a[0]), y1: r1(a[1]), x2: r1(b[0]), y2: r1(b[1]), w, tone, ...(opacity !== undefined ? { opacity } : {}) });
const ellipse = (c: Pt, rx: number, ry: number, rot: number, tone: Tone, opacity?: number): Shape => ({ type: 'ellipse', cx: r1(c[0]), cy: r1(c[1]), rx: r1(rx), ry: r1(ry), rot: r1(rot), tone, ...(opacity !== undefined ? { opacity } : {}) });

/**
 * A piece of the figure: its outline (drawn first, for the whole group so the
 * group reads as one silhouette), an optional contour line drawn just before
 * its fill (to separate it from what it overlaps), and what is painted on it.
 */
interface Piece { outline: string; fill: Tone; paint: Shape[]; contour?: string }

/** One depth layer of the figure (far leg, torso, near arm …): outlines first so the group reads as one silhouette. */
function group(pieces: Piece[], lineW = 1.5): Shape[] {
  const out: Shape[] = [];
  for (const p of pieces) out.push(path(p.outline, 'bodyLine', { stroke: lineW, strokeTone: 'bodyLine' }));
  for (const p of pieces) {
    if (p.contour) out.push(path(p.contour, 'bodyLine', { stroke: lineW, fill: false }));
    out.push(path(p.outline, p.fill), ...p.paint);
  }
  return out;
}

/** Rounded light and shade across a part, so it reads as solid. */
function shading(p: Part, t0: number, t1: number): Shape[] {
  const lit = dot(p.n, LIGHT) >= 0 ? 1 : -1;
  return [
    path(band(p, t0, t1, lit * 0.8, lit * 0.34, lit * 0.57), 'hi', { opacity: HI_OPACITY }),
    path(band(p, t0, t1, -lit * 0.97, -lit * 0.46, -lit * 0.97), 'shade', { opacity: SHADE_OPACITY }),
  ];
}

// ── The figure ──────────────────────────────────────────────────────────────

/** Offset of the far side of the body in side view (a hint of depth). */
const FAR_OFFSET: Pt = [3, -3];

type Level = 0 | 1 | 2;

interface Ctx {
  view: 'side' | 'front';
  facing: 'front' | 'back';
  level: (m: Muscle) => Level;
  muscles: Muscle[];
}

function areaTone(level: Level, near: boolean): Tone {
  return level === 2 ? (near ? 'work' : 'workFar') : near ? 'work2' : 'work2Far';
}

/** Muscle areas painted on one part. */
function musclePaint(ctx: Ctx, name: PartName, p: Part, near: boolean, medial?: number): Shape[] {
  const out: Shape[] = [];
  // Secondary first so main muscles sit on top where they meet.
  const ordered = [...ctx.muscles].sort((a, b) => ctx.level(a) - ctx.level(b));
  for (const m of ordered) {
    const level = ctx.level(m);
    if (!level) continue;
    if (ctx.view === 'front' && !SEEN_FROM[ctx.facing].includes(m)) continue;
    const areas = ctx.view === 'side' ? SIDE_AREAS[m] : FRONT_LIMB_AREAS[m] ?? [];
    for (const a of areas) {
      if (a.part !== name) continue;
      let [sa, sb] = a.s;
      let pin = a.pin ?? sa;
      if ('inner' in a && a.inner && medial) {
        sa *= medial; sb *= medial; pin *= medial;
      }
      out.push(path(band(p, a.t[0], a.t[1], sa, sb, pin), areaTone(level, near)));
    }
  }
  return out;
}

/**
 * Upper and lower part of an arm or leg. `contourFrom` adds contour lines (for
 * limbs drawn in the same group as the body): the upper part's line starts that
 * far down the bone, the lower part is fully outlined.
 */
function limbPieces(ctx: Ctx, root: Pt, joint: Pt, end: Pt, kind: 'arm' | 'leg', near: boolean, medial?: number, contourFrom?: number): Piece[] {
  const front = ctx.view === 'front';
  const [n1, n2]: [PartName, PartName] = kind === 'arm' ? ['upperArm', 'forearm'] : ['thigh', 'shin'];
  const prof = (n: PartName) => (front ? symmetric(PROFILES[n]) : PROFILES[n]);
  const upper = partFrame(root, joint, prof(n1));
  const lower = partFrame(joint, end, prof(n2));
  const fill: Tone = near ? 'body' : 'bodyFar';
  const shade = (p: Part) => (near ? shading(p, 0.04, 0.96) : []);
  const lowerOutline = partOutline(lower);
  const lowerPiece: Piece = { outline: lowerOutline, fill, paint: [...musclePaint(ctx, n2, lower, near, medial), ...shade(lower)] };
  const upperPiece: Piece = { outline: partOutline(upper), fill, paint: [...musclePaint(ctx, n1, upper, near, medial), ...shade(upper)] };
  if (contourFrom !== undefined) {
    lowerPiece.contour = lowerOutline;
    upperPiece.contour = partContour(upper, contourFrom);
  }
  return [lowerPiece, upperPiece];
}

function handPiece(elbow: Pt, hand: Pt, near: boolean): Piece {
  const d = norm(sub(hand, elbow));
  const p = partFrame(add(hand, scale(d, -1.5)), add(hand, scale(d, 3.2)), { t: [0, 0.5, 1], f: [3.4, 3.8, 3], b: [3.2, 3.4, 2.8] });
  return { outline: partOutline(p), fill: near ? 'body' : 'bodyFar', paint: [] };
}

/** A trainer: upper, toe cap and a light sole. Side view runs heel → toe along the foot. */
function shoePieces(ankle: Pt, toe: Pt, view: 'side' | 'front', near: boolean): Piece[] {
  if (view === 'front') {
    const d = norm(sub(toe, ankle));
    const p = partFrame(add(ankle, scale(d, -2)), add(toe, scale(d, 1)), { t: [0, 0.5, 1], f: [4, 4.6, 4.2], b: [4, 4.6, 4.2] });
    return [{ outline: partOutline(p), fill: 'shoe', paint: [] }];
  }
  const u = norm(sub(toe, ankle));
  const down: Pt = [-u[1], u[0]];
  const L = dist(ankle, toe);
  const at = (x: number, y: number): Pt => add(ankle, add(scale(u, x), scale(down, y)));
  const upper = smoothClosed([at(-2.6, -4.6), at(1.8, -4.4), at(5, -2.8), at(L - 1.5, -1.2), at(L + 2.2, 0.6), at(L + 2.4, 2.6), at(L - 2, 3.2), at(2, 3.2), at(-4, 2.8), at(-4.4, -0.6)]);
  const sole = smoothClosed([at(-4.4, 1.7), at(L + 2.6, 1.7), at(L + 2.4, 3.8), at(L - 2, 4.1), at(2, 4.1), at(-4.1, 3.8)]);
  return [{ outline: upper, fill: near ? 'shoe' : 'bodyFar', paint: near ? [path(sole, 'sole', { opacity: 0.9 })] : [] }];
}

/** Head (side profile with face, hair and ear; or face-on / from behind in front view). */
function headPieces(j: Joints, ctx: Ctx): Piece[] {
  const R = BONES.head;
  const u = norm(sub(j.headC, j.neck));
  const f: Pt = ctx.view === 'front' ? j.fwd : [-u[1], u[0]];
  const at = (x: number, y: number): Pt => add(j.headC, add(scale(f, x * R), scale(u, y * R)));
  const pts = (list: [number, number][]) => list.map(([x, y]) => at(x, y));
  const neck = partFrame(j.shoulder, add(j.neck, scale(u, 4)), { t: [0, 1], f: [4.4, 4], b: [4.8, 4.2] }, ctx.view === 'front' ? undefined : f);
  const neckPiece: Piece = { outline: partOutline(neck), fill: 'body', paint: [] };
  if (ctx.view === 'side') {
    const skull = smoothClosed(pts([[-0.98, 0.05], [-0.86, 0.6], [-0.35, 0.98], [0.3, 1.0], [0.78, 0.7], [0.94, 0.32], [0.98, 0.1], [1.16, -0.14], [0.98, -0.3], [1.0, -0.46], [0.92, -0.72], [0.6, -0.93], [0.05, -0.82], [-0.58, -0.56], [-0.92, -0.3]]));
    const hair = smoothClosed(pts([[-1.03, 0.0], [-0.94, 0.64], [-0.4, 1.07], [0.32, 1.09], [0.85, 0.74], [0.9, 0.54], [0.46, 0.6], [0.02, 0.5], [-0.36, 0.22], [-0.56, -0.22], [-0.86, -0.36]]));
    return [neckPiece, {
      outline: skull, fill: 'body',
      paint: [path(hair, 'hair'), ellipse(at(-0.14, -0.04), 0.17 * R, 0.26 * R, Math.atan2(u[1], u[0]) / RAD + 90, 'shade', 0.22)],
    }];
  }
  const face = smoothClosed(pts([[0, -1.02], [0.62, -0.84], [0.9, -0.32], [0.95, 0.24], [0.74, 0.8], [0.28, 1.03], [-0.28, 1.03], [-0.74, 0.8], [-0.95, 0.24], [-0.9, -0.32], [-0.62, -0.84]]));
  const hair = ctx.facing === 'back'
    ? smoothClosed(pts([[0, -0.62], [0.7, -0.52], [1.0, -0.1], [0.98, 0.42], [0.76, 0.88], [0.3, 1.1], [-0.3, 1.1], [-0.76, 0.88], [-0.98, 0.42], [-1.0, -0.1], [-0.7, -0.52]]))
    : smoothClosed(pts([[-1.0, 0.18], [-0.8, 0.86], [0, 1.12], [0.8, 0.86], [1.0, 0.18], [0.88, 0.36], [0.5, 0.6], [-0.1, 0.58], [-0.62, 0.52], [-0.88, 0.36]]));
  const ears = [ellipse(at(-0.98, 0.02), 0.16 * R, 0.24 * R, 0, 'body'), ellipse(at(0.98, 0.02), 0.16 * R, 0.24 * R, 0, 'body')];
  return [neckPiece, { outline: face, fill: 'body', paint: [path(hair, 'hair')] }, { outline: '', fill: 'body', paint: ears }];
}

function sideTorsoPiece(j: Joints, ctx: Ctx): Piece {
  const p = partFrame(j.hip, j.shoulder, PROFILES.torso, j.fwd);
  return { outline: partOutline(p), fill: 'body', paint: [...musclePaint(ctx, 'torso', p, true), ...shading(p, -0.1, 0.98)] };
}

function frontTorsoPiece(j: Joints, ctx: Ctx): Piece {
  const side = j.fwd;
  const at = (x: number, s: number): Pt => add(j.hip, add(scale(side, x), scale(j.up, s * BONES.torso)));
  const mirrored = (list: [number, number][]): Pt[] => [...list.map(([x, s]) => at(x, s)), ...[...list].reverse().filter(([x]) => x !== 0).map(([x, s]) => at(-x, s))];
  const outline = smoothClosed(mirrored(FRONT_TORSO));
  const paint: Shape[] = [];
  const ordered = [...ctx.muscles].sort((a, b) => ctx.level(a) - ctx.level(b));
  for (const m of ordered) {
    const level = ctx.level(m);
    const shape = FRONT_TORSO_AREAS[ctx.facing][m];
    if (!level || !shape || !SEEN_FROM[ctx.facing].includes(m)) continue;
    if (shape[0][0] === 0) paint.push(path(smoothClosed(mirrored(shape)), areaTone(level, true)));
    else for (const sgn of [1, -1]) paint.push(path(smoothClosed(shape.map(([x, s]) => at(sgn * x, s))), areaTone(level, true)));
  }
  // Light from the left, shade on the right-hand edge.
  const litSide = dot(side, LIGHT) <= 0 ? 1 : -1;
  const shadeBand: [number, number][] = [[8.2, -0.08], [11.4, 0.04], [10, 0.3], [10.6, 0.5], [13.1, 0.74], [14.6, 0.9], [11, 0.88], [8.6, 0.6], [7.6, 0.3]];
  const hiBand: [number, number][] = [[6, 0.2], [8.2, 0.3], [8.8, 0.5], [11, 0.74], [12, 0.86], [9.6, 0.84], [7.2, 0.58], [5.6, 0.36]];
  paint.push(path(smoothClosed(shadeBand.map(([x, s]) => at(litSide * x, s))), 'shade', { opacity: SHADE_OPACITY }));
  paint.push(path(smoothClosed(hiBand.map(([x, s]) => at(-litSide * x, s))), 'hi', { opacity: HI_OPACITY }));
  // A few anatomy lines: the centre line, and the lower edge of the chest (or the spine from behind).
  if (ctx.facing === 'front') {
    paint.push(path(`M${pt(at(0, 0.14))}L${pt(at(0, 0.66))}`, 'bodyLine', { stroke: 0.8, fill: false, opacity: 0.45 }));
    for (const sgn of [1, -1]) paint.push(path(`M${pt(at(sgn * 1.4, 0.66))}Q${pt(at(sgn * 8, 0.6))} ${pt(at(sgn * 12.2, 0.76))}`, 'bodyLine', { stroke: 0.8, fill: false, opacity: 0.45 }));
  } else {
    paint.push(path(`M${pt(at(0, 0.08))}L${pt(at(0, 0.98))}`, 'bodyLine', { stroke: 0.8, fill: false, opacity: 0.45 }));
  }
  return { outline, fill: 'body', paint };
}

const withContour = (pieces: Piece[]): Piece[] => pieces.map((p) => ({ ...p, contour: p.outline }));

const pt = (p: Pt) => `${r1(p[0])} ${r1(p[1])}`;

/** A soft shadow on the floor under whatever is close to it. */
function floorShadow(j: Joints): Shape[] {
  const pts = [j.ankleN, j.ankleF, j.toeN, j.toeF, j.kneeN, j.kneeF, j.hip, j.handN, j.handF, j.shoulder, j.headC];
  const low = pts.filter((p) => p[1] > FLOOR_Y - 18);
  if (!low.length) {
    // In the air (a jump): a small, faint shadow under the feet.
    const x = (j.ankleN[0] + j.ankleF[0]) / 2;
    const h = FLOOR_Y - Math.max(j.ankleN[1], j.ankleF[1]);
    const k = Math.max(0, 1 - h / 60);
    return k > 0 ? [ellipse([x + 3, FLOOR_Y + 1], 10 + 8 * k, 2.4, 0, 'shade', 0.3 * k)] : [];
  }
  const xs = low.map((p) => p[0]);
  const lo = Math.min(...xs), hi = Math.max(...xs);
  return [ellipse([(lo + hi) / 2 + 3, FLOOR_Y + 1], (hi - lo) / 2 + 13, 3, 0, 'shade', 0.26)];
}

// ── Equipment ───────────────────────────────────────────────────────────────

function anchorPoint(a: Anchor, j: Joints): Pt {
  if (typeof a === 'object') return add(a.from === 'shoulder' ? j.shoulder : j.hip, add(scale(j.fwd, a.rel[0]), scale(j.up, a.rel[1])));
  switch (a) {
    case 'handN': return j.handN;
    case 'handF': return j.handF;
    case 'hands': return scale(add(j.handN, j.handF), 0.5);
    case 'hip': return j.hip;
    case 'shoulder': return j.shoulder;
    case 'ankleN': return j.ankleN;
    case 'kneeN': return j.kneeN;
    case 'feet': return scale(add(j.ankleN, j.ankleF), 0.5);
  }
}

/** A rotated rectangle with rounded corners. */
function roundRect(c: Pt, w: number, h: number, rot: number, rad: number): string {
  const u = dir(rot), v = dir(rot + 90);
  const P = (x: number, y: number): Pt => add(c, add(scale(u, x), scale(v, y)));
  const r = Math.min(rad, w / 2, h / 2);
  const x = w / 2, y = h / 2;
  const corner = (a: Pt) => `A${r1(r)} ${r1(r)} 0 0 1 ${pt(a)}`;
  return `M${pt(P(-x + r, -y))}L${pt(P(x - r, -y))}${corner(P(x, -y + r))}L${pt(P(x, y - r))}${corner(P(x - r, y))}L${pt(P(-x + r, y))}${corner(P(-x, y - r))}L${pt(P(-x, -y + r))}${corner(P(-x + r, -y))}Z`;
}

/** A padded or solid block: rounded, with a lit top edge. */
function block(c: Pt, w: number, h: number, rot: number, tone: Tone): Shape[] {
  const u = dir(rot), v = dir(rot + 90);
  const top = add(c, scale(v, -h / 2 + Math.min(1.6, h * 0.22)));
  const half = Math.max(0, w / 2 - Math.min(3, h / 2));
  return [
    path(roundRect(c, w, h, rot, Math.min(3, h / 2.4)), tone),
    line(add(top, scale(u, -half)), add(top, scale(u, half)), Math.max(0.8, Math.min(1.6, h * 0.2)), 'hi', 0.16),
  ];
}

/** A weight plate seen face-on: rim, face, raised ring and hub. */
function plate(c: Pt, r: number): Shape[] {
  return [
    circle(add(c, [1.4, -1.4]), r, 'kitDark'),
    circle(c, r, 'kit'),
    circle(c, r * 0.84, 'shade', 0.22),
    circle(c, r * 0.58, 'kit'),
    circle(c, r * 0.58, 'hi', 0.08),
    circle(c, Math.max(2.2, r * 0.22), 'kitLight'),
    circle(c, Math.max(1, r * 0.09), 'kitDark'),
  ];
}

function kitShapes(k: Kit, j: Joints, t: number): Shape[] {
  switch (k.t) {
    case 'plate': return plate(anchorPoint(k.at, j), k.r ?? 16);
    case 'barFront': {
      const c = anchorPoint(k.at, j);
      const half = k.half ?? 46;
      const u = j.fwd;
      const rot = Math.atan2(u[1], u[0]) / RAD;
      const out: Shape[] = [line(add(c, scale(u, -half - 7)), add(c, scale(u, half + 7)), 2.6, 'kitLight')];
      for (const s of [-1, 1]) {
        const e = add(c, scale(u, s * half));
        out.push(...block(add(e, scale(u, -s * 4.5)), 2.6, 9, rot, 'kit'));
        out.push(...block(e, 5.5, 30, rot, 'kit'), ...block(add(e, scale(u, s * 5)), 3.6, 22, rot, 'kit'));
      }
      return out;
    }
    case 'dumbbell': {
      const c = anchorPoint(k.at, j);
      return [circle(add(c, [1, -1]), 7.5, 'kitDark'), circle(c, 7.5, 'kit'), circle(c, 5.6, 'shade', 0.2), circle(c, 2.4, 'kitLight'), circle(c, 1, 'kitDark')];
    }
    case 'dumbbellSide': {
      const c = anchorPoint(k.at, j);
      const fore = k.align === 'forearmN' ? sub(j.handN, j.elbowN) : k.align === 'forearmF' ? sub(j.handF, j.elbowF) : null;
      const rot = (k.rot ?? 0) + (fore ? Math.atan2(fore[1], fore[0]) / RAD + 90 : 0);
      const u = dir(rot);
      const out: Shape[] = [line(add(c, scale(u, -7)), add(c, scale(u, 7)), 2.6, 'kitLight')];
      for (const s of [-1, 1]) out.push(...block(add(c, scale(u, s * 8)), 4.6, 14.5, rot, 'kit'), ...block(add(c, scale(u, s * 11.4)), 2.6, 10, rot, 'kit'));
      return out;
    }
    case 'kettlebell': {
      const c = anchorPoint(k.at, j);
      const b: Pt = [c[0], c[1] + 11];
      return [
        path(`M${r1(c[0] - 5.5)} ${r1(c[1] + 4)}C${r1(c[0] - 6)} ${r1(c[1] - 4)} ${r1(c[0] + 6)} ${r1(c[1] - 4)} ${r1(c[0] + 5.5)} ${r1(c[1] + 4)}`, 'kit', { stroke: 3, fill: false }),
        path(smoothClosed([[b[0] - 9, b[1]], [b[0] - 6.4, b[1] - 6.4], [b[0], b[1] - 9], [b[0] + 6.4, b[1] - 6.4], [b[0] + 9, b[1]], [b[0] + 6, b[1] + 7.6], [b[0], b[1] + 8.4], [b[0] - 6, b[1] + 7.6]]), 'kit'),
        ellipse([b[0] - 3, b[1] - 3.4], 3.2, 2, -30, 'hi', 0.25),
        path(`M${r1(b[0] - 5.6)} ${r1(b[1] + 7.8)}L${r1(b[0] + 5.6)} ${r1(b[1] + 7.8)}`, 'kitDark', { stroke: 1.4, fill: false }),
      ];
    }
    case 'wheel': {
      const c = anchorPoint(k.at, j);
      const r = k.r ?? 8;
      return [circle(c, r, 'kitDark'), circle(c, r * 0.7, 'kit'), circle(c, r * 0.3, 'kitLight'), line(add(c, [-r - 3, 0]), add(c, [r + 3, 0]), 2.2, 'kitLight')];
    }
    case 'cable': {
      const c = anchorPoint(k.at, j);
      return [line(k.from, c, 1.3, 'kitLight'), circle(k.from, 5, 'frame'), circle(k.from, 2, 'kitDark'), circle(c, 3.4, 'kit'), circle(c, 1.4, 'kitDark')];
    }
    case 'rope': {
      // The rope's far point travels round an ellipse; both ends stay in the hands.
      const h = scale(add(j.handN, j.handF), 0.5);
      const ang = t * 360 + 90;
      const p = add(k.center, [Math.cos(ang * RAD) * k.rx, Math.sin(ang * RAD) * k.ry]);
      // Seen side-on, both halves of the rope overlap: one arc from the hands to p, bowing away from the body.
      const v = sub(p, h), c = sub(k.center, h);
      const sweep = v[0] * c[1] - v[1] * c[0] > 0 ? 1 : 0;
      const r = r1(Math.max(dist(h, p) / 2 + 1, k.ry * 0.62));
      return [path(`M${pt(h)}A${r} ${r} 0 0 ${sweep} ${pt(p)}`, 'kitLight', { stroke: 1.8, fill: false })];
    }
    case 'rect': {
      const o = k.at ? anchorPoint(k.at, j) : [0, 0];
      return block([o[0] + k.x + k.w / 2, o[1] + k.y + k.h / 2], k.w, k.h, k.rot ?? 0, k.tone ?? 'pad');
    }
    case 'line': {
      const o: Pt = k.at ? anchorPoint(k.at, j) : [0, 0];
      const a = add(o, k.a), b = add(o, k.b);
      const tone = k.tone ?? 'frame';
      // A lit edge along the upper-left side of posts and rails.
      const d = norm(sub(b, a));
      let n: Pt = [d[1], -d[0]];
      if (dot(n, LIGHT) < 0) n = scale(n, -1);
      const e = scale(n, k.w * 0.22);
      return [line(a, b, k.w, tone), line(add(a, e), add(b, e), Math.max(0.7, k.w * 0.28), 'hi', 0.14)];
    }
    case 'circle': {
      const o: Pt = k.at ? anchorPoint(k.at, j) : [0, 0];
      const c = add(o, k.c);
      return [circle(c, k.r, k.tone ?? 'kit'), circle(c, k.r * 0.42, k.tone === 'kitDark' ? 'kit' : 'kitDark'), circle(add(c, [-k.r * 0.3, -k.r * 0.3]), k.r * 0.3, 'hi', 0.14)];
    }
  }
}

// ── Putting it together ─────────────────────────────────────────────────────

/** Everything to draw at time t, back to front. */
export function demoShapes(demo: Demo, t: number, muscles: DemoMuscles): Shape[] {
  const view = demo.view ?? 'side';
  const p = poseAt(demo, t);
  const far = demo.farPhase ? poseAt(demo, t + demo.farPhase) : undefined;
  const j = solvePose(p, view, far);
  const ctx: Ctx = {
    view,
    facing: demo.facing ?? 'front',
    muscles: [...muscles.primary, ...muscles.secondary.filter((m) => !muscles.primary.includes(m))],
    level: (m) => (muscles.primary.includes(m) ? 2 : muscles.secondary.includes(m) ? 1 : 0),
  };
  const out: Shape[] = [];
  const kit = (layer: Layer) => {
    for (const k of demo.kit ?? []) if ((k.layer ?? 'mid') === layer) out.push(...kitShapes(k, j, wrap(t)));
  };
  const box = demo.box ?? DEFAULT_BOX;

  kit('back');
  if (demo.floor !== false) {
    out.push(line([box[0] + 10, FLOOR_Y + 1.6], [box[0] + box[2] - 10, FLOOR_Y + 1.6], 3.2, 'floor'));
    out.push(...floorShadow(j));
  }

  const shift = (pieces: Piece[], o: Pt): Piece[] => (o[0] || o[1] ? pieces.map((pc) => ({ ...pc, outline: translate(pc.outline, o), paint: pc.paint.map((s) => translateShape(s, o)) })) : pieces);

  if (view === 'side') {
    // Far side, set back and darker.
    out.push(...group(shift([...shoePieces(j.ankleF, j.toeF, view, false), ...limbPieces(ctx, j.hip, j.kneeF, j.ankleF, 'leg', false)], FAR_OFFSET)));
    out.push(...group(shift([...limbPieces(ctx, j.shoulder, j.elbowF, j.handF, 'arm', false), handPiece(j.elbowF, j.handF, false)], FAR_OFFSET)));
    const [neck, head] = headPieces(j, ctx);
    // The near leg shares the body's silhouette; its contour fades out at the hip.
    out.push(...group([neck, sideTorsoPiece(j, ctx), head, ...withContour(shoePieces(j.ankleN, j.toeN, view, true)), ...limbPieces(ctx, j.hip, j.kneeN, j.ankleN, 'leg', true, undefined, 0.3)]));
    kit('mid');
    out.push(...group([...limbPieces(ctx, j.shoulder, j.elbowN, j.handN, 'arm', true), handPiece(j.elbowN, j.handN, true)]));
  } else {
    // Which way is the body's midline from each limb (for inner-thigh areas).
    const medial = (root: Pt) => (dot(j.fwd, sub(j.hip, root)) >= 0 ? 1 : -1);
    const legPieces = (root: Pt, knee: Pt, ankle: Pt, toe: Pt) => {
      // The limb's "front" normal points one way or the other across the screen: flip inner areas to match.
      const n = frontOf(norm(sub(knee, root)));
      const m = medial(root) * (dot(n, j.fwd) >= 0 ? 1 : -1);
      return [...withContour(shoePieces(ankle, toe, view, true)), ...limbPieces(ctx, root, knee, ankle, 'leg', true, m, demo.legsInFront ? -0.1 : 0.3)];
    };
    // Legs share the body's silhouette: their contours fade out where they join the hips.
    const head = headPieces(j, ctx);
    out.push(...group([head[2], head[0], frontTorsoPiece(j, ctx), head[1], ...legPieces(j.hipF, j.kneeF, j.ankleF, j.toeF), ...legPieces(j.hipN, j.kneeN, j.ankleN, j.toeN)]));
    kit('mid');
    out.push(...group([...limbPieces(ctx, j.shoulderF, j.elbowF, j.handF, 'arm', true), handPiece(j.elbowF, j.handF, true)]));
    out.push(...group([...limbPieces(ctx, j.shoulderN, j.elbowN, j.handN, 'arm', true), handPiece(j.elbowN, j.handN, true)]));
  }
  kit('front');
  return out.filter((s) => s.type !== 'path' || s.d);
}

// ── Moving shapes (far side offset) ─────────────────────────────────────────

/** Shift every coordinate pair of an SVG path made by this file (absolute commands only). */
function translate(d: string, o: Pt): string {
  if (!d) return d;
  return d.replace(/([MLCQ])([^MLCQAZ]*)/g, (_, cmd: string, args: string) => {
    const nums = args.trim().split(/[\s,]+/).filter(Boolean).map(Number);
    return cmd + nums.map((v, i) => r1(v + o[i % 2])).join(' ');
  }).replace(/A([^MLCQAZ]*)/g, (_, args: string) => {
    const n = args.trim().split(/[\s,]+/).map(Number);
    return `A${n[0]} ${n[1]} ${n[2]} ${n[3]} ${n[4]} ${r1(n[5] + o[0])} ${r1(n[6] + o[1])}`;
  });
}

function translateShape(s: Shape, o: Pt): Shape {
  switch (s.type) {
    case 'path': return { ...s, d: translate(s.d, o) };
    case 'circle': return { ...s, cx: r1(s.cx + o[0]), cy: r1(s.cy + o[1]) };
    case 'ellipse': return { ...s, cx: r1(s.cx + o[0]), cy: r1(s.cy + o[1]) };
    case 'line': return { ...s, x1: r1(s.x1 + o[0]), y1: r1(s.y1 + o[1]), x2: r1(s.x2 + o[0]), y2: r1(s.y2 + o[1]) };
  }
}

/** The muscle areas that will be painted for a demo (used by tests and the caption). */
export function visibleMuscles(demo: Demo, muscles: DemoMuscles): Muscle[] {
  const view = demo.view ?? 'side';
  const all = [...muscles.primary, ...muscles.secondary];
  return all.filter((m, i) => all.indexOf(m) === i && (view === 'side'
    ? SIDE_AREAS[m].length > 0
    : SEEN_FROM[demo.facing ?? 'front'].includes(m) && (m in FRONT_TORSO_AREAS[demo.facing ?? 'front'] || m in FRONT_LIMB_AREAS)));
}
