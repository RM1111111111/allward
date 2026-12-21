/**
 * Triceps rope pushdown, authored in real 3D (metres).
 *
 * Set-up: standing facing a cable column with the pulley set high, feet hip-width apart and
 * knees soft, leaning forward a little from the hips; the rope held in both hands, palms facing
 * each other, elbows tucked in at the sides.
 *
 * One repetition: only the forearms move. They swing down about the still elbows until the arms
 * are straight, the hands spreading the rope apart beside the thighs; a squeeze, then the rope
 * rises under control until the forearms are about level with the floor.
 *
 * Fitted to the figure when first used: knees almost straight; the body balanced over the feet;
 * the column placed so the cable hangs nearly straight down to the rope.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, gripAt, rigOf, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { progressAt } from './common';
import { cablePulley, columnFor, ropeFor } from './cableRope';

export const FEET = { half: 0.12, out: 0.1 };
/** Elbow bend at the top (forearms about level) and the bottom (straight), degrees. */
export const ELBOW = { top: 92, bottom: 4 };
/** Trunk lean forward from upright (radians). */
export const LEAN = 0.16;
/** The column: pulley height (m), and how far in front of the rope's clip at the top its face stands. */
export const COLUMN = { pulleyY: 1.95, ahead: 0.07 };

const X = new Vector3(1, 0, 0);

/** Timing, 2.8 s: a moment at the top, 1.0 s down, a squeeze, 1.4 s up. */
export const PHASES = { top: 0.04, down: 0.4, squeeze: 0.5, up: 1 };
const KEYS: [number, number, number][] = [[PHASES.top, 0, 0], [PHASES.down, 0, 0.97], [PHASES.squeeze, 0.97, 1], [PHASES.up, 1, 0]];
/** How far pushed down (0 = forearms level, 1 = arms straight). */
export const pushAt = (t: number) => progressAt(t, KEYS);

interface Fit { pelvisY: number; z: number; column: NonNullable<KitLayout['cable']> }

/** Upper arms by the sides, a touch forward of the trunk: held still. */
const upperFor = (s: number) => new Vector3(s * 0.03, -1, 0.1).normalize();

function arms(model: HumanModel, shoulders: [Vector3, Vector3], p: number): BodyGoal['arms'] {
  const R = rigOf(model);
  const bend = ((ELBOW.top + (ELBOW.bottom - ELBOW.top) * p) * Math.PI) / 180;
  return [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    const up = upperFor(s);
    const elbow = shoulders[i].clone().addScaledVector(up, R.len.upperArm);
    // The forearm swings forward and up about the elbow; at the bottom the hands spread apart.
    const df = up.clone().applyAxisAngle(X, -bend);
    df.x += s * (0.16 * p - 0.5 * (1 - p));
    df.normalize();
    const wrist = elbow.clone().addScaledVector(df, R.len.forearm);
    // Palms facing each other, the thumbs leading (towards the rope's clip).
    const axis = df.clone().cross(X).normalize();
    const goal = { axis, elbow: elbow.clone().sub(shoulders[i]), wristBack: 0.12, shoulderAim: elbow };
    return { ...goal, grip: gripAt(model, i as 0 | 1, wrist, df, goal) };
  }) as BodyGoal['arms'];
}

function goalFor(model: HumanModel, pelvis: Vector3, p: number): BodyGoal {
  const leg = (s: number) => ({
    sole: new Vector3(s * FEET.half, 0, 0), toes: new Vector3(s * FEET.out, 0, 1), knee: new Vector3(s * 0.1, 0, 1).normalize(),
  });
  const g: BodyGoal = {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, LEAN),
    spine: [0, 0, 0, 0.02, 0.02],
    neck: 0.12 - 0.4 * LEAN,
    head: 0,
    retract: 0.08,
    depress: 0.1,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.2, pelvis.y + 0.1, 0.25), axis: new Vector3(0, 1, 0), elbow: new Vector3(0, 0, -1), wristBack: 0,
    })) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
  for (let it = 0; it < 3; it++) {
    const s = solveBody(model, g);
    g.arms = arms(model, [s.joints['shoulder.L'], s.joints['shoulder.R']], p);
  }
  return g;
}

const midFeet = (s: Solved) => {
  const m = s.joints['heel.L'].clone().lerp(s.joints['toe.L'], 0.45).add(s.joints['heel.R'].clone().lerp(s.joints['toe.R'], 0.45)).multiplyScalar(0.5);
  m.y = 0;
  return m;
};

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitPushdown(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const f: Fit = { pelvisY: 0.95, z: 0, column: { x: 0, z: 0.5, pulleyY: COLUMN.pulleyY, rest: 0 } };
  let lo = 0.7, hi = 1.2;
  for (let it = 0; it < 20; it++) {
    const y = (lo + hi) / 2;
    if (solveBody(model, goalFor(model, new Vector3(0, y, 0), 0)).knee[0] > 8) lo = y; else hi = y;
  }
  f.pelvisY = lo;
  // Balanced over the feet through the movement (on average; the body does not sway).
  for (let it = 0; it < 3; it++) {
    let off = 0;
    for (const p of [0, 0.5, 1]) {
      const s = solveBody(model, goalFor(model, new Vector3(0, f.pelvisY, f.z), p));
      off += midFeet(s).z - centreOfMass(s).z;
    }
    f.z += off / 3;
  }
  // The column in front, its pulley above the rope's clip at the top.
  const clipAt = (p: number, col: NonNullable<KitLayout['cable']>) => ropeFor(goalFor(model, new Vector3(0, f.pelvisY, f.z), p).arms, cablePulley(col)).clip;
  let col = { x: 0, z: 0.5, pulleyY: COLUMN.pulleyY, rest: 0 };
  for (let it = 0; it < 3; it++) col = { ...col, z: clipAt(0, col).z + COLUMN.ahead + 0.07 };
  f.column = columnFor(0, col.z, COLUMN.pulleyY, Array.from({ length: 41 }, (_, k) => clipAt(k / 40, col)));
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitPushdown(model);
  const body = goalFor(model, new Vector3(0, f.pelvisY, f.z), p);
  return { body, props: { rope: ropeFor(body.arms, cablePulley(f.column)) } };
}

export const pushdown: Clip = {
  id: 'ex-pushdown',
  seconds: 2.8,
  equipment: ['cableColumn'],
  focus: 'arms',
  aspect: 5 / 6,
  phases: [
    { until: PHASES.top, label: 'Forearms level' },
    { until: PHASES.down, label: 'Pushing down' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.up, label: 'Rising slowly' },
  ],
  fov: 30,
  views: {
    // From in front and to one side, past the column's edge: the still elbow and the forearm's arc both read.
    threeQuarter: { azimuth: [[20, 60], [120, 160], [-60, -25]], elevation: [5, 25], preferElevation: 10, preferAzimuth: [35, 145] },
    side: { azimuth: [[-10, 10], [170, 190]], elevation: [0, 20], preferElevation: 6, preferAzimuth: [0, 180], seeThrough: true },
    front: { azimuth: [[-100, -80]], elevation: [0, 25], preferElevation: 8, preferAzimuth: [-90] },
  },
  occluders(frame: ClipFrame): Occluder[] {
    const clip = frame.props.rope?.clip;
    const z = (clip?.z ?? 0.4) + COLUMN.ahead;
    return [{ kind: 'box', min: [-0.32, 0, z], max: [0.32, 2.3, z + 0.5] }];
  },
  extent(frame: ClipFrame): Vector3[] {
    const r = frame.props.rope;
    return r ? [r.clip, ...r.ends] : [];
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitPushdown(model);
    return { sample: (t: number) => frameAt(model, pushAt(t)), kit: { cable: f.column } };
  },
};
