/**
 * Leg extension on a machine, authored in real 3D (metres).
 *
 * Set-up: sitting on the machine's seat with the back against the pad, the backs of the knees
 * at the seat's front edge and in line with the lever's pivot, the roller pad on the front of
 * the lower shins; hands holding the grips beside the seat.
 *
 * One repetition: the knees straighten, lifting the roller until the legs are almost straight;
 * a short squeeze at the top, then a slow lowering until the knees are bent about a right angle.
 * Only the lower legs move: the thighs stay on the seat and the hips stay down.
 *
 * Fitted to the figure when first used: the seat under the hips and thighs; the back pad
 * touching the back; the pivot on the knees' line; the roller resting on the shins.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, rigOf, skinVertices, solveBody } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { leverAngle } from '../equipment';
import { lowest, progressAt, regionOf, smoothTable } from './common';

/** The seat's top (m) and its back end; the back pad's lean back from upright (radians). */
export const SEAT = { top: 0.55, z0: -0.3, back: 0.18 };
/** Knee bend (degrees) at the bottom and the top. */
export const KNEE = { bottom: 88, top: 8 };
/** The roller: radius (m), and how far up the shin from the ankle joint it sits. */
export const ROLLER = { r: 0.045, up: 0.08 };
/** The feet: pointed a little (radians below square to the shins). */
export const POINT = 0.18;
const SINK = 0.004;

const X = new Vector3(1, 0, 0);
const D2R = Math.PI / 180;

/** Timing, 3.0 s: a moment at the bottom, 1.0 s up, a squeeze, 1.6 s down. */
export const PHASES = { bottom: 0.04, up: 0.36, squeeze: 0.46, down: 1 };
const KEYS: [number, number, number][] = [[PHASES.bottom, 0, 0], [PHASES.up, 0, 0.97], [PHASES.squeeze, 0.97, 1], [PHASES.down, 1, 0]];
/** How far the legs are straightened (0 = bent, 1 = straight). */
export const extendAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  pelvisY: number;
  /** Each knee joint's place (world). */
  knees: [Vector3, Vector3];
  /** The roller's distance from the knees' line along the shin, and out in front of it. */
  along: number;
  out: number;
  /** The lever's length, pivot to the roller's centre (m). */
  arm: number;
  /** The lever's angle (radians) at a point of the lift, the roller just touching the shins. */
  angle: (p: number) => number;
  machine: NonNullable<KitLayout['legMachine']>;
}

/** The shin's direction at a knee bend (thighs level, pointing forward). */
const shinDir = (bendDeg: number) => new Vector3(0, -Math.sin(bendDeg * D2R), Math.cos(bendDeg * D2R));
/** Square to the shin, out in front of it. */
const shinFront = (bendDeg: number) => new Vector3(0, Math.cos(bendDeg * D2R), Math.sin(bendDeg * D2R));
const bendAt = (p: number) => KNEE.bottom + (KNEE.top - KNEE.bottom) * p;

function goalFor(model: HumanModel, pelvisY: number, knees: [Vector3, Vector3] | null, p: number): BodyGoal {
  const R = rigOf(model);
  const bend = bendAt(p);
  return {
    pelvis: new Vector3(0, pelvisY, 0),
    orient: axisAngle(X, -SEAT.back * 0.6),
    spine: [0, 0, 0, 0, 0],
    neck: 0.1,
    head: 0,
    retract: 0.08,
    depress: 0.1,
    // Hands on the grips beside the seat.
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.27, SEAT.top + 0.06, 0.02), axis: new Vector3(0, 0, 1), elbow: new Vector3((i ? -1 : 1) * 0.3, 0, -1).normalize(), wristBack: 0.1,
    })) as BodyGoal['arms'],
    legs: [0, 1].map((i) => {
      const s = i === 0 ? 1 : -1;
      const knee = knees ? knees[i] : new Vector3(s * 0.11, pelvisY - 0.03, 0.45);
      return {
        sole: new Vector3(), toes: new Vector3(0, 0, 1),
        knee: new Vector3(s * 0.05, 1, 1).normalize(),
        ankle: knee.clone().addScaledVector(shinDir(bend), R.len.shin * 0.999),
        footPitch: (90 - bend) * D2R - POINT,
      };
    }) as BodyGoal['legs'],
  };
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitLegExtension(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const seat = regionOf(model, (x, y, z) => Math.abs(x) < 2.2 && y > 0.4 && y < 4.6 && z < 0.2);
  const onSeat = (x: number, z: number) => Math.abs(x) < 0.2 && z > SEAT.z0 && z < 0.25;
  let pelvisY = 0.6;
  let knees: [Vector3, Vector3] | null = null;
  // The thighs: forward from the hips, tipped up just enough that they rest along the seat.
  const thighs = regionOf(model, (x, y) => Math.abs(x) < 2.2 && y > R.lm('knee.L').y + 0.3 && y < 4.6);
  const onFront = (x: number, z: number) => Math.abs(x) < 0.2 && z > 0.15 && z < 0.4;
  let tip = 0;
  const kneesAt = (s: ReturnType<typeof solveBody>) =>
    (['.L', '.R'] as const).map((sd) => s.joints['hip' + sd].clone().add(new Vector3(0, Math.sin(tip), Math.cos(tip)).multiplyScalar(R.len.thigh))) as [Vector3, Vector3];
  for (let round = 0; round < 4; round++) {
    const s = solveBody(model, goalFor(model, pelvisY, knees, 0));
    let lo = -0.1, hi = 0.35;
    for (let it = 0; it < 16; it++) {
      tip = (lo + hi) / 2;
      knees = kneesAt(s);
      const low = lowest(model, solveBody(model, goalFor(model, pelvisY, knees, 0)), thighs, onFront);
      if (low < SEAT.top - SINK) lo = tip; else hi = tip;
    }
    tip = hi;
    knees = kneesAt(s);
    // The seat under the hips.
    pelvisY += SEAT.top - SINK - lowest(model, solveBody(model, goalFor(model, pelvisY, knees, 0)), seat, onSeat);
  }
  const s0 = solveBody(model, goalFor(model, pelvisY, knees, 0));
  // The roller on the front of the lower shins.
  const along = R.len.shin - ROLLER.up;
  const k = s0.joints['knee.L'], dir = shinDir(KNEE.bottom), front = shinFront(KNEE.bottom);
  const shin = regionOf(model, (x, y) => x > 0 && y > R.lm('ankle.L').y + 0.3 && y < R.lm('knee.L').y - 0.5);
  const w = skinVertices(model, s0.matrices, shin);
  let out = 0;
  for (let i = 0; i < shin.length; i++) {
    const d = new Vector3(w[i * 3], w[i * 3 + 1], w[i * 3 + 2]).sub(k);
    if (Math.abs(d.dot(dir) - along) < ROLLER.r * 1.2) out = Math.max(out, d.dot(front));
  }
  out += ROLLER.r + 0.002;
  // The back pad: leaning back, its face just touching the back.
  const backV = regionOf(model, (x, y, z) => Math.abs(x) < 1.2 && y > 5 && y < 13 && z < 0);
  const wb = skinVertices(model, s0.matrices, backV);
  const n = new Vector3(0, Math.sin(SEAT.back), Math.cos(SEAT.back));
  let dmin = Infinity;
  for (let i = 0; i < backV.length; i++) dmin = Math.min(dmin, new Vector3(wb[i * 3], wb[i * 3 + 1], wb[i * 3 + 2]).dot(n));
  const backZ = (dmin - 0.002 - SEAT.top * n.y) / n.z;
  const pivotY = k.y, pivotZ = k.z;
  const rollerAt0 = k.clone().addScaledVector(dir, along).addScaledVector(front, out);
  const pivot = new Vector3(0, pivotY, pivotZ);
  const arm = rollerAt0.distanceTo(pivot);
  // At each point the lever turned until the roller rests on the shins (a rigid arm about the pivot).
  const legV = regionOf(model, (x, y) => Math.abs(x) < 2 && y < R.lm('knee.L').y - 0.3 && y > R.lm('ankle.L').y - 0.2);
  const rollerAt = (a: number) => pivot.clone().add(new Vector3(0, -Math.cos(a), Math.sin(a)).multiplyScalar(arm));
  const angles = [0, 0.2, 0.4, 0.6, 0.8, 1].map((p) => {
    const sp = solveBody(model, goalFor(model, pelvisY, knees, p));
    const wl = skinVertices(model, sp.matrices, legV);
    const gapAt = (a: number) => {
      const r = rollerAt(a);
      let g = Infinity;
      for (let i = 0; i < legV.length; i++) g = Math.min(g, Math.hypot(wl[i * 3 + 1] - r.y, wl[i * 3 + 2] - r.z) - ROLLER.r);
      return g;
    };
    const bend = bendAt(p);
    const nominal = leverAngle(k.clone().addScaledVector(shinDir(bend), along).addScaledVector(shinFront(bend), out).sub(pivot));
    // Turning the lever further up (larger angle) lifts the roller off the shins.
    let lo = nominal - 0.15, hi = nominal + 0.15;
    for (let it = 0; it < 22; it++) {
      const a = (lo + hi) / 2;
      if (gapAt(a) > 0.001) hi = a; else lo = a;
    }
    return hi;
  });
  const f: Fit = {
    pelvisY, knees: knees!, along, out, arm, angle: smoothTable(angles),
    machine: {
      kind: 'extension', pivotY, pivotZ, padR: ROLLER.r, rest: angles[0],
      seatTop: SEAT.top, seatZ0: backZ - 0.02, seatZ1: k.z - 0.115, backAngle: SEAT.back, backZ,
    },
  };
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitLegExtension(model);
  const body = goalFor(model, f.pelvisY, f.knees, p);
  const pivot = new Vector3(0, f.machine.pivotY, f.machine.pivotZ);
  const a = f.angle(p), arm = f.arm;
  return { body, props: { roller: pivot.add(new Vector3(0, -Math.cos(a), Math.sin(a)).multiplyScalar(arm)) } };
}

export const legExtension: Clip = {
  id: 'ex-leg-ext',
  seconds: 3,
  equipment: ['legMachine'],
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: PHASES.bottom, label: 'Knees bent' },
    { until: PHASES.up, label: 'Straightening the legs' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.down, label: 'Lowering slowly' },
  ],
  fov: 30,
  views: {
    // From the left side and in front: the knees' hinge and the thighs on the seat (the lever is on the right).
    threeQuarter: { azimuth: [[20, 60]], elevation: [8, 28], preferElevation: 14, preferAzimuth: [35] },
    side: { azimuth: [[-10, 10]], elevation: [0, 20], preferElevation: 8, preferAzimuth: [0] },
    front: { azimuth: [[70, 110]], elevation: [8, 28], preferElevation: 15, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    const r = frame.props.roller;
    return r ? [r.clone().setX(0.2), r.clone().setX(-0.2)] : [];
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitLegExtension(model);
    return { sample: (t: number) => frameAt(model, extendAt(t)), kit: { legMachine: f.machine } };
  },
};
