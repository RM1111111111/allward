/**
 * Animated exercise demonstrations — the figure "rig".
 *
 * An original, flat-shaded mannequin drawn in ALLWARD's style (not traced or
 * copied from any app, video or photo). A pose is a handful of numbers (hip
 * position, torso angle, where each hand and foot goes); the rig works out the
 * elbows and knees with two-bone inverse kinematics so hands stay on the bar and
 * feet stay planted while the body moves. `demoShapes` turns a moment of a demo
 * into plain shapes (paths, circles, lines) that any renderer can draw — the
 * app uses react-native-svg, tests inspect the numbers directly.
 *
 * Coordinates: a 240 × 200 box, y pointing down, angles in degrees where 0° is
 * "to the right" and 90° is "down". The floor sits at y = FLOOR_Y.
 */
import type { Muscle } from './guides';

export type Pt = [number, number];

export const VIEW_W = 240;
export const VIEW_H = 200;
export const FLOOR_Y = 178;

/** Segment lengths of the figure. */
export const BONES = { torso: 50, upperArm: 29, forearm: 27, thigh: 43, shin: 41, foot: 12, neck: 7, head: 9.5 } as const;

/**
 * Where a hand or foot goes.
 * - `to`: an absolute point (hands on a fixed bar, feet planted on the floor).
 * - `rel`: a point in the torso's frame, [forward, along-torso], measured from the
 *   shoulder (arms) or hip (legs) — for things that move with the body.
 * - `fk`: absolute angles of the two bones (upper, lower) — for swinging limbs.
 * `bend` picks which way the elbow or knee folds. `fs` (foreshortening) scales the
 * limb's length on screen for limbs pointing towards or away from the camera
 * (negative flips the bone through the joint); `fs2` sets the lower bone separately.
 */
export type Limb =
  | { to: Pt; bend: 1 | -1; fs?: number }
  | { rel: Pt; bend: 1 | -1; fs?: number }
  | { fk: Pt; fs?: number; fs2?: number };

export interface Pose {
  hip: Pt;
  /** Direction from hips to shoulders. */
  torso: number;
  /** Extra head tilt relative to the torso. */
  head?: number;
  armN: Limb;
  armF?: Limb;
  legN: Limb;
  legF?: Limb;
  /** Foot angles (the direction from ankle to toes). Default 0 (toes to the right). */
  footN?: number;
  footF?: number;
  /** Seconds-weight of the pause on this key (ease demos). Default 0.35. */
  hold?: number;
  /** Weight of the move from this key to the next (ease demos). Default 1. */
  move?: number;
}

/** Highlightable body parts. */
export type Seg = 'upperTorso' | 'lowerTorso' | 'shoulder' | 'upperArm' | 'forearm' | 'glute' | 'thigh' | 'shin';

export type Anchor = 'handN' | 'handF' | 'hands' | 'hip' | 'shoulder' | 'ankleN' | 'kneeN' | 'feet' | { from: 'shoulder' | 'hip'; rel: Pt };

export type Tone = 'body' | 'bodyFar' | 'work' | 'workFar' | 'kit' | 'kitDark' | 'floor';

export type Kit =
  /** A barbell seen end-on (side view): a plate. */
  | { t: 'plate'; at: Anchor; r?: number; layer?: Layer }
  /** A barbell seen from the front: bar with plates at both ends. */
  | { t: 'barFront'; at: Anchor; half?: number; layer?: Layer }
  /** A dumbbell seen end-on. */
  | { t: 'dumbbell'; at: Anchor; layer?: Layer }
  /** A dumbbell seen along its side (handle visible), turned to `rot` degrees. */
  | { t: 'dumbbellSide'; at: Anchor; rot?: number; align?: 'forearmN' | 'forearmF'; layer?: Layer }
  | { t: 'kettlebell'; at: Anchor; layer?: Layer }
  | { t: 'wheel'; at: Anchor; r?: number; layer?: Layer }
  /** A cable from a fixed pulley to a moving handle. */
  | { t: 'cable'; from: Pt; at: Anchor; layer?: Layer }
  /** A skipping rope swung around the body by the hands. */
  | { t: 'rope'; center: Pt; rx: number; ry: number; layer?: Layer }
  /** A rectangle (optionally attached to an anchor and rotated about its centre). */
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; rot?: number; at?: Anchor; tone?: Tone; layer?: Layer }
  | { t: 'line'; a: Pt; b: Pt; w: number; at?: Anchor; tone?: Tone; layer?: Layer }
  | { t: 'circle'; c: Pt; r: number; at?: Anchor; tone?: Tone; layer?: Layer };

export type Layer = 'back' | 'mid' | 'front';

export interface Demo {
  /** Side view (default) shows depth with a darker far side; front view is symmetric. */
  view?: 'side' | 'front';
  keys: Pose[];
  /** ease: pause on each key and ease between them; smooth: one continuous loop. */
  loop?: 'ease' | 'smooth';
  /** Length of one repetition in milliseconds. */
  ms: number;
  /** Smooth loops: far limbs run this far ahead in the cycle (0.5 for running and cycling). */
  farPhase?: number;
  kit?: Kit[];
  floor?: boolean;
  /** Override the highlighted parts (normally derived from the exercise's main muscles). */
  work?: Seg[];
  /** Front view: draw the legs over the body (knees pulled up towards the camera). */
  legsInFront?: boolean;
  /** The visible area [x, y, w, h]; keep the 6:5 shape. Default DEFAULT_BOX. */
  box?: [number, number, number, number];
}

export const DEFAULT_BOX: [number, number, number, number] = [0, 0, VIEW_W, VIEW_H];

export type Shape =
  | { type: 'path'; d: string; tone: Tone; stroke?: number; fill?: boolean }
  | { type: 'circle'; cx: number; cy: number; r: number; tone: Tone }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; w: number; tone: Tone };

// ── Geometry ────────────────────────────────────────────────────────────────

const RAD = Math.PI / 180;
export const dir = (deg: number, len = 1): Pt => [Math.cos(deg * RAD) * len, Math.sin(deg * RAD) * len];
const add = (p: Pt, v: Pt): Pt => [p[0] + v[0], p[1] + v[1]];
const sub = (p: Pt, v: Pt): Pt => [p[0] - v[0], p[1] - v[1]];
const scale = (v: Pt, k: number): Pt => [v[0] * k, v[1] * k];
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Two-bone IK: joint and end point reaching from `root` towards `target`. */
export function twoBone(root: Pt, target: Pt, l1: number, l2: number, bend: 1 | -1): { joint: Pt; end: Pt } {
  const dx = target[0] - root[0];
  const dy = target[1] - root[1];
  const want = Math.hypot(dx, dy);
  const lo = Math.abs(l1 - l2) + 0.01;
  const hi = l1 + l2 - 0.01;
  const d = Math.min(Math.max(want, lo), hi);
  const th = want > 1e-6 ? Math.atan2(dy, dx) : Math.PI / 2;
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const a = Math.acos(Math.min(1, Math.max(-1, cos)));
  const joint: Pt = [root[0] + Math.cos(th + bend * a) * l1, root[1] + Math.sin(th + bend * a) * l1];
  const end: Pt = [root[0] + Math.cos(th) * d, root[1] + Math.sin(th) * d];
  return { joint, end };
}

/** A tapered capsule (two circles joined by their outer tangents) as an SVG path. */
export function capsulePath(a: Pt, b: Pt, ra: number, rb: number): string {
  const d = dist(a, b);
  if (d <= Math.abs(ra - rb) + 0.01) {
    const [c, r] = ra >= rb ? [a, ra] : [b, rb];
    return circlePath(c, r);
  }
  const th = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const al = Math.acos((ra - rb) / d);
  const p = (c: Pt, r: number, ang: number): Pt => [c[0] + Math.cos(ang) * r, c[1] + Math.sin(ang) * r];
  const A1 = p(a, ra, th + al), A2 = p(a, ra, th - al), B1 = p(b, rb, th + al), B2 = p(b, rb, th - al);
  const bigB = 2 * al > Math.PI ? 1 : 0;
  const bigA = 2 * al < Math.PI ? 1 : 0;
  return `M${r1(A1[0])} ${r1(A1[1])}L${r1(B1[0])} ${r1(B1[1])}A${rb} ${rb} 0 ${bigB} 0 ${r1(B2[0])} ${r1(B2[1])}L${r1(A2[0])} ${r1(A2[1])}A${ra} ${ra} 0 ${bigA} 0 ${r1(A1[0])} ${r1(A1[1])}Z`;
}

function circlePath(c: Pt, r: number): string {
  return `M${r1(c[0] - r)} ${r1(c[1])}a${r} ${r} 0 1 0 ${r1(2 * r)} 0a${r} ${r} 0 1 0 ${r1(-2 * r)} 0Z`;
}

const polyPath = (pts: Pt[]) => `M${pts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join('L')}Z`;

// ── Timeline ────────────────────────────────────────────────────────────────

/** Weighted blend of structurally identical values (numbers, arrays, objects). Non-numbers come from `values[pick]`. */
function blend(values: unknown[], weights: number[], pick: number): unknown {
  const v0 = values[pick];
  if (typeof v0 === 'number') {
    let s = 0;
    for (let i = 0; i < values.length; i++) s += (values[i] as number) * weights[i];
    return s;
  }
  if (Array.isArray(v0)) return v0.map((_, j) => blend(values.map((v) => (v as unknown[])[j]), weights, pick));
  if (v0 && typeof v0 === 'object') {
    const o: Record<string, unknown> = {};
    for (const k of Object.keys(v0)) {
      const parts = values.map((v) => (v as Record<string, unknown>)?.[k]);
      // Which way a joint folds is a choice, not a quantity: never blend it.
      o[k] = k === 'bend' || parts.some((p) => p === undefined) ? (v0 as Record<string, unknown>)[k] : blend(parts, weights, pick);
    }
    return o;
  }
  return v0;
}

export const easeInOut = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const wrap = (t: number) => ((t % 1) + 1) % 1;

/** The pose at time t (0–1, wrapping) of a demo's loop. */
export function poseAt(demo: Demo, t: number): Pose {
  const keys = demo.keys;
  const n = keys.length;
  if (n === 1) return keys[0];
  t = wrap(t);
  if (demo.loop === 'smooth') {
    const s = t * n;
    const i = Math.floor(s) % n;
    const u = s - Math.floor(s);
    const w = [(-u * u * u + 2 * u * u - u) / 2, (3 * u * u * u - 5 * u * u + 2) / 2, (-3 * u * u * u + 4 * u * u + u) / 2, (u * u * u - u * u) / 2];
    const ps = [keys[(i - 1 + n) % n], keys[i], keys[(i + 1) % n], keys[(i + 2) % n]];
    return blend(ps, w, 1) as Pose;
  }
  const parts: { hold: number; move: number }[] = keys.map((k) => ({ hold: k.hold ?? 0.35, move: k.move ?? 1 }));
  const total = parts.reduce((s, p) => s + p.hold + p.move, 0);
  let x = t * total;
  for (let i = 0; i < n; i++) {
    if (x < parts[i].hold) return keys[i];
    x -= parts[i].hold;
    if (x < parts[i].move) {
      const u = easeInOut(x / parts[i].move);
      return blend([keys[i], keys[(i + 1) % n]], [1 - u, u], 0) as Pose;
    }
    x -= parts[i].move;
  }
  return keys[0];
}

// ── Solving a pose ──────────────────────────────────────────────────────────

export interface Joints {
  hip: Pt; shoulder: Pt; mid: Pt; headC: Pt; neck: Pt;
  /** Unit vectors: along the torso (hip → shoulder), and the body's "forward" (side view) or "sideways" (front view). */
  up: Pt; fwd: Pt;
  shoulderN: Pt; shoulderF: Pt; hipN: Pt; hipF: Pt;
  elbowN: Pt; handN: Pt; elbowF: Pt; handF: Pt;
  kneeN: Pt; ankleN: Pt; toeN: Pt; kneeF: Pt; ankleF: Pt; toeF: Pt;
}

const SHOULDER_HALF = 13;
const HIP_HALF = 7;

function mirrorLimb(l: Limb, hip: Pt, torso: number): Limb {
  if ('fk' in l) return { fk: [2 * torso - l.fk[0], 2 * torso - l.fk[1]], fs: l.fs, fs2: l.fs2 };
  if ('rel' in l) return { rel: l.rel, bend: (-l.bend) as 1 | -1, fs: l.fs };
  // Reflect the target across the torso's axis line through the hip.
  const u = dir(torso);
  const v = sub(l.to, hip);
  const along = v[0] * u[0] + v[1] * u[1];
  const proj = scale(u, along);
  const perp = sub(v, proj);
  return { to: add(hip, sub(proj, perp)), bend: (-l.bend) as 1 | -1, fs: l.fs };
}

function solveLimb(l: Limb, root: Pt, fwd: Pt, up: Pt, len1: number, len2: number): { joint: Pt; end: Pt } {
  const k = l.fs ?? 1;
  if ('fk' in l) {
    const joint = add(root, dir(l.fk[0], len1 * k));
    return { joint, end: add(joint, dir(l.fk[1], len2 * (l.fs2 ?? k))) };
  }
  const target = 'to' in l ? l.to : add(root, add(scale(fwd, l.rel[0]), scale(up, l.rel[1])));
  if (k < 0.999) {
    // Foreshortened IK: solve in a scaled space around the root.
    const local = scale(sub(target, root), 1 / k);
    const r = twoBone([0, 0], local, len1, len2, l.bend);
    return { joint: add(root, scale(r.joint, k)), end: add(root, scale(r.end, k)) };
  }
  return twoBone(root, target, len1, len2, l.bend);
}

/** Positions of every joint for a pose. `far` supplies the far-side limbs (phase-shifted loops). */
export function solvePose(p: Pose, view: 'side' | 'front' = 'side', far?: Pose): Joints {
  const up = dir(p.torso);
  const fwd = dir(p.torso + 90);
  const hip = p.hip;
  const shoulder = add(hip, scale(up, BONES.torso));
  const mid = add(hip, scale(up, BONES.torso * 0.48));
  const headDir = dir(p.torso + (p.head ?? 0));
  const neck = add(shoulder, scale(headDir, BONES.neck * 0.6));
  const headC = add(shoulder, scale(headDir, BONES.neck + BONES.head));
  const front = view === 'front';
  const shoulderN = front ? add(shoulder, scale(fwd, SHOULDER_HALF)) : shoulder;
  const shoulderF = front ? sub(shoulder, scale(fwd, SHOULDER_HALF)) : shoulder;
  const hipN = front ? add(hip, scale(fwd, HIP_HALF)) : hip;
  const hipF = front ? sub(hip, scale(fwd, HIP_HALF)) : hip;
  const fwdF: Pt = front ? scale(fwd, -1) : fwd;

  const armF = p.armF ?? (far ? far.armN : front ? mirrorLimb(p.armN, hip, p.torso) : p.armN);
  const legF = p.legF ?? (far ? far.legN : front ? mirrorLimb(p.legN, hip, p.torso) : p.legN);
  const footF = p.footF ?? (far ? far.footN : undefined) ?? (front ? undefined : p.footN);

  const aN = solveLimb(p.armN, shoulderN, fwd, up, BONES.upperArm, BONES.forearm);
  const aF = solveLimb(armF, shoulderF, fwdF, up, BONES.upperArm, BONES.forearm);
  const lN = solveLimb(p.legN, hipN, fwd, up, BONES.thigh, BONES.shin);
  const lF = solveLimb(legF, hipF, fwdF, up, BONES.thigh, BONES.shin);
  // Front view: feet point outwards a little and are drawn short (they point at the camera).
  const footLen = front ? 5 : BONES.foot;
  const toeN = add(lN.end, dir(front ? 90 : p.footN ?? 0, footLen));
  const toeF = add(lF.end, dir(front ? 90 : footF ?? 0, footLen));
  return {
    hip, shoulder, mid, headC, neck, up, fwd, shoulderN, shoulderF, hipN, hipF,
    elbowN: aN.joint, handN: aN.end, elbowF: aF.joint, handF: aF.end,
    kneeN: lN.joint, ankleN: lN.end, toeN, kneeF: lF.joint, ankleF: lF.end, toeF,
  };
}

// ── Muscles → highlighted parts ─────────────────────────────────────────────

const MUSCLE_SEG: Record<Muscle, Seg | null> = {
  chest: 'upperTorso', upperBack: 'upperTorso', lats: 'upperTorso', traps: 'upperTorso',
  frontDelts: 'shoulder', sideDelts: 'shoulder', rearDelts: 'shoulder',
  biceps: 'upperArm', triceps: 'upperArm', forearms: 'forearm',
  abs: 'lowerTorso', obliques: 'lowerTorso', lowerBack: 'lowerTorso', hipFlexors: 'lowerTorso',
  glutes: 'glute', quads: 'thigh', hamstrings: 'thigh', adductors: 'thigh', calves: 'shin', heart: null,
};

export function segmentsFor(muscles: Muscle[]): Seg[] {
  const out: Seg[] = [];
  for (const m of muscles) {
    const s = MUSCLE_SEG[m];
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

// ── Drawing ─────────────────────────────────────────────────────────────────

/** Offset of the far side of the body in side view (a hint of depth). */
const FAR_OFFSET: Pt = [3, -3];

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

function kitShapes(k: Kit, j: Joints, t: number): Shape[] {
  const circle = (c: Pt, r: number, tone: Tone): Shape => ({ type: 'circle', cx: r1(c[0]), cy: r1(c[1]), r, tone });
  const line = (a: Pt, b: Pt, w: number, tone: Tone): Shape => ({ type: 'line', x1: r1(a[0]), y1: r1(a[1]), x2: r1(b[0]), y2: r1(b[1]), w, tone });
  const rect = (cx: number, cy: number, w: number, h: number, rot: number, tone: Tone): Shape => {
    const u = dir(rot), v = dir(rot + 90);
    const c: Pt = [cx, cy];
    const pts: Pt[] = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => add(c, add(scale(u, x), scale(v, y))));
    return { type: 'path', d: polyPath(pts), tone, stroke: 0 };
  };
  switch (k.t) {
    case 'plate': {
      const c = anchorPoint(k.at, j);
      const r = k.r ?? 16;
      return [circle(c, r, 'kit'), circle(c, Math.max(2.5, r * 0.3), 'kitDark')];
    }
    case 'barFront': {
      const c = anchorPoint(k.at, j);
      const half = k.half ?? 46;
      const u = j.fwd;
      const L = add(c, scale(u, -half)), R = add(c, scale(u, half));
      return [line(L, R, 3, 'kit'), rect(L[0], L[1], 6, 30, Math.atan2(u[1], u[0]) / RAD, 'kit'), rect(R[0], R[1], 6, 30, Math.atan2(u[1], u[0]) / RAD, 'kit')];
    }
    case 'dumbbell': {
      const c = anchorPoint(k.at, j);
      return [circle(c, 7.5, 'kit'), circle(c, 2.5, 'kitDark')];
    }
    case 'dumbbellSide': {
      const c = anchorPoint(k.at, j);
      const fore = k.align === 'forearmN' ? sub(j.handN, j.elbowN) : k.align === 'forearmF' ? sub(j.handF, j.elbowF) : null;
      const rot = (k.rot ?? 0) + (fore ? Math.atan2(fore[1], fore[0]) / RAD + 90 : 0);
      const u = dir(rot);
      const a = add(c, scale(u, -8)), b = add(c, scale(u, 8));
      return [line(a, b, 3, 'kit'), rect(a[0], a[1], 6, 14, rot, 'kit'), rect(b[0], b[1], 6, 14, rot, 'kit')];
    }
    case 'kettlebell': {
      const c = anchorPoint(k.at, j);
      return [
        { type: 'path', d: `M${r1(c[0] - 5)} ${r1(c[1] + 3)}A6 6 0 0 1 ${r1(c[0] + 5)} ${r1(c[1] + 3)}`, tone: 'kit', stroke: 3, fill: false },
        circle([c[0], c[1] + 11], 9, 'kit'),
      ];
    }
    case 'wheel': {
      const c = anchorPoint(k.at, j);
      const r = k.r ?? 8;
      return [circle(c, r, 'kit'), circle(c, r * 0.35, 'kitDark')];
    }
    case 'cable': {
      const c = anchorPoint(k.at, j);
      return [line(k.from, c, 1.5, 'kit'), circle(k.from, 4, 'kitDark'), circle(c, 3, 'kit')];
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
      return [{ type: 'path', d: `M${r1(h[0])} ${r1(h[1])}A${r} ${r} 0 0 ${sweep} ${r1(p[0])} ${r1(p[1])}`, tone: 'kit', stroke: 2, fill: false }];
    }
    case 'rect': {
      const o = k.at ? anchorPoint(k.at, j) : [0, 0];
      return [rect(o[0] + k.x + k.w / 2, o[1] + k.y + k.h / 2, k.w, k.h, k.rot ?? 0, k.tone ?? 'kitDark')];
    }
    case 'line': {
      const o: Pt = k.at ? anchorPoint(k.at, j) : [0, 0];
      return [line(add(o, k.a), add(o, k.b), k.w, k.tone ?? 'kitDark')];
    }
    case 'circle': {
      const o: Pt = k.at ? anchorPoint(k.at, j) : [0, 0];
      return [circle(add(o, k.c), k.r, k.tone ?? 'kit')];
    }
  }
}

/** Everything to draw at time t, back to front. */
export function demoShapes(demo: Demo, t: number, work: Seg[]): Shape[] {
  const view = demo.view ?? 'side';
  const p = poseAt(demo, t);
  const far = demo.farPhase ? poseAt(demo, t + demo.farPhase) : undefined;
  const j = solvePose(p, view, far);
  const W = (s: Seg, near = true): Tone => (work.includes(s) ? (near ? 'work' : 'workFar') : near ? 'body' : 'bodyFar');
  const cap = (a: Pt, b: Pt, ra: number, rb: number, tone: Tone): Shape => ({ type: 'path', d: capsulePath(a, b, ra, rb), tone });
  const out: Shape[] = [];
  const kit = (layer: Layer) => {
    for (const k of demo.kit ?? []) if ((k.layer ?? 'mid') === layer) out.push(...kitShapes(k, j, wrap(t)));
  };

  kit('back');
  const box = demo.box ?? DEFAULT_BOX;
  if (demo.floor !== false) out.push({ type: 'line', x1: box[0] + 12, y1: FLOOR_Y + 1.5, x2: box[0] + box[2] - 12, y2: FLOOR_Y + 1.5, w: 3, tone: 'floor' });

  const leg = (hip: Pt, knee: Pt, ankle: Pt, toe: Pt, near: boolean, o: Pt = [0, 0]) => {
    out.push(cap(add(knee, o), add(ankle, o), 5.5, 4, W('shin', near)));
    out.push(cap(add(ankle, o), add(toe, o), 3.6, 2.6, near ? 'body' : 'bodyFar'));
    out.push(cap(add(hip, o), add(knee, o), 8, 6, W('thigh', near)));
  };
  const arm = (shoulder: Pt, elbow: Pt, hand: Pt, near: boolean, o: Pt = [0, 0]) => {
    out.push(cap(add(elbow, o), add(hand, o), 4.3, 3.3, W('forearm', near)));
    out.push(cap(add(shoulder, o), add(elbow, o), 5.6, 4.5, W('upperArm', near)));
    out.push({ type: 'circle', cx: r1(hand[0] + o[0]), cy: r1(hand[1] + o[1]), r: 3.8, tone: near ? 'body' : 'bodyFar' });
  };
  const head = () => {
    out.push(cap(j.shoulder, j.neck, 4.6, 4.2, 'body'));
    out.push({ type: 'circle', cx: r1(j.headC[0]), cy: r1(j.headC[1]), r: BONES.head, tone: 'body' });
  };

  if (view === 'side') {
    leg(j.hip, j.kneeF, j.ankleF, j.toeF, false, FAR_OFFSET);
    arm(j.shoulder, j.elbowF, j.handF, false, FAR_OFFSET);
    // Glutes sit just behind the hip.
    out.push({ type: 'circle', cx: r1(j.hip[0] - j.fwd[0] * 2.5), cy: r1(j.hip[1] - j.fwd[1] * 2.5), r: 9.5, tone: W('glute') });
    out.push(cap(j.hip, j.mid, 9.5, 10, W('lowerTorso')));
    out.push(cap(j.mid, add(j.shoulder, scale(j.up, -3)), 10.5, 10, W('upperTorso')));
    head();
    // A small nose shows which way the figure faces.
    const face = dir((Math.atan2(j.headC[1] - j.neck[1], j.headC[0] - j.neck[0]) / RAD) + 90);
    out.push({ type: 'circle', cx: r1(j.headC[0] + face[0] * 8.8), cy: r1(j.headC[1] + face[1] * 8.8), r: 2.4, tone: 'body' });
    leg(j.hip, j.kneeN, j.ankleN, j.toeN, true);
    kit('mid');
    arm(j.shoulder, j.elbowN, j.handN, true);
    if (work.includes('shoulder')) out.push({ type: 'circle', cx: r1(j.shoulder[0]), cy: r1(j.shoulder[1]), r: 6.4, tone: 'work' });
  } else {
    const legs = () => {
      leg(j.hipF, j.kneeF, j.ankleF, j.toeF, true);
      leg(j.hipN, j.kneeN, j.ankleN, j.toeN, true);
    };
    if (!demo.legsInFront) legs();
    const s = j.fwd;
    const at = (c: Pt, k: number): Pt => add(c, scale(s, k));
    const waist = add(j.hip, scale(j.up, BONES.torso * 0.5));
    const top = add(j.shoulder, scale(j.up, -2));
    out.push({ type: 'path', d: polyPath([at(waist, -10.5), at(waist, 10.5), at(j.hip, 11), at(j.hip, -11)]), tone: W('lowerTorso'), stroke: 7 });
    out.push({ type: 'path', d: polyPath([at(top, -14), at(top, 14), at(waist, 11), at(waist, -11)]), tone: W('upperTorso'), stroke: 7 });
    head();
    if (demo.legsInFront) legs();
    kit('mid');
    arm(j.shoulderF, j.elbowF, j.handF, true);
    arm(j.shoulderN, j.elbowN, j.handN, true);
    const sh = work.includes('shoulder') ? 'work' : 'body';
    out.push({ type: 'circle', cx: r1(j.shoulderF[0]), cy: r1(j.shoulderF[1]), r: 6.2, tone: sh });
    out.push({ type: 'circle', cx: r1(j.shoulderN[0]), cy: r1(j.shoulderN[1]), r: 6.2, tone: sh });
  }
  kit('front');
  return out;
}

/** Every joint position at time t — used by tests to check the figure stays in frame and in one piece. */
export function demoJoints(demo: Demo, t: number): Joints {
  const view = demo.view ?? 'side';
  return solvePose(poseAt(demo, t), view, demo.farPhase ? poseAt(demo, t + demo.farPhase) : undefined);
}

/**
 * A good moment to show when the demo is paused or motion is reduced: the
 * start of the pause on the second key (usually the hardest point of the rep).
 */
export function stillTime(demo: Demo): number {
  if (demo.loop === 'smooth' || demo.keys.length < 2) return 0;
  const parts = demo.keys.map((k) => ({ hold: k.hold ?? 0.35, move: k.move ?? 1 }));
  const total = parts.reduce((s, p) => s + p.hold + p.move, 0);
  return (parts[0].hold + parts[0].move + 0.001) / total;
}
