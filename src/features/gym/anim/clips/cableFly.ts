/**
 * Standing cable fly (crossover), authored in real 3D (metres).
 *
 * Set-up: standing between the two columns of a cable crossover with the pulleys about
 * shoulder height, a single handle in each hand; a short split stance (left foot forward,
 * back heel up), leaning forward a little; arms out wide to the sides with a slight bend in the
 * elbows, palms facing forward.
 *
 * One repetition: the hands sweep forward and in on a wide arc, the elbows keeping the same
 * slight bend, until the handles meet in front of the chest; a short squeeze, then the arms
 * open back out under control until the chest is stretched.
 *
 * Fitted to the figure when first used: the front knee a little bent; the body balanced
 * between the feet; the elbows' bend set by the hands' reach; the columns placed out to the
 * sides, a little behind the shoulders, so the cables pull in line with the arms at the start.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip, PropState } from '../types';
import { crossoverPulleys } from '../equipment';
import { progressAt, smoother, smoothTable } from './common';

/** The split stance: each foot's place (m), and the back heel's lift (radians). */
export const STANCE = { half: 0.12, front: 0.2, back: -0.28, heel: 0.55 };
/** Trunk lean forward from upright (radians). */
export const LEAN = 0.2;
/** The elbows' slight bend (degrees), held through the arc. */
export const ELBOW = 22;
/** The arc: how far round from straight ahead the arms are at the start (degrees), and how far below level. */
export const ARC = { open: 98, drop: 12 };
/** Where the hands meet: half the distance between the grips (m). */
export const MEET = 0.065;
/** The columns: how far out to each side (m), and the pulleys' height above the shoulders. */
export const COLUMNS = { x: 1.15, above: 0.08 };
/** The handle's clip, beyond the grip towards the cable (m). */
export const CLIP = 0.075;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const D2R = Math.PI / 180;

/** Timing, 3.2 s: a moment open, 1.2 s in, a squeeze, 1.6 s back out. */
export const PHASES = { open: 0.04, close: 0.4, squeeze: 0.5, back: 1 };
const KEYS: [number, number, number][] = [[PHASES.open, 0, 0], [PHASES.close, 0, 0.97], [PHASES.squeeze, 0.97, 1], [PHASES.back, 1, 0]];
/** How far closed (0 = arms open, 1 = hands together). */
export const flyAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  pelvis: Vector3;
  /** The hands' reach from the shoulder (m) at a point of the arc, holding the elbows' bend. */
  reach: (p: number) => number;
  /** Where the arc ends (degrees round from straight ahead; negative past it). */
  close: number;
  crossover: NonNullable<KitLayout['crossover']>;
}

function trunk(pelvis: Vector3, p: number): BodyGoal {
  return {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, LEAN),
    spine: [0, 0, 0, -0.03, -0.03],
    neck: 0.08 - 0.3 * LEAN,
    head: 0,
    retract: 0.2 - 0.26 * smoother(p),
    depress: 0.08,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.5, pelvis.y + 0.4, 0.2), axis: Y.clone(), elbow: new Vector3(0, -1, -1).normalize(), wristBack: 0,
    })) as BodyGoal['arms'],
    legs: [
      { sole: new Vector3(STANCE.half, 0, STANCE.front), toes: new Vector3(0.08, 0, 1), knee: new Vector3(0.1, 0, 1).normalize() },
      { sole: new Vector3(-STANCE.half, 0, STANCE.back), toes: new Vector3(-0.05, 0, 1), knee: new Vector3(-0.05, 0, 1).normalize(), heelRaise: STANCE.heel },
    ],
  };
}

/** The arms on the arc: the angle round from straight ahead, the reach, the elbows pointing back and down. */
function arms(model: HumanModel, g: BodyGoal, f: Pick<Fit, 'reach' | 'close'>, p: number): BodyGoal['arms'] {
  const sv = solveBody(model, g);
  const e = smoother(p);
  const phi = (ARC.open + (f.close - ARC.open) * e) * D2R, drop = ARC.drop * D2R;
  return [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    const sh = sv.joints[i === 0 ? 'shoulder.L' : 'shoulder.R'];
    const dir = new Vector3(s * Math.sin(phi) * Math.cos(drop), -Math.sin(drop), Math.cos(phi) * Math.cos(drop));
    const grip = sh.clone().addScaledVector(dir, f.reach(p));
    // The point of the elbow: back when the arms are out to the sides, out when they are in front; and down a little.
    const elbow = new Vector3(s * Math.cos(phi), -0.6, -Math.sin(phi)).normalize();
    // Thumbs up: palms facing forward at the start, facing each other as the hands meet.
    return { grip, axis: Y.clone(), elbow, wristBack: 0.08 };
  }) as BodyGoal['arms'];
}

export function goalFor(model: HumanModel, f: Fit, p: number): BodyGoal {
  const g = trunk(f.pelvis, p);
  g.arms = arms(model, g, f, p);
  // The grips' line square to the forearms, so the wrists stay straight.
  const sv = solveBody(model, g);
  g.arms = g.arms.map((a, i) => {
    const sd = i === 0 ? '.L' : '.R';
    const df = sv.joints['wrist' + sd].clone().sub(sv.joints['elbow' + sd]).normalize();
    return { ...a, axis: Y.clone().sub(df.clone().multiplyScalar(Y.dot(df))).normalize() };
  }) as BodyGoal['arms'];
  return g;
}

/** Each handle: its clip beyond the grip, towards that side's pulley. */
export function handlesFor(arms: BodyGoal['arms'], pulleys: [Vector3, Vector3]): NonNullable<PropState['dHandles']> {
  const clip = [0, 1].map((i) => {
    const a = arms[i], ax = a.axis.clone().normalize();
    const toward = pulleys[i].clone().sub(a.grip);
    toward.sub(ax.clone().multiplyScalar(toward.dot(ax))).normalize();
    return a.grip.clone().addScaledVector(toward, CLIP);
  }) as [Vector3, Vector3];
  return { clip, grips: [arms[0].grip.clone(), arms[1].grip.clone()], axis: [arms[0].axis.clone().normalize(), arms[1].axis.clone().normalize()] };
}

const midFeet = (s: Solved) => {
  const m = s.joints['ankle.L'].clone().lerp(s.joints['ankle.R'], 0.5);
  m.y = 0;
  return m;
};

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitCableFly(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const f: Fit = { pelvis: new Vector3(0, 0.95, -0.03), reach: () => 0.5, close: -15, crossover: { x: COLUMNS.x, z: 0, pulleyY: 1.5, rest: 0 } };
  for (let round = 0; round < 3; round++) {
    // Front knee a little bent (about 14°).
    let lo = 0.7, hi = 1.2;
    for (let it = 0; it < 18; it++) {
      f.pelvis.y = (lo + hi) / 2;
      if (solveBody(model, goalFor(model, f, 0.5)).knee[0] > 14) lo = f.pelvis.y; else hi = f.pelvis.y;
    }
    f.pelvis.y = lo;
    // Balanced between the feet.
    let off = 0;
    for (const p of [0, 0.5, 1]) {
      const s = solveBody(model, goalFor(model, f, p));
      off += midFeet(s).z - centreOfMass(s).z;
    }
    f.pelvis.z += off / 3;
    // The elbows' slight bend, the same all round the arc.
    const at = [0, 0.25, 0.5, 0.75, 1];
    const table = at.map((p) => {
      let a = 0.35, b = 0.75;
      for (let it = 0; it < 18; it++) {
        const r = (a + b) / 2;
        f.reach = () => r;
        if (solveBody(model, goalFor(model, f, p)).elbow[0] > ELBOW) a = r; else b = r;
      }
      return a;
    });
    f.reach = smoothTable(table);
    // The hands meet in front of the chest.
    let c0 = -40, c1 = 30;
    for (let it = 0; it < 18; it++) {
      f.close = (c0 + c1) / 2;
      const g = goalFor(model, f, 1);
      if (g.arms[0].grip.x > MEET) c1 = f.close; else c0 = f.close;
    }
  }
  // The columns out to the sides, a little behind the shoulders, pulleys a touch above them.
  const s0 = solveBody(model, goalFor(model, f, 0));
  const sh = s0.joints['shoulder.L'];
  f.crossover = { x: COLUMNS.x, z: s0.joints['wrist.L'].z - 0.05, pulleyY: sh.y + COLUMNS.above, rest: 0 };
  const pulleys = crossoverPulleys(f.crossover);
  f.crossover.rest = Math.min(...Array.from({ length: 41 }, (_, k) => pulleys[0].distanceTo(handlesFor(goalFor(model, f, k / 40).arms, pulleys).clip[0]))) - 0.002;
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitCableFly(model);
  const body = goalFor(model, f, p);
  return { body, props: { dHandles: handlesFor(body.arms, crossoverPulleys(f.crossover)) } };
}

export const cableFly: Clip = {
  id: 'ex-cable-fly',
  seconds: 3.2,
  equipment: ['crossover'],
  focus: 'arms',
  aspect: 6 / 5,
  phases: [
    { until: PHASES.open, label: 'Arms open' },
    { until: PHASES.close, label: 'Bringing the hands together' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.back, label: 'Opening slowly' },
  ],
  fov: 32,
  views: {
    // From in front and to one side: the chest and the arms' arc both read.
    threeQuarter: { azimuth: [[45, 80], [100, 135]], elevation: [8, 28], preferElevation: 14, preferAzimuth: [60, 120] },
    side: { azimuth: [[-15, 15], [165, 195]], elevation: [0, 20], preferElevation: 8, preferAzimuth: [0, 180], seeThrough: true },
    front: { azimuth: [[80, 100]], elevation: [5, 25], preferElevation: 12, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    const h = frame.props.dHandles;
    return h ? [...h.clip, ...h.grips] : [];
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitCableFly(model);
    return { sample: (t: number) => frameAt(model, flyAt(t)), kit: { crossover: f.crossover } };
  },
};
