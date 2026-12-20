/**
 * Bulgarian split squat (left leg working), authored in real 3D (metres).
 *
 * Set-up: standing a long step in front of a flat bench, the top of the right foot (laces down)
 * resting on the pad behind, the left foot planted flat in front. A dumbbell in each hand,
 * palms facing in, arms hanging straight at the sides. The trunk tipped forward a little.
 *
 * One repetition: the front knee and hip bend and the back knee sinks towards the floor, the
 * trunk leaning a little further forward, until the front thigh is about parallel to the floor
 * and the back knee is just clear of it. Then the front leg drives the body back up. The back
 * foot stays where it is on the bench; it is a support, not a push. The weight stays mostly on
 * the front foot (about four fifths), the dumbbells hanging straight down beside the body.
 *
 * Fitted to the figure when first used: the stride (how far in front of the bench the front foot
 * is) and the bottom position together put the front thigh at the set angle with the back knee
 * a few centimetres off the floor; at every depth the body is placed so that, with the
 * dumbbells, its weight is shared between the front foot and the bench as set.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, gripAt, rigOf, skinVertices, solveBody, type Solved, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { lowest, newton, progressAt, regionOf, smoother, smoothTable } from './common';
import { DUMBBELL } from './dumbbellCurl';
import { BENCH } from './dumbbellRow';

/** The front (left) foot: its place out from the midline, and how far the toes turn out (radians). */
export const FRONT = { x: 0.1, out: 0.1 };
/** The back (right) foot's distance from the midline. */
export const REAR_X = -0.1;
/** Front knee bend at the top (degrees): standing tall on a soft knee (it also keeps the back foot from over-pointing). */
export const TOP_KNEE = 12;
/** At the bottom: the front thigh's angle below level (degrees, hip a touch above the knee), and the back knee's skin above the floor (m). */
export const BOTTOM = { thigh: 4, kneeClear: 0.06 };
/** The share of the weight on the front foot (the rest on the bench): about three quarters. */
export const LOAD = 0.75;
/** Trunk lean forward from upright (radians), at the top and the bottom. */
export const LEAN = { top: 0.1, bottom: 0.45 };
/**
 * The back foot, laces down on the pad: turned over from standing (sole up, toes back) and
 * tipped toes-down so the top of the foot and toes rest on the pad.
 */
export const POINT = -(Math.PI - 0.6);
/** The arms: angle out from the body (radians) and the elbow's slight bend (degrees). */
export const ARMS = { out: 0.17, elbow: 6 };
/** Masses (kg) for balance: the lifter and each dumbbell. */
export const MASS = { body: 80, dumbbell: 12.5 };

const X = new Vector3(1, 0, 0);
const D2R = Math.PI / 180;
/** The handles run front to back (palms facing in). */
const HANDLE = new Vector3(0, 0, 1);

/** Timing, 4.0 s a repetition: 1.9 s down, a brief pause, 1.5 s up, a moment standing. */
export const PHASES = { top: 0.02, down: 0.5, bottom: 0.57, up: 0.95 };
const KEYS: [number, number, number][] = [
  [PHASES.top, 0, 0], [PHASES.down, 0, 0.98], [PHASES.bottom, 0.98, 1], [PHASES.up, 1, 0], [1, 0, 0],
];
/** How deep the squat is (0 = standing, 1 = front thigh about level). */
export const depthAt = (t: number) => progressAt(t, KEYS);

export const leanAt = (p: number) => LEAN.top + (LEAN.bottom - LEAN.top) * smoother(p);

interface Fit {
  /** The back foot's ankle, resting on the pad. */
  ankle: Vector3;
  /** Through the squat (0 = top, 1 = bottom): the pelvis. */
  x: (p: number) => number;
  y: (p: number) => number;
  z: (p: number) => number;
  /** How far along the handle the middle of the hand sits from the grip point (m). */
  centre: number;
  bench: NonNullable<KitLayout['bench']>;
}

/** Both arms hanging straight down from where the shoulders are, the elbows a touch soft. */
function arms(model: HumanModel, shoulders: [Vector3, Vector3]): BodyGoal['arms'] {
  const R = rigOf(model);
  return [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    const u = new Vector3(s * Math.sin(ARMS.out), -Math.cos(ARMS.out), 0);
    const b = ARMS.elbow * D2R;
    // The forearm bends a little forward of the upper arm.
    const df = u.clone().multiplyScalar(Math.cos(b)).add(new Vector3(0, 0, Math.sin(b))).normalize();
    const elbow = shoulders[i].clone().addScaledVector(u, R.len.upperArm);
    const wrist = elbow.clone().addScaledVector(df, R.len.forearm);
    const goal = { axis: HANDLE.clone(), elbow: new Vector3(s * 0.25, 0, -1).normalize(), wristBack: 0, shoulderAim: elbow };
    return { ...goal, grip: gripAt(model, i as 0 | 1, wrist, df, goal) };
  }) as BodyGoal['arms'];
}

function goalFor(model: HumanModel, pelvis: Vector3, p: number, ankle: Vector3): BodyGoal {
  const g: BodyGoal = {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, leanAt(p)),
    // A tall, braced trunk.
    spine: [0, 0, 0, 0.02, 0.03],
    // Eyes forward and a little down: the neck takes up part of the lean.
    neck: -0.3 * leanAt(p),
    head: 0,
    retract: 0.06,
    depress: 0.08,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.25, pelvis.y - 0.1, pelvis.z), axis: HANDLE.clone(), elbow: new Vector3(0, 0, -1), wristBack: 0,
    })) as BodyGoal['arms'],
    legs: [
      {
        // Front: planted flat, toes forward and turned out a touch, the knee over the toes.
        sole: new Vector3(FRONT.x, 0, 0),
        toes: new Vector3(Math.sin(FRONT.out), 0, Math.cos(FRONT.out)),
        knee: new Vector3(Math.sin(FRONT.out + 0.05), 0, Math.cos(FRONT.out + 0.05)),
      },
      {
        // Back: the top of the foot on the bench; the knee points down towards the floor.
        sole: new Vector3(), toes: new Vector3(0, 0, 1), knee: new Vector3(0, -1, 0.35).normalize(),
        ankle: ankle.clone(), footPitch: POINT,
      },
    ],
  };
  // The shoulders shift a little with the arms: settle them, then hang the arms.
  for (let it = 0; it < 2; it++) {
    const s = solveBody(model, g);
    g.arms = arms(model, [s.joints['shoulder.L'], s.joints['shoulder.R']]);
  }
  return g;
}

/** The middle of the front foot, on the floor. */
export function frontFoot(s: Solved): Vector3 {
  const m = s.joints['heel.L'].clone().lerp(s.joints['toe.L'], 0.45);
  m.y = 0;
  return m;
}

/** Where each dumbbell's middle is: in the middle of the hand, along the handle from the grip point. */
export function bellsOf(f: Pick<Fit, 'centre'>, g: BodyGoal): Vector3[] {
  return g.arms.map((a) => a.grip.clone().addScaledVector(a.axis.clone().normalize(), f.centre));
}

/** The centre of mass of the lifter and both dumbbells. */
export function systemCentre(s: Solved, bells: Vector3[]): Vector3 {
  const c = centreOfMass(s).multiplyScalar(MASS.body);
  for (const b of bells) c.addScaledVector(b, MASS.dumbbell);
  return c.multiplyScalar(1 / (MASS.body + MASS.dumbbell * bells.length));
}

/** Where the weight should be: between the front foot and the back foot's ankle, by the load share. */
export function balancePoint(s: Solved, ankle: Vector3): Vector3 {
  const back = ankle.clone().setY(0);
  return frontFoot(s).lerp(back, 1 - LOAD);
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitSplitSquat(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const foot = verticesOf(model, [R.bone['foot.R']], 0.5);
  // The front of the right knee, which comes down towards the floor.
  const kneeY = R.lm('knee.R').y;
  const kneeSkin = regionOf(model, (x, y, z) => x < -0.2 && Math.abs(y - kneeY) < 0.7 && z > 0);
  const hand = verticesOf(model, ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + '.L']), 0.1);

  let lift = 0.06;
  let centre = 0;
  const ankleAt = (stride: number) => new Vector3(REAR_X, BENCH.top + lift, -stride);
  const solveAt = (x: number, y: number, z: number, p: number, stride: number) => {
    const g = goalFor(model, new Vector3(x, y, z), p, ankleAt(stride));
    return { g, s: solveBody(model, g) };
  };
  const balance = (s: Solved, g: BodyGoal, stride: number) => {
    const c = systemCentre(s, bellsOf({ centre }, g)), b = balancePoint(s, ankleAt(stride));
    return [c.x - b.x, c.z - b.z];
  };

  // The bottom and the stride together: front thigh at its angle, back knee just off the floor,
  // the weight shared as set.
  let u = [0.03, 0.55, -0.12, 0.75];
  for (let round = 0; round < 3; round++) {
    u = newton(4, u, ([x, y, z, stride]) => {
      const { g, s } = solveAt(x, y, z, 1, stride);
      const hip = s.joints['hip.L'], knee = s.joints['knee.L'];
      const thigh = Math.asin((hip.y - knee.y) / R.len.thigh) / D2R;
      return [(thigh - BOTTOM.thigh) * D2R * 0.4, lowest(model, s, kneeSkin) - BOTTOM.kneeClear, ...balance(s, g, stride)];
    }).u;
    // The foot and the hand by their skin: the top of the back foot rests on the pad; the
    // dumbbell sits in the middle of the hand.
    const { g, s } = solveAt(u[0], u[1], u[2], 1, u[3]);
    const bench = (x: number, z: number) => Math.abs(x - REAR_X) < BENCH.width / 2 && z < -u[3] + 0.06;
    lift += BENCH.top - lowest(model, s, foot, bench);
    const w = skinVertices(model, s.matrices, hand);
    let a = Infinity, b = -Infinity;
    for (let j = 0; j < hand.length; j++) {
      const d = new Vector3(w[j * 3], w[j * 3 + 1], w[j * 3 + 2]).sub(g.arms[0].grip);
      const along = d.dot(HANDLE);
      if (d.sub(HANDLE.clone().multiplyScalar(along)).length() < DUMBBELL.headR) { a = Math.min(a, along); b = Math.max(b, along); }
    }
    centre = (a + b) / 2;
  }
  const stride = u[3];
  const bottom = u.slice(0, 3);

  // The top: the front knee almost straight, the weight shared as set.
  // (The knee's angle changes too sharply near straight to solve for directly: the hip's
  // distance from the ankle that gives it is used instead.)
  const reach = Math.sqrt(R.len.thigh ** 2 + R.len.shin ** 2 + 2 * R.len.thigh * R.len.shin * Math.cos(TOP_KNEE * D2R));
  const top = newton(3, [bottom[0], bottom[1] + 0.35, bottom[2] + 0.05], ([x, y, z]) => {
    const { g, s } = solveAt(x, y, z, 0, stride);
    return [s.joints['hip.L'].distanceTo(s.joints['ankle.L']) - reach, ...balance(s, g, stride)];
  }).u;

  // In between: the pelvis height goes steadily from top to bottom; at each height the body is
  // placed to keep the weight shared as set.
  const STEPS = 10;
  const path: number[][] = [top];
  for (let j = 1; j <= STEPS; j++) {
    const p = j / STEPS;
    const y = top[1] + (bottom[1] - top[1]) * p;
    const prev = path[j - 1];
    const xz = newton(2, [prev[0], prev[2]], ([x, z]) => {
      const { g, s } = solveAt(x, y, z, p, stride);
      return balance(s, g, stride);
    }).u;
    path.push([xz[0], y, xz[1]]);
  }
  const col = (k: number) => smoothTable(path.map((q) => q[k]));
  const ankle = ankleAt(stride);
  // The bench: under the back foot, its end just behind where the shin comes down past it at
  // the bottom (so the shin never passes through the pad), the top of the foot resting on it.
  const shinVerts = verticesOf(model, [R.bone['shin.R'], R.bone['foot.R']], 0.05);
  let z1 = ankle.z + 0.06;
  for (let j0 = 0; j0 <= STEPS; j0++) {
    const q = path[j0];
    const w = skinVertices(model, solveAt(q[0], q[1], q[2], j0 / STEPS, stride).s.matrices, shinVerts);
    for (let j = 0; j < shinVerts.length; j++) {
      if (Math.abs(w[j * 3] - REAR_X) < BENCH.width / 2 && w[j * 3 + 1] < BENCH.top - 0.002) z1 = Math.min(z1, w[j * 3 + 2] - 0.01);
    }
  }
  const f: Fit = {
    ankle, x: col(0), y: col(1), z: col(2), centre,
    bench: { x: REAR_X, z0: z1 - BENCH.length, z1, top: BENCH.top, width: BENCH.width },
  };
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitSplitSquat(model);
  const body = goalFor(model, new Vector3(f.x(p), f.y(p), f.z(p)), p, f.ankle);
  const at = bellsOf(f, body);
  return { body, props: { dumbbells: body.arms.map((a, i) => ({ at: at[i], axis: a.axis.clone().normalize() })) } };
}

export const bulgarianSplitSquat: Clip = {
  id: 'ex-bss',
  seconds: 4,
  equipment: ['utilityBench', 'dumbbells'],
  kit: { dumbbell: DUMBBELL },
  focus: 'legs',
  side: 1,
  aspect: 6 / 5,
  phases: [
    { until: PHASES.top, label: 'Standing tall' },
    { until: PHASES.down, label: 'Lowering' },
    { until: PHASES.bottom, label: 'Front thigh level' },
    { until: PHASES.up, label: 'Driving up' },
    { until: 1, label: 'Standing tall' },
  ],
  fov: 30,
  views: {
    // From the front leg's side, in front: the front knee over the toes, the back knee sinking
    // and the foot on the bench all read.
    threeQuarter: { azimuth: [[20, 60]], elevation: [5, 28], preferElevation: 14, preferAzimuth: [35] },
    side: { azimuth: [[-10, 10]], elevation: [0, 20], preferElevation: 8, preferAzimuth: [0] },
    front: { azimuth: [[80, 100]], elevation: [0, 25], preferElevation: 10, preferAzimuth: [90] },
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
    const f = fitSplitSquat(model);
    return { sample: (t: number) => frameAt(model, depthAt(t)), kit: { dumbbell: DUMBBELL, bench: f.bench } };
  },
};
