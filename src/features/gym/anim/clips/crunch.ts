/**
 * Crunch, authored in real 3D (metres).
 *
 * Set-up: lying on the back on an exercise mat, head towards −z, knees bent and feet flat about
 * hip-width apart; the fingertips resting lightly by the head behind the ears, elbows out wide
 * (the hands support the head; they never pull on it).
 *
 * One repetition: the stomach tightens and curls the shoulders up off the mat, the ribs drawing
 * towards the hips, until the shoulder blades just clear it; the lower back stays down and the
 * chin stays a fist's width from the chest. A brief squeeze, then a slow lowering back to rest.
 *
 * Fitted to the figure when first used: the feet where the knees bend to about a right angle;
 * at each point of the curl the body resting on the mat by the lower back and hips; at rest the
 * head nodded until it lies on the mat too.
 */
import { Matrix4, Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, rigOf, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, PreparedClip } from '../types';
import { lowest, progressAt, regionOf, smoothTable } from './common';
import { FEET, FLAT_BACK, MAT, UPPER_BACK } from './gluteBridge';

export { MAT };
/** Knee bend at rest (degrees). */
export const KNEE = 88;
/** The curl at the top: flexion added along the spine (radians, lower to upper) and the chin's tuck. */
export const CURL = { spine: [0.01, 0.02, 0.05, 0.11, 0.11], neck: 0.32 };
const SINK = 0.003;

const X = new Vector3(1, 0, 0);
const BASE = axisAngle(X, -Math.PI / 2);

/** Timing, 3.0 s: a moment at rest, 1.0 s up, a brief squeeze, 1.5 s down. */
export const PHASES = { rest: 0.06, up: 0.4, squeeze: 0.5, down: 1 };
const KEYS: [number, number, number][] = [[PHASES.rest, 0, 0], [PHASES.up, 0, 0.97], [PHASES.squeeze, 0.97, 1], [PHASES.down, 1, 0]];
/** How far curled (0 = resting, 1 = top). */
export const curlAt = (t: number) => progressAt(t, KEYS);

interface Fit { feetZ: number; tilt: number; y: (c: number) => number; neck0: number; hand: Vector3 }

function trunk(f: Pick<Fit, 'feetZ' | 'tilt'>, y: number, neck: number, c: number): BodyGoal {
  const leg = (s: number) => ({
    sole: new Vector3(s * FEET.half, MAT.thick, f.feetZ),
    toes: new Vector3(s * FEET.out, 0, 1),
    knee: new Vector3(s * 0.1, 1, 0.1).normalize(),
  });
  return {
    pelvis: new Vector3(0, y, 0),
    orient: axisAngle(X, f.tilt).multiply(BASE.clone()),
    // The lower back pressed flat into the mat; the upper back curling up with the crunch.
    spine: [
      -0.4 * FLAT_BACK - CURL.spine[0] * c, -0.35 * FLAT_BACK - CURL.spine[1] * c, -0.25 * FLAT_BACK - CURL.spine[2] * c,
      UPPER_BACK[0] * (1 - c) - CURL.spine[3] * c, UPPER_BACK[1] * (1 - c) - CURL.spine[4] * c,
    ],
    neck: neck + CURL.neck * c,
    head: 0,
    retract: 0.02,
    depress: 0.04,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.3, y, -0.6), axis: new Vector3(0, 0, -1), elbow: new Vector3(i ? -1 : 1, 0, 0), wristBack: 0,
    })) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
}

/** The hands by the head: fingertips lightly behind the ears, elbows out wide. */
function withHands(model: HumanModel, g: BodyGoal, s: Solved, hand: Vector3): BodyGoal {
  const R = rigOf(model);
  const H = new Matrix4().fromArray(s.matrices, R.bone.head * 16);
  const C = new Matrix4().fromArray(s.matrices, R.bone.spine01 * 16);
  g.arms = [0, 1].map((i) => {
    const sg = i === 0 ? 1 : -1;
    return {
      grip: new Vector3(sg * hand.x, hand.y, hand.z).applyMatrix4(H),
      hand: 'open' as const,
      // The thumb side up, towards the top of the head.
      axis: new Vector3(0, 1, 0).transformDirection(H),
      // Elbows out to the sides, a little forward of the head.
      elbow: new Vector3(sg, 0, 0.35).normalize().transformDirection(C),
      wristBack: 0.1,
    };
  }) as BodyGoal['arms'];
  return g;
}

export function goalAt(model: HumanModel, f: Fit, c: number): BodyGoal {
  const g = trunk(f, f.y(c), f.neck0, c);
  return withHands(model, g, solveBody(model, g), f.hand);
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitCrunch(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const onMat = (x: number, z: number) => Math.abs(x) < MAT.width / 2 && z > MAT.z0 && z < MAT.z1;
  // What rests on the mat: the lower back and the seat (the upper back lifts away as it curls).
  const seat = regionOf(model, (x, y, z) => Math.abs(x) < 2.2 && y > 0.4 && y < 4.6 && z < 0.2);
  const back = regionOf(model, (x, y, z) => Math.abs(x) < 1.8 && y > 4.5 && y < 8.4 && z < 0.2);
  const head = regionOf(model, (x, y, z) => y > 8.9 && z < 0.6);
  const floor = MAT.thick - SINK;
  const f: Fit & { backGap?: number } = { feetZ: 0.35, tilt: 0, y: () => 0.12, neck0: 0, hand: new Vector3() };

  // The hands' place by the head, in the head's own space: beside it behind the ears.
  const headC = R.lm('headC');
  const side = regionOf(model, (x, y, z) => Math.abs(y - (headC.y - 0.2)) < 0.4 && z < headC.z && z > headC.z - 1.2 && x > 0);
  let half = 0;
  for (const v of side) half = Math.max(half, model.positions[v * 3]);
  // (The pose's matrices take the model's rest space to the world.)
  f.hand = new Vector3(half + 0.6, headC.y - 0.3, headC.z + 0.1);

  // The body resting on the mat (pelvis height) at a curl.
  const restY = (c: number, neck: number) => {
    let y = 0.12;
    for (let i = 0; i < 4; i++) {
      const s = solveBody(model, trunk(f, y, neck, c));
      y += floor - lowest(model, s, seat, onMat);
    }
    return y;
  };
  // Feet where the knees bend to about a right angle, and the body tipped so the upper back
  // rests on the mat as well as the seat.
  for (let round = 0; round < 3; round++) {
    for (let it = 0; it < 4; it++) {
      const s = solveBody(model, trunk(f, restY(0, 0), 0, 0));
      f.feetZ += ((s.knee[0] - KNEE) / 90) * 0.25;
    }
    let tlo = -0.3, thi = 0.3;
    for (let it = 0; it < 16; it++) {
      f.tilt = (tlo + thi) / 2;
      const gap = lowest(model, solveBody(model, trunk(f, restY(0, 0), 0, 0)), back, onMat) - floor;
      // Raising the head end lifts the upper back.
      if (gap > 0) thi = f.tilt; else tlo = f.tilt;
    }
    f.tilt = (tlo + thi) / 2;
  }
  // At rest the head lies on the mat.
  const y0 = restY(0, 0);
  let lo = -0.9, hi = 0.9;
  for (let it = 0; it < 16; it++) {
    const n = (lo + hi) / 2;
    if (lowest(model, solveBody(model, trunk(f, y0, n, 0)), head, onMat) - floor > 0) hi = n; else lo = n;
  }
  f.neck0 = (lo + hi) / 2;
  f.backGap = lowest(model, solveBody(model, trunk(f, y0, f.neck0, 0)), back, onMat) - floor;
  const STEPS = 8;
  const ys = Array.from({ length: STEPS + 1 }, (_, j) => restY(j / STEPS, f.neck0));
  f.y = smoothTable(ys);
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, c: number): ClipFrame {
  return { body: goalAt(model, fitCrunch(model), c), props: {} };
}

export const crunch: Clip = {
  id: 'ex-crunch',
  seconds: 3,
  equipment: ['mat'],
  kit: { mat: MAT },
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: PHASES.rest, label: 'On the mat' },
    { until: PHASES.up, label: 'Curling up' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.down, label: 'Lowering slowly' },
  ],
  fov: 30,
  views: {
    threeQuarter: { azimuth: [[20, 65], [115, 160]], elevation: [8, 40], preferElevation: 18, preferAzimuth: [40, 140] },
    side: { azimuth: [[-10, 10], [170, 190]], elevation: [3, 25], preferElevation: 10, preferAzimuth: [0, 180] },
    front: { azimuth: [[80, 100]], elevation: [25, 65], preferElevation: 40, preferAzimuth: [90] },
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
    fitCrunch(model);
    return { sample: (t: number) => frameAt(model, curlAt(t)) };
  },
};
