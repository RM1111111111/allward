/**
 * Barbell hip thrust, authored in real 3D (metres).
 *
 * Set-up: sitting on the floor with the upper back (just below the shoulder blades)
 * against the long edge of a flat bench placed across behind the lifter; a padded
 * barbell across the hip crease, held in place with an overhand grip just outside the
 * hips; feet flat about hip-width apart, knees bent.
 *
 * One repetition: from the bottom (hips low, glutes just off the floor), drive through
 * the heels and lift the hips, the body pivoting on the bench edge, until shoulders,
 * hips and knees make one straight line with the shins vertical; a short squeeze, then
 * a slow, controlled lowering. The chin stays tucked so the eyes look down the body
 * towards the knees, and the ribs stay down (no arching of the lower back at the top).
 *
 * The clip is fitted to the figure when first used: for each angle of the trunk the
 * body is placed so the back is tangent to the bench's rounded edge at the same spot,
 * the bar is laid on the hip crease (its pad just touching the body), the top is where
 * the hips are fully extended, the bottom is where the glutes (or the plates) are just
 * off the floor, and the feet are placed so the shins are vertical at the top.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, skinVertices, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { BAR } from './benchPress';
import { hipBend } from './gluteBridge';
import { lowest, progressAt, regionOf, smoothTable } from './common';

/**
 * A flat bench placed across behind the lifter: its pad runs along x, centred on z, `top`
 * high (a common bench, about knee height), `depth` from front to back.
 */
export const BENCH = { z: -0.42, top: 0.42, depth: 0.3, length: 1.15 } satisfies NonNullable<KitLayout['crossBench']>;
/** The pad's rounded edge: corner radius plus the upholstery's bevel. */
const EDGE = { r: 0.037 };
/** The pad gives a little under the back (m). */
const SINK = 0.006;
/** The foam pad on the bar: radius and half its length. */
export const BAR_PAD = { r: 0.045, half: 0.18 };
/** Half the distance between the hands (just outside the pad and the hips). */
export const GRIP = 0.33;
/** Feet: half the distance between them, and toes turned out a little. */
export const FEET = { half: 0.14, out: 0.14 };
/**
 * Where the bench edge meets the back: the height on the figure standing at rest (model
 * units, dm). The back rolls a little over the edge: across the shoulder blades at the
 * bottom, just below them at the top.
 */
export const CONTACT_Y = { bottom: 6.45, top: 5.85 };
/**
 * The bottom: the hips bent to about 100° (the glutes keep working), and never lower than
 * the glutes `GLUTE_GAP` and the plates `PLATE_GAP` off the floor (m).
 */
export const BOTTOM_BEND = 100;
export const GLUTE_GAP = 0.05;
export const PLATE_GAP = 0.015;

const X = new Vector3(1, 0, 0);
/** Standing figure → lying on its back, head towards −z. */
const BASE = axisAngle(X, -Math.PI / 2);

/**
 * Timing (fractions of the loop), 3.6 s a repetition: a moment at the bottom, 1.1 s up,
 * a 0.55 s squeeze (the last few degrees, so it never freezes), 1.7 s down.
 */
export const PHASES = { bottom: 0.06, up: 0.36, squeeze: 0.52, down: 1 };
const KEYS: [number, number, number][] = [
  [PHASES.bottom, 0, 0], [PHASES.up, 0, 0.96], [PHASES.squeeze, 0.96, 1], [PHASES.down, 1, 0],
];
/** How high the hips are (0 = bottom, 1 = full extension). */
export const liftAt = (t: number) => progressAt(t, KEYS);

interface Pose { tilt: number; pelvis: Vector3; p: number }
interface Fit {
  bottom: number; top: number;
  feetZ: number;
  y: (p: number) => number; z: (p: number) => number;
  barY: (p: number) => number; barZ: (p: number) => number;
}

/** The chin tucks more as the trunk levels out, so the eyes stay on the knees. */
const neckAt = (p: number) => 0.32 + 0.58 * p;

function goalFor(feetZ: number, pose: Pose, bar: Vector3): BodyGoal {
  const leg = (s: number) => ({
    sole: new Vector3(s * FEET.half, 0, feetZ),
    toes: new Vector3(s * Math.sin(FEET.out), 0, Math.cos(FEET.out)),
    knee: new Vector3(s * 0.18, 1, 0.25).normalize(),
  });
  return {
    pelvis: pose.pelvis.clone(),
    orient: axisAngle(X, pose.tilt).multiply(BASE.clone()),
    // Ribs down: a little flexion low in the back at the bottom, neutral (never arched) at the
    // top; the upper back keeps its shape over the bench edge.
    spine: [-0.08 * (1 - pose.p), -0.06 * (1 - pose.p), -0.03 * (1 - pose.p), -0.04, -0.06],
    neck: neckAt(pose.p),
    head: 0.08 + 0.12 * pose.p,
    // Shoulder blades set back and down onto the bench.
    retract: 0.12,
    depress: 0.1,
    arms: [0, 1].map((i) => {
      const s = i === 0 ? 1 : -1;
      return {
        grip: bar.clone().add(new Vector3(s * GRIP, 0, 0)),
        // Overhand, the hands on top of the bar holding it in the hip crease.
        axis: new Vector3(-s, 0, 0),
        // The elbows point out to the sides and down, clear of the bench.
        elbow: new Vector3(s * 0.9, -0.45, 0.25).normalize(),
        wristBack: 0,
      };
    }) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
}

/** Signed distance (m) from a point (y, z) to the bench pad's rounded outline (negative inside). */
export function benchDistance(y: number, z: number): number {
  // Solid from below the floor to the top of the pad: nothing may pass under it either (the
  // frame is there).
  const lowY = -0.5, hy = (BENCH.top + 0.012 - lowY) / 2;
  const cy = lowY + hy, cz = BENCH.z;
  const qy = Math.abs(y - cy) - (hy - EDGE.r), qz = Math.abs(z - cz) - (BENCH.depth / 2 + 0.012 - EDGE.r);
  return Math.hypot(Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qy, qz), 0) - EDGE.r;
}
/** Centre of the rounded front-top edge of the pad (y, z). */
const EDGE_C = new Vector3(0, BENCH.top + 0.012 - EDGE.r, BENCH.z + BENCH.depth / 2 + 0.012 - EDGE.r);

const mid = (s: Solved, a: string, b: string) => s.joints[a].clone().add(s.joints[b]).multiplyScalar(0.5);

/** The nearest rest vertex to a point (model units). */
function nearest(model: HumanModel, x: number, y: number, z: number): number {
  const P = model.positions;
  let best = -1, d = Infinity;
  for (let v = 0; v < model.vertices; v++) {
    const e = (P[v * 3] - x) ** 2 + (P[v * 3 + 1] - y) ** 2 + (P[v * 3 + 2] - z) ** 2;
    if (e < d) { d = e; best = v; }
  }
  return best;
}
/** The rest vertex furthest out along ±z at (x, y): the skin of the back (−1) or the front (+1). */
function surface(model: HumanModel, x: number, y: number, dir: 1 | -1): number {
  const P = model.positions;
  let best = -1, far = -Infinity;
  for (let v = 0; v < model.vertices; v++) {
    if (Math.abs(P[v * 3] - x) > 0.12 || Math.abs(P[v * 3 + 1] - y) > 0.12) continue;
    if (P[v * 3 + 2] * dir > far) { far = P[v * 3 + 2] * dir; best = v; }
  }
  return best >= 0 ? best : nearest(model, x, y, 0);
}

/** Vertices the bench could touch: the back from the waist up, the back of the head and neck. */
export const backRegion = (model: HumanModel) => regionOf(model, (x, y, z) => Math.abs(x) < 2.4 && y > 4.6 && z < 0.4);
/** Where the bar's pad rests: the lower belly, the front of the hips, the groin and the tops of the thighs. */
export const creaseRegion = (model: HumanModel) => regionOf(model, (x, y, z) => Math.abs(x) < 2.2 && y > -3 && y < 4.9 && z > -0.4);
export const gluteRegion = (model: HumanModel) => regionOf(model, (x, y, z) => Math.abs(x) < 2.2 && y > 0.4 && y < 3.2 && z < 0);

/** How far the bar's pad is from the body (m), over the pad's length. */
export function padGap(model: HumanModel, s: Solved, verts: Uint32Array, bar: Vector3): number {
  const w = skinVertices(model, s.matrices, verts);
  let gap = Infinity;
  for (let i = 0; i < verts.length; i++) {
    if (Math.abs(w[i * 3] - bar.x) > BAR_PAD.half) continue;
    gap = Math.min(gap, Math.hypot(w[i * 3 + 1] - bar.y, w[i * 3 + 2] - bar.z) - BAR_PAD.r);
  }
  return gap;
}

/** How far the body is from the bench (m; negative = pressing in). */
export function benchGap(model: HumanModel, s: Solved, verts: Uint32Array): number {
  const w = skinVertices(model, s.matrices, verts);
  let gap = Infinity;
  for (let i = 0; i < verts.length; i++) {
    if (Math.abs(w[i * 3]) > BENCH.length / 2) continue;
    gap = Math.min(gap, benchDistance(w[i * 3 + 1], w[i * 3 + 2]));
  }
  return gap;
}

const fitCache = new WeakMap<HumanModel, Fit>();

/** Fits the movement to the figure. Deterministic; done once per figure. */
export function fitHipThrust(model: HumanModel, fresh = false): Fit {
  const hit = fitCache.get(model);
  if (hit && !fresh) return hit;
  const pair = (y: number, dir: 1 | -1) => [surface(model, 0.55, y, dir), surface(model, -0.55, y, dir)];
  const backAt = [pair(CONTACT_Y.bottom, -1), pair(CONTACT_Y.top, -1)];
  const frontAt = [pair(CONTACT_Y.bottom, 1), pair(CONTACT_Y.top, 1)];
  const crease = creaseRegion(model), glutes = gluteRegion(model), backVerts = backRegion(model);
  let feetZ = 0.45;
  /** Straight out from the front of the pelvis. */
  const outOf = (tilt: number) => new Vector3(0, 0, 1).applyQuaternion(axisAngle(X, tilt).multiply(BASE.clone())).setX(0).normalize();
  /** Where the bar about is, for the hands while the body is being placed (the arms move the shoulders a little). */
  const near = (pose: Pose) => pose.pelvis.clone().setX(0).addScaledVector(outOf(pose.tilt), 0.17);

  const meanOf = (w: Float32Array) => new Vector3((w[0] + w[3]) / 2, (w[1] + w[4]) / 2, (w[2] + w[5]) / 2);
  /** The body placed for a trunk angle: the back tangent to the bench's edge at the contact. */
  const place = (tilt: number, p: number): Pose => {
    const pose: Pose = { tilt, pelvis: new Vector3(0, 0.3, 0), p };
    const s = solveBody(model, goalFor(feetZ, pose, near(pose)));
    // The contact on the back, part way between its places at the bottom and the top.
    const at = (v: number[][]) => meanOf(skinVertices(model, s.matrices, v[0])).lerp(meanOf(skinVertices(model, s.matrices, v[1])), p);
    const b = at(backAt), f = at(frontAt);
    // From the back towards the front of the body there (in the body's mid-plane): the
    // way out of the bench, as the back's skin faces the edge.
    const n = f.clone().sub(b).setX(0).normalize();
    const want = EDGE_C.clone().addScaledVector(n, EDGE.r - SINK);
    pose.pelvis.add(want.sub(b).setX(0));
    // The back is not perfectly round there (the muscles either side of the spine stand
    // out): ease the body off the bench along the same line until it just rests on the pad.
    for (let k = 0; k < 3; k++) {
      const gap = benchGap(model, solveBody(model, goalFor(feetZ, pose, near(pose))), backVerts);
      pose.pelvis.addScaledVector(n, -SINK - gap);
    }
    return pose;
  };
  /** The bar laid in the hip crease: over the hips, its pad just touching the body. */
  const barFor = (pose: Pose): Vector3 => {
    const s = solveBody(model, goalFor(feetZ, pose, near(pose)));
    const hip = mid(s, 'hip.L', 'hip.R').setX(0);
    // Into the V between the front of the trunk and the tops of the thighs (one straight
    // line at the top, where it points straight out from the pelvis).
    const thigh = mid(s, 'knee.L', 'knee.R').setX(0).sub(hip).normalize();
    const out = new Vector3(0, thigh.z, -thigh.y).add(outOf(pose.tilt)).normalize();
    let lo = 0, hi = 0.4;
    for (let k = 0; k < 15; k++) {
      const d = (lo + hi) / 2;
      if (padGap(model, s, crease, hip.clone().addScaledVector(out, d)) < 0) lo = d; else hi = d;
    }
    return hip.addScaledVector(out, hi);
  };
  const topTilt = () => {
    let lo = -0.6, hi = 0.4;
    for (let it = 0; it < 14; it++) {
      const t = (lo + hi) / 2;
      // Raising the hips (more negative tilt) takes the bend out of them.
      const pose = place(t, 1);
      if (hipBend(solveBody(model, goalFor(feetZ, pose, barFor(pose)))) > 0) hi = t; else lo = t;
    }
    return (lo + hi) / 2;
  };
  // Feet where the shins are vertical at the top.
  let top = 0;
  for (let it = 0; it < 3; it++) {
    top = topTilt();
    const pose = place(top, 1);
    const s = solveBody(model, goalFor(feetZ, pose, barFor(pose)));
    feetZ += mid(s, 'knee.L', 'knee.R').z - mid(s, 'ankle.L', 'ankle.R').z;
  }
  top = topTilt();
  // Bottom: lower (tilt the trunk up) until the hips reach their bend, or the glutes or plates
  // come near the floor.
  const clearance = (t: number) => {
    const pose = place(t, 0), bar = barFor(pose);
    const s = solveBody(model, goalFor(feetZ, pose, bar));
    return Math.min(lowest(model, s, glutes) - GLUTE_GAP, bar.y - BAR.plateR - PLATE_GAP, (BOTTOM_BEND - hipBend(s)) / 100);
  };
  let lo = top, hi = 1.2;
  for (let it = 0; it < 13; it++) {
    const t = (lo + hi) / 2;
    if (clearance(t) > 0) lo = t; else hi = t;
  }
  const bottom = lo;

  const STEPS = 12;
  const poses = Array.from({ length: STEPS + 1 }, (_, j) => place(bottom + ((top - bottom) * j) / STEPS, j / STEPS));
  const bars = poses.map(barFor);
  const out: Fit = {
    bottom, top, feetZ,
    y: smoothTable(poses.map((p) => p.pelvis.y)), z: smoothTable(poses.map((p) => p.pelvis.z)),
    barY: smoothTable(bars.map((b) => b.y)), barZ: smoothTable(bars.map((b) => b.z)),
  };
  fitCache.set(model, out);
  return out;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitHipThrust(model);
  const pose: Pose = { tilt: f.bottom + (f.top - f.bottom) * p, pelvis: new Vector3(0, f.y(p), f.z(p)), p };
  const bar = new Vector3(0, f.barY(p), f.barZ(p));
  return { body: goalFor(f.feetZ, pose, bar), props: { bar } };
}

function plates(bar: Vector3): Vector3[][] {
  return [-1, 1].map((s) => [
    new Vector3(s * (BAR.collar + 0.03), bar.y, bar.z), new Vector3(s * (BAR.collar + 0.077), bar.y, bar.z),
  ]);
}

export const hipThrust: Clip = {
  id: 'ex-hip-thrust',
  seconds: 3.6,
  equipment: ['crossBench', 'barbell', 'barPad'],
  kit: { crossBench: BENCH },
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: PHASES.bottom, label: 'Hips low' },
    { until: PHASES.up, label: 'Driving up' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.down, label: 'Lowering' },
  ],
  fov: 30,
  views: {
    // From in front and to one side, a little above: the hip line, the shins and the bar on the
    // hips read clearly; the nearer plate is drawn see-through.
    threeQuarter: { azimuth: [[20, 60], [120, 160]], elevation: [10, 35], preferElevation: 20, preferAzimuth: [35, 145], seeThrough: true },
    side: { azimuth: [[-10, 10], [170, 190]], elevation: [3, 20], preferElevation: 8, preferAzimuth: [0, 180], seeThrough: true },
    front: { azimuth: [[75, 105]], elevation: [15, 45], preferElevation: 28, preferAzimuth: [90] },
  },
  occluders(frame: ClipFrame): Occluder[] {
    const bar = frame.props.bar;
    const out: Occluder[] = [{
      kind: 'box',
      min: [-BENCH.length / 2, 0, BENCH.z - BENCH.depth / 2], max: [BENCH.length / 2, BENCH.top, BENCH.z + BENCH.depth / 2],
    }];
    if (bar) for (const [a, b] of plates(bar)) out.push({ kind: 'cylinderX', x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), y: bar.y, z: bar.z, r: BAR.plateR });
    return out;
  },
  extent(frame: ClipFrame): Vector3[] {
    const pts: Vector3[] = [];
    for (const s of [-1, 1]) for (const z of [BENCH.z - BENCH.depth / 2, BENCH.z + BENCH.depth / 2]) pts.push(new Vector3(s * 0.35, BENCH.top, z));
    const bar = frame.props.bar;
    if (bar) {
      for (const s of [-1, 1]) {
        pts.push(new Vector3(s * BAR.half, bar.y, bar.z));
        for (const dy of [-1, 1]) for (const dz of [-1, 1]) {
          pts.push(new Vector3(s * (BAR.collar + 0.077), bar.y + dy * BAR.plateR, bar.z + dz * BAR.plateR));
        }
      }
    }
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    fitHipThrust(model);
    return { sample: (t: number) => frameAt(model, liftAt(t)) };
  },
};
