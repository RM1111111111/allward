/**
 * Running on a treadmill, authored in real 3D (metres).
 *
 * The belt runs backwards under the runner at a steady jogging speed; the runner stays in place
 * over it. One loop is one stride: a step with each foot.
 *
 * Each step: the foot lands under the body, a little in front of the hips, on the middle of the
 * foot; it goes back with the belt while the knee bends and straightens again under the body's
 * weight (the hips at their lowest over the foot); the heel lifts and the foot pushes off from
 * the ball. Then both feet are off the belt for a moment; the free leg folds, the heel rising
 * behind, the knee comes through and forward, and the lower leg reaches out to land again. The
 * arms swing opposite to the legs, elbows bent near a right angle, hands loosely closed; the
 * trunk leans slightly forward, tall, the head level; the hips and shoulders turn a little
 * against each other.
 *
 * Fitted to the figure when first used: where the ankles and the balls of the feet sit on a flat
 * foot; the hips' height so the knee bends about 42° at the middle of each step.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, gripAt, rigOf, solveBody } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';

/** The treadmill: the belt's top above the floor, its length behind and in front of the hips, its width (m). */
export const DECK = { y: 0.2, back: 0.9, front: 0.55, width: 0.52 };
/** Jogging: belt speed (m/s) and one stride (two steps) in seconds; the share of a stride each foot is on the belt. */
export const PACE = { speed: 2.2, stride: 0.7, duty: 0.33 };
/** Where each ankle lands, ahead of the hips' pivot (m), and the feet's half-gap across. */
export const LAND = { ahead: 0.12, half: 0.085 };
/** The knee's bend at the middle of a step (degrees), the hips' rise and fall (half of it, m). */
export const STANCE_KNEE = 42;
export const BOUNCE = 0.035;
/** The heel's lift at push-off (radians, the foot turning about its ball). */
export const PUSH_OFF = 0.85;
/** The trunk's forward lean (radians); the hips' and shoulders' turn each way (radians). */
export const LEAN = 0.1;
export const TURN = { hips: 0.07, chest: 0.13 };
/** The arms' swing each way from hanging (radians) and the elbows' bend (degrees). */
export const ARM = { swing: 0.38, elbow: 88 };

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const T = { stance: PACE.duty * PACE.stride, swing: (1 - PACE.duty) * PACE.stride };
/** How far the belt goes back while a foot is on it (m). */
export const SWEEP = PACE.speed * T.stance;

export interface RunFit {
  /** A flat foot's ankle and ball of the foot, relative to its point on the floor under the ankle. */
  ankle: Vector3;
  ball: Vector3;
  /** The hips' pivot height at its middle (between the bounces). */
  y0: number;
}

const wrap = (u: number) => ((u % 1) + 1) % 1;

/** A point on a curve through these knots (s, value) with given end slopes: piecewise cubic, smooth. */
function hermite(knots: [number, Vector3][], m0: Vector3, m1: Vector3, s: number): Vector3 {
  const n = knots.length;
  const slope = (i: number) => (i === 0 ? m0 : i === n - 1 ? m1
    : knots[i + 1][1].clone().sub(knots[i - 1][1]).multiplyScalar(1 / (knots[i + 1][0] - knots[i - 1][0])));
  let i = 0;
  while (i < n - 2 && s > knots[i + 1][0]) i++;
  const [s0, p0] = knots[i], [s1, p1] = knots[i + 1], h = s1 - s0, x = (s - s0) / h;
  const h00 = 2 * x ** 3 - 3 * x ** 2 + 1, h10 = x ** 3 - 2 * x ** 2 + x, h01 = -2 * x ** 3 + 3 * x ** 2, h11 = x ** 3 - x ** 2;
  return p0.clone().multiplyScalar(h00).addScaledVector(slope(i), h10 * h).addScaledVector(p1, h01).addScaledVector(slope(i + 1), h11 * h);
}

/** The heel's lift through a step on the belt (q: 0 landing, 1 pushing off): flat, then rising about the ball. */
const heelOnBelt = (q: number) => (q < 0.4 ? 0 : PUSH_OFF * ((q - 0.4) / 0.6) ** 2);

/** The ankle on the belt: the ball going back with it, the foot turning up about the ball. */
function stanceAnkle(f: RunFit, side: number, q: number): Vector3 {
  const a = heelOnBelt(q);
  const ball = new Vector3(side * LAND.half + f.ball.x - f.ankle.x, DECK.y + f.ball.y, LAND.ahead + f.ball.z - f.ankle.z - SWEEP * q);
  const r = f.ankle.clone().sub(f.ball);
  return new Vector3(ball.x + r.x, ball.y + r.y * Math.cos(a) - r.z * Math.sin(a), ball.z + r.y * Math.sin(a) + r.z * Math.cos(a));
}

export interface FootState { ankle: Vector3; pitch: number; toes: number; onBelt: boolean }

/** One foot at a point of its own cycle (v: 0 landing, duty: pushing off, 1 landing again). */
export function footAt(f: RunFit, side: number, v: number): FootState {
  const d = PACE.duty;
  if (v < d) {
    const q = v / d;
    return { ankle: stanceAnkle(f, side, q), pitch: -heelOnBelt(q), toes: 0, onBelt: true };
  }
  const s = (v - d) / (1 - d);
  // Slopes per unit of the swing: leaving at the speed it left the belt, arriving going back with it.
  const k = T.swing / T.stance, e = 1e-4;
  const off = stanceAnkle(f, side, 1);
  const vOff = off.clone().sub(stanceAnkle(f, side, 1 - e)).multiplyScalar(k / e);
  const land = stanceAnkle(f, side, 0);
  const vLand = new Vector3(0, -0.25 * T.swing, -SWEEP * k);
  const at = (z: number, y: number) => new Vector3(side * LAND.half, DECK.y + y, z);
  const ankle = hermite([
    [0, off], [0.3, at(-0.36, 0.4)], [0.55, at(-0.08, 0.44)], [0.8, at(0.18, 0.25)], [1, land],
  ], vOff, vLand, s);
  const pOff = new Vector3(-PUSH_OFF, 0, 0), pRate = new Vector3((-2 * PUSH_OFF) / 0.6 * k, 0, 0);
  const pitch = hermite([[0, pOff], [0.3, new Vector3(-0.75, 0, 0)], [0.6, new Vector3(-0.2, 0, 0)], [0.85, new Vector3(0.12, 0, 0)], [1, new Vector3()]], pRate, new Vector3(), s).x;
  // The toes lift off the belt with the foot, then lie in line with it.
  const toes = pitch * Math.min(1, s / 0.25);
  return { ankle, pitch, toes, onBelt: false };
}

/** The hips' height: lowest at the middle of each step, highest while both feet are off the belt. */
export const hipsAt = (f: RunFit, u: number) => f.y0 - BOUNCE * Math.cos(4 * Math.PI * (u - PACE.duty / 2));

function trunkGoal(f: RunFit, u: number): BodyGoal {
  const y = hipsAt(f, u);
  const c = Math.cos(2 * Math.PI * u);
  const orient = axisAngle(Y, -TURN.hips * c).multiply(axisAngle(X, LEAN));
  const legs = [1, -1].map((side, i) => {
    const ft = footAt(f, side, wrap(u - 0.5 * i));
    return {
      sole: new Vector3(), toes: new Vector3(0, 0, 1), knee: new Vector3(side * 0.06, 0, 1).normalize(),
      ankle: ft.ankle, footPitch: ft.pitch, toesPitch: ft.toes,
    };
  }) as BodyGoal['legs'];
  return {
    pelvis: new Vector3(0, y, 0),
    orient,
    spine: [0, 0, 0.02, 0.03, 0.03],
    twist: (TURN.hips + TURN.chest) * c,
    neck: -0.04,
    head: 0,
    retract: 0.05,
    depress: 0.12,
    arms: [0, 1].map((i) => ({ grip: new Vector3((i ? -1 : 1) * 0.25, y, 0.1), axis: Y.clone(), elbow: new Vector3(0, 0, -1), wristBack: 0 })) as BodyGoal['arms'],
    legs,
  };
}

/** The pose at a point of the stride (u: 0 the left foot landing). */
export function goalAt(model: HumanModel, f: RunFit, u: number): BodyGoal {
  const R = rigOf(model);
  const g = trunkGoal(f, u);
  const s = solveBody(model, g);
  const c = Math.cos(2 * Math.PI * u);
  g.arms = [0, 1].map((i) => {
    const side = i ? -1 : 1;
    // Each arm swings with the opposite leg: the left forward as the right foot lands.
    const a = -side * ARM.swing * c;
    const sh = s.joints[i ? 'shoulder.R' : 'shoulder.L'];
    const up = new Vector3(side * 0.12, -Math.cos(a), Math.sin(a)).normalize();
    const elbow = sh.clone().addScaledVector(up, R.len.upperArm);
    const b = a + (ARM.elbow * Math.PI) / 180;
    const df = new Vector3(-side * 0.22, -Math.cos(b), Math.sin(b)).normalize();
    const wrist = elbow.clone().addScaledVector(df, R.len.forearm);
    // A loose fist, thumb on top.
    const axis = Y.clone().sub(df.clone().multiplyScalar(df.y)).normalize();
    const goal = { axis, elbow: up.clone().add(new Vector3(0, 0, -0.5)).normalize(), wristBack: 0, shoulderAim: elbow };
    return { ...goal, grip: gripAt(model, i as 0 | 1, wrist, df, goal) };
  }) as BodyGoal['arms'];
  return g;
}

const fitCache = new WeakMap<HumanModel, RunFit>();

export function fitTreadmillRun(model: HumanModel): RunFit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  // A flat foot standing on the floor: its ankle and ball, from the point under the ankle.
  const stand: BodyGoal = {
    pelvis: new Vector3(0, 0.95, 0), orient: axisAngle(X, 0), spine: [0, 0, 0, 0, 0], neck: 0, head: 0, retract: 0, depress: 0,
    arms: [0, 1].map((i) => ({ grip: new Vector3((i ? -1 : 1) * 0.25, 0.8, 0.1), axis: Y.clone(), elbow: new Vector3(0, 0, -1), wristBack: 0 })) as BodyGoal['arms'],
    legs: [1, -1].map((side) => ({ sole: new Vector3(side * LAND.half, 0, 0), toes: new Vector3(0, 0, 1), knee: new Vector3(0, 0, 1) })) as BodyGoal['legs'],
  };
  const s0 = solveBody(model, stand);
  const under = new Vector3(LAND.half, 0, 0);
  const f: RunFit = { ankle: s0.joints['ankle.L'].clone().sub(under), ball: s0.joints['ball.L'].clone().sub(under), y0: 0.9 };
  // The hips' height: the knee bent about 42° at the middle of the left foot's step.
  let lo = 0.6, hi = 1.3;
  const mid = PACE.duty / 2;
  for (let it = 0; it < 20; it++) {
    f.y0 = (lo + hi) / 2;
    if (solveBody(model, trunkGoal(f, mid)).knee[0] > STANCE_KNEE) lo = f.y0; else hi = f.y0;
  }
  f.y0 = lo;
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, t: number): ClipFrame {
  const f = fitTreadmillRun(model);
  const u = wrap(t);
  return { body: goalAt(model, f, u), props: { treadmill: { belt: PACE.speed * PACE.stride * u } } };
}

export const treadmillLayout = (): NonNullable<KitLayout['treadmill']> => ({
  deckY: DECK.y, z0: -DECK.back, z1: DECK.front, width: DECK.width,
});

export const treadmillRun: Clip = {
  id: 'ex-run',
  seconds: PACE.stride,
  equipment: ['treadmill'],
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: PACE.duty, label: 'Left foot on the belt' },
    { until: 0.5, label: 'In the air' },
    { until: 0.5 + PACE.duty, label: 'Right foot on the belt' },
    { until: 1, label: 'In the air' },
  ],
  fov: 30,
  views: {
    threeQuarter: { azimuth: [[20, 55]], elevation: [4, 18], preferElevation: 9, preferAzimuth: [35] },
    side: { azimuth: [[-10, 10]], elevation: [0, 12], preferElevation: 5, preferAzimuth: [0] },
    // (From the front, looking over the console.)
    front: { azimuth: [[50, 130]], elevation: [15, 50], preferElevation: 30, preferAzimuth: [80, 100] },
  },
  occluders(): Occluder[] {
    // The console, and the uprights that carry it, in front of the runner (see equipment.ts).
    const half = DECK.width / 2, z = DECK.front + 0.28;
    return [
      { kind: 'box', min: [-half - 0.08, 1.08, z - 0.1], max: [half + 0.08, 1.32, z + 0.1] },
      ...[-1, 1].map((x): Occluder => ({ kind: 'box', min: [x > 0 ? half : -half - 0.08, DECK.y, z - 0.05], max: [x > 0 ? half + 0.08 : -half, 1.2, z + 0.05] })),
    ];
  },
  extent(): Vector3[] {
    return [new Vector3(0, DECK.y, -DECK.back), new Vector3(0, 1.3, DECK.front + 0.3)];
  },
  prepare(model: HumanModel): PreparedClip {
    fitTreadmillRun(model);
    return { sample: (t: number) => frameAt(model, t), kit: { treadmill: treadmillLayout() } };
  },
};

