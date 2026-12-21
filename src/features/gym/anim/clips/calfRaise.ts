/**
 * Standing calf raise on a step, authored in real 3D (metres).
 *
 * Set-up: standing tall on a low step, feet hip-width apart, the balls of the feet on its back
 * edge and the heels hanging off behind it. A dumbbell in each hand, arms hanging at the sides,
 * palms in.
 *
 * One repetition: the heels lower below the step for a stretch in the calves (a one-second
 * pause), then the body rises straight up onto the toes as high as it can go, pauses, and
 * lowers slowly. The knees stay straight (no bending to help) and the body stays tall; only the
 * ankles move. The toes stay flat on the step the whole time: each foot turns about its ball.
 *
 * Fitted to the figure when first used: the step stands so its edge sits just behind the balls
 * of the feet; at every point of the rep the hips stand at the height that keeps the knees
 * almost straight, and forward or back so the body (with the dumbbells) balances over the
 * balls of the feet.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, gripAt, rigOf, skinVertices, solveBody, type Solved, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { progressAt, smoothTable } from './common';
import { DUMBBELL } from './dumbbellCurl';

/** A low step, about 16 cm high. Its depth (z) is placed by the fit. */
export const STEP = { width: 0.9, depth: 0.4, top: 0.16 };
export const FEET = { half: 0.11, out: 0.08 };
export const MASS = { body: 80, dumbbell: 12.5 };
/** The heel's lowest (the stretch, negative) and highest (on the toes) turn about the ball of the foot (radians). */
export const HEEL = { low: -0.3, high: 0.6 };
/** How far behind the ball of the foot the step's edge is (m): the ball is on the step. */
export const EDGE_BEHIND = 0.02;
/** The knees' slight bend, held (degrees). */
export const KNEE = 5;

const X = new Vector3(1, 0, 0);

/** Timing, 3.6 s a repetition: a pause in the stretch, 1.0 s up, a pause on the toes, 1.6 s down. */
export const PHASES = { stretch: 0.12, up: 0.4, top: 0.52, down: 0.97 };
const KEYS: [number, number, number][] = [[PHASES.stretch, 0, 0.02], [PHASES.up, 0.02, 0.98], [PHASES.top, 0.98, 1], [PHASES.down, 1, 0], [1, 0, 0]];
/** How far up (0 = heels down in the stretch, 1 = on the toes). */
export const riseAt = (t: number) => progressAt(t, KEYS);
export const heelAt = (p: number) => HEEL.low + (HEEL.high - HEEL.low) * p;

interface Fit {
  y: (p: number) => number;
  z: (p: number) => number;
  /** The step's centre (z) and its back edge. */
  stepZ: number;
  edge: number;
}

function goalFor(model: HumanModel, pelvis: Vector3, p: number): BodyGoal {
  const leg = (s: number) => ({
    sole: new Vector3(s * FEET.half, STEP.top, 0),
    toes: new Vector3(s * FEET.out, 0, 1),
    knee: new Vector3(s * 0.08, 0, 1).normalize(),
    heelRaise: heelAt(p),
  });
  const g: BodyGoal = {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, 0.02),
    spine: [0, 0, 0, 0, 0],
    neck: 0.04,
    head: 0,
    retract: 0.08,
    depress: 0.06,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.25, pelvis.y - 0.15, 0.03), axis: new Vector3(0, 0, 1), elbow: new Vector3(0, 0, -1), wristBack: 0,
    })) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
  // Arms hanging at the sides, elbows a touch bent, palms in.
  const R = rigOf(model);
  for (let it = 0; it < 2; it++) {
    const s = solveBody(model, g);
    g.arms = [0, 1].map((i) => {
      const sd = i ? -1 : 1;
      const sh = s.joints[i ? 'shoulder.R' : 'shoulder.L'];
      const u = new Vector3(sd * 0.17, -1, 0.02).normalize();
      const elbow = sh.clone().addScaledVector(u, R.len.upperArm);
      const df = u.clone().applyAxisAngle(X, -0.14).normalize();
      const wrist = elbow.clone().addScaledVector(df, R.len.forearm);
      const axis = df.clone().cross(X).normalize();
      const goal = { axis, elbow: new Vector3(0, 0, -1), wristBack: 0.05, shoulderAim: elbow };
      return { ...goal, grip: gripAt(model, i as 0 | 1, wrist, df, goal) };
    }) as BodyGoal['arms'];
  }
  return g;
}

/** How far along the handle the middle of the hand sits from the grip point (m), so each dumbbell is centred in the hand. */
let handCentre = 0;
export function bellsOf(g: BodyGoal): { at: Vector3; axis: Vector3 }[] {
  return g.arms.map((a) => ({ at: a.grip.clone().addScaledVector(a.axis.clone().normalize(), handCentre), axis: a.axis.clone().normalize() }));
}

/** The middle of the balls of the feet, on the step. */
export function balls(s: Solved): Vector3 {
  return s.joints['ball.L'].clone().add(s.joints['ball.R']).multiplyScalar(0.5);
}

export function systemCentre(s: Solved, g: BodyGoal): Vector3 {
  const c = centreOfMass(s).multiplyScalar(MASS.body);
  for (const b of bellsOf(g)) c.addScaledVector(b.at, MASS.dumbbell);
  return c.multiplyScalar(1 / (MASS.body + 2 * MASS.dumbbell));
}

/** Balance point: a little in front of the balls of the feet, over the forefoot on the step. */
export const BALANCE_AHEAD = 0.015;

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitCalfRaise(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  // The middle of the hand along the handle: the hand's span round the handle, halved.
  {
    const R = rigOf(model);
    const g = goalFor(model, new Vector3(0, 1.1, 0), 0), s = solveBody(model, g);
    const hand = verticesOf(model, ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + '.L']), 0.1);
    const w = skinVertices(model, s.matrices, hand), ax = g.arms[0].axis.clone().normalize();
    let a = Infinity, b = -Infinity;
    for (let j = 0; j < hand.length; j++) {
      const d = new Vector3(w[j * 3], w[j * 3 + 1], w[j * 3 + 2]).sub(g.arms[0].grip);
      const u = d.dot(ax);
      if (d.addScaledVector(ax, -u).length() < DUMBBELL.headR) { a = Math.min(a, u); b = Math.max(b, u); }
    }
    handCentre = (a + b) / 2;
  }
  const STEPS = 8;
  const ys: number[] = [], zs: number[] = [];
  let z = -0.05;
  for (let j = 0; j <= STEPS; j++) {
    const p = j / STEPS;
    let y = 1.1;
    for (let round = 0; round < 4; round++) {
      // Knees almost straight.
      let lo = 0.8, hi = 1.4;
      for (let it = 0; it < 20; it++) {
        const yy = (lo + hi) / 2;
        if (solveBody(model, goalFor(model, new Vector3(0, yy, z), p)).knee[0] > KNEE) lo = yy; else hi = yy;
      }
      y = lo;
      for (let it = 0; it < 3; it++) {
        const g = goalFor(model, new Vector3(0, y, z), p), s = solveBody(model, g);
        z += balls(s).z + BALANCE_AHEAD - systemCentre(s, g).z;
      }
    }
    ys.push(y); zs.push(z);
  }
  const s0 = solveBody(model, goalFor(model, new Vector3(0, ys[0], zs[0]), 0));
  const edge = balls(s0).z - EDGE_BEHIND;
  const f: Fit = { y: smoothTable(ys), z: smoothTable(zs), stepZ: edge + STEP.depth / 2, edge };
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitCalfRaise(model);
  const body = goalFor(model, new Vector3(0, f.y(p), f.z(p)), p);
  return { body, props: { dumbbells: bellsOf(body), boxZ: f.stepZ, boxX: 0 } };
}

export const calfRaise: Clip = {
  id: 'ex-calf',
  seconds: 3.6,
  equipment: ['box', 'dumbbells'],
  kit: { dumbbell: DUMBBELL },
  focus: 'legs',
  aspect: 5 / 6,
  phases: [
    { until: PHASES.stretch, label: 'Stretch' },
    { until: PHASES.up, label: 'Rising' },
    { until: PHASES.top, label: 'On the toes' },
    { until: PHASES.down, label: 'Lowering' },
    { until: 1, label: 'Stretch' },
  ],
  fov: 30,
  views: {
    // Behind and to one side: the heels drop below the step and rise, the calves in full view.
    threeQuarter: { azimuth: [[-65, -25]], elevation: [5, 22], preferElevation: 10, preferAzimuth: [-40] },
    side: { azimuth: [[-10, 10]], elevation: [0, 15], preferElevation: 5, preferAzimuth: [0] },
    front: { azimuth: [[65, 105]], elevation: [5, 22], preferElevation: 10, preferAzimuth: [80] },
  },
  occluders(frame: ClipFrame): Occluder[] {
    const z = frame.props.boxZ ?? 0.15;
    return [{ kind: 'box', min: [-STEP.width / 2, 0, z - STEP.depth / 2], max: [STEP.width / 2, STEP.top - 0.01, z + STEP.depth / 2] }];
  },
  extent(frame: ClipFrame): Vector3[] {
    const z = frame.props.boxZ ?? 0.15, pts: Vector3[] = [];
    for (const x of [-1, 1]) for (const dz of [-1, 1]) pts.push(new Vector3(x * STEP.width / 2, STEP.top, z + dz * STEP.depth / 2));
    for (const d of frame.props.dumbbells ?? []) for (const s of [-1, 1]) pts.push(d.at.clone().addScaledVector(d.axis, s * (DUMBBELL.handle / 2 + DUMBBELL.headW)));
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitCalfRaise(model);
    const kit: KitLayout = { box: { ...STEP, z: f.stepZ, x: 0 }, dumbbell: DUMBBELL };
    return { sample: (t: number) => frameAt(model, riseAt(t)), kit };
  },
};
