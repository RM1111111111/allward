/**
 * Ab wheel rollout from the knees, authored in real 3D (metres).
 *
 * Set-up: kneeling on a pad, knees hip-width apart, the tops of the feet resting on the pad
 * behind; both hands on the wheel's grips with the arms straight, the wheel on the floor just
 * in front of the shoulders. The hips are bent, the back flat, the stomach braced.
 *
 * One repetition: keeping the arms straight and the back from sagging, the wheel rolls slowly
 * forward. The hips open and travel forward and down while the arms reach out overhead, until
 * the body is a long, nearly straight line from the knees to the hands. A short pause, then the
 * stomach pulls the wheel back in under the shoulders.
 *
 * Fitted to the figure when first used: the knees resting on the pad, the feet laid on it
 * behind; at each point the trunk tipped until the straight arms reach the wheel's grips on the
 * floor, so the wheel's place comes from the body's.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, rigOf, skinVertices, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { lowest, progressAt, regionOf, smoothTable } from './common';

/** The wheel: tyre radius and half-width, the axle's half-length, each grip's middle and radius (m). */
export const AB_WHEEL = { r: 0.09, half: 0.032, axle: 0.235, grip: 0.185, gripR: 0.017 };
/** Knees: half the distance between them (m). */
export const KNEES = 0.11;
/** The feet laid laces-down behind (the foot turned over and pointed). */
export const POINT = -(Math.PI - 0.55);
/** How far the thighs tip forward from upright (degrees) at the start and fully rolled out. */
export const THIGH = { start: 3, out: 56 };
/** The arms' angle forward of straight down (degrees), at the start and fully rolled out. */
export const ARM = { start: 6, out: 50 };
/** The elbows' bend: straight, not locked (degrees). */
export const ELBOW = 6;
/** A braced, very slightly rounded back (radians of flexion along the spine). */
export const BRACE = 0.025;
const PAD_THICK = 0.015;
const SINK = 0.004;

const X = new Vector3(1, 0, 0);
const D2R = Math.PI / 180;

/** Timing, 3.4 s: a moment set, 1.5 s rolling out, a pause, 1.4 s pulling back in. */
export const PHASES = { set: 0.05, out: 0.5, pause: 0.58, back: 1 };
const KEYS: [number, number, number][] = [[PHASES.set, 0, 0], [PHASES.out, 0, 0.97], [PHASES.pause, 0.97, 1], [PHASES.back, 1, 0]];
/** How far rolled out (0 = start, 1 = fully out). */
export const rollAt = (t: number) => progressAt(t, KEYS);

interface Pose { pelvis: Vector3; tilt: number; wheelZ: number; lift: number }
interface Fit {
  knees: [Vector3, Vector3];
  ankles: [Vector3, Vector3];
  /** At p = k/10: the pelvis, the body's tilt forward and the wheel's place along z. */
  /** How far the knees rise as the thighs tip (the pad meets the front of the knee further down). */
  lift: (p: number) => number;
  pelvisY: (p: number) => number;
  pelvisZ: (p: number) => number;
  tilt: (p: number) => number;
  wheelZ: (p: number) => number;
  pad: NonNullable<KitLayout['mat']>;
}

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const armAngle = (p: number) => lerp(ARM.start, ARM.out, p) * D2R;
const thighAngle = (p: number) => lerp(THIGH.start, THIGH.out, p) * D2R;

/** The knees raised by `lift`, their shins still reaching the ankles. */
function kneesAt(knees: [Vector3, Vector3], ankles: [Vector3, Vector3], shin: number, lift: number): [Vector3, Vector3] {
  return knees.map((k, i) => {
    const a = ankles[i], y = k.y + lift;
    return new Vector3(k.x, y, a.z + Math.sqrt(Math.max(0, shin * shin - (y - a.y) ** 2)));
  }) as [Vector3, Vector3];
}

function goalFor(knees: [Vector3, Vector3], ankles: [Vector3, Vector3], pose: Pose, p: number): BodyGoal {
  const b = armAngle(p), th = thighAngle(p);
  const h = AB_WHEEL.r;
  return {
    pelvis: pose.pelvis.clone(),
    orient: axisAngle(X, pose.tilt),
    spine: [-BRACE, -BRACE, -BRACE, -BRACE * 0.6, 0],
    // The head in line with the back, eyes on the floor a little ahead.
    neck: 0.04,
    head: 0,
    // Shoulder blades spread, pushing the wheel away.
    retract: -0.08,
    depress: 0.02,
    arms: [0, 1].map((i) => {
      const s = i === 0 ? 1 : -1;
      return {
        grip: new Vector3(s * AB_WHEEL.grip, h, pose.wheelZ),
        axis: new Vector3(-s, 0, 0),
        // The point of the elbow faces back along the arm's underside, towards the knees.
        elbow: new Vector3(s * 0.35, -Math.sin(b), -Math.cos(b)).normalize(),
        wristBack: 0.05,
      };
    }) as BodyGoal['arms'],
    legs: [0, 1].map((i) => ({
      sole: new Vector3(), toes: new Vector3(0, 0, 1),
      // The front of the knee faces forward and down, onto the pad, turning down as the thighs tip.
      knee: new Vector3(0, -Math.sin(th) - 0.45, Math.cos(th)).normalize(),
      ankle: ankles[i].clone(), footPitch: POINT,
    })) as BodyGoal['legs'],
  };
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitAbWheel(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const T = R.len.thigh, S = R.len.shin;
  const kneeY = R.lm('knee.L').y, ankleY = R.lm('ankle.L').y;
  const kneeV = regionOf(model, (x, y, z) => y > kneeY - 1.2 && y < kneeY + 0.4 && z > 0);
  const feetV = regionOf(model, (x, y, z) => y < ankleY + 0.3 && z > -0.3);
  const floor = PAD_THICK - SINK;
  const knees: [Vector3, Vector3] = [new Vector3(KNEES, 0.06, 0), new Vector3(-KNEES, 0.06, 0)];
  const ankles: [Vector3, Vector3] = [new Vector3(KNEES, 0.08, -S), new Vector3(-KNEES, 0.08, -S)];
  const midOf = (s: Solved, a: string) => s.joints[a + '.L'].clone().lerp(s.joints[a + '.R'], 0.5);

  /** The pelvis placed so the hips sit on the thighs' line from the knees, at this tilt. */
  const placed = (p: number, tilt: number, wheelZ: number, lift = 0): { pose: Pose; s: Solved } => {
    const th = thighAngle(p);
    const k = kneesAt(knees, ankles, S * 0.999, lift);
    const hips = k[0].clone().lerp(k[1], 0.5).add(new Vector3(0, Math.cos(th), Math.sin(th)).multiplyScalar(T * 0.999));
    const pose: Pose = { pelvis: new Vector3(0, 0.6, 0), tilt, wheelZ, lift };
    let s = solveBody(model, goalFor(k, ankles, pose, p));
    pose.pelvis.add(hips.sub(midOf(s, 'hip')));
    s = solveBody(model, goalFor(k, ankles, pose, p));
    return { pose, s };
  };

  // Knees on the pad (their height), then the feet laid on it behind (the ankles' height).
  for (let round = 0; round < 6; round++) {
    const { s } = placed(0, 0.9, 0.5);
    const drop = floor - lowest(model, s, kneeV);
    for (const k of knees) k.y += drop;
    for (const a of ankles) a.y += drop;
    for (const [i, k] of knees.entries()) {
      const a = ankles[i];
      a.z = k.z - Math.sqrt(Math.max(0, S * S - (k.y - a.y) ** 2)) * 0.999;
    }
    const s2 = placed(0, 0.9, 0.5).s;
    const lift = floor - lowest(model, s2, feetV, (x, z) => z < -0.15);
    for (const a of ankles) a.y += lift;
  }

  // At each point: the trunk tipped until the straight arms, at their angle, reach the grips.
  const shoulderOf = (s: Solved) => midOf(s, 'shoulder');
  const poses = Array.from({ length: 11 }, (_, k) => k / 10).map((p) => {
    const b = armAngle(p);
    let reach = R.len.upperArm + R.len.forearm;
    let tilt = 0.9, lift = 0;
    let pose!: Pose;
    for (let round = 0; round < 3; round++) {
      // The reach (shoulders to grips) that leaves the elbows just off straight, at the arm's angle.
      const base = placed(p, tilt, 0.5, lift);
      const sh = shoulderOf(base.s);
      let lo = 0.35, hi = R.len.upperArm + R.len.forearm + 0.15;
      for (let it = 0; it < 16; it++) {
        reach = (lo + hi) / 2;
        const q: Pose = { ...base.pose, pelvis: base.pose.pelvis.clone() };
        const g = goalFor(kneesAt(knees, ankles, S * 0.999, lift), ankles, q, p);
        for (const arm of g.arms) arm.grip.set(arm.grip.x, sh.y - reach * Math.cos(b), sh.z + reach * Math.sin(b));
        const sq = solveBody(model, g);
        if ((sq.elbow[0] + sq.elbow[1]) / 2 > ELBOW) lo = reach; else hi = reach;
      }
      reach = (lo + hi) / 2;
      // The tilt that puts the shoulders that far above the grips.
      lo = 0.2; hi = 1.6;
      for (let it = 0; it < 20; it++) {
        tilt = (lo + hi) / 2;
        if (shoulderOf(placed(p, tilt, 0.5, lift).s).y - AB_WHEEL.r > reach * Math.cos(b)) lo = tilt; else hi = tilt;
      }
      tilt = (lo + hi) / 2;
      const sh2 = shoulderOf(placed(p, tilt, 0.5, lift).s);
      pose = placed(p, tilt, sh2.z + reach * Math.sin(b), lift).pose;
      // The knees resting on the pad as the thighs tip.
      lift += floor - lowest(model, solveBody(model, goalFor(kneesAt(knees, ankles, S * 0.999, lift), ankles, pose, p)), kneeV);
      pose = placed(p, tilt, pose.wheelZ, lift).pose;
    }
    return pose;
  });
  const table = (get: (q: Pose) => number) => smoothTable(poses.map(get));

  // The pad under the knees and feet.
  const s0 = solveBody(model, goalFor(kneesAt(knees, ankles, S * 0.999, poses[0].lift), ankles, poses[0], 0));
  const all = Uint32Array.from({ length: model.vertices }, (_, i) => i);
  const w = skinVertices(model, s0.matrices, all);
  let zMin = Infinity;
  for (let v = 0; v < model.vertices; v++) if (w[v * 3 + 1] < 0.12) zMin = Math.min(zMin, w[v * 3 + 2]);
  const fit: Fit = {
    knees, ankles,
    lift: table((q) => q.lift), pelvisY: table((q) => q.pelvis.y), pelvisZ: table((q) => q.pelvis.z), tilt: table((q) => q.tilt), wheelZ: table((q) => q.wheelZ),
    pad: { width: 0.46, z0: zMin - 0.05, z1: knees[0].z + 0.2, thick: PAD_THICK },
  };
  fitCache.set(model, fit);
  return fit;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitAbWheel(model);
  const pose: Pose = { pelvis: new Vector3(0, f.pelvisY(p), f.pelvisZ(p)), tilt: f.tilt(p), wheelZ: f.wheelZ(p), lift: f.lift(p) };
  const body = goalFor(kneesAt(f.knees, f.ankles, rigOf(model).len.shin * 0.999, pose.lift), f.ankles, pose, p);
  const z = pose.wheelZ;
  return { body, props: { wheel: { at: new Vector3(0, AB_WHEEL.r, z), spin: (z - f.wheelZ(0)) / AB_WHEEL.r } } };
}

export const abWheelRollout: Clip = {
  id: 'ex-ab-wheel',
  seconds: 3.4,
  equipment: ['mat', 'abWheel'],
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: PHASES.set, label: 'Set, stomach braced' },
    { until: PHASES.out, label: 'Rolling out' },
    { until: PHASES.pause, label: 'Pause' },
    { until: PHASES.back, label: 'Pulling back in' },
  ],
  fov: 30,
  views: {
    // Low and from the front-left: the stomach can be seen under the body as it stretches out.
    threeQuarter: { azimuth: [[35, 75], [105, 145]], elevation: [3, 14], preferElevation: 7, preferAzimuth: [55, 125] },
    side: { azimuth: [[-10, 10], [170, 190]], elevation: [0, 12], preferElevation: 4, preferAzimuth: [0, 180] },
    front: { azimuth: [[70, 110]], elevation: [5, 22], preferElevation: 12, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    const w = frame.props.wheel;
    return w ? [w.at.clone().setX(AB_WHEEL.axle), w.at.clone().setX(-AB_WHEEL.axle), w.at.clone().setY(0)] : [];
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitAbWheel(model);
    return { sample: (t: number) => frameAt(model, rollAt(t)), kit: { mat: f.pad } };
  },
};
