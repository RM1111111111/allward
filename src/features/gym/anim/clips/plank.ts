/**
 * Forearm plank, authored in real 3D (metres).
 *
 * Set-up: face down on an exercise mat, resting on the forearms with the elbows under the
 * shoulders and the forearms pointing forward, hands flat; legs straight and together, toes
 * tucked under. The body is one straight line from head to heels: hips neither sagging nor
 * piked, glutes squeezed and stomach braced, the head in line with the body.
 *
 * It is a hold, so the clip shows one slow, steady breath: the ribs rise and fall a little while
 * the body line stays put.
 *
 * Fitted to the figure when first used: the toes rest on the mat; the hands sit ahead of the
 * elbows so that the upper arms stand straight up; the body's angle is the one that lays the
 * forearms on the mat.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, rigOf, solveBody, type Solved, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { lowest } from './common';

export const MAT = { width: 0.8, z0: -1.05, z1: 0.75, thick: 0.01 } satisfies NonNullable<KitLayout['mat']>;
export const TOES_Z = -0.92;
/** Hands: half the distance between them (the forearms angle in a little), turned in (radians). */
export const ELBOWS = { hands: 0.13, turn: 0.25 };
/** One breath: how much the upper back and ribs lift (radians of spine extension, shared). */
export const BREATH = 0.025;
const FEET_HALF = 0.09;

const X = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);

/** The breath through the loop: 0 = out, 1 = in; in through the first part, out slowly. */
export const breathAt = (t: number) => 0.5 - 0.5 * Math.cos(2 * Math.PI * t);

interface Fit {
  /** Body angle above the floor (radians). */
  angle: number;
  hands: [Vector3, Vector3];
  footPitch: number;
  toeLift: number;
}

const orientFor = (a: number) => axisAngle(X, Math.PI / 2 - a);

function goalFor(model: HumanModel, f: Pick<Fit, 'hands' | 'footPitch'>, a: number, pelvis: Vector3, breath: number): BodyGoal {
  const R = rigOf(model);
  const q = orientFor(a);
  const hip0 = R.pivot(R.bone.hips);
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
    return { sole: new Vector3(), toes: new Vector3(0, 0, 1), knee: new Vector3(0, 0, 1).applyQuaternion(q), ankle, footPitch: f.footPitch };
  }) as BodyGoal['legs'];
  const arms = [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    const along = new Vector3(-s * ELBOWS.turn, 0, 1).normalize();
    return {
      grip: f.hands[i].clone(),
      hand: 'flat' as const,
      palmAlong: along,
      axis: new Vector3().crossVectors(along, UP).multiplyScalar(s).normalize(),
      // The point of the elbow faces down and back: the forearm lies forward along the mat.
      elbow: new Vector3(s * 0.05, -1, -0.6).normalize(),
      wristBack: 0,
    };
  }) as BodyGoal['arms'];
  const b = BREATH * breath;
  return {
    pelvis: pelvis.clone(),
    orient: q,
    // Braced and neutral; the breath swells the ribs a touch without moving the shoulders.
    spine: [0, 0, b, -b, 0],
    neck: -0.14,
    head: 0,
    // Shoulder blades spread a little (pushing the floor away), not sagging between the shoulders.
    retract: -0.04,
    depress: 0.04,
    arms,
    legs,
  };
}

function place(model: HumanModel, f: Pick<Fit, 'hands' | 'footPitch' | 'toeLift'>, a: number, breath: number): { goal: BodyGoal; s: Solved } {
  const pelvis = new Vector3(0, 0.4, 0);
  let g = goalFor(model, f, a, pelvis, breath), s = solveBody(model, g);
  for (let it = 0; it < 2; it++) {
    const toe = s.joints['toe.L'].clone().add(s.joints['toe.R']).multiplyScalar(0.5);
    pelvis.y += MAT.thick + f.toeLift - toe.y;
    pelvis.z += TOES_Z - toe.z;
    g = goalFor(model, f, a, pelvis, breath);
    s = solveBody(model, g);
  }
  return { goal: g, s };
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitPlank(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const fore = (sd: string) => [R.bone['forearm' + sd], R.bone['forearmTwist' + sd]];
  const forearms = verticesOf(model, [...fore('.L'), ...fore('.R')], 0.5);
  const names = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + sd]);
  const handVerts = verticesOf(model, [...names('.L'), ...names('.R')], 0.3);
  const footVerts = verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5);
  const f: Fit = {
    angle: 0.2, hands: [new Vector3(ELBOWS.hands, MAT.thick, 0.3), new Vector3(-ELBOWS.hands, MAT.thick, 0.3)],
    footPitch: -(Math.PI / 2 - 0.35), toeLift: 0,
  };
  let palmLift = 0;
  // The body's angle lays the forearms on the mat; the hands then go where the upper arms stand
  // straight up from the elbows. (Each depends on the other: settle them together.)
  for (let round = 0; round < 10; round++) {
    let lo = 0.02, hi = 0.5;
    for (let it = 0; it < 22; it++) {
      const a = (lo + hi) / 2;
      // Higher shoulders lift the forearms off the mat.
      if (lowest(model, place(model, f, a, 0).s, forearms) > MAT.thick + 0.001) hi = a; else lo = a;
    }
    f.angle = (lo + hi) / 2;
    const { s } = place(model, f, f.angle, 0);
    palmLift = s.grips[0].y - lowest(model, s, handVerts);
    f.toeLift += MAT.thick - lowest(model, s, footVerts);
    f.hands = [0, 1].map((i) => {
      const sd = i === 0 ? '.L' : '.R';
      const sh = s.joints['shoulder' + sd], el = s.joints['elbow' + sd];
      // Move the hand by however far the elbow is from straight under the shoulder.
      const h = f.hands[i].clone();
      h.z += sh.z - el.z;
      h.y = MAT.thick + palmLift;
      return h;
    }) as [Vector3, Vector3];
  }
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, t: number): ClipFrame {
  const f = fitPlank(model);
  return { body: place(model, f, f.angle, breathAt(t)).goal, props: {} };
}

export const plank: Clip = {
  id: 'ex-plank',
  seconds: 4,
  equipment: ['mat'],
  kit: { mat: MAT },
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: 0.5, label: 'Hold — breathe in' },
    { until: 1, label: 'Hold — breathe out' },
  ],
  fov: 30,
  views: {
    // From in front and to one side, a little above: the straight line from head to heels.
    threeQuarter: { azimuth: [[30, 75]], elevation: [10, 30], preferElevation: 16, preferAzimuth: [50] },
    side: { azimuth: [[-10, 10]], elevation: [2, 15], preferElevation: 6, preferAzimuth: [0] },
    front: { azimuth: [[80, 100]], elevation: [15, 45], preferElevation: 28, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(): Vector3[] {
    return [-1, 1].flatMap((s) => [new Vector3(s * MAT.width / 2, 0, MAT.z0), new Vector3(s * MAT.width / 2, 0, MAT.z1)]);
  },
  prepare(model: HumanModel): PreparedClip {
    fitPlank(model);
    return { sample: (t: number) => frameAt(model, t) };
  },
};
