/**
 * Push-up, authored in real 3D (metres).
 *
 * Set-up: a high plank on an exercise mat. Hands flat a little wider than the shoulders,
 * fingers forward, under the shoulders; legs straight and together, toes tucked under; the
 * body one straight line from head to heels, the head in line with it (eyes on the floor a
 * little ahead of the hands).
 *
 * One repetition: the body stays rigid and pivots about the toes. The elbows bend, angling
 * back at about 45° from the body, until the chest is a few centimetres from the mat; a brief
 * moment there, then the hands push the floor away back to straight (not locked) arms.
 *
 * Fitted to the figure when first used: the toes rest on the mat; the hands are placed under
 * the shoulders of the top position; the top is where the elbows are almost straight and the
 * bottom where the chest is just above the mat.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, rigOf, solveBody, type Solved, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { lowest, progressAt, regionOf } from './common';

/** The mat: a little wider than for lying exercises, so the hands sit on it. */
export const MAT = { width: 0.8, z0: -1.05, z1: 0.75, thick: 0.01 } satisfies NonNullable<KitLayout['mat']>;
/** Where the toes rest (z), and the hands' distance out from the shoulders and their turn out. */
export const TOES_Z = -0.92;
export const HANDS = { out: 0.07, turn: 0.15 };
/** Elbow bend at the top (degrees) and the chest's height above the mat at the bottom (m). */
export const TOP_ELBOW = 8;
export const CHEST_GAP = 0.05;
/** Feet: half the distance between the ankles. */
const FEET_HALF = 0.09;
/** How far out the elbows travel (sideways part of their bend direction). */
const ELBOW_OUT = 0.7;

const X = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);

/** Timing, 3.0 s a repetition: a moment at the top, 1.4 s down, a brief pause, 1.1 s up. */
export const PHASES = { top: 0.03, down: 0.5, bottom: 0.57, up: 0.95 };
const KEYS: [number, number, number][] = [
  [PHASES.top, 0, 0], [PHASES.down, 0, 0.98], [PHASES.bottom, 0.98, 1], [PHASES.up, 1, 0], [1, 0, 0],
];
/** How far down (0 = top, 1 = bottom). */
export const depthAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  /** Body angle above the floor (radians), at the top and the bottom. */
  top: number;
  bottom: number;
  /** The hands' places on the mat (the middle of each palm). */
  hands: [Vector3, Vector3];
  /** The feet's pitch (radians, toes down) that rests the toes on the mat. */
  footPitch: number;
  /** Height of the toe joints above the mat that puts the skin of the toes on it (m). */
  toeLift: number;
}

/** The body's orientation for an angle above the floor: lying face down, head towards +z, raised by `a`. */
const orientFor = (a: number) => axisAngle(X, Math.PI / 2 - a);

/** A pose for a body angle, with the pelvis put anywhere; `place` then moves it onto the toes. */
function goalFor(model: HumanModel, f: Pick<Fit, 'hands' | 'footPitch'>, a: number, pelvis: Vector3): BodyGoal {
  const R = rigOf(model);
  const q = orientFor(a);
  const hip0 = R.pivot(R.bone.hips);
  // Legs straight and together, in line with the trunk: each ankle on the line from the
  // shoulders through the hips, at the leg's full length.
  const world = (name: string) => R.lm(name).sub(hip0).multiplyScalar(R.k).applyQuaternion(q).add(pelvis);
  const shoulders = world('shoulderC');
  const hips = world('hip.L').add(world('hip.R')).multiplyScalar(0.5);
  const line = hips.clone().sub(shoulders).normalize();
  const legs = [1, -1].map((s) => {
    const sd = s === 1 ? '.L' : '.R';
    const hip = world('hip' + sd);
    const reach = (R.len.thigh + R.len.shin) * 0.9995;
    const ankle = hips.clone().addScaledVector(line, reach);
    ankle.x = s * FEET_HALF;
    ankle.sub(hip).setLength(reach).add(hip);
    return {
      sole: new Vector3(), toes: new Vector3(0, 0, 1), knee: new Vector3(0, 0, 1).applyQuaternion(q),
      ankle, footPitch: f.footPitch,
    };
  }) as BodyGoal['legs'];
  const arms = [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    const along = new Vector3(s * HANDS.turn, 0, 1).normalize();
    return {
      grip: f.hands[i].clone(),
      hand: 'flat' as const,
      palmAlong: along,
      axis: new Vector3().crossVectors(along, UP).multiplyScalar(s).normalize(),
      // Elbows angle back towards the feet at about 45° from the body, and up.
      elbow: new Vector3(s * ELBOW_OUT, 0.35, -0.8).normalize(),
      wristBack: 0,
    };
  }) as BodyGoal['arms'];
  return {
    pelvis: pelvis.clone(),
    orient: q,
    // Braced: a neutral spine, glutes and stomach tight.
    spine: [0, 0, 0, 0, 0],
    // The head in line with the body, eyes on the floor a little ahead of the hands.
    neck: -0.12,
    head: 0,
    retract: 0.04,
    depress: 0.04,
    arms,
    legs,
  };
}

/** Moves the pelvis so the toes rest on the mat at their place. */
function place(model: HumanModel, f: Pick<Fit, 'hands' | 'footPitch' | 'toeLift'>, a: number): { goal: BodyGoal; s: Solved } {
  const pelvis = new Vector3(0, 0.5, 0);
  let g = goalFor(model, f, a, pelvis), s = solveBody(model, g);
  for (let it = 0; it < 2; it++) {
    const toe = s.joints['toe.L'].clone().add(s.joints['toe.R']).multiplyScalar(0.5);
    pelvis.y += MAT.thick + f.toeLift - toe.y;
    pelvis.z += TOES_Z - toe.z;
    g = goalFor(model, f, a, pelvis);
    s = solveBody(model, g);
  }
  return { goal: g, s };
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitPushUp(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const shC = R.lm('shoulderC');
  // The chest: the front of the trunk between the armpits and the bottom of the breastbone.
  const chest = regionOf(model, (x, y, z) => Math.abs(x) < 1.6 && y > shC.y - 2.6 && y < shC.y - 0.4 && z > 0.6);
  // The toes tucked under: each foot stands about 70° to the mat, heel up (held through the rep;
  // the ankle bends a little as the body tips about the toes).
  const f: Fit = { top: 0.3, bottom: 0.1, hands: [new Vector3(0.25, MAT.thick, 0.2), new Vector3(-0.25, MAT.thick, 0.2)], footPitch: -(Math.PI / 2 - 0.35), toeLift: 0 };
  const names = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + sd]);
  const handVerts = verticesOf(model, [...names('.L'), ...names('.R')], 0.3);
  const footVerts = verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5);
  // The palms and the toes rest on the mat by their skin, not their joints: how far each joint
  // sits above its skin is measured on the figure and the joint lifted by that much.
  let palmLift = 0;

  // The hands go under the shoulders of the top position, a little out from them; the top is
  // where the elbows are almost straight. (Each depends on the other: settle them together.)
  for (let round = 0; round < 4; round++) {
    let lo = 0.05, hi = 0.7;
    for (let it = 0; it < 20; it++) {
      const a = (lo + hi) / 2;
      if (place(model, f, a).s.elbow[0] > TOP_ELBOW) lo = a; else hi = a;
    }
    f.top = (lo + hi) / 2;
    const { s } = place(model, f, f.top);
    palmLift = s.grips[0].y - lowest(model, s, handVerts);
    f.toeLift += MAT.thick - lowest(model, s, footVerts);
    f.hands = [0, 1].map((i) => {
      const sh = s.joints[i === 0 ? 'shoulder.L' : 'shoulder.R'];
      return new Vector3(sh.x + (i === 0 ? 1 : -1) * HANDS.out, MAT.thick + palmLift, sh.z + 0.04);
    }) as [Vector3, Vector3];
  }
  // The bottom: the chest just above the mat.
  let lo = -0.1, hi = f.top;
  for (let it = 0; it < 24; it++) {
    const a = (lo + hi) / 2;
    if (lowest(model, place(model, f, a).s, chest) - MAT.thick > CHEST_GAP) hi = a; else lo = a;
  }
  f.bottom = hi;
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitPushUp(model);
  const a = f.top + (f.bottom - f.top) * p;
  return { body: place(model, f, a).goal, props: {} };
}

export const pushUp: Clip = {
  id: 'ex-pushup',
  seconds: 3,
  equipment: ['mat'],
  kit: { mat: MAT },
  aspect: 6 / 5,
  phases: [
    { until: PHASES.top, label: 'Arms straight' },
    { until: PHASES.down, label: 'Lowering' },
    { until: PHASES.bottom, label: 'Chest near the floor' },
    { until: PHASES.up, label: 'Pushing up' },
    { until: 1, label: 'Arms straight' },
  ],
  fov: 30,
  views: {
    // From in front and to one side, a little above: the straight body line and the elbows'
    // angle both read.
    threeQuarter: { azimuth: [[30, 75]], elevation: [12, 35], preferElevation: 20, preferAzimuth: [55] },
    side: { azimuth: [[-10, 10]], elevation: [2, 20], preferElevation: 8, preferAzimuth: [0] },
    // From the head end, raised: the hands' width and the elbows angling back.
    front: { azimuth: [[80, 100]], elevation: [20, 50], preferElevation: 32, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(): Vector3[] {
    return [-1, 1].flatMap((s) => [new Vector3(s * MAT.width / 2, 0, MAT.z0), new Vector3(s * MAT.width / 2, 0, MAT.z1)]);
  },
  prepare(model: HumanModel): PreparedClip {
    fitPushUp(model);
    return { sample: (t: number) => frameAt(model, depthAt(t)) };
  },
};
