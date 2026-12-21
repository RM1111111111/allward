/**
 * Dumbbell lateral raise (both arms together), authored in real 3D (metres).
 *
 * Set-up: standing tall, feet hip-width apart, knees soft, the trunk tipped forward a touch.
 * A light dumbbell in each hand, palms facing in, arms hanging a little in front of the thighs
 * with a slight bend at the elbows.
 *
 * One repetition: the arms rise out to the sides, about 25° in front of the body's side line
 * (the plane the shoulder blades lie in), leading with the elbows and keeping their slight bend,
 * until the upper arms are level with the shoulders; the palms end facing the floor. A brief
 * pause, then a slow lowering. The shoulders stay down (no shrug) and the body stays still
 * (no swinging).
 *
 * Fitted to the figure when first used: the knees are almost straight; each dumbbell is centred
 * in the hand; the body stands so that, with the dumbbells, it balances over the middle of the
 * feet across the repetition.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, gripAt, rigOf, skinVertices, solveBody, type Solved, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { progressAt, smoother } from './common';

/** Light hex dumbbells (about 7.5 kg): handle between the heads, head size. */
export const LIGHT_DUMBBELL = { handle: 0.12, headR: 0.052, headW: 0.046 } satisfies NonNullable<KitLayout['dumbbell']>;
/** Masses (kg) for balance: the lifter and each dumbbell. */
export const MASS = { body: 80, dumbbell: 7.5 };
/** Feet: half the distance between them, toes turned out a little. */
export const FEET = { half: 0.12, out: 0.1 };
/** The trunk's forward tip (radians). */
export const LEAN = 0.08;
/**
 * The raise: the arm's angle out from hanging (degrees) at the bottom and the top, how far in
 * front of the body's side line it travels (degrees), and the elbow's slight, held bend.
 */
export const RAISE = { bottom: 10, top: 88, plane: 25, elbow: 16 };

/**
 * A straight-arm dumbbell raise: the plane the arms move in (degrees in front of the body's side
 * line: 25 = lateral raise, 90 = front raise), the angles out from hanging, the held elbow bend,
 * the trunk's forward tip, and how far the elbows lead upward as the arms rise.
 */
export interface RaiseSpec {
  bottom: number; top: number; plane: number; elbow: number; lean: number; lead: number;
  /** Knee bend held through the set (degrees), the head's tilt in line with the trunk, and the top's label. */
  knee?: number; neck?: number; topLabel?: string;
}
const LATERAL: RaiseSpec = { ...RAISE, lean: LEAN, lead: 0.35 };
/** Front raise: straight forward, palms facing the thighs (then the floor), to shoulder height. */
export const FRONT: RaiseSpec = { bottom: 20, top: 86, plane: 90, elbow: 12, lean: 0, lead: 0 };
/**
 * Rear delt fly: hinged forward about 60° with a flat back and soft knees, the dumbbells hanging
 * under the chest, palms in; the arms rise straight out to the sides until in line with the
 * shoulders, palms ending down, the elbows' soft bend held.
 */
export const REAR: RaiseSpec = { bottom: 6, top: 80, plane: 0, elbow: 18, lean: 1.05, lead: 0.3, knee: 22, neck: -0.14, topLabel: 'Arms out' };

const X = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
const D2R = Math.PI / 180;

/** Timing, 3.2 s a repetition: a moment at the bottom, 1.0 s up, a brief pause, 1.7 s down. */
export const PHASES = { bottom: 0.04, up: 0.35, top: 0.44, down: 0.97 };
const KEYS: [number, number, number][] = [
  [PHASES.bottom, 0, 0], [PHASES.up, 0, 0.98], [PHASES.top, 0.98, 1], [PHASES.down, 1, 0], [1, 0, 0],
];
/** How far the arms are raised (0 = hanging, 1 = level with the shoulders). */
export const raiseAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  pelvisY: number;
  /** Balance: where the pelvis stands (z), held through the rep. */
  z: number;
  /** How far along the handle the middle of the hand sits from the grip point (m). */
  centre: number;
}

/** The plane the arm moves in, for a side (1 = left): its outward direction and its normal (forward-ish). */
function planeOf(s: number, spec: RaiseSpec = LATERAL) {
  const a = spec.plane * D2R;
  return { out: new Vector3(s * Math.cos(a), 0, Math.sin(a)), normal: new Vector3(-s * Math.sin(a), 0, Math.cos(a)) };
}

/** The upper arm's direction (from the shoulder) at a point of the raise. */
export function upperArmDir(s: number, p: number, spec: RaiseSpec = LATERAL): Vector3 {
  const th = (spec.bottom + (spec.top - spec.bottom) * p) * D2R;
  return planeOf(s, spec).out.multiplyScalar(Math.sin(th)).addScaledVector(UP, -Math.cos(th)).normalize();
}

/** Where each hand holds, from where the shoulders are: the upper arm on its line, the forearm bent a little forward of it. */
function arms(model: HumanModel, shoulders: [Vector3, Vector3], p: number, spec: RaiseSpec): BodyGoal['arms'] {
  const R = rigOf(model);
  return [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    const { normal } = planeOf(s, spec);
    const u = upperArmDir(s, p, spec);
    // The point of the elbow faces back, turning up a little as the arm rises ("lead with the elbows").
    const point = normal.clone().negate().addScaledVector(UP, spec.lead * smoother(p)).normalize();
    const bendTo = point.clone().negate().addScaledVector(u, point.dot(u)).normalize();
    const b = spec.elbow * D2R;
    const df = u.clone().multiplyScalar(Math.cos(b)).addScaledVector(bendTo, Math.sin(b)).normalize();
    const elbow = shoulders[i].clone().addScaledVector(u, R.len.upperArm);
    const wrist = elbow.clone().addScaledVector(df, R.len.forearm);
    // The handle lies across the plane of the raise: palms in at the bottom, facing the floor at the top.
    const goal = { axis: normal.clone(), elbow: point, wristBack: 0.02, shoulderAim: elbow };
    return { ...goal, grip: gripAt(model, i as 0 | 1, wrist, df, goal) };
  }) as BodyGoal['arms'];
}

function goalFor(model: HumanModel, pelvis: Vector3, p: number, spec: RaiseSpec): BodyGoal {
  const leg = (s: number) => ({
    sole: new Vector3(s * FEET.half, 0, 0),
    toes: new Vector3(s * FEET.out, 0, 1),
    knee: new Vector3(s * 0.1, 0, 1).normalize(),
  });
  const g: BodyGoal = {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, spec.lean),
    spine: [0, 0, 0, 0, 0],
    neck: spec.neck ?? 0.02,
    head: 0,
    retract: 0.06,
    // The shoulders held down, more so as the arms rise, so the traps don't take over.
    depress: 0.08 + 0.12 * smoother(p),
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.25, pelvis.y - 0.15, 0.05), axis: new Vector3(0, 0, 1), elbow: new Vector3(0, 0, -1), wristBack: 0,
      shoulderAim: new Vector3((i ? -1 : 1) * 0.22, pelvis.y + 0.2, 0),
    })) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
  // The shoulders shift a little with the arms: settle them, then place the arms.
  for (let it = 0; it < 3; it++) {
    const s = solveBody(model, g);
    g.arms = arms(model, [s.joints['shoulder.L'], s.joints['shoulder.R']], p, spec);
  }
  return g;
}

/** The middle of the feet, on the floor. */
export function midFeet(s: Solved): Vector3 {
  const m = s.joints['heel.L'].clone().lerp(s.joints['toe.L'], 0.45).add(s.joints['heel.R'].clone().lerp(s.joints['toe.R'], 0.45)).multiplyScalar(0.5);
  m.y = 0;
  return m;
}

/** The centre of mass of the lifter and both dumbbells. */
export function systemCentre(s: Solved, bells: Vector3[]): Vector3 {
  const c = centreOfMass(s).multiplyScalar(MASS.body);
  for (const b of bells) c.addScaledVector(b, MASS.dumbbell);
  return c.multiplyScalar(1 / (MASS.body + MASS.dumbbell * bells.length));
}

/** Where each dumbbell's middle is: in the middle of the hand, along the handle from the grip point. */
function bellsOf(f: Pick<Fit, 'centre'>, g: BodyGoal): Vector3[] {
  return g.arms.map((a) => a.grip.clone().addScaledVector(a.axis.clone().normalize(), f.centre));
}

const fitCache = new Map<RaiseSpec, WeakMap<HumanModel, Fit>>();

export function fitLateralRaise(model: HumanModel, spec: RaiseSpec = LATERAL): Fit {
  if (!fitCache.has(spec)) fitCache.set(spec, new WeakMap());
  const hit = fitCache.get(spec)!.get(model);
  if (hit) return hit;
  const f: Fit = { pelvisY: 0.95, z: 0, centre: 0 };
  // Knees almost straight (about 4°), or at the spec's bend.
  let lo = 0.7, hi = 1.2;
  for (let it = 0; it < 20; it++) {
    const y = (lo + hi) / 2;
    if (solveBody(model, goalFor(model, new Vector3(0, y, spec.knee ? -0.1 * spec.lean : 0), 0, spec)).knee[0] > (spec.knee ?? 4)) lo = y; else hi = y;
  }
  f.pelvisY = lo;
  // The middle of the hand along the handle: the hand's span round the handle, halved.
  {
    const g = goalFor(model, new Vector3(0, f.pelvisY, 0), 0, spec);
    const s = solveBody(model, g), R = rigOf(model);
    const hand = verticesOf(model, ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + '.L']), 0.1);
    const w = skinVertices(model, s.matrices, hand);
    const ax = g.arms[0].axis.clone().normalize();
    let a = Infinity, b = -Infinity;
    for (let j = 0; j < hand.length; j++) {
      const d = new Vector3(w[j * 3], w[j * 3 + 1], w[j * 3 + 2]).sub(g.arms[0].grip);
      const u = d.dot(ax);
      if (d.sub(ax.clone().multiplyScalar(u)).length() < LIGHT_DUMBBELL.headR) { a = Math.min(a, u); b = Math.max(b, u); }
    }
    f.centre = (a + b) / 2;
  }
  // Balance: over the whole rep, the weight (with the dumbbells) is centred over the middle of
  // the feet. The body does not sway with the dumbbells (that would be the swinging the guide
  // warns against): the shift is a few centimetres, well inside the feet.
  const STEPS = 6;
  const balance = () => {
    for (let it = 0; it < 4; it++) {
      let off = 0;
      for (let j = 0; j <= STEPS; j++) {
        const g = goalFor(model, new Vector3(0, f.pelvisY, f.z), j / STEPS, spec);
        const s = solveBody(model, g);
        off += midFeet(s).z - systemCentre(s, bellsOf(f, g)).z;
      }
      f.z += off / (STEPS + 1);
    }
  };
  balance();
  // With bent knees, the knees' bend and the balance depend on each other: settle them together.
  if (spec.knee) {
    for (let round = 0; round < 4; round++) {
      let klo = 0.6, khi = 1.1;
      for (let it = 0; it < 20; it++) {
        const y = (klo + khi) / 2;
        if (solveBody(model, goalFor(model, new Vector3(0, y, f.z), 0, spec)).knee[0] > spec.knee) klo = y; else khi = y;
      }
      f.pelvisY = klo;
      balance();
    }
  }
  fitCache.get(spec)!.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, p: number, spec: RaiseSpec = LATERAL): ClipFrame {
  const f = fitLateralRaise(model, spec);
  const body = goalFor(model, new Vector3(0, f.pelvisY, f.z), p, spec);
  const at = bellsOf(f, body);
  return { body, props: { dumbbells: body.arms.map((a, i) => ({ at: at[i], axis: a.axis.clone().normalize() })) } };
}

function raiseClip(id: string, spec: RaiseSpec, views: Clip['views']): Clip {
  return {
    id,
    seconds: 3.2,
    equipment: ['dumbbells'],
    kit: { dumbbell: LIGHT_DUMBBELL },
    aspect: 6 / 5,
    phases: [
      { until: PHASES.bottom, label: 'Arms down' },
      { until: PHASES.up, label: 'Raising' },
      { until: PHASES.top, label: spec.topLabel ?? 'Shoulder height' },
      { until: PHASES.down, label: 'Lowering' },
      { until: 1, label: 'Arms down' },
    ],
    fov: 30,
    views,
    occluders(): Occluder[] {
      return [];
    },
    extent(frame: ClipFrame): Vector3[] {
      const pts: Vector3[] = [];
      for (const d of frame.props.dumbbells ?? []) {
        const half = LIGHT_DUMBBELL.handle / 2 + LIGHT_DUMBBELL.headW;
        for (const s of [-1, 1]) pts.push(d.at.clone().addScaledVector(d.axis, s * half));
      }
      return pts;
    },
    prepare(model: HumanModel): PreparedClip {
      fitLateralRaise(model, spec);
      return { sample: (t: number) => frameAt(model, raiseAt(t), spec) };
    },
  };
}

export const lateralRaise = raiseClip('ex-lateral', LATERAL, {
  // In front and to one side, a little above: both arms' arc out to shoulder height reads,
  // and the near arm is not hidden behind the body.
  threeQuarter: { azimuth: [[30, 65]], elevation: [5, 25], preferElevation: 12, preferAzimuth: [48] },
  side: { azimuth: [[-10, 10]], elevation: [0, 20], preferElevation: 6, preferAzimuth: [0] },
  front: { azimuth: [[80, 100]], elevation: [0, 20], preferElevation: 6, preferAzimuth: [90] },
});

export const frontRaise = raiseClip('ex-front-raise', FRONT, {
  // From in front and to one side: the arms' arc forward to shoulder height reads against the body.
  threeQuarter: { azimuth: [[25, 60]], elevation: [5, 25], preferElevation: 12, preferAzimuth: [40] },
  side: { azimuth: [[-10, 10]], elevation: [0, 20], preferElevation: 6, preferAzimuth: [0] },
  front: { azimuth: [[75, 105]], elevation: [5, 25], preferElevation: 12, preferAzimuth: [90] },
});

export const rearDeltFly = raiseClip('ex-rear-delt', REAR, {
  // In front and to one side, from a little above: both arms sweep out from under the chest.
  threeQuarter: { azimuth: [[30, 65]], elevation: [12, 35], preferElevation: 24, preferAzimuth: [45] },
  side: { azimuth: [[-10, 10]], elevation: [0, 25], preferElevation: 10, preferAzimuth: [0] },
  front: { azimuth: [[75, 105]], elevation: [10, 35], preferElevation: 22, preferAzimuth: [90] },
});
