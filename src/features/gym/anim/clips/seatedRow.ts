/**
 * Seated cable row with a close-grip (V) handle, authored in real 3D (metres).
 *
 * Set-up: sitting tall on the row station's seat, feet on the footplate with the knees a little
 * bent; the handle held in both hands, palms facing each other, arms straight out in front with
 * the shoulders reaching forward and the trunk leaning a little forward from the hips.
 *
 * One repetition: the trunk comes up tall as the shoulder blades draw back, then the elbows
 * drive back close by the sides until the handle meets the stomach; a short squeeze, then the
 * arms straighten slowly and the shoulders reach forward again.
 *
 * Fitted to the figure when first used: the seat under the hips at every point of the row; the
 * feet placed so the knees bend about 25° and the footplate turned square to the soles; the
 * arms just straight at the start; the handle a hand's depth in front of the stomach at the end.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, rigOf, skinVertices, solveBody } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip, PropState } from '../types';
import { lowest, progressAt, regionOf, smoother, smoothTable } from './common';

/** The seat: its top and its ends (m). */
export const SEAT = { top: 0.42, z0: -0.45, z1: 0.3 };
/** Knees' bend (degrees), feet half-width apart (m), and how far the toes are pulled up to meet the plate (radians). */
export const LEGS = { knee: 25, half: 0.12, pitch: 0.95 };
/** The trunk's lean forward from upright (radians): reaching at the start, tall at the end. */
export const LEAN = { reach: 0.2, tall: -0.03 };
/** The elbows' bend at the start (degrees): arms almost straight. */
export const START_ELBOW = 8;
/** The handle: grips' half-spacing (m), the clip's distance in front of them, and the gap left in front of the stomach at the end. */
export const HANDLE = { half: 0.07, clip: 0.14, belly: 0.065 };
/** The pulley's height (m) and its distance in front of the footplate. */
export const PULLEY = { y: 0.6, ahead: 0.24 };
const SINK = 0.004;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);

/** Timing, 3.2 s: a moment reaching, 1.1 s rowing, a squeeze, 1.6 s back out. */
export const PHASES = { reach: 0.04, row: 0.38, squeeze: 0.5, back: 1 };
const KEYS: [number, number, number][] = [[PHASES.reach, 0, 0], [PHASES.row, 0, 0.97], [PHASES.squeeze, 0.97, 1], [PHASES.back, 1, 0]];
/** How far rowed (0 = arms out, 1 = handle at the stomach). */
export const rowAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  /** The pelvis's height at a point of the row (on the seat). */
  y: (p: number) => number;
  ankles: [Vector3, Vector3];
  /** The handle's middle (between the grips) from the shoulders' middle, at the start and the end. */
  start: Vector3;
  finish: Vector3;
  row: NonNullable<KitLayout['row']>;
}

/** The trunk leans back to upright early (as the blades draw back), then holds while the arms row. */
const leanAt = (p: number) => LEAN.reach + (LEAN.tall - LEAN.reach) * smoother(Math.min(1, p / 0.6));

function bodyGoal(y: number, ankles: [Vector3, Vector3], p: number): BodyGoal {
  return {
    pelvis: new Vector3(0, y, 0),
    orient: axisAngle(X, leanAt(p)),
    spine: [0, 0, 0, -0.04 * (1 - p), -0.06 * (1 - p)],
    neck: 0.06,
    head: 0,
    retract: -0.1 + 0.34 * smoother(Math.min(1, p / 0.75)),
    depress: 0.06,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.2, y + 0.3, 0.5), axis: Y.clone(), elbow: new Vector3((i ? -1 : 1) * 0.3, -1, 0), wristBack: 0,
    })) as BodyGoal['arms'],
    legs: [0, 1].map((i) => ({
      sole: new Vector3(), toes: new Vector3(0, 0, 1),
      // Knees a little apart, their fronts facing up and forward.
      knee: new Vector3((i ? -1 : 1) * 0.12, 1, 0.25).normalize(),
      ankle: ankles[i].clone(), footPitch: LEGS.pitch,
    })) as BodyGoal['legs'],
  };
}

/** The hands on the handle at a point of the row: palms facing each other, the handle's grips square to the forearms. */
function withArms(model: HumanModel, g: BodyGoal, start: Vector3, finish: Vector3, p: number): BodyGoal {
  const e = smoother(p);
  // The handle is placed from the shoulders, so the arms bend steadily as the trunk comes up.
  const s0 = solveBody(model, g);
  const mid = s0.joints['shoulder.L'].clone().lerp(s0.joints['shoulder.R'], 0.5).add(start.clone().lerp(finish, e));
  g.arms = [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    const elbow = new Vector3(s * (0.3 - 0.1 * e), -1 + 0.4 * e, -1.1 * e).normalize();
    return { grip: mid.clone().add(new Vector3(s * HANDLE.half, 0, 0)), axis: Y.clone(), elbow, wristBack: 0.05 };
  }) as BodyGoal['arms'];
  for (let it = 0; it < 3; it++) {
    const sv = solveBody(model, g);
    g.arms = g.arms.map((a, i) => {
      const sd = i === 0 ? '.L' : '.R';
      const df = sv.joints['wrist' + sd].clone().sub(sv.joints['elbow' + sd]).normalize();
      const axis = Y.clone().sub(df.clone().multiplyScalar(Y.dot(df))).normalize();
      return { ...a, axis };
    }) as BodyGoal['arms'];
  }
  return g;
}

export function goalAt(model: HumanModel, f: Fit, p: number): BodyGoal {
  return withArms(model, bodyGoal(f.y(p), f.ankles, p), f.start, f.finish, p);
}

/** The handle for these grips: its clip in front, towards the pulley. */
export function handleFor(arms: BodyGoal['arms'], pulley: Vector3): NonNullable<PropState['vHandle']> {
  const mid = arms[0].grip.clone().lerp(arms[1].grip, 0.5);
  const toward = pulley.clone().sub(mid);
  toward.x = 0;
  const clip = mid.addScaledVector(toward.normalize(), HANDLE.clip);
  return { clip, grips: [arms[0].grip.clone(), arms[1].grip.clone()], axis: [arms[0].axis.clone().normalize(), arms[1].axis.clone().normalize()] };
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitSeatedRow(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const seat = regionOf(model, (x, y, z) => Math.abs(x) < 2.2 && y > 0.4 && y < 4.6 && z < 0.2);
  const onSeat = (x: number, z: number) => Math.abs(x) < 0.16 && z > SEAT.z0 && z < SEAT.z1;
  const floor = SEAT.top - SINK;
  const ankles: [Vector3, Vector3] = [new Vector3(LEGS.half, 0.25, 0.8), new Vector3(-LEGS.half, 0.25, 0.8)];
  const seatY = (p: number) => {
    let y = 0.55;
    for (let i = 0; i < 4; i++) y += floor - lowest(model, solveBody(model, bodyGoal(y, ankles, p)), seat, onSeat);
    return y;
  };
  // Feet where the knees bend about 25° (with the trunk upright: the legs do not move).
  for (let round = 0; round < 2; round++) {
    const y = seatY(0.5);
    let lo = 0.4, hi = 1.2;
    for (let it = 0; it < 18; it++) {
      const z = (lo + hi) / 2;
      for (const a of ankles) a.z = z;
      if (solveBody(model, bodyGoal(y, ankles, 0.5)).knee[0] > LEGS.knee) lo = z; else hi = z;
    }
  }
  const y = smoothTable([0, 0.2, 0.4, 0.6, 0.8, 1].map(seatY));

  // The footplate, square to the soles and just touching them.
  const s0 = solveBody(model, bodyGoal(y(0), ankles, 0));
  const footV = regionOf(model, (x, yy) => x > 0 && yy < R.lm('ankle.L').y + 0.3);
  const w = skinVertices(model, s0.matrices, footV);
  const sole = new Vector3(0, -Math.cos(LEGS.pitch), Math.sin(LEGS.pitch));
  let d = -Infinity;
  for (let i = 0; i < footV.length; i++) d = Math.max(d, new Vector3(w[i * 3], w[i * 3 + 1], w[i * 3 + 2]).sub(ankles[0]).dot(sole));
  // (Its middle under the middle of the foot, up the plate from under the ankle.)
  const face = ankles[0].clone().addScaledVector(sole, d).addScaledVector(new Vector3(0, Math.sin(LEGS.pitch), Math.cos(LEGS.pitch)), 0.07);
  const foot = { y: face.y, z: face.z, tilt: LEGS.pitch, half: 0.2 };
  const pulley = new Vector3(0, PULLEY.y, face.z + PULLEY.ahead);

  // The end: the handle a hand's depth in front of the stomach, at the navel's height.
  const s1 = solveBody(model, bodyGoal(y(1), ankles, 1));
  const hipsMid = s1.joints['hip.L'].clone().lerp(s1.joints['hip.R'], 0.5);
  const chestMid = s1.joints['shoulder.L'].clone().lerp(s1.joints['shoulder.R'], 0.5);
  const navel = hipsMid.clone().lerp(chestMid, 0.42);
  const absV = model.muscles.abs!.index;
  const wa = skinVertices(model, s1.matrices, absV);
  let front = -Infinity;
  for (let i = 0; i < absV.length; i++) if (Math.abs(wa[i * 3 + 1] - navel.y) < 0.04) front = Math.max(front, wa[i * 3 + 2]);
  const finish = new Vector3(0, navel.y, front + HANDLE.belly).sub(s1.joints['shoulder.L'].clone().lerp(s1.joints['shoulder.R'], 0.5));

  // The start: arms almost straight, reaching from the shoulders towards the pulley.
  const sStart = solveBody(model, bodyGoal(y(0), ankles, 0));
  const shMid = sStart.joints['shoulder.L'].clone().lerp(sStart.joints['shoulder.R'], 0.5);
  const dir = pulley.clone().sub(shMid).normalize();
  let lo = 0.3, hi = 0.8;
  const f: Fit = { y, ankles, start: new Vector3(), finish, row: { seatTop: SEAT.top, seatZ0: SEAT.z0, seatZ1: SEAT.z1, foot, pulleyY: pulley.y, pulleyZ: pulley.z, rest: 0 } };
  for (let it = 0; it < 18; it++) {
    const r = (lo + hi) / 2;
    f.start = dir.clone().multiplyScalar(r);
    if (solveBody(model, goalAt(model, f, 0)).elbow[0] > START_ELBOW) lo = r; else hi = r;
  }
  f.start = dir.clone().multiplyScalar(lo);
  f.row.rest = Math.min(...Array.from({ length: 41 }, (_, k) => pulley.distanceTo(handleFor(goalAt(model, f, k / 40).arms, pulley).clip))) - 0.002;
  fitCache.set(model, f);
  return f;
}

export const pulleyOf = (f: Fit) => new Vector3(0, f.row.pulleyY, f.row.pulleyZ);

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitSeatedRow(model);
  const body = goalAt(model, f, p);
  return { body, props: { vHandle: handleFor(body.arms, pulleyOf(f)) } };
}

export const seatedRow: Clip = {
  id: 'ex-seated-row',
  seconds: 3.2,
  equipment: ['rowStation'],
  focus: 'arms',
  aspect: 6 / 5,
  phases: [
    { until: PHASES.reach, label: 'Arms out, reaching' },
    { until: PHASES.row, label: 'Rowing' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.back, label: 'Arms back out' },
  ],
  fov: 30,
  views: {
    // From the side and a little behind: the elbows driving back and the blades drawing together.
    threeQuarter: { azimuth: [[-60, -20], [-160, -120], [20, 50]], elevation: [8, 28], preferElevation: 14, preferAzimuth: [-35, -145] },
    side: { azimuth: [[-10, 10], [170, 190]], elevation: [0, 20], preferElevation: 8, preferAzimuth: [0, 180] },
    front: { azimuth: [[-110, -70]], elevation: [10, 30], preferElevation: 16, preferAzimuth: [-90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    const v = frame.props.vHandle;
    return v ? [v.clip, ...v.grips] : [];
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitSeatedRow(model);
    return { sample: (t: number) => frameAt(model, rowAt(t)), kit: { row: f.row } };
  },
};
