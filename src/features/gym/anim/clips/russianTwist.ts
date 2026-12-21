/**
 * Russian twist with a medicine ball, authored in real 3D (metres).
 *
 * Set-up: sitting on a mat, knees bent and heels down in front, leaning back with a long,
 * straight back; a medicine ball held in both hands in front of the stomach, elbows bent.
 *
 * One loop: the trunk turns from the ribs to one side until the ball is beside the hip, back
 * through the middle and on to the other side, then back to the middle. The hips and feet stay
 * still; the arms move with the chest rather than swinging on their own.
 *
 * Fitted to the figure when first used: the seat resting on the mat; the feet placed so the
 * knees bend a little under a right angle.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, rigOf, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { lowest, regionOf } from './common';

/** A 4–5 kg medicine ball: radius (m). */
export const MED_BALL = { r: 0.105 };
export const MAT = { width: 0.68, z0: -0.6, z1: 0.75, thick: 0.01 } satisfies NonNullable<KitLayout['mat']>;
/** How far the body leans back from upright (radians). */
export const LEAN = 0.6;
/** The trunk's turn to each side (radians). */
export const TWIST = 0.72;
/** The knees' bend (degrees). */
export const KNEE = 90;
/** Feet: half the distance between them (m). */
export const FEET = 0.12;
/**
 * The ball's path (world, m): an arc round the hips, about `centre` (above the seat). In the
 * middle it rides high in the lap, close in over the tops of the thighs (radius[0]); turned to a
 * side it sweeps out to `angle` and wider (radius[1]), and once past the thigh the arms lower
 * it beside the hip.
 */
export const ARC = { centre: new Vector3(0, 0, -0.02), radius: [0.15, 0.37], angle: 78, high: 0.54, low: 0.2 };
const SINK = 0.004;

const X = new Vector3(1, 0, 0);

/** The turn through the loop: left, back through the middle, right, back (radians, + = left). */
export const twistAt = (t: number) => TWIST * Math.sin(2 * Math.PI * t);

interface Fit { pelvisY: number; feetZ: number }

function trunk(f: Fit, twist: number): BodyGoal {
  return {
    pelvis: new Vector3(0, f.pelvisY, 0),
    orient: axisAngle(X, -LEAN),
    // A long back: neutral, the upper back very slightly rounded.
    spine: [0, 0, 0, -0.03, -0.05],
    twist,
    // The head in line with the trunk, the eyes following the ball a little.
    neck: 0.18,
    head: 0,
    retract: -0.02,
    depress: 0.04,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.15, f.pelvisY + 0.3, 0.3), axis: new Vector3(0, 1, 0), elbow: new Vector3(0, -1, 0), wristBack: 0,
    })) as BodyGoal['arms'],
    legs: [1, -1].map((s) => ({
      sole: new Vector3(s * FEET, MAT.thick, f.feetZ),
      toes: new Vector3(s * 0.1, 0, 1),
      knee: new Vector3(s * 0.15, 1, 0.3).normalize(),
    })) as BodyGoal['legs'],
  };
}

/** The ball on its arc for a turn of the trunk, turned with the chest; the palms on its sides. */
export function ballFor(model: HumanModel, s: Solved, twist: number): { at: Vector3; turn: Quaternion; side: Vector3; up: Vector3 } {
  const R = rigOf(model);
  const C = new Matrix4().fromArray(s.matrices, R.bone.spine01 * 16);
  const u = twist / TWIST;
  const th = u * ARC.angle * (Math.PI / 180);
  const rad = ARC.radius[0] + (ARC.radius[1] - ARC.radius[0]) * Math.abs(u) ** 1.3;
  // Lowered only over the last part of the turn, smoothly.
  const d = Math.max(0, (Math.abs(u) - 0.68) / 0.32), drop = d * d * (3 - 2 * d);
  const at = ARC.centre.clone().add(new Vector3(Math.sin(th) * rad, ARC.high + (ARC.low - ARC.high) * drop, Math.cos(th) * rad));
  const turn = new Quaternion();
  C.decompose(new Vector3(), turn, new Vector3());
  return { at, turn, side: X.clone().applyQuaternion(turn), up: new Vector3(0, 1, 0.35).normalize().applyQuaternion(turn) };
}

export function goalAt(model: HumanModel, f: Fit, twist: number): { body: BodyGoal; ball: { at: Vector3; turn: Quaternion } } {
  const g = trunk(f, twist);
  const b = ballFor(model, solveBody(model, g), twist);
  const C = b.turn;
  g.arms = [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    return {
      // Palms flat on the ball's sides, fingers forward and up round it.
      grip: b.at.clone().addScaledVector(b.side, s * (MED_BALL.r + 0.012)),
      hand: 'open' as const,
      axis: b.up.clone(),
      elbow: new Vector3(s, -0.7, -0.3).normalize().applyQuaternion(C),
      wristBack: 0,
    };
  }) as BodyGoal['arms'];
  return { body: g, ball: { at: b.at, turn: b.turn } };
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitRussianTwist(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const hipY = R.lm('hip.L').y;
  const seat = regionOf(model, (x, y, z) => Math.abs(x) < 2.2 && y > hipY - 2.2 && y < hipY + 0.6 && z < 0.3);
  const f: Fit = { pelvisY: 0.2, feetZ: 0.45 };
  for (let round = 0; round < 5; round++) {
    f.pelvisY += MAT.thick - SINK - lowest(model, solveBody(model, trunk(f, 0)), seat);
    // Feet forward or back until the knees bend as set (further forward straightens them).
    let lo = 0.1, hi = 0.9;
    for (let it = 0; it < 18; it++) {
      f.feetZ = (lo + hi) / 2;
      if (solveBody(model, trunk(f, 0)).knee[0] > KNEE) lo = f.feetZ; else hi = f.feetZ;
    }
    f.feetZ = (lo + hi) / 2;
  }
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, twist: number): ClipFrame {
  const g = goalAt(model, fitRussianTwist(model), twist);
  return { body: g.body, props: { ball: g.ball } };
}

export const russianTwist: Clip = {
  id: 'ex-russian',
  seconds: 3.2,
  equipment: ['mat', 'medBall'],
  kit: { mat: MAT },
  focus: 'arms',
  aspect: 6 / 5,
  phases: [
    { until: 0.25, label: 'Turning to the left' },
    { until: 0.5, label: 'Back through the middle' },
    { until: 0.75, label: 'Turning to the right' },
    { until: 1, label: 'Back through the middle' },
  ],
  fov: 30,
  views: {
    // From the front and to one side, a little above: the chest's turn and the still hips both read.
    threeQuarter: { azimuth: [[45, 80], [100, 135]], elevation: [12, 32], preferElevation: 20, preferAzimuth: [60, 120] },
    side: { azimuth: [[-10, 10], [170, 190]], elevation: [5, 20], preferElevation: 10, preferAzimuth: [0, 180] },
    front: { azimuth: [[80, 100]], elevation: [15, 35], preferElevation: 24, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    const b = frame.props.ball;
    return b ? [b.at.clone().addScalar(MED_BALL.r), b.at.clone().addScalar(-MED_BALL.r)] : [];
  },
  prepare(model: HumanModel): PreparedClip {
    fitRussianTwist(model);
    return { sample: (t: number) => frameAt(model, twistAt(t)) };
  },
};
