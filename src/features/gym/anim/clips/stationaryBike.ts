/**
 * Stationary bike, authored in real 3D (metres).
 *
 * Set-up: seated on the saddle, leaning forward with a flat back, hands on the handlebar with
 * the elbows soft; the balls of the feet on the pedals, knees in line over the feet.
 *
 * One loop is one turn of the cranks at an easy, steady cadence: each foot pushes down through
 * the front of the stroke and draws back and up through the bottom and back. The heel drops a
 * little as the foot pushes over the top and front, and the toes point a little as it comes up
 * behind. The hips stay still on the saddle and the upper body is quiet.
 *
 * Fitted to the figure when first used: the saddle set so the knee is still slightly bent at
 * the bottom of the stroke; the handlebar placed in front of the shoulders.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, rigOf, skinVertices, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { regionOf } from './common';
import { baseOf, pressedBody, seatedBody } from '../seated';
import { outOfSaddle, saddleHalf } from '../saddle';

/**
 * Crank: length and the pedals' half-spacing (m); the axle's height; each arm's middle out from
 * the bike's middle, its width across and its depth (m), inside the foot like a real crank.
 */
export const CRANK = { length: 0.17, pedalX: 0.13, y: 0.3, armX: 0.05, armWidth: 0.022, armDepth: 0.035 };
/** The hips' place behind the crank axle (m). */
export const SETBACK = 0.2;
/** The knee's bend at the bottom of the stroke (degrees): slightly bent, never locked. */
export const KNEE_LOW = 30;
/** The pelvis's tilt forward on the saddle (radians); the back rounds a little more for the rest of the lean. */
export const LEAN = 0.35;
export const BACK = [0.08, 0.09, 0.1, 0.1, 0.07];
/** The elbows' bend on the bars (degrees). */
export const ELBOW = 55;
/** The arms' angle below horizontal, shoulders to bars (radians). */
export const ARM_DROP = 0.8;
/** The ball of the foot above the pedal's axle (m): the sole and the pedal's half-thickness. */
export const BALL_ABOVE = 0.036;
/** The foot's tilt (radians, + = toes up): its average, and how far it changes round the stroke. */
export const ANKLE = { mean: -0.16, swing: 0.14 };
/** The saddle's middle, forward of the hip joints (m; negative = behind), under the sit bones. */
export const SADDLE_AT = -0.03;
/** How far the seat's lowest flesh is pressed into the saddle's top before it is shaped onto it (m). */
export const PRESS = 0.015;
/** Seat flesh this close above the saddle settles onto it (m). */
export const SETTLE = 0.012;
/**
 * How far clear of the saddle's sides the inner thighs are pushed (m): they brush the nose as the
 * legs turn, and the press checks 24 crank angles, so they keep this margin for those in between.
 */
export const SIDE_MARGIN = 0.002;

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);

/** The left crank's angle at a point in the loop: one forward turn, from straight up. */
export const crankAt = (t: number) => 2 * Math.PI * t;
/** The foot's tilt for its crank's angle: heel down pushing over the front, toes down coming up behind. */
export const pitchFor = (a: number) => ANKLE.mean + ANKLE.swing * Math.sin(a + 0.4);

interface Fit {
  pelvis: Vector3;
  crankZ: number;
  /** For a foot tilt: the ball of the foot from the ankle (world, m), [left, right]. */
  ballFrom: (pitch: number, i: 0 | 1) => Vector3;
  grips: [Vector3, Vector3];
  bike: NonNullable<KitLayout['bike']>;
}

export const pedalAt = (f: Pick<Fit, 'crankZ'>, a: number, i: 0 | 1) => {
  const s = i === 0 ? 1 : -1, b = a + i * Math.PI;
  return new Vector3(s * CRANK.pedalX, CRANK.y + CRANK.length * Math.cos(b), f.crankZ + CRANK.length * Math.sin(b));
};

/** Square to the pedal's top, for a foot tilt (the sole's normal). */
const soleUp = (pitch: number) => Y.clone().applyAxisAngle(X, -pitch);

function goalFor(f: Pick<Fit, 'pelvis' | 'crankZ' | 'ballFrom' | 'grips'>, a: number): BodyGoal {
  return {
    pelvis: f.pelvis.clone(),
    orient: axisAngle(X, LEAN),
    spine: BACK.map((x) => -x) as BodyGoal['spine'],
    // The head up a little, looking ahead.
    neck: -0.25,
    head: 0,
    retract: 0.02,
    depress: 0.04,
    arms: [0, 1].map((i) => {
      const s = i === 0 ? 1 : -1;
      return { grip: f.grips[i].clone(), axis: new Vector3(-s, 0, 0), elbow: new Vector3(s * 0.55, 0.15, -1).normalize(), wristBack: 0.1 };
    }) as BodyGoal['arms'],
    legs: ([0, 1] as const).map((i) => {
      const s = i === 0 ? 1 : -1;
      const pitch = pitchFor(a + i * Math.PI);
      const ball = pedalAt(f, a, i).addScaledVector(soleUp(pitch), BALL_ABOVE);
      return {
        sole: new Vector3(), toes: new Vector3(0, 0, 1),
        knee: new Vector3(s * 0.08, 0.35, 1).normalize(),
        ankle: ball.sub(f.ballFrom(pitch, i)),
        footPitch: pitch,
      };
    }) as BodyGoal['legs'],
  };
}

const fitCache = new WeakMap<HumanModel, Fit>();

/** The skin that can meet the saddle: round the pelvis and the tops of the thighs (rest model). */
const seatNear = (model: HumanModel) => {
  const hipY = rigOf(model).lm('hip.L').y;
  return regionOf(model, (x, y) => Math.abs(x) < 2.2 && y > hipY - 3.2 && y < hipY + 0.8);
};
/** Carried mostly by the pelvis (on the seated body): still while the legs pedal. */
const pelvisCarried = (model: HumanModel, v: number) => {
  let w = 0;
  for (let j = 0; j < 4; j++) if (model.skinIndex[v * 4 + j] === 0) w += model.skinWeight[v * 4 + j];
  return w >= 0.6 * 255;
};

export function fitBike(any: HumanModel): Fit {
  const model = baseOf(any);
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const hipY = R.lm('hip.L').y;
  // The ball of the foot from the ankle, for a tilt: measured from the rig with the foot held in the air.
  const ballFrom = (pitch: number, i: 0 | 1) => {
    const g = goalFor({ pelvis: new Vector3(0, 1, 0), crankZ: 0.5, ballFrom: () => new Vector3(0, -0.06, 0.12), grips: [new Vector3(0.2, 1.2, 0.5), new Vector3(-0.2, 1.2, 0.5)] }, 0);
    g.legs.forEach((l) => { l.footPitch = pitch; });
    const s = solveBody(model, g);
    const sd = i === 0 ? '.L' : '.R';
    return s.joints['ball' + sd].clone().sub(s.joints['ankle' + sd]);
  };
  const table = [0, 1].map((i) => Array.from({ length: 13 }, (_, k) => ballFrom(-0.6 + (k * 1.2) / 12, i as 0 | 1)));
  const ballAt = (pitch: number, i: 0 | 1) => {
    const u = Math.min(12, Math.max(0, ((pitch + 0.6) / 1.2) * 12));
    const k = Math.min(11, Math.floor(u));
    return table[i][k].clone().lerp(table[i][k + 1], u - k);
  };
  const f: Pick<Fit, 'pelvis' | 'crankZ' | 'ballFrom' | 'grips'> = {
    pelvis: new Vector3(0, 0.95, 0), crankZ: SETBACK, ballFrom: ballAt, grips: [new Vector3(0.22, 1.1, 0.6), new Vector3(-0.22, 1.1, 0.6)],
  };
  const hips = (s: Solved) => s.joints['hip.L'].clone().lerp(s.joints['hip.R'], 0.5);
  const angles = Array.from({ length: 24 }, (_, k) => (k * 2 * Math.PI) / 24);
  for (let round = 0; round < 4; round++) {
    // The hips SETBACK behind the axle: the axle placed in front of them.
    f.crankZ = hips(solveBody(model, goalFor(f, 0))).z + SETBACK;
    // Saddle height: the straightest knee round the stroke bends KNEE_LOW.
    let lo = 0.6, hi = 1.3;
    for (let it = 0; it < 20; it++) {
      f.pelvis.y = (lo + hi) / 2;
      const least = Math.min(...angles.map((a) => solveBody(model, goalFor(f, a)).knee[0]));
      if (least > KNEE_LOW) lo = f.pelvis.y; else hi = f.pelvis.y;
    }
    f.pelvis.y = (lo + hi) / 2;
    // The bars: in front of and below the shoulders, at the reach that bends the elbows ELBOW.
    const s = solveBody(model, goalFor(f, 0));
    const dir = new Vector3(0, -Math.sin(ARM_DROP), Math.cos(ARM_DROP));
    let a = 0.3, b = R.len.upperArm + R.len.forearm + 0.12;
    for (let it = 0; it < 16; it++) {
      const r = (a + b) / 2;
      f.grips = [0, 1].map((i) => s.joints[i === 0 ? 'shoulder.L' : 'shoulder.R'].clone().addScaledVector(dir, r)) as Fit['grips'];
      const half = (f.grips[0].x - f.grips[1].x) / 2;
      f.grips.forEach((g, i) => { g.x = (i === 0 ? 1 : -1) * Math.max(half, 0.2); g.y = (f.grips[0].y + f.grips[1].y) / 2; g.z = (f.grips[0].z + f.grips[1].z) / 2; });
      const e = solveBody(model, goalFor(f, 0)).elbow[0];
      if (e > ELBOW) a = r; else b = r;
    }
  }
  // The saddle: its middle just behind the hip joints, under the sit bones; its top where the
  // seat's lowest flesh (on the seated body) presses PRESS into it.
  const seated = seatedBody(model);
  const s0 = solveBody(model, goalFor(f, 0));
  const hipsC = hips(s0);
  const saddleZ = hipsC.z + SADDLE_AT;
  const near = seatNear(model);
  const w = skinVertices(seated, s0.matrices, near);
  let low = Infinity;
  for (let n = 0; n < near.length; n++) {
    if (!pelvisCarried(seated, near[n])) continue;
    const hw = saddleHalf(w[n * 3 + 2] - saddleZ);
    if (hw > 0 && Math.abs(w[n * 3]) < hw) low = Math.min(low, w[n * 3 + 1]);
  }
  const saddleY = low + PRESS;
  const fit: Fit = {
    ...f,
    bike: {
      crankY: CRANK.y, crankZ: f.crankZ, crank: CRANK.length, pedalX: CRANK.pedalX,
      saddleY, saddleZ, barY: f.grips[0].y, barZ: f.grips[0].z, barHalf: f.grips[0].x,
    },
  };
  fitCache.set(model, fit);
  return fit;
}

const bodyCache = new WeakMap<HumanModel, HumanModel>();

/**
 * The figure on the bike: the seated body, its seat pressed onto the saddle. Through a whole turn
 * of the cranks, skin that would pass into the saddle is moved onto its surface (up onto the top,
 * or out from its sides, where the inner thighs meet the nose), and seat flesh just above it
 * settles onto it. The pelvis is still, so the seat's shape holds all the way round.
 */
export function bikeBody(any: HumanModel): HumanModel {
  const model = baseOf(any);
  const hit = bodyCache.get(model);
  if (hit) return hit;
  const f = fitBike(model);
  const seated = seatedBody(model);
  const poses = Array.from({ length: 24 }, (_, k) => solveBody(model, goalFor(f, (k * 2 * Math.PI) / 24)).matrices);
  const top = f.bike.saddleY, z0 = f.bike.saddleZ;
  const out = pressedBody(seated, poses, seatNear(model), (ws, near, round, rounds) => {
    const push = new Map<number, { pose: number; push: [number, number, number] }>();
    for (let n = 0; n < near.length; n++) {
      // The biggest push out of the saddle over the turn; else the smallest gap above it, where
      // it comes closest (so settling never takes it in anywhere else).
      let best = 0, pose = -1, dir: [number, number, number] = [0, 0, 0], gap = Infinity, gapPose = -1;
      ws.forEach((w, k) => {
        const x = w[n * 3], y = w[n * 3 + 1], z = w[n * 3 + 2];
        const o = outOfSaddle(x, y, z, top, z0);
        if (o) {
          const d = 'up' in o ? o.up : Math.abs(o.side);
          if (d > best) { best = d; pose = k; dir = 'up' in o ? [0, o.up + 0.0005, 0] : [o.side + Math.sign(o.side) * SIDE_MARGIN, 0, 0]; }
          return;
        }
        const hw = saddleHalf(z - z0);
        if (hw > 0 && Math.abs(x) < hw - 0.01 && y > top && y - top < gap) { gap = y - top; gapPose = k; }
      });
      if (pose >= 0) push.set(near[n], { pose, push: dir });
      // (Settling in the first rounds only: the last ones just push out what it brought in.)
      else if (round < rounds - 2 && gapPose >= 0 && gap < SETTLE) push.set(near[n], { pose: gapPose, push: [0, -gap + 0.0005, 0] });
    }
    return push;
  });
  bodyCache.set(model, out);
  return out;
}

export function frameAt(model: HumanModel, a: number): ClipFrame {
  const f = fitBike(model);
  const b = f.bike;
  // The bike's far points, to keep in shot: the floor feet, the flywheel's front, the bar's ends.
  const ends = [
    new Vector3(0, 0.03, b.saddleZ - 0.45), new Vector3(0, 0.03, b.crankZ + 0.62), new Vector3(0, 0.3, b.crankZ + 0.6),
    new Vector3(b.barHalf + 0.06, b.barY, b.barZ), new Vector3(-b.barHalf - 0.06, b.barY, b.barZ),
  ];
  return { body: goalFor(f, a), props: { crank: { angle: a, pitch: [pitchFor(a), pitchFor(a + Math.PI)], ends } } };
}

export const stationaryBike: Clip = {
  id: 'ex-bike',
  bodyFor: bikeBody,
  seconds: 1.2,
  equipment: ['bike'],
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: 0.25, label: 'Left foot pushing over the top' },
    { until: 0.5, label: 'Left foot driving down' },
    { until: 0.75, label: 'Right foot pushing over the top' },
    { until: 1, label: 'Right foot driving down' },
  ],
  fov: 30,
  views: {
    // From the left side and a little in front: both legs' strokes and the still hips.
    threeQuarter: { azimuth: [[20, 55]], elevation: [8, 24], preferElevation: 14, preferAzimuth: [35] },
    side: { azimuth: [[-10, 10]], elevation: [2, 16], preferElevation: 8, preferAzimuth: [0] },
    front: { azimuth: [[70, 110]], elevation: [10, 30], preferElevation: 18, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    return frame.props.crank?.ends ?? [];
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitBike(model);
    return { sample: (t: number) => frameAt(model, crankAt(t)), kit: { bike: f.bike } };
  },
};
