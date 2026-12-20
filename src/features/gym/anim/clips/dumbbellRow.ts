/**
 * One-arm dumbbell row (left arm working), authored in real 3D (metres).
 *
 * Set-up: the right knee and right hand on a flat bench, the left foot planted on the floor
 * out to the side and a little back. The back flat and close to level (the shoulders a little
 * higher than the hips), the head in line with it. The left hand holds a dumbbell with a
 * neutral grip (palm facing in), the arm hanging straight down below the shoulder.
 *
 * One repetition: pull the elbow up and back, close to the body, until the dumbbell is beside
 * the hip, the shoulder blade drawing back; then lower it slowly to a full stretch. The trunk
 * does not twist: only the working arm and shoulder blade move.
 *
 * Fitted to the figure when first used: the knee and hand rest on the pad by their skin; the
 * trunk's angle lets the supporting arm brace almost straight; the hanging hand is where the
 * arm is almost straight, the top beside the hip; the dumbbell sits in the middle of the hand.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, rigOf, skinVertices, solveBody, type Solved, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { lowest, progressAt, regionOf, smoother, smoothTable } from './common';
import { DUMBBELL } from './dumbbellCurl';

/** The bench: pad height and width, and its length. */
export const BENCH = { top: 0.44, width: 0.29, length: 1.15 };
/** The supporting hand: how far ahead of the shoulder it is planted (m). */
export const HAND = { ahead: 0.05 };
/** Elbow bend (degrees) of the supporting arm, braced but not locked, and of the working arm hanging. */
export const SUPPORT_ELBOW = 10;
export const HANG_ELBOW = 8;
/** The standing (left) foot: out from the hip and ahead of it (m; negative is behind): wide, a little back. */
export const FOOT = { out: 0.22, ahead: -0.05 };
/**
 * The pull: how far the upper arm swings up and back from hanging (degrees; with the forearm
 * hanging straight down, this is also the elbow's bend at the top), and how far the hand moves
 * out from under the shoulder by the top so the dumbbell passes clear of the waist (m).
 */
export const TOP = { swing: 110, out: 0.07 };
/**
 * The bench knee's foot, pointed and hanging off the end of the pad: turned over from
 * standing (sole up, toes back) and then pointed about 45° past the line of the shin.
 */
const POINT = -(Math.PI - 0.8);
/** Masses (kg) for balance: the lifter and the dumbbell. */
export const MASS = { body: 80, dumbbell: 25 };

const X = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
/** The handle runs along the body (neutral grip, thumb towards the head). */
const HANDLE = new Vector3(0, 0, 1);

/** Timing, 3.0 s a repetition: a moment hanging, 1.0 s up, a squeeze, 1.5 s down. */
export const PHASES = { hang: 0.04, up: 0.37, squeeze: 0.46, down: 0.96 };
const KEYS: [number, number, number][] = [
  [PHASES.hang, 0, 0], [PHASES.up, 0, 0.98], [PHASES.squeeze, 0.98, 1], [PHASES.down, 1, 0], [1, 0, 0],
];
/** How far the dumbbell is pulled (0 = hanging, 1 = beside the hip). */
export const pullAt = (t: number) => progressAt(t, KEYS);

interface Supports {
  /** The trunk's angle forward from upright (radians) and the pelvis. */
  lean: number;
  pelvis: Vector3;
  /** The bench knee's ankle, the supporting hand (middle of the palm) and the standing foot (on the floor). */
  ankle: Vector3;
  hand: Vector3;
  foot: Vector3;
}

interface Fit extends Supports {
  /** The working hand's grip at a point of the pull (0 = hanging, 1 = beside the waist). */
  path: (u: number) => Vector3;
  /** How far along the handle the middle of the hand sits from the grip point (m). */
  centre: number;
  bench: NonNullable<KitLayout['bench']>;
}

function goalFor(f: Supports, hand: Vector3, u: number): BodyGoal {
  const along = new Vector3(-0.1, 0, 1).normalize();
  return {
    pelvis: f.pelvis.clone(),
    orient: axisAngle(X, f.lean),
    // A flat back, the chest up a touch.
    spine: [0, 0, 0, 0, 0.03],
    // The head in line with the back, eyes on the bench a little ahead of the hand.
    neck: -0.2,
    head: 0,
    // The working shoulder blade draws back as the dumbbell comes up; the other stays set.
    retract: [0.03 + 0.14 * smoother(u), 0.03],
    depress: 0.04,
    arms: [
      {
        // Left: the dumbbell, neutral grip; the elbow travels up and back, close to the body.
        grip: hand.clone(), axis: HANDLE.clone(),
        elbow: new Vector3(0.1, 0.55, -0.85).normalize(), wristBack: 0,
      },
      {
        // Right: flat on the bench, fingers forward, braced under the shoulder.
        grip: f.hand.clone(), hand: 'flat', palmAlong: along,
        axis: new Vector3().crossVectors(along, UP).multiplyScalar(-1).normalize(),
        elbow: new Vector3(-0.3, 0, -1).normalize(), wristBack: 0,
      },
    ],
    legs: [
      {
        // Left: planted on the floor, out and a little back, toes forward and turned out a touch.
        sole: f.foot.clone(), toes: new Vector3(0.2, 0, 1).normalize(), knee: new Vector3(0.2, 0, 1).normalize(),
      },
      {
        // Right: knee on the bench, the shin back along it, the foot pointed off the end.
        sole: new Vector3(), toes: new Vector3(0, 0, 1), knee: new Vector3(0, -1, 1).normalize(),
        ankle: f.ankle.clone(), footPitch: POINT,
      },
    ],
  };
}

/** Where the dumbbell's middle is: in the middle of the hand, along the handle from the grip point. */
export function bellAt(f: Pick<Fit, 'centre'>, grip: Vector3): Vector3 {
  return grip.clone().addScaledVector(HANDLE, f.centre);
}

/** The centre of mass of the lifter and the dumbbell. */
export function systemCentre(s: Solved, bell: Vector3): Vector3 {
  return centreOfMass(s).multiplyScalar(MASS.body).addScaledVector(bell, MASS.dumbbell).multiplyScalar(1 / (MASS.body + MASS.dumbbell));
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitRow(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const hip0 = R.pivot(R.bone.hips);
  const names = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + sd]);
  const gripHand = verticesOf(model, names('.L'), 0.1);
  const flatHand = verticesOf(model, names('.R'), 0.3);
  // The front of the right knee, which rests on the pad.
  const kneeY = R.lm('knee.R').y;
  const kneeSkin = regionOf(model, (x, y) => x < -0.2 && Math.abs(y - kneeY) < 0.7);
  const world = (name: string, lean: number, pelvis: Vector3) =>
    R.lm(name).sub(hip0).multiplyScalar(R.k).applyQuaternion(axisAngle(X, lean)).add(pelvis);

  const f: Supports = { lean: 1.35, pelvis: new Vector3(0, 0.95, 0), ankle: new Vector3(), hand: new Vector3(), foot: new Vector3() };
  let kneeLift = 0.05, palmLift = 0.015;
  const rest = new Vector3(0.2, 0.45, 0.3);
  /** Places the supports for the current lean: the right thigh upright over the knee on the pad. */
  const place = () => {
    for (let it = 0; it < 2; it++) {
      const hipR = world('hip.R', f.lean, f.pelvis);
      f.pelvis.y += BENCH.top + kneeLift + R.len.thigh * 0.999 - hipR.y;
    }
    const hipR = world('hip.R', f.lean, f.pelvis), hipL = world('hip.L', f.lean, f.pelvis);
    const shR = world('shoulder.R', f.lean, f.pelvis);
    const knee = new Vector3(hipR.x, BENCH.top + kneeLift, hipR.z);
    f.ankle = knee.clone().add(new Vector3(0, 0, -R.len.shin * 0.999));
    f.hand = new Vector3(shR.x - 0.02, BENCH.top + palmLift, shR.z + HAND.ahead);
    f.foot = new Vector3(hipL.x + FOOT.out, 0, hipL.z + FOOT.ahead);
  };
  const solve = (hand = rest, u = 0) => solveBody(model, goalFor(f, hand, u));

  // The trunk's angle: the supporting arm braced almost straight down to the pad. (More lean
  // brings the shoulders down towards the pad, bending the elbow.)
  for (let round = 0; round < 3; round++) {
    let lo = 0.9, hi = 1.6;
    for (let it = 0; it < 20; it++) {
      f.lean = (lo + hi) / 2;
      place();
      if (solve().elbow[1] > SUPPORT_ELBOW) hi = f.lean; else lo = f.lean;
    }
    f.lean = (lo + hi) / 2;
    place();
    // The knee and palm rest on the pad by their skin, not their joints.
    const s = solve();
    kneeLift += BENCH.top - lowest(model, s, kneeSkin);
    palmLift += BENCH.top - lowest(model, s, flatHand);
  }
  place();

  // The working hand hanging straight below the shoulder, the arm almost straight.
  const s0 = solve();
  const sh0 = s0.joints['shoulder.L'];
  const hang = new Vector3(sh0.x + 0.01, sh0.y - 0.5, sh0.z + 0.02);
  {
    let lo = sh0.y - 0.75, hi = sh0.y - 0.3;
    for (let it = 0; it < 22; it++) {
      hang.y = (lo + hi) / 2;
      if (solve(hang).elbow[0] > HANG_ELBOW) hi = hang.y; else lo = hang.y;
    }
    hang.y = hi;
  }
  // The pull: the elbow drives up and back on its arc round the shoulder while the forearm
  // keeps hanging straight down under it, so the elbow bends steadily as it rises. (The
  // shoulder itself moves a little as the blade draws back: the hand follows it.)
  const forearm = hang.clone().sub(solve(hang).joints['shoulder.L']).addScaledVector(UP, R.len.upperArm);
  const STEPS = 10;
  const pts: Vector3[] = [];
  for (let j = 0; j <= STEPS; j++) {
    const u = j / STEPS;
    const phi = (TOP.swing * Math.PI / 180) * u;
    const upper = new Vector3(0, -Math.cos(phi), -Math.sin(phi));
    let hand = hang.clone();
    for (let it = 0; it < 3; it++) {
      const sh = solveBody(model, goalFor(f, hand, u)).joints['shoulder.L'];
      hand = sh.clone().addScaledVector(upper, R.len.upperArm).add(forearm);
      hand.x += TOP.out * smoother(u);
    }
    pts.push(hand);
  }
  const tx = smoothTable(pts.map((q) => q.x)), ty = smoothTable(pts.map((q) => q.y)), tz = smoothTable(pts.map((q) => q.z));
  const path = (u: number) => new Vector3(tx(u), ty(u), tz(u));

  // The middle of the hand along the handle: the hand's span round the handle, halved.
  let centre = 0;
  {
    const s = solve(hang);
    const w = skinVertices(model, s.matrices, gripHand);
    let a = Infinity, b = -Infinity;
    for (let j = 0; j < gripHand.length; j++) {
      const d = new Vector3(w[j * 3], w[j * 3 + 1], w[j * 3 + 2]).sub(hang);
      const along = d.dot(HANDLE);
      if (d.sub(HANDLE.clone().multiplyScalar(along)).length() < DUMBBELL.headR) { a = Math.min(a, along); b = Math.max(b, along); }
    }
    centre = (a + b) / 2;
  }

  // The bench: under the knee and the supporting hand, its end just behind the knee's ankle.
  const z0 = f.ankle.z + 0.03;
  const bench = {
    x: (f.ankle.x + f.hand.x) / 2, z0, z1: z0 + BENCH.length, top: BENCH.top, width: BENCH.width,
  };
  const fit: Fit = { ...f, pelvis: f.pelvis.clone(), path, centre, bench };
  fitCache.set(model, fit);
  return fit;
}

export function frameAt(model: HumanModel, u: number): ClipFrame {
  const f = fitRow(model);
  const grip = f.path(u);
  return { body: goalFor(f, grip, u), props: { dumbbells: [{ at: bellAt(f, grip), axis: HANDLE.clone() }] } };
}

export const dumbbellRow: Clip = {
  id: 'ex-db-row',
  seconds: 3,
  equipment: ['utilityBench', 'dumbbells'],
  kit: { dumbbell: DUMBBELL },
  side: 1,
  aspect: 6 / 5,
  phases: [
    { until: PHASES.hang, label: 'Arm hanging' },
    { until: PHASES.up, label: 'Pulling to the hip' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.down, label: 'Lowering' },
    { until: 1, label: 'Arm hanging' },
  ],
  fov: 30,
  views: {
    // From the working side, in front of it and a little above: the elbow rising past the
    // back, the dumbbell's path to the hip, and the flat back.
    threeQuarter: { azimuth: [[20, 60]], elevation: [10, 32], preferElevation: 18, preferAzimuth: [38] },
    side: { azimuth: [[-10, 10]], elevation: [2, 20], preferElevation: 8, preferAzimuth: [0] },
    front: { azimuth: [[80, 100]], elevation: [5, 30], preferElevation: 14, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    const pts: Vector3[] = [];
    for (const d of frame.props.dumbbells ?? []) {
      const half = DUMBBELL.handle / 2 + DUMBBELL.headW;
      for (const s of [-1, 1]) pts.push(d.at.clone().addScaledVector(d.axis, s * half).setY(d.at.y - DUMBBELL.headR));
    }
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitRow(model);
    return { sample: (t: number) => frameAt(model, pullAt(t)), kit: { dumbbell: DUMBBELL, bench: f.bench } };
  },
};
