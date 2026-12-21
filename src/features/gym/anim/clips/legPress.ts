/**
 * 45° leg press, authored in real 3D (metres).
 *
 * Set-up: lying back in the machine's seat, the back and head flat on the reclined back pad,
 * the hips in the seat; feet flat on the footplate about shoulder-width apart, toes turned out
 * a little; hands on the handles beside the seat. The sled has been released, so the legs hold
 * it, knees just short of straight.
 *
 * One repetition: the knees bend and the sled comes down its 45° rails under control until the
 * knees are bent to about a right angle (the thighs come towards the chest, the hips and lower
 * back stay on the seat), then the legs press it back up, stopping just short of locking out.
 * The feet stay flat on the plate: heels down throughout. The trunk does not move.
 *
 * Fitted to the figure when first used: the seat's back pad and seat are laid against the back
 * and the glutes, the head rests on the pad, the footplate's path runs along the rails from the
 * hips, the top is where the knees are just short of straight and the bottom where they are
 * bent to `BOTTOM_KNEE`, never closer than `THIGH_CLEAR` to the belly.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, rigOf, skinVertices, solveBody, type Solved, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { progressAt, regionOf, smoothTable } from './common';

const D2R = Math.PI / 180;
/** The sled's rails rise at 45° towards the front. */
export const RAIL = 45 * D2R;
/** Up the rails, and up the footplate's face (across the rails, towards the top of the plate). */
export const ALONG = new Vector3(0, Math.sin(RAIL), Math.cos(RAIL));
export const PLATE_UP = new Vector3(0, Math.cos(RAIL), -Math.sin(RAIL));
/** The back pad leans back this far from vertical; the seat rises towards the front at `SEAT_RISE`. */
export const RECLINE = 50 * D2R;
export const SEAT_RISE = 18 * D2R;
/** Feet: half the distance between them, toes turned out a little, and how high on the plate (m). */
export const FEET = { half: 0.16, out: 0.14, up: 0.06 };
/** Knee bend (degrees): at the top (straight, not locked), and at the bottom. */
export const TOP_KNEE = 12;
export const BOTTOM_KNEE = 95;
/** The thighs never come closer than this to the belly (m). */
export const THIGH_CLEAR = 0.04;
/** The pads give a little under the body (m). */
const SINK = 0.006;
/** The handles beside the seat: how far out from the middle. */
export const HANDLE_X = 0.3;
/** The neck: level with the trunk, the chin a touch down (positive is chin down). */
const NECK = 0.05;

const X = new Vector3(1, 0, 0);

/** Timing, 3.6 s a repetition: a moment at the top, about 1.65 s down, a brief turn, 1.5 s up. */
export const PHASES = { top: 0.04, lower: 0.5, bottom: 0.56, press: 0.97 };
const KEYS: [number, number, number][] = [
  [PHASES.top, 0, 0], [PHASES.lower, 0, 0.97], [PHASES.bottom, 0.97, 1], [PHASES.press, 1, 0], [1, 0, 0],
];
/** How far down the sled has come (0 = legs extended, 1 = the bottom). */
export const depthAt = (t: number) => progressAt(t, KEYS);

const ORIENT = axisAngle(X, -RECLINE);
/** Up the back pad (along the trunk), and out of it (the way the chest faces). */
export const TRUNK_UP = new Vector3(0, 1, 0).applyQuaternion(ORIENT);
export const TRUNK_OUT = new Vector3(0, 0, 1).applyQuaternion(ORIENT);
/** Along the seat towards the front, and out of it (up). */
export const SEAT_ALONG = new Vector3(0, Math.sin(SEAT_RISE), Math.cos(SEAT_RISE));
export const SEAT_UP = new Vector3(0, Math.cos(SEAT_RISE), -Math.sin(SEAT_RISE));
/** The handles rise forwards at 45° to the seat, so a neutral grip keeps the wrist nearly straight. */
export const HANDLE_AXIS = SEAT_ALONG.clone().add(SEAT_UP).normalize();

interface Fit {
  pelvis: Vector3;
  neck: number;
  /** The ankles at sled travel s: ankle0 + ALONG·s. */
  ankle0: [Vector3, Vector3];
  /** Sled travel at the top and the bottom (m along the rails). */
  top: number;
  bottom: number;
  /** The footplate's face: ALONG·x = plate0 + s. */
  plate0: number;
  /** The back pad's face (TRUNK_OUT·x = back) and the seat's (SEAT_UP·x = seat). */
  back: number;
  seat: number;
  /** The head rest's face (TRUNK_OUT·x) and its middle (TRUNK_UP·x). */
  headRest: number;
  headUp: number;
  handles: [Vector3, Vector3];
}

/** The foot pitched so its sole lies flat on the footplate. */
const FOOT_PITCH = Math.PI / 2 + RAIL;

function goalFor(f: Pick<Fit, 'pelvis' | 'neck' | 'ankle0' | 'handles'>, s: number): BodyGoal {
  const leg = (i: 0 | 1) => {
    const sx = i === 0 ? 1 : -1;
    return {
      sole: new Vector3(),
      toes: new Vector3(sx * Math.sin(FEET.out), 0, Math.cos(FEET.out)),
      // The knees track over the toes, out a little.
      knee: new Vector3(sx * 0.2, 1, -0.3).normalize(),
      ankle: f.ankle0[i].clone().addScaledVector(ALONG, s),
      footPitch: FOOT_PITCH,
    };
  };
  return {
    pelvis: f.pelvis.clone(),
    orient: ORIENT.clone(),
    // Back flat on the pad.
    spine: [0, 0, 0, 0.03, 0.05],
    neck: f.neck,
    head: 0,
    retract: 0.06,
    depress: 0.1,
    arms: [0, 1].map((i) => {
      const sx = i === 0 ? 1 : -1;
      return {
        grip: f.handles[i].clone(),
        // A neutral grip on the angled handle, index finger towards the front of the seat.
        axis: HANDLE_AXIS.clone(),
        // Elbows hang down and a little back beside the trunk.
        elbow: new Vector3(sx * 0.2, -1, -1).normalize(),
        wristBack: 0,
      };
    }) as BodyGoal['arms'],
    legs: [leg(0), leg(1)],
  };
}

const mid = (s: Solved, a: string) => s.joints[a + '.L'].clone().add(s.joints[a + '.R']).multiplyScalar(0.5);

/** The back from the waist up and the back of the head: against the back pad. */
export const backRegion = (model: HumanModel) => regionOf(model, (x, y, z) => Math.abs(x) < 2.0 && y > 3.4 && z < -0.3);
export const headRegion = (model: HumanModel) => regionOf(model, (_x, y, z) => y > 8.6 && z < -0.2);
/** The glutes and the backs of the upper thighs: on the seat. */
export const seatRegion = (model: HumanModel) => regionOf(model, (x, y, z) => Math.abs(x) < 2.3 && y > -1.5 && y < 2.6 && z < -0.2);
/** The front of the trunk from the waist to the chest, which the thighs come towards. */
export const bellyRegion = (model: HumanModel) => regionOf(model, (x, y, z) => Math.abs(x) < 1.8 && y > 3.8 && y < 6.6 && z > 0.3);
/** The fronts of the thighs below the hip crease, down to the knees. */
export const thighRegion = (model: HumanModel) => regionOf(model, (x, y, z) => Math.abs(x) > 0.3 && Math.abs(x) < 2.5 && y > -4.8 && y < -1 && z > 0.1);

/** The lowest value of dir·x over these vertices (how far they reach towards −dir). */
export function reach(model: HumanModel, s: Solved, verts: ArrayLike<number>, dir: Vector3): number {
  const w = skinVertices(model, s.matrices, verts);
  let m = Infinity;
  for (let i = 0; i < verts.length; i++) m = Math.min(m, dir.x * w[i * 3] + dir.y * w[i * 3 + 1] + dir.z * w[i * 3 + 2]);
  return m;
}

/** The smallest distance between the thighs and the belly (m). */
export function thighGap(model: HumanModel, s: Solved, thighs: Uint32Array, belly: Uint32Array): number {
  const a = skinVertices(model, s.matrices, thighs), b = skinVertices(model, s.matrices, belly);
  let m = Infinity;
  for (let i = 0; i < thighs.length; i += 2) {
    for (let j = 0; j < belly.length; j += 2) {
      const d = (a[i * 3] - b[j * 3]) ** 2 + (a[i * 3 + 1] - b[j * 3 + 1]) ** 2 + (a[i * 3 + 2] - b[j * 3 + 2]) ** 2;
      if (d < m) m = d;
    }
  }
  return Math.sqrt(m);
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitLegPress(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const back = backRegion(model), head = headRegion(model), seat = seatRegion(model);
  const belly = bellyRegion(model), thighs = thighRegion(model);
  const soles = Uint32Array.from(verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5).filter((v) => model.positions[v * 3 + 1] < -7.6));

  const pelvis = new Vector3(0, 0.62, 0);
  const handlesOf = (s: Solved) => {
    const hip = mid(s, 'hip');
    return [1, -1].map((sx) => hip.clone().setX(sx * HANDLE_X).addScaledVector(TRUNK_UP, -0.02).addScaledVector(SEAT_ALONG, 0.06)) as [Vector3, Vector3];
  };
  const f: Pick<Fit, 'pelvis' | 'neck' | 'ankle0' | 'handles'> = {
    pelvis, neck: 0,
    ankle0: [new Vector3(FEET.half, 1, 0.6), new Vector3(-FEET.half, 1, 0.6)],
    handles: [new Vector3(HANDLE_X, 0.5, 0.1), new Vector3(-HANDLE_X, 0.5, 0.1)],
  };
  let s0 = solveBody(model, goalFor(f, 0));
  f.handles = handlesOf(s0);
  // The ankles' line: from the hips along the rails, the feet a little high on the plate.
  const hip = mid(s0, 'hip');
  f.ankle0 = [1, -1].map((sx) => hip.clone().setX(sx * FEET.half).addScaledVector(PLATE_UP, FEET.up)) as [Vector3, Vector3];
  const kneeAt = (s: number) => { const sv = solveBody(model, goalFor(f, s)); return (sv.knee[0] + sv.knee[1]) / 2; };
  // The top: knees just short of straight; the bottom: bent to BOTTOM_KNEE, the thighs clear of the belly.
  let lo = 0.3, hi = 1.3;
  for (let it = 0; it < 22; it++) { const s = (lo + hi) / 2; if (kneeAt(s) > TOP_KNEE) lo = s; else hi = s; }
  const top = lo;
  lo = 0; hi = top;
  for (let it = 0; it < 20; it++) {
    const s = (lo + hi) / 2;
    const sv = solveBody(model, goalFor(f, s));
    if ((sv.knee[0] + sv.knee[1]) / 2 > BOTTOM_KNEE || thighGap(model, sv, thighs, belly) < THIGH_CLEAR) lo = s; else hi = s;
  }
  const bottom = hi;

  // The head stays level with the trunk (chin a touch down) and rests on a head rest built
  // out from the back pad to meet it, rather than the neck craning back to reach the pad.
  f.neck = NECK;

  // The pads, laid against the back, the head and the glutes (deepest reach over the movement), and the plate under the soles.
  let seatFace = Infinity, padFace = Infinity, headFace = Infinity;
  for (const s of [top, (top + bottom) / 2, bottom]) {
    const sv = solveBody(model, goalFor(f, s));
    seatFace = Math.min(seatFace, reach(model, sv, seat, SEAT_UP));
    padFace = Math.min(padFace, reach(model, sv, back, TRUNK_OUT));
    headFace = Math.min(headFace, reach(model, sv, head, TRUNK_OUT));
  }
  const atTop = solveBody(model, goalFor(f, top));
  // The head rest's middle: level with the back of the head.
  const hw = skinVertices(model, atTop.matrices, head);
  let headUp = 0;
  for (let i = 0; i < head.length; i++) headUp += TRUNK_UP.y * hw[i * 3 + 1] + TRUNK_UP.z * hw[i * 3 + 2];
  headUp /= head.length;
  const plateFace = -reach(model, atTop, soles, ALONG.clone().negate()) - top;
  const out: Fit = {
    ...f, top, bottom,
    // The soles press in a little.
    plate0: plateFace - 0.002,
    back: padFace + SINK,
    seat: seatFace + SINK,
    headRest: Math.max(headFace, padFace) + SINK,
    headUp,
  };
  fitCache.set(model, out);
  return out;
}

export const sledAt = (f: Fit, p: number) => f.top + (f.bottom - f.top) * p;

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitLegPress(model);
  const s = sledAt(f, p);
  return { body: goalFor(f, s), props: { sled: s, legPress: machineOf(f) } };
}

/** Where the machine stands, placed to suit the figure. */
export function machineOf(f: Fit): NonNullable<KitLayout['legPress']> {
  return {
    recline: RECLINE, seatRise: SEAT_RISE, rail: RAIL,
    back: f.back, seat: f.seat, headRest: f.headRest, headUp: f.headUp, plate0: f.plate0, top: f.top, bottom: f.bottom,
    // Where the plate's centre is at travel 0: under the feet, a little up the plate.
    plateCentre: f.ankle0[0].clone().setX(0).addScaledVector(PLATE_UP, 0.08), handles: f.handles,
  };
}

/** The footplate at travel s: its centre and its corners' reach (for the camera). */
export function plateAt(m: NonNullable<KitLayout['legPress']>, s: number): Vector3 {
  const c = m.plateCentre.clone();
  // On the plate's face.
  c.addScaledVector(ALONG, m.plate0 + s - ALONG.dot(c));
  return c;
}

export const legPress: Clip = {
  id: 'ex-leg-press',
  seconds: 3.6,
  equipment: ['legPress'],
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: PHASES.top, label: 'Legs extended' },
    { until: PHASES.lower, label: 'Lowering' },
    { until: PHASES.bottom, label: 'Bottom' },
    { until: PHASES.press, label: 'Pressing' },
    { until: 1, label: 'Legs extended' },
  ],
  fov: 30,
  views: {
    // From behind the figure's left and above: both legs, the feet flat on the plate and the
    // sled on its rails. From in front of the figure the tilted footplate hides the feet.
    threeQuarter: { azimuth: [[-50, -15]], elevation: [15, 40], preferElevation: 25, preferAzimuth: [-30], seeThrough: true },
    side: { azimuth: [[-10, 10]], elevation: [3, 25], preferElevation: 10, preferAzimuth: [0], seeThrough: true },
    // The lifter's own view, from behind the head and above (high enough to look over the reclined
    // back pad): both legs square on, so the knees can be seen tracking over the toes. A view from
    // in front is blocked by the footplate and the sled.
    front: { azimuth: [[-120, -60]], elevation: [50, 62], preferElevation: 56, preferAzimuth: [-105], seeThrough: true },
  },
  occluders(frame: ClipFrame): Occluder[] {
    const m = frame.props.legPress;
    if (!m || frame.props.sled === undefined) return [];
    const c = plateAt(m, frame.props.sled), out: Occluder[] = [];
    // The footplate and its carriage, as thin boxes up the plate set back behind its face (boxes
    // are upright, the plate at 45°: set back, so the feet standing on the face are not inside
    // them); the weight plates on the horns.
    for (const k of [-0.24, -0.12, 0, 0.12, 0.24]) {
      const p = c.clone().addScaledVector(PLATE_UP, k).addScaledVector(ALONG, 0.13);
      out.push({ kind: 'box', min: [-0.36, p.y - 0.03, p.z - 0.03], max: [0.36, p.y + 0.03, p.z + 0.03] });
    }
    const horn = c.clone().addScaledVector(ALONG, 0.12).addScaledVector(PLATE_UP, -0.12);
    for (const sx of [-1, 1]) out.push({ kind: 'cylinderX', x0: Math.min(sx * 0.42, sx * 0.52), x1: Math.max(sx * 0.42, sx * 0.52), y: horn.y, z: horn.z, r: 0.225 });
    return out;
  },
  extent(frame: ClipFrame): Vector3[] {
    const m = frame.props.legPress;
    if (!m || frame.props.sled === undefined) return [];
    const c = plateAt(m, frame.props.sled);
    const pts: Vector3[] = [];
    for (const sx of [-1, 1]) for (const k of [-0.3, 0.3]) pts.push(c.clone().setX(sx * 0.38).addScaledVector(PLATE_UP, k));
    // The weight plates on the horns.
    const horn = c.clone().addScaledVector(ALONG, 0.12).addScaledVector(PLATE_UP, -0.12);
    for (const sx of [-1, 1]) for (const k of [-0.225, 0.225]) pts.push(horn.clone().setX(sx * 0.5).addScaledVector(ALONG, k), horn.clone().setX(sx * 0.5).addScaledVector(PLATE_UP, k));
    // The seat's lowest corner and the floor under it.
    const f = m.handles[0];
    pts.push(new Vector3(0.3, 0, f.z - 0.2), new Vector3(-0.3, 0, f.z - 0.2));
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitLegPress(model);
    return { sample: (t: number) => frameAt(model, depthAt(t)), kit: { legPress: machineOf(f) } };
  },
};
