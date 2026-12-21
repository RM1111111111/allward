/**
 * Dumbbell curl and hammer curl (both arms together), authored in real 3D (metres).
 *
 * The two share the movement and differ in the grip: the curl turns the palms forward (and
 * the little finger up a touch at the top), the hammer curl keeps the palms facing each
 * other, thumbs up, the whole way, which shifts work onto the brachialis and forearm.
 *
 * Set-up: standing tall, feet hip-width apart, a dumbbell in each hand with the arms
 * hanging at the sides, palms facing forward.
 *
 * One repetition: the elbows stay still at the sides while the forearms swing up on
 * an arc round them, bringing the dumbbells up in front of the shoulders; a short
 * squeeze at the top with the little finger turned up a touch, then a slow lowering to
 * almost-straight arms. No swinging and no leaning back: the trunk stays upright and
 * the body only shifts its weight a little to stay balanced over the feet.
 *
 * Fitted to the figure when first used: the knees are almost straight, the elbows
 * sit where the hanging upper arms put them, and at each moment the body (with the
 * dumbbells) is balanced over the middle of the feet.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, gripAt, rigOf, skinVertices, solveBody, type Solved, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { progressAt } from './common';

/** Hex dumbbells of about 12.5 kg: handle between the heads, head size. */
export const DUMBBELL = { handle: 0.13, headR: 0.064, headW: 0.056 } satisfies NonNullable<KitLayout['dumbbell']>;
/** Masses (kg) for balance: the lifter and each dumbbell. */
export const MASS = { body: 80, dumbbell: 12.5 };
/** Feet: half the distance between them, toes turned out a little. */
export const FEET = { half: 0.12, out: 0.1 };
/** Elbow bend at the bottom and the top (degrees). */
export const ELBOW = { bottom: 10, top: 128 };
/** Palms forward (curl) or facing each other, thumbs up (hammer curl). */
export type CurlGrip = 'supinated' | 'neutral';

const X = new Vector3(1, 0, 0);

/** Timing, 3.5 s a repetition: a moment at the bottom, 1.0 s up, a 0.3 s squeeze, 2.0 s down. */
export const PHASES = { bottom: 0.03, up: 0.32, squeeze: 0.41, down: 1 };
const KEYS: [number, number, number][] = [[PHASES.bottom, 0, 0], [PHASES.up, 0, 0.97], [PHASES.squeeze, 0.97, 1], [PHASES.down, 1, 0]];
/** How far the curl has come (0 = arms down, 1 = top). */
export const curlAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  pelvisY: number;
  /** Upper-arm directions (shoulder → elbow), held through the curl. */
  upper: [Vector3, Vector3];
  /** Balance: where the pelvis stands (z), held through the curl. */
  z: number;
  /** How far along the handle the middle of the hand sits from the grip point (m), so each dumbbell is centred in the hand. */
  centre: number;
}

/** The forearm's direction at a point of the curl: swung forward about the elbow's hinge, carried out a little at the bottom. */
export function forearmDir(upper: Vector3, side: 1 | -1, p: number): Vector3 {
  const bend = ((ELBOW.bottom + (ELBOW.top - ELBOW.bottom) * p) * Math.PI) / 180;
  const d = upper.clone().applyAxisAngle(X, -bend);
  // Carrying angle: the forearm angles out from the body when straight, in front of the shoulder at the top.
  d.x += side * 0.10 * (1 - p) - side * 0.08 * p;
  return d.normalize();
}

/**
 * Each hand's goal: the upper arm held still in its hanging line from the shoulder (so the
 * elbow stays put), the forearm swung up to this point of the curl, the dumbbell in the hand.
 */
function arms(model: HumanModel, f: Pick<Fit, 'upper'>, shoulders: [Vector3, Vector3], p: number, grip: CurlGrip): BodyGoal['arms'] {
  const R = rigOf(model);
  return [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    const elbow = shoulders[i].clone().add(f.upper[i].clone().multiplyScalar(R.len.upperArm));
    const df = forearmDir(f.upper[i], s as 1 | -1, p);
    // Palms forward (supinated), the little finger turning up a touch at the top; or palms in,
    // thumbs up (neutral), the handle running front to back and the thumb leading.
    const across = grip === 'neutral' ? df.clone().cross(new Vector3(1, 0, 0)) : new Vector3(-s, 0, 0);
    const turn = grip === 'neutral' ? 0 : s * 0.18 * p;
    const handle = across.clone().sub(df.clone().multiplyScalar(across.dot(df))).normalize().applyAxisAngle(df, turn);
    // The elbow's point faces where the elbow is, off the shoulder–wrist line.
    const wrist = elbow.clone().add(df.clone().multiplyScalar(R.len.forearm));
    const goal = { axis: handle, elbow: elbow.clone().sub(shoulders[i]), wristBack: 0.08, shoulderAim: elbow };
    return { ...goal, grip: gripAt(model, i as 0 | 1, wrist, df, goal) };
  }) as BodyGoal['arms'];
}

function goalFor(model: HumanModel, f: Pick<Fit, 'upper'>, pelvis: Vector3, p: number, grip: CurlGrip): BodyGoal {
  const leg = (s: number) => ({
    sole: new Vector3(s * FEET.half, 0, 0),
    toes: new Vector3(s * FEET.out, 0, 1),
    knee: new Vector3(s * 0.1, 0, 1).normalize(),
  });
  const g: BodyGoal = {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, 0.02),
    spine: [0, 0, 0, 0, 0],
    neck: 0.05,
    head: 0,
    retract: 0.1,
    depress: 0.06,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.25, pelvis.y - 0.15, 0.05), axis: new Vector3(i ? 1 : -1, 0, 0), elbow: new Vector3(0, 0, -1), wristBack: 0,
      shoulderAim: new Vector3((i ? -1 : 1) * 0.22, pelvis.y + 0.2, 0),
    })) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
  // The shoulders shift a little with the arms (the shoulder blades follow them): settle them, then place the arms.
  for (let it = 0; it < 3; it++) {
    const s = solveBody(model, g);
    g.arms = arms(model, f, [s.joints['shoulder.L'], s.joints['shoulder.R']], p, grip);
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
  for (const b of bells) c.add(b.clone().multiplyScalar(MASS.dumbbell));
  return c.multiplyScalar(1 / (MASS.body + MASS.dumbbell * bells.length));
}

const fitCache: Record<CurlGrip, WeakMap<HumanModel, Fit>> = { supinated: new WeakMap(), neutral: new WeakMap() };

export function fitCurl(model: HumanModel, grip: CurlGrip = 'supinated'): Fit {
  const hit = fitCache[grip].get(model);
  if (hit) return hit;
  // Upper arms hang by the sides (about 11° out, so the dumbbells clear the thighs), a touch in front of the trunk's midline.
  const f: Fit = { pelvisY: 0.95, upper: [new Vector3(0.2, -1, 0.05).normalize(), new Vector3(-0.2, -1, 0.05).normalize()], z: 0, centre: 0 };
  // Knees almost straight (about 4°).
  let lo = 0.7, hi = 1.2;
  for (let it = 0; it < 20; it++) {
    const y = (lo + hi) / 2;
    if (solveBody(model, goalFor(model, f, new Vector3(0, y, 0), 0, grip)).knee[0] > 4) lo = y; else hi = y;
  }
  f.pelvisY = lo;
  // The middle of the hand along the handle: the hand's span round the handle, halved.
  {
    const g = goalFor(model, f, new Vector3(0, f.pelvisY, 0), 0, grip);
    const s = solveBody(model, g), R = rigOf(model);
    const hand = verticesOf(model, ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + '.L']), 0.1);
    const w = skinVertices(model, s.matrices, hand);
    const ax = g.arms[0].axis.clone().normalize();
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < hand.length; j++) {
      const d = new Vector3(w[j * 3], w[j * 3 + 1], w[j * 3 + 2]).sub(g.arms[0].grip);
      const u = d.dot(ax);
      if (d.sub(ax.clone().multiplyScalar(u)).length() < DUMBBELL.headR) { lo = Math.min(lo, u); hi = Math.max(hi, u); }
    }
    f.centre = (lo + hi) / 2;
  }
  // Balance: the body stands so that, over the whole curl, the weight (with the dumbbells) is
  // centred over the middle of the feet. It does not sway with the dumbbells: the shift of
  // the weight (a few centimetres) stays well inside the feet, and a still body keeps the elbows still.
  const STEPS = 6;
  for (let it = 0; it < 4; it++) {
    let off = 0;
    for (let j = 0; j <= STEPS; j++) {
      const g = goalFor(model, f, new Vector3(0, f.pelvisY, f.z), j / STEPS, grip);
      const s = solveBody(model, g);
      off += midFeet(s).z - systemCentre(s, bellsOf(f, g)).z;
    }
    f.z += off / (STEPS + 1);
  }
  fitCache[grip].set(model, f);
  return f;
}

/** Where each dumbbell's middle is: in the middle of the hand, along the handle from the grip point. */
function bellsOf(f: Pick<Fit, 'centre'>, g: BodyGoal): Vector3[] {
  return g.arms.map((a) => a.grip.clone().add(a.axis.clone().normalize().multiplyScalar(f.centre)));
}

export function frameAt(model: HumanModel, p: number, grip: CurlGrip = 'supinated'): ClipFrame {
  const f = fitCurl(model, grip);
  const body = goalFor(model, f, new Vector3(0, f.pelvisY, f.z), p, grip);
  const at = bellsOf(f, body);
  return { body, props: { dumbbells: body.arms.map((a, i) => ({ at: at[i], axis: a.axis.clone().normalize() })) } };
}

function curlClip(id: string, grip: CurlGrip): Clip {
  return {
  id,
  seconds: 3.5,
  equipment: ['dumbbells'],
  kit: { dumbbell: DUMBBELL },
  aspect: 6 / 5,
  phases: [
    { until: PHASES.bottom, label: 'Arms down' },
    { until: PHASES.up, label: 'Curling' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.down, label: 'Lowering' },
  ],
  fov: 30,
  views: {
    // In front and to one side: the elbow's arc and the still upper arm both read.
    threeQuarter: { azimuth: [[25, 70]], elevation: [0, 25], preferElevation: 10, preferAzimuth: [45] },
    side: { azimuth: [[-10, 10]], elevation: [0, 20], preferElevation: 6, preferAzimuth: [0] },
    front: { azimuth: [[80, 100]], elevation: [0, 20], preferElevation: 6, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    const pts: Vector3[] = [];
    for (const d of frame.props.dumbbells ?? []) {
      const half = DUMBBELL.handle / 2 + DUMBBELL.headW;
      for (const s of [-1, 1]) pts.push(d.at.clone().add(d.axis.clone().multiplyScalar(s * half)));
    }
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    fitCurl(model, grip);
    return { sample: (t: number) => frameAt(model, curlAt(t), grip) };
  },
  };
}

export const dumbbellCurl = curlClip('ex-db-curl', 'supinated');
export const hammerCurl = curlClip('ex-hammer', 'neutral');
