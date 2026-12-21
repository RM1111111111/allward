/**
 * Standing overhead triceps extension with one dumbbell, authored in real 3D (metres).
 *
 * Set-up: standing tall, feet hip-width apart. One dumbbell held overhead, upright, with both
 * hands under its top head: a fist either side of the handle, palms facing it, the head
 * resting on the thumbs and first fingers and the handle running down between the hands.
 *
 * One repetition: the upper arms stay still beside the head, elbows pointing up and a little
 * forward, close in (not flared). Only the forearms move: the elbows bend to lower the
 * dumbbell behind the head until the forearms pass level (a stretch in the backs of the arms),
 * then straighten to press it back up. The ribs stay down and the back straight.
 *
 * Fitted to the figure when first used: the knees are almost straight; the hands meet over
 * the head with the handle between them; the dumbbell's head sits on the fists; the body stands so
 * that, with the dumbbell, it balances over the middle of the feet.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, gripAt, rigOf, skinVertices, solveBody, type Solved, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { progressAt } from './common';

/** One heavier hex dumbbell (about 20 kg). */
export const BELL = { handle: 0.14, headR: 0.075, headW: 0.07 } satisfies NonNullable<KitLayout['dumbbell']>;
export const MASS = { body: 80, dumbbell: 20 };
export const FEET = { half: 0.12, out: 0.1 };
/** Elbow bend at the top (almost straight) and the bottom (the stretch), degrees. */
export const ELBOW = { top: 14, bottom: 118 };
/** Upper arms: tipped in towards the head and forward from vertical (radians). */
export const UPPER = { inward: 0.2, forward: 0.2 };
/** How far the wrists tip back (radians). */
export const WRIST_BACK = 0.12;
/** Where each fist holds, either side of the middle (m): the handle runs between them. */
export const GRIP_HALF = 0.058;

const X = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
const D2R = Math.PI / 180;

/** Timing, 3.4 s a repetition: a moment at the top, 1.8 s lowering, a brief stretch, 1.2 s up. */
export const PHASES = { top: 0.04, down: 0.56, stretch: 0.63, up: 0.98 };
const KEYS: [number, number, number][] = [[PHASES.top, 0, 0], [PHASES.down, 0, 0.97], [PHASES.stretch, 0.97, 1], [PHASES.up, 1, 0], [1, 0, 0]];
/** How far down (0 = arms straight overhead, 1 = the stretch). */
export const lowerAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  pelvisY: number;
  z: number;
  /** The forearms' inward lean, so the palms meet over the head. */
  inward: number;
}

export function upperDir(s: number): Vector3 {
  return new Vector3(-s * Math.sin(UPPER.inward), 1, Math.sin(UPPER.forward)).normalize();
}

/** The forearm's direction at a point of the lowering: bent back about the still elbow, leaning in. */
export function forearmDir(s: number, p: number, inward: number): Vector3 {
  const u = upperDir(s);
  const back = new Vector3(0, 0, -1).addScaledVector(u, u.z).normalize();
  const th = (ELBOW.top + (ELBOW.bottom - ELBOW.top) * p) * D2R;
  return u.clone().multiplyScalar(Math.cos(th)).addScaledVector(back, Math.sin(th)).addScaledVector(X, -s * inward).normalize();
}

function armsAt(model: HumanModel, shoulders: [Vector3, Vector3], p: number, inward: number): BodyGoal['arms'] {
  const R = rigOf(model);
  return [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    const elbow = shoulders[i].clone().addScaledVector(upperDir(s), R.len.upperArm);
    const df = forearmDir(s, p, inward);
    const wrist = elbow.clone().addScaledVector(df, R.len.forearm);
    // A fist either side of the handle, palms facing it: each closes round a line running
    // front to back, the thumb side up under the dumbbell's head.
    const along = df.clone().cross(X).normalize();
    // The elbow's point faces off the shoulder–wrist line towards where the elbow is held.
    const reach = wrist.clone().sub(shoulders[i]).normalize(), off = elbow.clone().sub(shoulders[i]);
    const pole = off.addScaledVector(reach, -off.dot(reach)).normalize();
    const goal = { axis: along, elbow: pole, wristBack: WRIST_BACK, shoulderAim: elbow };
    return { ...goal, grip: gripAt(model, i as 0 | 1, wrist, df, goal) };
  }) as BodyGoal['arms'];
}

function goalFor(model: HumanModel, f: Pick<Fit, 'inward'>, pelvis: Vector3, p: number): BodyGoal {
  const leg = (s: number) => ({ sole: new Vector3(s * FEET.half, 0, 0), toes: new Vector3(s * FEET.out, 0, 1), knee: new Vector3(s * 0.1, 0, 1).normalize() });
  const g: BodyGoal = {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, 0.0),
    spine: [0, 0, 0, 0, 0],
    neck: 0.08,
    head: 0,
    retract: 0.05,
    depress: -0.05,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.1, pelvis.y + 0.9, 0), axis: new Vector3(i ? 1 : -1, 0, 0), elbow: new Vector3(0, 0, 1), wristBack: 0,
    })) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
  for (let it = 0; it < 3; it++) {
    const s = solveBody(model, g);
    g.arms = armsAt(model, [s.joints['shoulder.L'], s.joints['shoulder.R']], p, f.inward);
  }
  return g;
}

/** How far the fists reach past their grip line, up the forearm (m): where the dumbbell's head rests. */
let fistTop = 0.04;
/** The dumbbell: upright on the fists, tipped with the forearms, the handle between them. */
export function bellOf(g: BodyGoal, s: Solved): { at: Vector3; axis: Vector3 } {
  const up = s.joints['wrist.L'].clone().sub(s.joints['elbow.L']).add(s.joints['wrist.R'].clone().sub(s.joints['elbow.R'])).setX(0).normalize();
  const mid = g.arms[0].grip.clone().lerp(g.arms[1].grip, 0.5);
  return { at: mid.addScaledVector(up, fistTop + 0.003 - BELL.handle / 2), axis: up };
}

export function midFeet(s: Solved): Vector3 {
  const m = s.joints['heel.L'].clone().lerp(s.joints['toe.L'], 0.45).add(s.joints['heel.R'].clone().lerp(s.joints['toe.R'], 0.45)).multiplyScalar(0.5);
  m.y = 0;
  return m;
}

export function systemCentre(s: Solved, bell: Vector3): Vector3 {
  return centreOfMass(s).multiplyScalar(MASS.body).addScaledVector(bell, MASS.dumbbell).multiplyScalar(1 / (MASS.body + MASS.dumbbell));
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitOverheadExtension(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const f: Fit = { pelvisY: 0.95, z: 0, inward: 0.3 };
  let lo = 0.7, hi = 1.2;
  for (let it = 0; it < 20; it++) {
    const y = (lo + hi) / 2;
    if (solveBody(model, goalFor(model, f, new Vector3(0, y, 0), 0)).knee[0] > 4) lo = y; else hi = y;
  }
  f.pelvisY = lo;
  // Each fist's grip line GRIP_HALF either side of the middle at the top.
  let a = 0, b = 0.9;
  for (let it = 0; it < 18; it++) {
    f.inward = (a + b) / 2;
    const g = goalFor(model, f, new Vector3(0, f.pelvisY, 0), 0);
    if (g.arms[0].grip.x > GRIP_HALF) a = f.inward; else b = f.inward;
  }
  // The top of the fists: how far the hands reach up the forearm past the grip line.
  {
    const g = goalFor(model, f, new Vector3(0, f.pelvisY, 0), 0), s = solveBody(model, g), R = rigOf(model);
    const hand = verticesOf(model, ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + '.L']), 0.1);
    const w = skinVertices(model, s.matrices, hand), df = s.joints['wrist.L'].clone().sub(s.joints['elbow.L']).normalize();
    let top = 0;
    for (let j = 0; j < hand.length; j++) top = Math.max(top, new Vector3(w[j * 3], w[j * 3 + 1], w[j * 3 + 2]).sub(g.arms[0].grip).dot(df));
    fistTop = top;
  }
  const STEPS = 6;
  for (let it = 0; it < 4; it++) {
    let off = 0;
    for (let j = 0; j <= STEPS; j++) {
      const g = goalFor(model, f, new Vector3(0, f.pelvisY, f.z), j / STEPS);
      const s = solveBody(model, g);
      off += midFeet(s).z - systemCentre(s, bellOf(g, s).at).z;
    }
    f.z += off / (STEPS + 1);
  }
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitOverheadExtension(model);
  const body = goalFor(model, f, new Vector3(0, f.pelvisY, f.z), p);
  return { body, props: { dumbbells: [bellOf(body, solveBody(model, body))] } };
}

export const overheadTricepsExtension: Clip = {
  id: 'ex-oh-tri-ext',
  seconds: 3.4,
  equipment: ['dumbbells'],
  kit: { dumbbell: BELL },
  aspect: 5 / 6,
  phases: [
    { until: PHASES.top, label: 'Arms overhead' },
    { until: PHASES.down, label: 'Lowering behind the head' },
    { until: PHASES.stretch, label: 'Stretch' },
    { until: PHASES.up, label: 'Extending' },
    { until: 1, label: 'Arms overhead' },
  ],
  fov: 30,
  views: {
    // Behind and to one side: the dumbbell's path behind the head and the still upper arms.
    threeQuarter: { azimuth: [[-70, -25]], elevation: [5, 25], preferElevation: 12, preferAzimuth: [-45] },
    side: { azimuth: [[-10, 10]], elevation: [0, 20], preferElevation: 8, preferAzimuth: [0] },
    front: { azimuth: [[60, 100]], elevation: [0, 20], preferElevation: 8, preferAzimuth: [75] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    const pts: Vector3[] = [];
    for (const d of frame.props.dumbbells ?? []) for (const s of [-1, 1]) pts.push(d.at.clone().addScaledVector(d.axis, s * (BELL.handle / 2 + BELL.headW)).addScaledVector(UP, BELL.headR * 0));
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    fitOverheadExtension(model);
    return { sample: (t: number) => frameAt(model, lowerAt(t)) };
  },
};
