/**
 * Glute bridge, authored in real 3D (metres).
 *
 * Set-up: lying on the back on an exercise mat, head towards −z, knees bent and
 * feet flat about hip-width apart, arms resting on the mat by the sides with the
 * palms down.
 *
 * One repetition: from resting on the mat, the hips drive up (the body pivots on
 * the upper back, which stays on the mat with the head) until shoulders, hips and
 * knees make one straight line with the shins near vertical; a short squeeze at the
 * top, then a slow, controlled lowering back to the mat.
 *
 * The clip is fitted to the figure when first used: for each height of the hips the
 * pelvis is placed so the upper back rests on the mat without sliding, the head is
 * nodded until it rests too, and the top is where the hips are fully extended (not
 * over-arched). The feet are placed so the shins are vertical at the top.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { lowest, progressAt, regionOf, smoothTable } from './common';

/** Exercise mat: 1 cm dense rubber. */
export const MAT = { width: 0.68, z0: -1.02, z1: 0.78, thick: 0.01 } satisfies NonNullable<KitLayout['mat']>;
/** The mat gives a little under the body (m). */
const SINK = 0.003;
/** Feet: half the distance between them, and toes turned out a little. */
export const FEET = { half: 0.13, out: 0.12 };

/** Hands resting on the mat beside the hips: how far out, and the palm's height (pressing in a little). */
const HANDS = { x: 0.27, y: MAT.thick + 0.003 };
/** How much the lower back flattens onto the mat when lying down (radians, over the lumbar joints). */
export const FLAT_BACK = 0.18;
/** Extension of the upper back (spine02, spine01) lying on the mat, radians. */
export const UPPER_BACK = [0.15, 0.45];
const flexAt = (p: number) => FLAT_BACK * (1 - p) * (1 - p);

const X = new Vector3(1, 0, 0), UP = new Vector3(0, 1, 0);

/**
 * Timing (fractions of the loop), 3.8 s a repetition: a moment resting on the mat, 1.2 s up,
 * a 0.6 s squeeze at the top (the last few degrees, so it never freezes), 1.8 s down.
 */
export const PHASES = { rest: 0.05, up: 0.37, squeeze: 0.53, down: 1 };
const KEYS: [number, number, number][] = [
  [PHASES.rest, 0, 0], [PHASES.up, 0, 0.96], [PHASES.squeeze, 0.96, 1], [PHASES.down, 1, 0],
];
/** How high the hips are (0 = resting on the mat, 1 = full extension). */
export const liftAt = (t: number) => progressAt(t, KEYS);

const BASE = axisAngle(X, -Math.PI / 2); // standing figure → lying on its back, head towards −z

interface Pose { tilt: number; pelvis: Vector3; neck: number; flex: number; flat: number }
interface Fit {
  bottom: number; top: number;
  /** Fitted pose through the lift. */
  y: (p: number) => number; z: (p: number) => number; neck: (p: number) => number;
  feetZ: number; hands: [Vector3, Vector3];
}

function goalFor(f: Pick<Fit, 'feetZ' | 'hands'>, pose: Pose): BodyGoal {
  const arm = (i: 0 | 1) => {
    const s = i === 0 ? 1 : -1;
    const hand = f.hands[i];
    // Knuckles across the mat, the index finger towards the body; the point of the elbow out to the side.
    const along = new Vector3(hand.x - s * 0.18, 0, hand.z + 0.45).normalize();
    return {
      grip: hand.clone(), hand: 'flat' as const,
      axis: new Vector3().crossVectors(along, UP).multiplyScalar(s).normalize(),
      elbow: new Vector3(s, 0.2, 0).normalize(),
      wristBack: 0,
    };
  };
  const leg = (s: number) => ({
    sole: new Vector3(s * FEET.half, MAT.thick, f.feetZ),
    toes: new Vector3(s * FEET.out, 0, 1),
    knee: new Vector3(s * 0.12, 1, 0.1).normalize(),
  });
  return {
    pelvis: pose.pelvis.clone(),
    orient: axisAngle(X, pose.tilt).multiply(BASE.clone()),
    // Lying down, the lower back flattens a little onto the mat; at the top it is neutral (not arched).
    // Lying flat, the upper back's curve is pressed out on the mat; at the top the shoulders take
    // the weight and it rounds back to its standing shape, the chin tucking to keep the head down.
    spine: [-0.4 * pose.flex, -0.35 * pose.flex, -0.25 * pose.flex, UPPER_BACK[0] * pose.flat, UPPER_BACK[1] * pose.flat],
    neck: pose.neck,
    head: -pose.neck * 0.3,
    retract: 0.06,
    depress: 0.05,
    arms: [arm(0), arm(1)],
    legs: [leg(1), leg(-1)],
  };
}

const mid = (s: Solved, a: string, b: string) => s.joints[a].clone().add(s.joints[b]).multiplyScalar(0.5);
/** How far the hips are from a straight shoulder–hip–knee line (degrees; negative = past straight). */
export function hipBend(s: Solved): number {
  const sh = mid(s, 'shoulder.L', 'shoulder.R'), hip = mid(s, 'hip.L', 'hip.R'), kn = mid(s, 'knee.L', 'knee.R');
  const a = hip.clone().sub(sh), b = kn.clone().sub(hip);
  const ang = (a.angleTo(b) * 180) / Math.PI;
  // Past straight if the hips rise above the shoulder–knee line.
  const lineY = sh.y + ((kn.y - sh.y) * (hip.z - sh.z)) / (kn.z - sh.z);
  return hip.y > lineY ? -ang : ang;
}

const fitCache = new WeakMap<HumanModel, Fit>();

/** Fits the movement to the figure. Deterministic; done once per figure. */
export function fitBridge(model: HumanModel, fresh = false): Fit {
  const hit = fitCache.get(model);
  if (hit && !fresh) return hit;
  const onMat = (x: number, z: number) => Math.abs(x) < MAT.width / 2 && z > MAT.z0 && z < MAT.z1;
  const glutes = regionOf(model, (x, y, z) => Math.abs(x) < 2.2 && y > 0.4 && y < 3.2 && z < 0);
  const back = regionOf(model, (x, y, z) => Math.abs(x) < 1.8 && y > 4.5 && y < 8.4 && z < 0.2);
  const head = regionOf(model, (x, y, z) => y > 8.9 && z < 0.6);
  const floor = MAT.thick - SINK;
  const f: Pick<Fit, 'feetZ' | 'hands'> = { feetZ: 0.42, hands: [new Vector3(HANDS.x, HANDS.y, 0.05), new Vector3(-HANDS.x, HANDS.y, 0.05)] };
  /** The shoulders stay where they are on the mat. */
  const SHOULDER_Z = -0.45;

  // The pelvis for a tilt: the upper back resting on the mat, the shoulders not sliding.
  const settle = (tilt: number, flex = 0, flat = 1): Pose => {
    const pose: Pose = { tilt, pelvis: new Vector3(0, 0.12, 0), neck: 0, flex, flat };
    for (let i = 0; i < 4; i++) {
      const s = solveBody(model, goalFor(f, pose));
      pose.pelvis.z += SHOULDER_Z - mid(s, 'shoulder.L', 'shoulder.R').z;
      pose.pelvis.y += floor - lowest(model, s, back, onMat);
    }
    // Nod until the back of the head rests on the mat.
    let lo = -0.9, hi = 0.9;
    for (let it = 0; it < 14; it++) {
      pose.neck = (lo + hi) / 2;
      const gap = lowest(model, solveBody(model, goalFor(f, pose)), head, onMat) - floor;
      // Chin down (positive) lifts the back of the head.
      if (gap > 0) hi = pose.neck; else lo = pose.neck;
    }
    return pose;
  };
  // Bottom: tilt until the glutes rest on the mat too (raising the head end lowers the hips).
  const bottomTilt = () => {
    let lo = -0.3, hi = 0.3;
    for (let it = 0; it < 14; it++) {
      const t = (lo + hi) / 2;
      const gap = lowest(model, solveBody(model, goalFor(f, settle(t, FLAT_BACK, 1))), glutes, onMat) - floor;
      if (gap > 0) lo = t; else hi = t;
    }
    return (lo + hi) / 2;
  };
  // Top: tilt until shoulders, hips and knees line up.
  const topTilt = () => {
    let lo = -0.9, hi = 0;
    for (let it = 0; it < 14; it++) {
      const t = (lo + hi) / 2;
      if (hipBend(solveBody(model, goalFor(f, settle(t, 0, 0)))) > 0) hi = t; else lo = t;
    }
    return (lo + hi) / 2;
  };

  // Feet where the shins are vertical at the top, and hands resting by the hips.
  let top = -0.5;
  for (let it = 0; it < 4; it++) {
    top = topTilt();
    const s = solveBody(model, goalFor(f, settle(top, 0, 0)));
    f.feetZ += mid(s, 'knee.L', 'knee.R').z - mid(s, 'ankle.L', 'ankle.R').z;
  }
  const bottom = bottomTilt();
  {
    // Hands out along the mat until the elbows are nearly straight (about 12°).
    const pose = settle(bottom, FLAT_BACK, 1);
    let lo = -0.2, hi = 0.5;
    for (let it = 0; it < 20; it++) {
      const z = (lo + hi) / 2;
      f.hands = [new Vector3(HANDS.x, HANDS.y, z), new Vector3(-HANDS.x, HANDS.y, z)];
      if (solveBody(model, goalFor(f, pose)).elbow[0] > 12) lo = z; else hi = z;
    }
  }
  top = topTilt();

  const STEPS = 12;
  const poses = Array.from({ length: STEPS + 1 }, (_, j) => settle(bottom + ((top - bottom) * j) / STEPS, flexAt(j / STEPS), 1 - j / STEPS));
  const out: Fit = {
    ...f, bottom, top,
    y: smoothTable(poses.map((p) => p.pelvis.y)),
    z: smoothTable(poses.map((p) => p.pelvis.z)),
    neck: smoothTable(poses.map((p) => p.neck)),
  };
  fitCache.set(model, out);
  return out;
}

export function poseAt(f: Fit, p: number): Pose {
  return { tilt: f.bottom + (f.top - f.bottom) * p, pelvis: new Vector3(0, f.y(p), f.z(p)), neck: f.neck(p), flex: flexAt(p), flat: 1 - p };
}

export const gluteBridge: Clip = {
  id: 'ex-glute-bridge',
  seconds: 3.8,
  equipment: ['mat'],
  kit: { mat: MAT },
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: PHASES.rest, label: 'On the mat' },
    { until: PHASES.up, label: 'Driving up' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.down, label: 'Lowering' },
  ],
  fov: 30,
  views: {
    // From the side towards the feet, a little above: the hip line and the shins read clearly.
    threeQuarter: { azimuth: [[20, 65], [115, 160]], elevation: [8, 40], preferElevation: 18, preferAzimuth: [40, 140] },
    side: { azimuth: [[-10, 10], [170, 190]], elevation: [3, 25], preferElevation: 10, preferAzimuth: [0, 180] },
    // From the feet, high enough to see the hips over the knees.
    front: { azimuth: [[80, 100]], elevation: [25, 65], preferElevation: 42, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(): Vector3[] {
    const pts: Vector3[] = [];
    for (const s of [-1, 1]) for (const z of [MAT.z0, MAT.z1]) pts.push(new Vector3(s * MAT.width / 2, 0, z));
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitBridge(model);
    return {
      sample(t: number): ClipFrame {
        return { body: goalFor(f, poseAt(f, liftAt(t))), props: {} };
      },
    };
  },
};
