/**
 * Animated exercise demonstrations — how the figure is drawn, in 3D.
 *
 * demoRig.ts works out the pose in a flat plane (side view, or front view for
 * sideways movements). This file lifts that pose into 3D — left and right limbs
 * their real width apart, bars running across the body, benches as solid
 * blocks — and draws it from a three-quarter camera slightly above, so every
 * body part can be seen. Back-focused exercises are seen three-quarter from
 * behind.
 *
 * The body is built from parts (torso, upper arm, thigh …) with muscular
 * cross-sections that vary along each bone: broad shoulders and lats, a narrow
 * waist, round deltoids, full chest, quads and calves. Each part is lit from
 * above, shaded, and outlined; subtle lines mark the six-pack, chest, spine and
 * the main muscle borders. The muscles an exercise trains are painted as their
 * real areas wrapping round the 3D body (main bright, helping pale) and only
 * where they face the camera. Original ALLWARD artwork, drawn by the app.
 *
 * Output is a list of plain 2D shapes, back to front, that any renderer can draw.
 */
import {
  BONES, dir, FLOOR_Y, poseAt, r1, solvePose, wrap,
  type Anchor, type Demo, type Joints, type Kit, type Pt, type Tone, type V3,
} from './demoRig';
import type { Muscle } from './guides';

/** A straight colour ramp from (x1, y1) to (x2, y2): stops at 0–1 along it, each a tone at an opacity. */
export interface Grad { x1: number; y1: number; x2: number; y2: number; stops: { o: number; tone: Tone; a: number }[] }

export type Shape =
  /** `grad`: filled with that ramp instead of the flat tone. `clip`: drawn only inside this outline. */
  | { type: 'path'; d: string; tone: Tone; stroke?: number; strokeTone?: Tone; fill?: boolean; opacity?: number; grad?: Grad; clip?: string }
  | { type: 'circle'; cx: number; cy: number; r: number; tone: Tone; opacity?: number }
  | { type: 'ellipse'; cx: number; cy: number; rx: number; ry: number; rot: number; tone: Tone; opacity?: number }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; w: number; tone: Tone; opacity?: number };

export interface DemoMuscles { primary: Muscle[]; secondary: Muscle[] }

const RAD = Math.PI / 180;

// ── Vectors ─────────────────────────────────────────────────────────────────

const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const nrm3 = (a: V3, fallback: V3 = [0, 1, 0]): V3 => {
  const l = len3(a);
  return l > 1e-6 ? mul3(a, 1 / l) : fallback;
};
const lerp3 = (a: V3, b: V3, u: number): V3 => add3(a, mul3(sub3(b, a), u));
/** The part of `v` square to the unit vector `d`. */
const ortho = (v: V3, d: V3): V3 => sub3(v, mul3(d, dot3(v, d)));

const add2 = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const sub2 = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const mul2 = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const dot2 = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
const nrm2 = (a: Pt, fallback: Pt = [0, 1]): Pt => {
  const l = Math.hypot(a[0], a[1]);
  return l > 1e-6 ? [a[0] / l, a[1] / l] : fallback;
};
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const pt = (p: Pt) => `${r1(p[0])} ${r1(p[1])}`;

// ── Camera ──────────────────────────────────────────────────────────────────

export interface Cam {
  /** Screen right, screen down and towards the camera, as 3D unit vectors. */
  R: V3; D: V3; V: V3;
  /** Towards the light. */
  L: V3;
  rear: boolean;
}

/** The point of the scene that stays at the same place on screen whatever the camera. */
const PIVOT: V3 = [120, 100, 0];
/** How far round from a pure side view the camera turns (degrees). */
const YAW = 34;

function makeCam(rear: boolean, pitch: number): Cam {
  const f = (rear ? -YAW : YAW) * RAD;
  const b = pitch * RAD;
  const R: V3 = [Math.cos(f), 0, -Math.sin(f)];
  const V: V3 = [Math.sin(f) * Math.cos(b), -Math.sin(b), Math.cos(f) * Math.cos(b)];
  const D: V3 = [Math.sin(f) * Math.sin(b), Math.cos(b), Math.cos(f) * Math.sin(b)];
  // Key light from above, a little to the left and towards the camera.
  const L = nrm3(add3(add3(mul3(D, -1), mul3(R, -0.55)), mul3(V, 0.65)));
  return { R, D, V, L, rear };
}

/** Collects every projected point while a demo's frame is being measured. */
let boundsSink: Pt[] | null = null;

function project(c: Cam, p: V3): Pt {
  const q = sub3(p, PIVOT);
  const s: Pt = [PIVOT[0] + dot3(q, c.R), PIVOT[1] + dot3(q, c.D)];
  if (boundsSink) boundsSink.push(s);
  return s;
}
const depthOf = (c: Cam, p: V3) => dot3(sub3(p, PIVOT), c.V);

// ── Smooth outlines ─────────────────────────────────────────────────────────

/** A closed, smooth (Catmull-Rom) curve through the points. */
export function smoothClosed(pts: Pt[]): string {
  const n = pts.length;
  if (n < 3) return n ? `M${pts.map(pt).join('L')}Z` : '';
  let d = `M${pt(pts[0])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1 = add2(p1, mul2(sub2(p2, p0), 1 / 6));
    const c2 = sub2(p2, mul2(sub2(p3, p1), 1 / 6));
    d += `C${pt(c1)} ${pt(c2)} ${pt(p2)}`;
  }
  return d + 'Z';
}

/** An open smooth curve through the points. */
function smoothOpen(pts: Pt[]): string {
  const n = pts.length;
  if (n < 2) return '';
  let d = `M${pt(pts[0])}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    const c1 = add2(p1, mul2(sub2(p2, p0), 1 / 6));
    const c2 = sub2(p2, mul2(sub2(p3, p1), 1 / 6));
    d += `C${pt(c1)} ${pt(c2)} ${pt(p2)}`;
  }
  return d;
}

const polygon = (pts: Pt[]) => (pts.length ? `M${pts.map(pt).join('L')}Z` : '');

/** Convex hull (monotone chain), counter-clockwise on screen. */
function hull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const crossZ = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [], upper: Pt[] = [];
  for (const q of p) {
    while (lower.length >= 2 && crossZ(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && crossZ(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

// ── Shapes ──────────────────────────────────────────────────────────────────

type PathShape = Extract<Shape, { type: 'path' }>;
const path = (d: string, tone: Tone, extra: Partial<PathShape> = {}): Shape => ({ type: 'path', d, tone, ...extra });
const circle = (c: Pt, r: number, tone: Tone, opacity?: number): Shape => ({ type: 'circle', cx: r1(c[0]), cy: r1(c[1]), r: r1(r), tone, ...(opacity !== undefined ? { opacity } : {}) });
const ellipse = (c: Pt, rx: number, ry: number, rot: number, tone: Tone, opacity?: number): Shape => ({ type: 'ellipse', cx: r1(c[0]), cy: r1(c[1]), rx: r1(rx), ry: r1(ry), rot: r1(rot), tone, ...(opacity !== undefined ? { opacity } : {}) });
const line = (a: Pt, b: Pt, w: number, tone: Tone, opacity?: number): Shape => ({ type: 'line', x1: r1(a[0]), y1: r1(a[1]), x2: r1(b[0]), y2: r1(b[1]), w: r1(w), tone, ...(opacity !== undefined ? { opacity } : {}) });

const HI_OPACITY = 0.22;
const LINE_OPACITY = 0.16;

// ── Body parts ──────────────────────────────────────────────────────────────

/**
 * Cross-section of a body part along its bone: at each `t` (0 = start joint,
 * 1 = end joint) the depth to the front surface (`f`), to the back (`b`) and
 * the half-width across (`w`).
 */
interface Profile { t: number[]; f: number[]; b: number[]; w: number[] }

type PartName = 'torso' | 'upperArm' | 'forearm' | 'thigh' | 'shin' | 'head' | 'neck' | 'hand' | 'foot';

const PROFILES: Record<PartName, Profile> = {
  // Hips (0) to the shoulder line (1): glutes, narrow waist, ribcage, lats and chest, then traps.
  torso: {
    t: [-0.2, -0.05, 0.12, 0.3, 0.48, 0.64, 0.78, 0.9, 1],
    f: [5, 9, 9.4, 8.8, 9.2, 11, 12.8, 11.4, 7.6],
    b: [6.5, 10.8, 10.4, 8.8, 9.4, 10.6, 11.4, 10.8, 7.6],
    w: [10, 13, 12.6, 11.4, 13, 16.2, 18.6, 19.4, 12.5],
  },
  // Shoulder to elbow: round deltoid cap, biceps in front, triceps behind.
  upperArm: { t: [-0.2, 0.04, 0.3, 0.55, 0.8, 1], f: [6, 8.2, 7.2, 7.8, 6, 4.6], b: [6, 8, 7.8, 7, 5.6, 4.6], w: [7.6, 9.4, 7.2, 6.4, 5.4, 4.6] },
  forearm: { t: [0, 0.2, 0.45, 0.75, 1], f: [4.6, 5.8, 4.9, 3.6, 3.1], b: [4.6, 5.2, 4.4, 3.3, 3], w: [5, 6.4, 5.3, 3.9, 3.3] },
  // Hip to knee: quads in front, hamstrings behind, sweep on the outside.
  thigh: { t: [-0.1, 0.15, 0.4, 0.65, 0.85, 1], f: [9, 10.6, 10.4, 9, 7, 5.8], b: [9.4, 9.8, 8.6, 7.2, 5.8, 5.3], w: [10, 10.6, 9.8, 8.4, 6.6, 5.8] },
  // Knee to ankle: shin bone in front, calf behind.
  shin: { t: [0, 0.14, 0.3, 0.55, 0.8, 1], f: [5.6, 5.1, 4.7, 4.1, 3.5, 3.1], b: [5.4, 7.8, 8.2, 5.4, 3.7, 3.1], w: [5.6, 7, 7.1, 5.2, 3.9, 3.3] },
  // Chin (0) to crown (1), face forward.
  head: { t: [0, 0.12, 0.38, 0.62, 0.84, 0.96, 1], f: [4.6, 8, 9.6, 9.8, 8.4, 5, 1.5], b: [4.6, 8.4, 9.8, 9.9, 8.6, 5.2, 1.5], w: [5, 7.6, 8.4, 8.6, 7.6, 4.6, 1.4] },
  neck: { t: [0, 1], f: [6.2, 5.2], b: [7.4, 5.6], w: [8.6, 5.8] },
  // Wrist to fingertips.
  hand: { t: [0, 0.3, 0.7, 1], f: [3.2, 3.8, 3.2, 2], b: [3, 3.4, 2.8, 1.8], w: [4, 4.6, 4.3, 3] },
  // Heel to toe, bare; "front" is the top of the foot.
  foot: { t: [0, 0.22, 0.55, 0.85, 1], f: [3.6, 3.9, 2.9, 2.1, 1.5], b: [3, 3, 2.6, 2.4, 1.8], w: [3.2, 3.6, 4.2, 4.3, 3.3] },
};

function sampleProfile(p: Profile, t: number): { f: number; b: number; w: number } {
  const ts = p.t;
  const at = (i: number) => ({ f: p.f[i], b: p.b[i], w: p.w[i] });
  if (t <= ts[0]) return at(0);
  for (let i = 1; i < ts.length; i++) {
    if (t <= ts[i]) {
      const u = (t - ts[i - 1]) / (ts[i] - ts[i - 1]);
      return { f: lerp(p.f[i - 1], p.f[i], u), b: lerp(p.b[i - 1], p.b[i], u), w: lerp(p.w[i - 1], p.w[i], u) };
    }
  }
  return at(ts.length - 1);
}

/** A body part laid along a bone in 3D. */
interface Part {
  name: PartName;
  a: V3; b: V3;
  /** Unit vectors square to the bone: towards the front surface, and across (outwards for limbs, to +z for the torso). */
  u: V3; v: V3;
  prof: Profile;
  fill: Tone;
  /** Contour drawn from this far along the bone (open where the part joins its parent). Undefined: closed contour. */
  openFrom?: number;
  /** Shading on or off (tiny parts skip it). */
  shade: boolean;
  /** Extra draw-order bias. */
  bias: number;
  /** Outlines already worked out for this frame. */
  memo?: Map<string, { pts: Pt[]; closed: boolean; sides: Pt[][] }>;
  /** The part's axes as seen by the camera (worked out once per frame). */
  k?: Axes;
}

/** u and v on screen, and how much they face the camera and the light. */
interface Axes { uS: Pt; vS: Pt; uV: number; vV: number; uL: number; vL: number }

function axesOf(c: Cam, p: Part): Axes {
  if (!p.k) {
    p.k = {
      uS: [dot3(p.u, c.R), dot3(p.u, c.D)], vS: [dot3(p.v, c.R), dot3(p.v, c.D)],
      uV: dot3(p.u, c.V), vV: dot3(p.v, c.V), uL: dot3(p.u, c.L), vL: dot3(p.v, c.L),
    };
  }
  return p.k;
}

/** A cross-section of a part: its centre on screen and its depths and width. */
interface Section { s: Pt; f: number; b: number; w: number }

function sectionAt(c: Cam, p: Part, t: number): Section {
  const w = sampleProfile(p.prof, t);
  return { s: project(c, lerp3(p.a, p.b, t)), f: w.f, b: w.b, w: w.w };
}

/**
 * Where the surface point at angle `th` of a section lands on screen, and how
 * much it faces the camera (`toCam`) and the light (`toLight`), as cosines.
 */
function surfacePoint(k: Axes, sec: Section, th: number): { q: Pt; toCam: number; toLight: number } {
  const cs = Math.cos(th * RAD), sn = Math.sin(th * RAD);
  const depth = cs >= 0 ? sec.f : sec.b;
  const a = cs * depth, b = sn * sec.w;
  const q: Pt = [sec.s[0] + k.uS[0] * a + k.vS[0] * b, sec.s[1] + k.uS[1] * a + k.vS[1] * b];
  if (boundsSink) boundsSink.push(q);
  const na = cs / depth, nb = sn / sec.w;
  const inv = 1 / Math.sqrt(na * na + nb * nb);
  return { q, toCam: (na * k.uV + nb * k.vV) * inv, toLight: (na * k.uL + nb * k.vL) * inv };
}

/**
 * `side`: for a limb, which side of the body it is on (+1 or −1); its "across"
 * direction is then the anatomical outer side, which turns with the limb (up
 * for an arm raised out sideways). For the torso, head and neck: a vector the
 * across direction should point along.
 */
function makePart(name: PartName, a: V3, b: V3, front: V3, side: V3 | 1 | -1, fill: Tone = 'body', openFrom?: number, bias = 0): Part {
  const d = nrm3(sub3(b, a));
  const u = nrm3(ortho(front, d), nrm3(ortho([1, 0, 0], d), [0, 0, 1]));
  let v: V3;
  if (typeof side === 'number') v = mul3(nrm3(cross3(u, d), [0, 0, 1]), side);
  else {
    v = nrm3(cross3(d, u), [0, 0, 1]);
    if (dot3(v, side) < 0) v = mul3(v, -1);
  }
  return { name, a, b, u, v, prof: PROFILES[name], fill, openFrom, shade: name !== 'hand', bias };
}

/** A point on a part's surface at `t` along the bone and angle `th` round it (0° front, 90° across/outwards, 180° back). */
function surface(p: Part, t: number, th: number): { p: V3; n: V3 } {
  const w = sampleProfile(p.prof, t);
  const c = lerp3(p.a, p.b, t);
  const cs = Math.cos(th * RAD), sn = Math.sin(th * RAD);
  const depth = cs >= 0 ? w.f : w.b;
  const off = add3(mul3(p.u, cs * depth), mul3(p.v, sn * w.w));
  const n = nrm3(add3(mul3(p.u, cs / depth), mul3(p.v, sn / w.w)));
  return { p: add3(c, off), n };
}

const THETAS = Array.from({ length: 18 }, (_, i) => i * 20);

/** On screen: the bone's direction and the direction across it. */
function screenAxes(c: Cam, p: Part): { along: Pt; across: Pt } {
  const A = project(c, p.a), B = project(c, p.b);
  const along = nrm2(sub2(B, A), [0, 1]);
  return { along, across: [-along[1], along[0]] };
}

/** The two silhouette points of a part at `t` (on the + and − side across the screen). */
function edges(c: Cam, p: Part, t: number, across: Pt): [Pt, Pt] {
  let hi: Pt = [0, 0], lo: Pt = [0, 0], max = -Infinity, min = Infinity;
  const ax = axesOf(c, p), sec = sectionAt(c, p, t);
  for (const th of THETAS) {
    const s = surfacePoint(ax, sec, th).q;
    const k = dot2(s, across);
    if (k > max) { max = k; hi = s; }
    if (k < min) { min = k; lo = s; }
  }
  return [hi, lo];
}

/** The points of a part's outline: one side down the bone, round the end, back up the other side and round the start. */
function outlinePoints(c: Cam, p: Part, from?: number): { pts: Pt[]; closed: boolean; sides: Pt[][] } {
  const key = String(from);
  const hit = p.memo?.get(key);
  if (hit) return hit;
  const r = outlineOf(c, p, from);
  (p.memo ??= new Map()).set(key, r);
  return r;
}

function outlineOf(c: Cam, p: Part, from?: number): { pts: Pt[]; closed: boolean; sides: Pt[][] } {
  const { along, across } = screenAxes(c, p);
  const ts = p.prof.t;
  const t0 = from ?? ts[0], t1 = ts[ts.length - 1];
  const steps = ts.filter((t) => t > t0 + 0.02);
  const list = [t0, ...steps];
  const e = list.map((t) => edges(c, p, t, across));
  const cap = (pair: [Pt, Pt], sign: 1 | -1): Pt[] => {
    const mid = mul2(add2(pair[0], pair[1]), 0.5);
    const half = Math.hypot(pair[0][0] - pair[1][0], pair[0][1] - pair[1][1]) / 2;
    const ax = mul2(along, sign * half * 0.9);
    const ac = nrm2(sub2(pair[0], pair[1]), across);
    return [add2(add2(mid, mul2(ax, 0.72)), mul2(ac, half * 0.68)), add2(mid, ax), add2(add2(mid, mul2(ax, 0.72)), mul2(ac, -half * 0.68))];
  };
  const pts: Pt[] = [...e.map((x) => x[0]), ...cap(e[e.length - 1], 1), ...[...e].reverse().map((x) => x[1])];
  if (from !== undefined) return { pts, closed: false, sides: [e.map((x) => x[0]), e.map((x) => x[1])] };
  // Round the start too: walk from the − side back to the + side.
  const startCap = cap(e[0], -1).reverse();
  return { pts: [...pts, ...startCap], closed: true, sides: [] };
}

const partOutline = (c: Cam, p: Part) => smoothClosed(outlinePoints(c, p).pts);

/**
 * A band on a part's surface from t0 to t1, made of the visible surface points
 * whose angle lies within [th - tw, th + tw] (shrinking towards the ends so the
 * band reads as a muscle belly) and that pass `keep`. Returns '' if nothing shows.
 */
function band(c: Cam, p: Part, t0: number, t1: number, th: number, tw: number | ((t: number) => number), keep?: (toLight: number) => boolean, pinch: boolean | 'none' = false, all = false): string {
  const N = 7;
  const { across } = screenAxes(c, p);
  const ax = axesOf(c, p);
  const hiSide: (Pt | null)[] = [], loSide: (Pt | null)[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const t = lerp(t0, t1, u);
    const taper = pinch === 'none' ? 1 : Math.pow(Math.sin(Math.PI * Math.min(Math.max(u, 0.02), 0.98)), 0.5);
    const base = typeof tw === 'number' ? tw : tw(t);
    const w = pinch ? base : base * taper;
    const steps = Math.max(4, Math.ceil((2 * w) / 18));
    let hi: Pt | null = null, lo: Pt | null = null, max = -Infinity, min = Infinity;
    const sec = sectionAt(c, p, t);
    for (let k = 0; k <= steps; k++) {
      const a = th - w + (2 * w * k) / steps;
      const s = surfacePoint(ax, sec, a);
      if (s.toCam < (all ? -1 : 0.14)) continue;
      if (keep && !keep(s.toLight)) continue;
      const q = s.q;
      const x = dot2(q, across);
      if (x > max) { max = x; hi = q; }
      if (x < min) { min = x; lo = q; }
    }
    if (hi && lo && pinch === true) {
      const mid = mul2(add2(hi, lo), 0.5);
      hi = add2(mid, mul2(sub2(hi, mid), taper));
      lo = add2(mid, mul2(sub2(lo, mid), taper));
    }
    hiSide.push(hi);
    loSide.push(lo);
  }
  // Keep the longest run of samples where the band shows.
  let best: [number, number] = [0, -1], start = -1;
  for (let i = 0; i <= N + 1; i++) {
    const ok = i <= N && hiSide[i] !== null;
    if (ok && start < 0) start = i;
    if (!ok && start >= 0) {
      if (i - 1 - start > best[1] - best[0]) best = [start, i - 1];
      start = -1;
    }
  }
  if (best[1] - best[0] < 1) return '';
  const a = hiSide.slice(best[0], best[1] + 1) as Pt[];
  const b = (loSide.slice(best[0], best[1] + 1) as Pt[]).reverse();
  return smoothClosed([...a, ...b]);
}

/** A thin line drawn on the surface from (t, angle) to (t, angle), only where it faces the camera. */
function surfaceLine(c: Cam, p: Part, from: [number, number], to: [number, number]): string {
  const runs: Pt[][] = [];
  let cur: Pt[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    const s = surface(p, lerp(from[0], to[0], u), lerp(from[1], to[1], u));
    if (dot3(s.n, c.V) > 0.18) cur.push(project(c, s.p));
    else if (cur.length) { runs.push(cur); cur = []; }
  }
  if (cur.length) runs.push(cur);
  return runs.filter((r) => r.length >= 3).map(smoothOpen).join('');
}

// ── Muscles ─────────────────────────────────────────────────────────────────

/**
 * A muscle's area: along part `part` from t[0] to t[1], centred on angle `th`
 * (± `tw`). `mirror`: also at −th (both sides of the torso). `block`: square-ended
 * (a six-pack segment) instead of tapering to a point like a muscle belly.
 * Muscles with several heads list each head, so the gaps between them show.
 */
interface Area { part: PartName; t: [number, number]; th: number; tw: number; mirror?: boolean; block?: boolean }

const ab = (t0: number, t1: number): Area => ({ part: 'torso', t: [t0, t1], th: 12.5, tw: 11, mirror: true, block: true });

const AREAS: Record<Muscle, Area[]> = {
  chest: [{ part: 'torso', t: [0.6, 0.93], th: 33, tw: 29, mirror: true }],
  abs: [ab(0.12, 0.26), ab(0.28, 0.42), ab(0.44, 0.58)],
  obliques: [{ part: 'torso', t: [0.12, 0.58], th: 64, tw: 22, mirror: true }],
  hipFlexors: [{ part: 'torso', t: [-0.06, 0.12], th: 30, tw: 18, mirror: true }, { part: 'thigh', t: [0, 0.24], th: -15, tw: 36 }],
  lowerBack: [{ part: 'torso', t: [0.05, 0.5], th: 166, tw: 13, mirror: true }],
  lats: [{ part: 'torso', t: [0.38, 0.86], th: 128, tw: 32, mirror: true }],
  upperBack: [{ part: 'torso', t: [0.6, 0.95], th: 160, tw: 18, mirror: true }],
  traps: [{ part: 'torso', t: [0.82, 1.04], th: 180, tw: 64 }],
  glutes: [{ part: 'torso', t: [-0.2, 0.14], th: 146, tw: 32, mirror: true }, { part: 'thigh', t: [-0.1, 0.16], th: 160, tw: 56 }],
  quads: [
    { part: 'thigh', t: [0.04, 0.9], th: 10, tw: 31 }, // rectus femoris, down the middle
    { part: 'thigh', t: [0.1, 0.92], th: 64, tw: 30 }, // vastus lateralis, the outer sweep
    { part: 'thigh', t: [0.5, 0.96], th: -38, tw: 26 }, // vastus medialis, the teardrop
  ],
  hamstrings: [{ part: 'thigh', t: [0.1, 0.92], th: 148, tw: 30 }, { part: 'thigh', t: [0.12, 0.93], th: -150, tw: 28 }],
  adductors: [{ part: 'thigh', t: [0.02, 0.56], th: -100, tw: 34 }],
  calves: [{ part: 'shin', t: [0.05, 0.6], th: 142, tw: 37 }, { part: 'shin', t: [0.05, 0.64], th: -142, tw: 37 }],
  frontDelts: [{ part: 'upperArm', t: [-0.18, 0.38], th: 30, tw: 38 }],
  sideDelts: [{ part: 'upperArm', t: [-0.18, 0.4], th: 90, tw: 36 }],
  rearDelts: [{ part: 'upperArm', t: [-0.18, 0.38], th: 150, tw: 38 }],
  biceps: [{ part: 'upperArm', t: [0.24, 0.9], th: 0, tw: 54 }],
  triceps: [{ part: 'upperArm', t: [0.12, 0.88], th: 158, tw: 30 }, { part: 'upperArm', t: [0.16, 0.9], th: -158, tw: 30 }],
  forearms: [{ part: 'forearm', t: [0.04, 0.72], th: 16, tw: 78 }],
  heart: [],
};

/** Muscle definition drawn on every figure: [part, from (t, angle), to (t, angle), mirrored]. */
const DEFINITION: [PartName, [number, number], [number, number], boolean][] = [
  ['torso', [0.12, 0], [0.64, 0], false], // centre line of the abs
  ['torso', [0.63, 4], [0.75, 64], true], // lower edge of the chest
  ['torso', [0.33, -20], [0.33, 20], false], // six-pack
  ['torso', [0.47, -20], [0.47, 20], false],
  ['torso', [0.13, 27], [0.6, 25], true], // outer edge of the abs
  ['torso', [0.08, 180], [0.96, 180], false], // spine
  ['torso', [0.6, 150], [0.88, 126], true], // shoulder blade
  ['thigh', [0.2, 48], [0.9, 34], false], // quad sweep
  ['thigh', [0.55, -38], [0.93, -18], false], // teardrop above the knee
  ['thigh', [0.2, 180], [0.85, 180], false], // hamstrings
  ['shin', [0.08, 180], [0.5, 180], false], // calf
  ['upperArm', [0.42, -55], [0.34, 95], false], // bottom of the deltoid
  ['upperArm', [0.46, 90], [0.9, 92], false], // biceps / triceps
];

/** Which camera shows an exercise best: from behind if most main muscles are on the back of the body. */
const BACK_MUSCLES: Muscle[] = ['lats', 'upperBack', 'lowerBack', 'traps', 'rearDelts', 'triceps', 'glutes', 'hamstrings', 'calves'];
const FRONT_MUSCLES: Muscle[] = ['chest', 'abs', 'obliques', 'hipFlexors', 'quads', 'adductors', 'biceps', 'forearms', 'frontDelts'];

export function cameraFor(demo: Demo, muscles: DemoMuscles): 'front' | 'rear' {
  if (demo.camera) return demo.camera;
  const back = muscles.primary.filter((m) => BACK_MUSCLES.includes(m)).length;
  const front = muscles.primary.filter((m) => FRONT_MUSCLES.includes(m)).length;
  return back > front ? 'rear' : 'front';
}

// ── Lifting the pose into 3D ────────────────────────────────────────────────

export interface Limb3 { root: V3; mid: V3; end: V3; tip: V3; side: 1 | -1 }
export interface Skel {
  hip: V3; top: V3;
  /** Body forward (chest direction) and across (to +z). */
  fwd: V3; across: V3;
  headC: V3; headUp: V3; face: V3;
  arms: Limb3[]; legs: Limb3[];
  /** 3D position of any point of the pose plane. */
  at: (p: Pt) => V3;
  /** 3D direction of a direction in the pose plane. */
  dirOf: (v: Pt) => V3;
  /** Out of the pose plane (towards the camera side for side views). */
  out: V3;
}

/** Shoulder and hip half-widths in 3D. */
const SHOULDER_3D = 16.5;
const HIP_3D = 8;
/** Where a front-view figure stands, front to back. */
const FRONT_X = 120;

/** Two-bone reach in 3D, bending towards `pole`. */
function ik3(root: V3, target: V3, l1: number, l2: number, pole: V3): { mid: V3; end: V3 } {
  const d = sub3(target, root);
  const L = Math.min(Math.max(len3(d), Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.01);
  const dh = nrm3(d);
  const a = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L))));
  const perp = nrm3(ortho(sub3(pole, root), dh), nrm3(ortho([1, 0, 0], dh)));
  const mid = add3(root, add3(mul3(dh, Math.cos(a) * l1), mul3(perp, Math.sin(a) * l1)));
  return { mid, end: add3(root, mul3(dh, L)) };
}

function liftPose(demo: Demo, j: Joints): Skel {
  const view = demo.view ?? 'side';
  const top = view === 'front' && demo.top !== undefined;
  let ex: V3, ey: V3, origin: Pt, base: V3, out: V3;
  if (view === 'side') { ex = [1, 0, 0]; ey = [0, 1, 0]; origin = [0, 0]; base = [0, 0, 0]; out = [0, 0, 1]; }
  else if (top) { ex = [1, 0, 0]; ey = [0, 0, 1]; origin = [0, j.hip[1]]; base = [0, demo.top!, 0]; out = [0, -1, 0]; }
  else { ex = [0, 0, 1]; ey = [0, 1, 0]; origin = [j.hip[0], 0]; base = [FRONT_X, 0, 0]; out = [1, 0, 0]; }
  const dirOf = (v: Pt): V3 => add3(mul3(ex, v[0]), mul3(ey, v[1]));
  const at = (p: Pt): V3 => add3(base, dirOf(sub2(p, origin)));

  const chain = (root2: Pt, mid2: Pt, end2: Pt, l1: number, l2: number, side: 1 | -1, kind: 'arm' | 'leg'): Limb3 => {
    let root = at(root2);
    if (view === 'side') root = add3(root, [0, 0, side * (kind === 'arm' ? SHOULDER_3D : HIP_3D)]);
    else if (kind === 'arm') root = add3(root, [0, 0, side * 2]);
    // Out of the plane: sideways in side views; forwards in front views; up for arms and down for legs seen from above.
    const o: V3 = view === 'side' ? [0, 0, side] : top ? (kind === 'arm' ? [0, -1, 0] : [0, 1, 0]) : out;
    const d1 = sub2(mid2, root2), d2 = sub2(end2, mid2);
    const m1 = Math.sqrt(Math.max(0, l1 * l1 - dot2(d1, d1)));
    const m2 = Math.sqrt(Math.max(0, l2 * l2 - dot2(d2, d2)));
    // A little natural splay: elbows and hands clear the body, knees and toes point slightly out.
    const splay = view === 'side' ? (kind === 'arm' ? [1.6, 1.6] : [0.6, 0.6]) : [0, 0];
    const lat: V3 = [0, 0, side];
    const o2 = kind === 'leg' && demo.shinBack ? mul3(o, -1) : o;
    const mid = add3(add3(root, add3(dirOf(d1), mul3(o, m1))), mul3(lat, splay[0]));
    const end = add3(add3(mid, add3(dirOf(d2), mul3(o2, m2))), mul3(lat, splay[1]));
    return { root, mid, end, tip: end, side };
  };

  const sideN: 1 | -1 = view === 'side' ? 1 : (at(j.shoulderN)[2] >= at(j.hip)[2] ? 1 : -1);
  const sideF = (-sideN) as 1 | -1;
  const arms = [
    chain(j.shoulderN, j.elbowN, j.handN, BONES.upperArm, BONES.forearm, sideN, 'arm'),
    chain(j.shoulderF, j.elbowF, j.handF, BONES.upperArm, BONES.forearm, sideF, 'arm'),
  ];
  // Hands on a bar: fixed grip width, elbows found in 3D.
  if (view === 'side' && (demo.grip !== undefined || demo.elbow)) {
    for (const a of arms) {
      const target: V3 = demo.grip !== undefined ? [a.end[0], a.end[1], a.side * demo.grip] : a.end;
      const pole = demo.elbow
        ? add3(add3(a.root, dirOf(add2(mul2(j.fwd, demo.elbow[0]), mul2(j.up, demo.elbow[1])))), [0, 0, a.side * 0.7])
        : a.mid;
      const r = ik3(a.root, target, BONES.upperArm, BONES.forearm, pole);
      a.mid = r.mid; a.end = r.end; a.tip = r.end;
    }
  }
  const legs = [
    chain(j.hipN, j.kneeN, j.ankleN, BONES.thigh, BONES.shin, sideN, 'leg'),
    chain(j.hipF, j.kneeF, j.ankleF, BONES.thigh, BONES.shin, sideF, 'leg'),
  ];
  const toes2 = [j.toeN, j.toeF];
  legs.forEach((l, i) => {
    if (view === 'side') l.tip = add3(add3(l.end, dirOf(sub2(toes2[i], i ? j.ankleF : j.ankleN))), [0, 0, l.side * 2.4]);
    else if (top) l.tip = add3(l.end, [11, 1.5, l.side * 2]);
    else if (demo.floor === false) l.tip = add3(l.end, mul3(nrm3([0.55, 1, 0]), BONES.foot));
    else l.tip = add3(l.end, [BONES.foot - 1, 0.5, l.side * 2]);
  });

  const hip = at(j.hip);
  const topC = at(j.shoulder);
  const axis = nrm3(sub3(topC, hip));
  const fwd = nrm3(ortho(view === 'side' ? dirOf(j.fwd) : top ? [0, -1, 0] : [1, 0, 0], axis));
  let across = nrm3(cross3(axis, fwd), [0, 0, 1]);
  if (across[2] < 0) across = mul3(across, -1);
  const headUp = nrm3(dirOf(sub2(j.headC, j.neck)), axis);
  const face2: Pt = [-(j.headC[1] - j.neck[1]), j.headC[0] - j.neck[0]];
  const faceRaw: V3 = view === 'side' ? dirOf(face2) : fwd;
  const face = nrm3(ortho(faceRaw, headUp), fwd);
  return { hip, top: topC, fwd, across, headC: at(j.headC), headUp, face, arms, legs, at, dirOf, out };
}

/** The "front" of a limb pointing along d: square to the bone, following the body's front and the joint's hinge. */
function limbFront(d: V3, across: V3, fwd: V3): V3 {
  return nrm3(add3(cross3(d, across), mul3(ortho(fwd, d), 0.35)), fwd);
}

function bodyParts(s: Skel): Part[] {
  const parts: Part[] = [];
  const torso = makePart('torso', s.hip, s.top, s.fwd, [0, 0, 1]);
  parts.push(torso);
  for (const l of s.legs) {
    const lat = l.side;
    const dT = nrm3(sub3(l.mid, l.root)), dS = nrm3(sub3(l.end, l.mid)), dF = nrm3(sub3(l.tip, l.end));
    parts.push(makePart('thigh', l.root, l.mid, limbFront(dT, s.across, s.fwd), lat, 'body', 0.32));
    parts.push(makePart('shin', l.mid, l.end, limbFront(dS, s.across, s.fwd), lat, 'body', 0.16));
    const top = limbFront(dF, s.across, s.fwd);
    // The shoe sits a little below the ankle joint, from behind the heel to past the toes.
    const heel = add3(sub3(l.end, mul3(dF, 4)), mul3(top, -1.4));
    const toe = add3(add3(l.tip, mul3(dF, 1.6)), mul3(top, -1.2));
    parts.push(makePart('foot', heel, toe, top, lat));
  }
  for (const a of s.arms) {
    const lat = a.side;
    const dU = nrm3(sub3(a.mid, a.root)), dL = nrm3(sub3(a.end, a.mid));
    const fU = limbFront(dU, s.across, s.fwd), fL = limbFront(dL, s.across, s.fwd);
    parts.push(makePart('upperArm', a.root, a.mid, fU, lat, 'body', 0.3, 0.5));
    parts.push(makePart('forearm', a.mid, a.end, fL, lat, 'body', 0.16, 0.5));
    parts.push(makePart('hand', sub3(a.end, mul3(dL, 1.2)), add3(a.end, mul3(dL, 6.8)), fL, lat, 'body', 0.3, 0.6));
  }
  const neckBase = sub3(s.top, mul3(s.headUp, 3));
  const headA = sub3(s.headC, mul3(s.headUp, BONES.head));
  parts.push(makePart('neck', neckBase, add3(headA, mul3(s.headUp, 2)), s.fwd, [0, 0, 1], 'body', 0.45, 1));
  parts.push(makePart('head', headA, add3(s.headC, mul3(s.headUp, BONES.head + 0.5)), s.face, [0, 0, 1], 'body', undefined, 2));
  return parts;
}

// ── Drawing the body ────────────────────────────────────────────────────────

interface Item { depth: number; shapes: Shape[] }

type Level = 0 | 1 | 2;

/**
 * Soft 3D shading for a part: a ramp across it from one edge to the other,
 * darker where the surface turns away from the light and towards the edges
 * (as a rounded form does), clear where it faces the light.
 */
function shading(c: Cam, p: Part): Grad | undefined {
  const ts = p.prof.t;
  const t = (ts[0] + ts[ts.length - 1]) / 2;
  const { across } = screenAxes(c, p);
  const ax = axesOf(c, p), sec = sectionAt(c, p, t);
  const seen: { k: number; q: Pt; b: number }[] = [];
  for (let th = 0; th < 360; th += 12) {
    const sp = surfacePoint(ax, sec, th);
    if (sp.toCam <= 0.02) continue;
    // Light: soft wrap-around key light plus ambient; edges fall off as the form turns away.
    const light = 0.32 + 0.68 * Math.max(0, (sp.toLight + 0.25) / 1.25);
    seen.push({ k: dot2(sp.q, across), q: sp.q, b: light * (0.62 + 0.38 * Math.sqrt(sp.toCam)) });
  }
  if (seen.length < 3) return undefined;
  seen.sort((x, y) => x.k - y.k);
  const lo = seen[0], hi = seen[seen.length - 1];
  const span = hi.k - lo.k;
  if (span < 0.5) return undefined;
  const stops: Grad['stops'] = [];
  const N = 7;
  for (let i = 0; i <= N; i++) {
    const target = lo.k + (span * i) / N;
    let best = seen[0];
    for (const x of seen) if (Math.abs(x.k - target) < Math.abs(best.k - target)) best = x;
    stops.push({ o: i / N, tone: 'shade', a: r1(Math.min(0.62, Math.max(0, 0.95 - best.b) * 0.78) * 100) / 100 });
  }
  return { x1: r1(lo.q[0]), y1: r1(lo.q[1]), x2: r1(hi.q[0]), y2: r1(hi.q[1]), stops };
}

/** Shorts: over the hips and the top of each thigh. */
const SHORTS: Partial<Record<PartName, [number, number]>> = { torso: [-0.6, 0.15], thigh: [-0.4, 0.36] };

function partShapes(c: Cam, p: Part, level: (m: Muscle) => Level, ordered: Muscle[], painted?: Set<Muscle>): Shape[] {
  const out: Shape[] = [];
  const outline = partOutline(c, p);
  const contour = outlinePoints(c, p, p.openFrom);
  // A faint edge only along the sides of limbs, so joints read as one smooth body.
  const stroke = contour.closed ? smoothClosed(contour.pts) : contour.sides.map(smoothOpen).join('');
  out.push(path(stroke, 'bodyLine', { stroke: 0.9, fill: false, opacity: 0.45 }));
  out.push(path(outline, p.fill));
  const shorts = SHORTS[p.name];
  if (shorts) {
    const d = band(c, p, shorts[0], shorts[1], 0, 180, undefined, 'none', true);
    if (d) out.push(path(d, 'shorts', { clip: outline }));
  }
  // Muscles: helping first so main muscles sit on top where they meet.
  for (const m of ordered) {
    const lv = level(m);
    if (!lv) continue;
    for (const a of AREAS[m]) {
      if (a.part !== p.name) continue;
      for (const th of a.mirror ? [a.th, -a.th] : [a.th]) {
        const d = band(c, p, a.t[0], a.t[1], th, a.tw, undefined, a.block ? 'none' : false);
        if (d) {
          out.push(path(d, lv === 2 ? 'work' : 'work2'));
          painted?.add(m);
        }
      }
    }
  }
  for (const [name, a, b, mirror] of DEFINITION) {
    if (name !== p.name) continue;
    for (const k of mirror ? [1, -1] : [1]) {
      const d = surfaceLine(c, p, [a[0], a[1] * k], [b[0], b[1] * k]);
      if (d) out.push(path(d, 'shade', { stroke: 0.8, fill: false, opacity: LINE_OPACITY }));
    }
  }
  if (p.shade) {
    const g = shading(c, p);
    if (g) out.push(path(outline, 'shade', { grad: g }));
    const t0 = p.prof.t[0] + 0.04, t1 = p.prof.t[p.prof.t.length - 1] - 0.04;
    const lit = band(c, p, t0, t1, 0, 180, (l) => l > 0.8, true);
    if (lit) out.push(path(lit, 'hi', { opacity: HI_OPACITY }));
  }
  if (p.name === 'head') out.push(...faceDetail(c, p));
  return out;
}

/** A plain mannequin head: just the ears and a soft nose. */
function faceDetail(c: Cam, p: Part): Shape[] {
  const out: Shape[] = [];
  const upAngle = (() => {
    const a = project(c, p.a), b = project(c, p.b);
    return Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD;
  })();
  for (const side of [1, -1]) {
    const ear = surface(p, 0.46, 90 * side);
    if (dot3(ear.n, c.V) > 0.1) out.push(ellipse(project(c, ear.p), 1.4, 2.4, upAngle + 90, 'shade', 0.16));
  }
  // A soft shadow under the brow and nose, only when the face is turned towards us.
  const nose = surface(p, 0.36, 0);
  if (dot3(nose.n, c.V) > 0.45) out.push(ellipse(project(c, nose.p), 1.1, 2, upAngle, 'shade', 0.12));
  return out;
}

// ── Floor ───────────────────────────────────────────────────────────────────

function floorShapes(c: Cam, centreX: number, parts: Part[]): Shape[] {
  const out: Shape[] = [];
  const ring = (cx: number, cz: number, rx: number, rz: number, n = 40): Pt[] =>
    Array.from({ length: n }, (_, i) => project(c, [cx + Math.cos((i / n) * 2 * Math.PI) * rx, FLOOR_Y, cz + Math.sin((i / n) * 2 * Math.PI) * rz]));
  const sink = boundsSink;
  boundsSink = null;
  // A faint pool where the figure stands; no hard edge.
  out.push(path(smoothClosed(ring(centreX, 0, 52, 38)), 'floor', { opacity: 0.35 }));
  // Contact shadow: every part near the floor, dropped straight down, merged into one soft shape.
  const blobs: string[] = [];
  for (const p of parts) {
    const lowY = Math.max(p.a[1], p.b[1]);
    const h = FLOOR_Y - lowY;
    if (h > 30) continue;
    const w = sampleProfile(p.prof, 0.5);
    const r = Math.max(w.w, (w.f + w.b) / 2) * (1 + h / 40);
    const A: V3 = [p.a[0], FLOOR_Y, p.a[2]], B: V3 = [p.b[0], FLOOR_Y, p.b[2]];
    const d = nrm3(sub3(B, A), [1, 0, 0]);
    const n: V3 = [-d[2], 0, d[0]];
    const pts: Pt[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI;
      pts.push(project(c, add3(B, add3(mul3(n, Math.cos(a) * r), mul3(d, Math.sin(a) * r)))));
    }
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      pts.push(project(c, add3(A, add3(mul3(n, Math.cos(a) * r), mul3(d, Math.sin(a) * r)))));
    }
    blobs.push(polygon(pts));
  }
  if (blobs.length) out.push(path(blobs.join(''), 'shade', { opacity: 0.3 }));
  boundsSink = sink;
  return out;
}

// ── Equipment ───────────────────────────────────────────────────────────────

function anchor2(a: Anchor, j: Joints): Pt {
  if (typeof a === 'object') {
    const base = a.from === 'shoulder' ? j.shoulder : j.hip;
    return add2(base, add2(mul2(j.fwd, a.rel[0]), mul2(j.up, a.rel[1])));
  }
  switch (a) {
    case 'handN': return j.handN;
    case 'handF': return j.handF;
    case 'hands': return mul2(add2(j.handN, j.handF), 0.5);
    case 'hip': return j.hip;
    case 'shoulder': return j.shoulder;
    case 'ankleN': return j.ankleN;
    case 'kneeN': return j.kneeN;
    case 'feet': return mul2(add2(j.ankleN, j.ankleF), 0.5);
  }
}

/** Where an anchor is in 3D (hands and feet use the lifted limbs, so bars sit in the hands). */
function anchor3(a: Anchor, j: Joints, s: Skel): V3 {
  const mid = (p: V3, q: V3): V3 => mul3(add3(p, q), 0.5);
  switch (a) {
    case 'handN': return s.arms[0].end;
    case 'handF': return s.arms[1].end;
    case 'hands': return mid(s.arms[0].end, s.arms[1].end);
    case 'ankleN': return s.legs[0].end;
    case 'kneeN': return s.legs[0].mid;
    case 'feet': return mid(s.legs[0].end, s.legs[1].end);
    default: return s.at(anchor2(a, j));
  }
}

/** A round tube (bar, post, cable), with a lit edge. */
function tube(c: Cam, a: V3, b: V3, r: number, tone: Tone): Item {
  const A = project(c, a), B = project(c, b);
  const along = nrm2(sub2(B, A), [1, 0]);
  let n: Pt = [-along[1], along[0]];
  if (dot2(n, [-0.5, -0.86]) < 0) n = mul2(n, -1);
  const e = mul2(n, r * 0.42);
  const shapes = [line(A, B, 2 * r, tone)];
  if (r >= 1) shapes.push(line(add2(A, e), add2(B, e), Math.max(0.5, r * 0.5), 'hi', 0.22));
  return { depth: depthOf(c, mul3(add3(a, b), 0.5)), shapes };
}

/** A cylinder (plate, dumbbell head, roller, wheel): side, then the cap facing the camera with face detail. */
function cylinder(c: Cam, centre: V3, axis: V3, r: number, half: number, tone: Tone, detail: 'plate' | 'plain' | 'wheel' = 'plain'): Item {
  const ax = nrm3(axis);
  const e1 = nrm3(ortho([0, 1, 0], ax), nrm3(ortho([1, 0, 0], ax)));
  const e2 = cross3(ax, e1);
  const ringAt = (k: number, rr: number, n = 22): Pt[] => {
    const cc = add3(centre, mul3(ax, k));
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 2 * Math.PI;
      return project(c, add3(cc, add3(mul3(e1, Math.cos(a) * rr), mul3(e2, Math.sin(a) * rr))));
    });
  };
  const facing = dot3(ax, c.V) >= 0 ? 1 : -1;
  const near = facing * half;
  const shapes: Shape[] = [];
  shapes.push(path(polygon(hull([...ringAt(-half, r), ...ringAt(half, r)])), tone));
  shapes.push(path(polygon(hull([...ringAt(-half, r), ...ringAt(half, r)])), 'shade', { opacity: 0.34 }));
  const face = ringAt(near, r);
  shapes.push(path(smoothClosed(face), tone));
  const lightFacing = dot3(mul3(ax, facing), c.L);
  shapes.push(path(smoothClosed(face), lightFacing > 0 ? 'hi' : 'shade', { opacity: Math.min(0.25, Math.abs(lightFacing) * 0.3) }));
  if (detail === 'plate') {
    shapes.push(path(smoothClosed(ringAt(near, r * 0.84)), 'shade', { opacity: 0.2 }));
    shapes.push(path(smoothClosed(ringAt(near, r * 0.58)), tone));
    shapes.push(path(smoothClosed(ringAt(near, r * 0.22, 14)), 'kitLight'));
    shapes.push(path(smoothClosed(ringAt(near, r * 0.09, 10)), 'kitDark'));
  } else if (detail === 'wheel') {
    shapes.push(path(smoothClosed(ringAt(near, r * 0.68)), 'kit'));
    shapes.push(path(smoothClosed(ringAt(near, r * 0.28, 14)), 'kitLight'));
  }
  return { depth: depthOf(c, centre), shapes };
}

/** A solid block from 8 corners (4 on one face, then the matching 4 on the other), each visible face lit. */
function block(c: Cam, corners: V3[], tone: Tone): Item {
  const faces = [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]];
  const centre = mul3(corners.reduce((s, p) => add3(s, p), [0, 0, 0] as V3), 1 / 8);
  const shapes: Shape[] = [];
  for (const f of faces) {
    const q = f.map((i) => corners[i]);
    let n = nrm3(cross3(sub3(q[1], q[0]), sub3(q[3], q[0])));
    const fc = mul3(q.reduce((s, p) => add3(s, p), [0, 0, 0] as V3), 1 / 4);
    if (dot3(n, sub3(fc, centre)) < 0) n = mul3(n, -1);
    if (dot3(n, c.V) <= 0.01) continue;
    const d = polygon(q.map((p) => project(c, p)));
    const lit = dot3(n, c.L);
    shapes.push(path(d, tone, { stroke: 0.4 }));
    shapes.push(path(d, lit > 0.3 ? 'hi' : 'shade', { opacity: lit > 0.3 ? Math.min(0.16, lit * 0.16) : Math.min(0.42, 0.12 + (0.3 - lit) * 0.3) }));
  }
  return { depth: depthOf(c, centre), shapes };
}

/** A barbell across the body: shaft in three pieces and two loaded ends, so the body can pass between them. */
function barbell(c: Cam, centre: V3, axis: V3, plateR: number, plateAt = 46): Item[] {
  const ax = nrm3(axis);
  const p = (k: number) => add3(centre, mul3(ax, k));
  const items: Item[] = [tube(c, p(-plateAt + 4), p(-14), 1.2, 'kitLight'), tube(c, p(-14), p(14), 1.2, 'kitLight'), tube(c, p(14), p(plateAt - 4), 1.2, 'kitLight')];
  for (const s of [-1, 1]) {
    const inner = cylinder(c, p(s * (plateAt - 5)), ax, 2.8, 1.2, 'kit');
    const plate = cylinder(c, p(s * plateAt), ax, plateR, 2.8, 'kit', 'plate');
    const small = cylinder(c, p(s * (plateAt + 5)), ax, plateR * 0.68, 1.8, 'kit', 'plate');
    const sleeve = tube(c, p(s * (plateAt - 4)), p(s * (plateAt + 14)), 1.7, 'kitLight');
    // Draw each end inside-out or outside-in depending on which way it faces the camera.
    const order = [sleeve, inner, plate, small];
    const towards = dot3(mul3(ax, s), c.V) > 0;
    const shapes = (towards ? order : [sleeve, small, plate, inner]).flatMap((i) => i.shapes);
    items.push({ depth: depthOf(c, p(s * plateAt)), shapes });
  }
  return items;
}

function dumbbell(c: Cam, centre: V3, axis: V3): Item {
  const ax = nrm3(axis);
  const p = (k: number) => add3(centre, mul3(ax, k));
  const facing = dot3(ax, c.V) > 0 ? 1 : -1;
  const head = (s: number) => [cylinder(c, p(s * 8.5), ax, 6.6, 2.2, 'kit'), cylinder(c, p(s * 11.6), ax, 5.2, 1.2, 'kit')];
  const far = head(-facing), near = head(facing);
  const shapes = [...far.reverse().flatMap((i) => i.shapes), ...tube(c, p(-7), p(7), 1.4, 'kitLight').shapes, ...near.flatMap((i) => i.shapes)];
  return { depth: depthOf(c, centre), shapes };
}

/**
 * Equipment as simple 3D solids, shared by the drawn (SVG) figure and the
 * rendered 3D figure. Positions are in the demo's 3D space (x forward, y down, z across).
 */
export type Prim =
  | { k: 'tube'; a: V3; b: V3; r: number; tone: Tone }
  | { k: 'cyl'; c: V3; axis: V3; r: number; half: number; tone: Tone; detail?: 'plate' | 'plain' | 'wheel' }
  | { k: 'block'; corners: V3[]; tone: Tone }
  | { k: 'barbell'; c: V3; axis: V3; plateR: number; plateAt: number }
  | { k: 'dumbbell'; c: V3; axis: V3 }
  | { k: 'bell'; hand: V3; fore: V3 }
  | { k: 'rope'; pts: V3[] }
  | { k: 'ball'; c: V3; r: number; tone: Tone };

export function kitPrims(k: Kit, j: Joints, s: Skel, t: number, demo: Demo): Prim[] {
  const view = demo.view ?? 'side';
  const across: V3 = view === 'side' ? [0, 0, 1] : s.out;
  // Across the body for bars and handles.
  const bodyAcross: V3 = [0, 0, 1];
  switch (k.t) {
    case 'plate':
    case 'barFront': {
      const centre = k.at === 'handN' || k.at === 'handF' || k.at === 'hands'
        ? (view === 'side' ? [s.arms[0].end[0], s.arms[0].end[1], 0] as V3 : mul3(add3(s.arms[0].end, s.arms[1].end), 0.5))
        : anchor3(k.at, j, s);
      const r = k.t === 'plate' ? (k.r ?? 16) : 15;
      return [{ k: 'barbell', c: centre, axis: bodyAcross, plateR: r, plateAt: k.t === 'barFront' ? (k.half ?? 46) + 4 : 46 }];
    }
    case 'dumbbell':
    case 'dumbbellSide': {
      const hands = k.at === 'handN' ? (k.one || view !== 'side' ? [0] : [0, 1]) : k.at === 'handF' ? [1] : [0];
      return hands.map((h): Prim => {
        const centre = s.arms[h].end;
        let axis: V3;
        if (k.t === 'dumbbell') axis = view === 'side' ? [0, 0, 1] : view === 'front' && demo.top === undefined ? [1, 0, 0] : [0, -1, 0];
        else if (k.align) {
          const a = s.arms[h];
          const fore = nrm3(sub3(a.end, a.mid));
          axis = nrm3(cross3(fore, [0, 0, 1]), [1, 0, 0]);
        } else axis = s.dirOf(dir(k.rot ?? 0));
        return { k: 'dumbbell', c: centre, axis };
      });
    }
    case 'kettlebell': {
      const h = mul3(add3(s.arms[0].end, s.arms[1].end), 0.5);
      const hand = view === 'side' ? [s.arms[0].end[0], s.arms[0].end[1], 0] as V3 : h;
      return [{ k: 'bell', hand, fore: nrm3(sub3(s.arms[0].end, s.arms[0].mid)) }];
    }
    case 'wheel': {
      const centre: V3 = view === 'side' ? [s.arms[0].end[0], s.arms[0].end[1], 0] : anchor3(k.at, j, s);
      const r = k.r ?? 8;
      return [
        { k: 'tube', a: add3(centre, [0, 0, -15]), b: add3(centre, [0, 0, 15]), r: 1.5, tone: 'kitLight' },
        { k: 'cyl', c: centre, axis: [0, 0, 1], r, half: 3.2, tone: 'kitDark', detail: 'wheel' },
      ];
    }
    case 'cable': {
      const from = s.at(k.from);
      const hN = s.arms[0].end, hF = s.arms[1].end;
      const single = view !== 'side' || k.at === 'handF';
      const to = single ? anchor3(k.at, j, s) : mul3(add3(hN, hF), 0.5);
      const out: Prim[] = [
        { k: 'tube', a: from, b: to, r: 0.6, tone: 'kitLight' },
        { k: 'cyl', c: from, axis: view === 'side' ? [0, 0, 1] : [1, 0, 0], r: 4.2, half: 1.6, tone: 'frame', detail: 'wheel' },
      ];
      if (!single && len3(sub3(hN, hF)) > 8) out.push({ k: 'tube', a: hN, b: hF, r: 1.5, tone: 'kit' });
      else out.push({ k: 'cyl', c: to, axis: [0, 0, 1], r: 2.4, half: 3, tone: 'kit' });
      return out;
    }
    case 'rope': {
      const hN = s.arms[0].end, hF = s.arms[1].end;
      const ang = t * 360 + 90;
      const p = s.at(add2(k.center, [Math.cos(ang * RAD) * k.rx, Math.sin(ang * RAD) * k.ry]));
      // The rope hangs from both hands through the swing point: a smooth curve of points along it.
      const ctrl = sub3(mul3(p, 2), mul3(add3(hN, hF), 0.5));
      const pts = Array.from({ length: 13 }, (_, i): V3 => {
        const u = i / 12;
        return add3(add3(mul3(hN, (1 - u) * (1 - u)), mul3(ctrl, 2 * u * (1 - u))), mul3(hF, u * u));
      });
      return [{ k: 'rope', pts }];
    }
    case 'rect': {
      const o: Pt = k.at ? anchor2(k.at, j) : [0, 0];
      const cx = o[0] + k.x + k.w / 2, cy = o[1] + k.y + k.h / 2;
      const u = dir(k.rot ?? 0), v = dir((k.rot ?? 0) + 90);
      const corners2: Pt[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => add2([cx, cy], add2(mul2(u, (a * k.w) / 2), mul2(v, (b * k.h) / 2))));
      const depth = k.depth ?? (demo.top !== undefined ? 8 : 13);
      const pts = corners2.map((q) => s.at(q));
      if (demo.top !== undefined) {
        // Seen from above: the rectangle is the top of a block under the body.
        const y0 = demo.top + 10;
        return [{ k: 'block', corners: [...pts.map((p) => [p[0], y0, p[2]] as V3), ...pts.map((p) => [p[0], y0 + depth, p[2]] as V3)], tone: k.tone ?? 'pad' }];
      }
      return [{ k: 'block', corners: [...pts.map((p) => add3(p, mul3(across, -depth))), ...pts.map((p) => add3(p, mul3(across, depth)))], tone: k.tone ?? 'pad' }];
    }
    case 'line': {
      const o: Pt = k.at ? anchor2(k.at, j) : [0, 0];
      const a = s.at(add2(o, k.a)), b = s.at(add2(o, k.b));
      return (k.z ?? [0]).map((z): Prim => ({ k: 'tube', a: add3(a, mul3(across, z)), b: add3(b, mul3(across, z)), r: k.w / 2, tone: k.tone ?? 'frame' }));
    }
    case 'circle': {
      const base = k.at === 'kneeN' || k.at === 'ankleN' ? anchor3(k.at, j, s) : k.at ? s.at(anchor2(k.at, j)) : [0, 0, 0] as V3;
      const centre0 = k.at === 'kneeN' || k.at === 'ankleN' ? add3([base[0], base[1], 0], s.dirOf(k.c)) : s.at(add2(k.at ? anchor2(k.at, j) : [0, 0], k.c));
      if (k.len === 0) return [{ k: 'ball', c: k.at === 'hands' ? anchor3('hands', j, s) : centre0, r: k.r, tone: k.tone ?? 'kit' }];
      const axis: V3 = k.axis === 'x' ? [1, 0, 0] : across;
      const big = k.r >= 12;
      const half = k.len ?? (big ? 3 : 10);
      return (k.z ?? [0]).map((z): Prim => ({ k: 'cyl', c: add3(centre0, mul3(across, z)), axis, r: k.r, half, tone: k.tone ?? 'kit', detail: big ? 'wheel' : 'plain' }));
    }
    case 'box3': {
      const [a, b] = [k.a, k.b];
      const corners: V3[] = [[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]], [a[0], b[1], a[2]], [a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]];
      return [{ k: 'block', corners, tone: k.tone ?? 'pad' }];
    }
    case 'tube3': return [{ k: 'tube', a: k.a, b: k.b, r: k.r, tone: k.tone ?? 'frame' }];
  }
}

/** Equipment that stays put behind the body (frames, benches, floor items). */
export function kitIsFixed(k: Kit): boolean {
  return (k.t === 'rect' || k.t === 'line' || k.t === 'circle' || k.t === 'box3' || k.t === 'tube3') && (k.layer ?? 'mid') === 'back';
}

function kettlebellItem(c: Cam, hand: V3, fore: V3): Item {
  const body = add3(hand, mul3(fore, 11));
  const ring: Pt[] = Array.from({ length: 20 }, (_, i) => {
    const a = (i / 20) * 2 * Math.PI;
    return project(c, add3(add3(hand, mul3(fore, 3)), add3(mul3(fore, Math.cos(a) * -4.5), mul3([0, 0, 1], Math.sin(a) * 5.5))));
  });
  const B = project(c, body);
  return {
    depth: depthOf(c, body),
    shapes: [
      path(smoothClosed(ring), 'kit', { stroke: 2.6, fill: false }),
      circle(B, 9.5, 'kit'),
      circle(add2(B, [2.4, 2.6]), 8, 'shade', 0.25),
      ellipse(add2(B, [-3, -3.4]), 3.4, 2.2, -30, 'hi', 0.25),
    ],
  };
}

function primItems(c: Cam, p: Prim): Item[] {
  switch (p.k) {
    case 'tube': return [tube(c, p.a, p.b, p.r, p.tone)];
    case 'cyl': return [cylinder(c, p.c, p.axis, p.r, p.half, p.tone, p.detail)];
    case 'block': return [block(c, p.corners, p.tone)];
    case 'barbell': return barbell(c, p.c, p.axis, p.plateR, p.plateAt);
    case 'dumbbell': return [dumbbell(c, p.c, p.axis)];
    case 'bell': return [kettlebellItem(c, p.hand, p.fore)];
    case 'rope': {
      const pts = p.pts.map((q) => project(c, q));
      return [{ depth: depthOf(c, p.pts[6]), shapes: [path(smoothOpen(pts), 'kitLight', { stroke: 1.6, fill: false })] }];
    }
    case 'ball': {
      const C = project(c, p.c), r = p.r;
      return [{
        depth: depthOf(c, p.c) + 6,
        shapes: [circle(C, r, p.tone), circle(add2(C, [r * 0.22, r * 0.26]), r * 0.82, 'shade', 0.25), ellipse(add2(C, [-r * 0.32, -r * 0.36]), r * 0.36, r * 0.24, -30, 'hi', 0.25)],
      }];
    }
  }
}

function kitItems(c: Cam, k: Kit, j: Joints, s: Skel, t: number, demo: Demo): Item[] {
  return kitPrims(k, j, s, t, demo).flatMap((p) => primItems(c, p));
}

// ── Putting it together ─────────────────────────────────────────────────────

function render(demo: Demo, t: number, muscles: DemoMuscles, painted?: Set<Muscle>): Shape[] {
  const view = demo.view ?? 'side';
  const p = poseAt(demo, t);
  const far = demo.farPhase ? poseAt(demo, t + demo.farPhase) : undefined;
  const j = solvePose(p, view, far);
  const s = liftPose(demo, j);
  const cam = makeCam(cameraFor(demo, muscles) === 'rear', demo.pitch ?? 14);
  const parts = bodyParts(s);
  const all = [...muscles.primary, ...muscles.secondary.filter((m) => !muscles.primary.includes(m))];
  const level = (m: Muscle): Level => (muscles.primary.includes(m) ? 2 : muscles.secondary.includes(m) ? 1 : 0);
  const ordered = [...all].sort((a, b) => level(a) - level(b));

  const out: Shape[] = [];
  const back: Item[] = [], sorted: Item[] = [];
  for (const k of demo.kit ?? []) {
    const items = kitItems(cam, k, j, s, wrap(t), demo);
    if (k.layer === 'front') for (const i of items) i.depth += 4;
    const fixed = kitIsFixed(k);
    (fixed ? back : sorted).push(...items);
  }
  if (demo.floor !== false) {
    const cx = demo.keys.reduce((sum, k) => sum + k.hip[0], 0) / demo.keys.length;
    out.push(...floorShapes(cam, view === 'side' || demo.top !== undefined ? cx : FRONT_X, parts));
  }
  back.sort((a, b) => a.depth - b.depth);
  for (const i of back) out.push(...i.shapes);
  // One silhouette under the whole figure, so it reads as a single body against the background.
  out.push(path(parts.map((q) => partOutline(cam, q)).join(''), 'bodyLine', { stroke: 1.1, strokeTone: 'bodyLine' }));
  for (const q of parts) {
    const mid = mul3(add3(q.a, q.b), 0.5);
    sorted.push({ depth: depthOf(cam, mid) + q.bias, shapes: partShapes(cam, q, level, ordered, painted) });
  }
  sorted.sort((a, b) => a.depth - b.depth);
  for (const i of sorted) out.push(...i.shapes);
  return out.filter((x) => x.type !== 'path' || x.d);
}

/** The posed body in 3D at time t, and the 2D joints it was lifted from. */
export function demoBody(demo: Demo, t: number): { j: Joints; s: Skel } {
  const p = poseAt(demo, t);
  const far = demo.farPhase ? poseAt(demo, t + demo.farPhase) : undefined;
  const j = solvePose(p, demo.view ?? 'side', far);
  return { j, s: liftPose(demo, j) };
}

/** The camera a demo is seen through (screen right, down, towards the viewer, and the light). */
export function demoCamera(demo: Demo, muscles: DemoMuscles): Cam {
  return makeCam(cameraFor(demo, muscles) === 'rear', demo.pitch ?? 14);
}

/** The point that stays fixed on screen; screen = PIVOT + (p − PIVOT)·(R, D). */
export const CAMERA_PIVOT = PIVOT;

/** Everything to draw at time t, back to front. */
export function demoShapes(demo: Demo, t: number, muscles: DemoMuscles): Shape[] {
  return render(demo, t, muscles);
}

const viewCache = new WeakMap<Demo, Map<string, { box: [number, number, number, number]; painted: Muscle[] }>>();

/**
 * The framing for a demo (a 6:5 box that fits the figure and equipment through
 * the whole movement) and which of the given muscles actually get painted.
 */
export function demoView(demo: Demo, muscles: DemoMuscles): { box: [number, number, number, number]; painted: Muscle[] } {
  const key = `${muscles.primary.join(',')}|${muscles.secondary.join(',')}`;
  let byKey = viewCache.get(demo);
  if (!byKey) viewCache.set(demo, (byKey = new Map()));
  const hit = byKey.get(key);
  if (hit) return hit;
  const pts: Pt[] = [];
  const painted = new Set<Muscle>();
  const prev = boundsSink;
  boundsSink = pts;
  try {
    for (let i = 0; i < 16; i++) render(demo, i / 16, muscles, painted);
  } finally {
    boundsSink = prev;
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  const m = 7;
  x0 -= m; y0 -= m; x1 += m; y1 += m + (demo.floor === false ? 0 : 6);
  let w = Math.max(x1 - x0, 180), h = Math.max(y1 - y0, 150);
  if (w / h > 1.2) h = w / 1.2;
  else w = h * 1.2;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const box: [number, number, number, number] = [r1(cx - w / 2), r1(cy - h / 2), r1(w), r1(h)];
  const all = [...muscles.primary, ...muscles.secondary];
  const result = { box, painted: all.filter((x, i) => all.indexOf(x) === i && painted.has(x)) };
  byKey.set(key, result);
  return result;
}

/** The muscles that will be painted for a demo (used by tests and the caption). */
export function visibleMuscles(demo: Demo, muscles: DemoMuscles): Muscle[] {
  return demoView(demo, muscles).painted;
}
