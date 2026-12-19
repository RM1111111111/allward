/**
 * Animated exercise demonstrations — the figure "rig".
 *
 * ALLWARD's own figure (not traced or copied from any app, video or photo).
 * A pose is a handful of numbers (hip
 * position, torso angle, where each hand and foot goes); the rig works out the
 * elbows and knees with two-bone inverse kinematics so hands stay on the bar and
 * feet stay planted while the body moves. Poses are written in one flat plane;
 * demoArt.ts lifts them into 3D and draws the body, muscles and equipment.
 *
 * Coordinates: a 240 × 200 box, y pointing down, angles in degrees where 0° is
 * "to the right" and 90° is "down". The floor sits at y = FLOOR_Y.
 */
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
  /** Ease demos: the movement passes through this key without stopping (no hold, no slow-down), e.g. arms swinging forward on the way overhead. */
  pass?: boolean;
}

export type Anchor = 'handN' | 'handF' | 'hands' | 'hip' | 'shoulder' | 'ankleN' | 'kneeN' | 'feet' | { from: 'shoulder' | 'hip'; rel: Pt };

/** Named colours; the screen maps them to the theme. */
export type Tone =
  | 'body' | 'bodyFar' | 'bodyLine' | 'hair' | 'shoe' | 'sole' | 'shorts'
  | 'work' | 'work2' | 'workFar' | 'work2Far'
  | 'kit' | 'kitDark' | 'kitLight' | 'pad' | 'frame' | 'floor'
  /** Used with opacity for light and shadow. */
  | 'hi' | 'shade';

/** A point in the 3D scene: x forward (the way the figure faces), y down, z across the body (towards the camera). */
export type V3 = [number, number, number];

/**
 * Equipment. Positions are in the same 2D plane as the pose; the artwork lifts
 * them into 3D. `z` (lines, circles) and `depth` (rectangles) say where they sit
 * across the body: lines and circles at each listed z, rectangles extruded ±depth.
 */
export type Kit =
  /** A barbell across the body through this point (plates at both ends). */
  | { t: 'plate'; at: Anchor; r?: number; layer?: Layer }
  /** A barbell seen from the front: same as 'plate', with the plates `half` from the middle. */
  | { t: 'barFront'; at: Anchor; half?: number; layer?: Layer }
  /** A dumbbell held with the handle across the body (one in each hand unless `one`). */
  | { t: 'dumbbell'; at: Anchor; one?: boolean; layer?: Layer }
  /** A dumbbell with the handle along `rot` degrees in the pose plane (or square to the forearm). */
  | { t: 'dumbbellSide'; at: Anchor; rot?: number; align?: 'forearmN' | 'forearmF'; one?: boolean; layer?: Layer }
  | { t: 'kettlebell'; at: Anchor; layer?: Layer }
  | { t: 'wheel'; at: Anchor; r?: number; layer?: Layer }
  /** A cable from a fixed pulley to a moving handle. */
  | { t: 'cable'; from: Pt; at: Anchor; layer?: Layer }
  /** A skipping rope swung around the body by the hands. */
  | { t: 'rope'; center: Pt; rx: number; ry: number; layer?: Layer }
  /** A block (bench pad, seat, plate): a rectangle in the pose plane, optionally attached to an anchor and rotated about its centre. */
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; rot?: number; at?: Anchor; tone?: Tone; depth?: number; layer?: Layer }
  /** A post, rail or frame tube. */
  | { t: 'line'; a: Pt; b: Pt; w: number; at?: Anchor; tone?: Tone; z?: number[]; layer?: Layer }
  /** A roller, bar end, pulley or flywheel: a cylinder across the body (or along `axis`), `len` either side of its centre. `len: 0`: a ball. */
  | { t: 'circle'; c: Pt; r: number; at?: Anchor; tone?: Tone; z?: number[]; len?: number; axis?: 'x' | 'z'; layer?: Layer }
  /** A block placed directly in 3D. */
  | { t: 'box3'; a: V3; b: V3; tone?: Tone; layer?: Layer }
  /** A tube placed directly in 3D. */
  | { t: 'tube3'; a: V3; b: V3; r: number; tone?: Tone; layer?: Layer };

export type Layer = 'back' | 'mid' | 'front';

export interface Demo {
  /** The plane the pose is written in: side (default) or front. The drawing then lifts it into 3D. */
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
  /** Front view: which side of the body faced the camera in the flat drawing. */
  facing?: 'front' | 'back';
  /** Front view drawn from above (a figure lying face up): the body's height in 3D. */
  top?: number;
  /** Front views: the lower legs angle backwards (knees bent behind the body, as when hanging). */
  shinBack?: boolean;
  /** Hands hold a bar this far either side of the middle (side views). */
  grip?: number;
  /** Side views: which way the elbows point, as [forward, up] in the body's own frame (they also turn a little outwards). Default: as drawn. */
  elbow?: Pt;
  /** Camera: three-quarter front or three-quarter rear. Default: whichever shows the main muscles. */
  camera?: 'front' | 'rear';
  /** Camera height in degrees above level. Default 16. */
  pitch?: number;
  /** Front view: draw the legs over the body (knees pulled up towards the camera). */
  legsInFront?: boolean;
}

// ── Geometry ────────────────────────────────────────────────────────────────

const RAD = Math.PI / 180;
export const dir = (deg: number, len = 1): Pt => [Math.cos(deg * RAD) * len, Math.sin(deg * RAD) * len];
export const add = (p: Pt, v: Pt): Pt => [p[0] + v[0], p[1] + v[1]];
export const sub = (p: Pt, v: Pt): Pt => [p[0] - v[0], p[1] - v[1]];
export const scale = (v: Pt, k: number): Pt => [v[0] * k, v[1] * k];
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const r1 = (n: number) => Math.round(n * 10) / 10;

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

export const polyPath = (pts: Pt[]) => `M${pts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join('L')}Z`;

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
    const objs = values as (Record<string, unknown> | undefined)[];
    // Foreshortening has a default (1, and the lower bone follows the upper), so a key
    // that leaves it out still blends smoothly with one that sets it.
    const fore = objs.some((v) => v && ('fs' in v || 'fs2' in v)) && objs.every((v) => v && ('fk' in v || 'to' in v || 'rel' in v));
    const ks = fore ? [...new Set([...Object.keys(v0), 'fs', ...(objs.some((v) => v && 'fs2' in v) ? ['fs2'] : [])])] : Object.keys(v0);
    for (const k of ks) {
      const parts = values.map((v) => {
        const r = v as Record<string, unknown> | undefined;
        if (fore && k === 'fs') return r?.fs ?? 1;
        if (fore && k === 'fs2') return r?.fs2 ?? r?.fs ?? 1;
        return r?.[k];
      });
      // Which way a joint folds is a choice, not a quantity: never blend it.
      o[k] = k === 'bend' || parts.some((p) => p === undefined) ? (v0 as Record<string, unknown>)[k] : blend(parts, weights, pick);
    }
    return o;
  }
  return v0;
}

/**
 * Smooth ease in and out (quintic): each movement builds up and settles with no jolt at
 * either end, like a controlled, deliberate rep.
 */
export const easeInOut = (u: number) => {
  const x = Math.min(1, Math.max(0, u));
  return x * x * x * (x * (x * 6 - 15) + 10);
};

/** Strength demos play a little slower than their key timings, for a controlled tempo. */
export const TEMPO = 1.15;
/** How long one loop of a demo lasts on screen, in ms (before slow motion). */
export const loopMs = (demo: Demo) => demo.ms * (demo.loop === 'smooth' ? 1 : TEMPO);
export const wrap = (t: number) => ((t % 1) + 1) % 1;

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
  const parts: { hold: number; move: number }[] = keys.map((k) => ({ hold: k.pass ? 0 : k.hold ?? 0.35, move: k.move ?? 1 }));
  // Each span holds on a key, then eases (once) through any pass-through keys to the next stop.
  const spans: { hold: number; chain: number[]; moves: number[] }[] = [];
  for (let i = 0; i < n; ) {
    const chain = [i], moves: number[] = [];
    let j = i;
    do { moves.push(parts[j].move); j++; chain.push(j % n); } while (j < n && keys[j].pass);
    spans.push({ hold: parts[i].hold, chain, moves });
    i = j;
  }
  const total = spans.reduce((s, p) => s + p.hold + p.moves.reduce((a, b) => a + b, 0), 0);
  let x = t * total;
  for (const sp of spans) {
    if (x < sp.hold) return keys[sp.chain[0]];
    x -= sp.hold;
    const len = sp.moves.reduce((a, b) => a + b, 0);
    if (x < len) {
      let pos = easeInOut(x / len) * len;
      for (let k = 0; k < sp.moves.length; k++) {
        if (pos <= sp.moves[k] || k === sp.moves.length - 1) {
          const u = Math.min(1, pos / sp.moves[k]);
          return blend([keys[sp.chain[k]], keys[sp.chain[k + 1]]], [1 - u, u], 0) as Pose;
        }
        pos -= sp.moves[k];
      }
    }
    x -= len;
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
