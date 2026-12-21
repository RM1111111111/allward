/**
 * Standing barbell curl, authored in real 3D (metres).
 *
 * Set-up: standing tall, feet hip-width, an Olympic bar held underhand (palms forward) at
 * about shoulder width, arms hanging so the bar rests just in front of the thighs.
 *
 * One repetition: the elbows stay still by the sides while the forearms swing up round them,
 * bringing the bar up in front of the shoulders; a short squeeze, then a slower lowering to
 * almost-straight arms. One rigid bar: both hands stay on it at a fixed width, so the bar
 * stays level and square the whole way. No swinging and no leaning back.
 *
 * Fitted to the figure when first used: knees almost straight; the upper arms tipped forward
 * just enough that the bar clears the thighs at the bottom; the body placed so that, with the
 * bar, it balances over the middle of the feet across the curl.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, gripAt, rigOf, skinVertices, solveBody, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, PreparedClip } from '../types';
import { BAR } from './benchPress';
import { midFeet } from './dumbbellCurl';
import { centreOfMass } from '../rig';
import { progressAt } from './common';

/** Masses (kg) for balance: the lifter and the loaded bar. */
export const MASS = { body: 80, bar: 30 };
/** Feet: half the distance between them, toes turned out a little. */
export const FEET = { half: 0.12, out: 0.1 };
/** Elbow bend at the bottom and the top (degrees). */
export const ELBOW = { bottom: 12, top: 125 };
/** The wrists' distance from the middle along the bar (m): hands about shoulder width. */
export const WRIST_X = 0.215;
/** How far the bar stays off the front of the thighs at the bottom (m). */
export const THIGH_GAP = 0.012;

const X = new Vector3(1, 0, 0);

/** Timing, 3.5 s a repetition: a moment at the bottom, 1.0 s up, a 0.3 s squeeze, 2.0 s down. */
export const PHASES = { bottom: 0.03, up: 0.32, squeeze: 0.41, down: 1 };
const KEYS: [number, number, number][] = [[PHASES.bottom, 0, 0], [PHASES.up, 0, 0.97], [PHASES.squeeze, 0.97, 1], [PHASES.down, 1, 0]];
export const curlAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  pelvisY: number;
  /** How far forward the upper arms hang from vertical (radians), held through the curl. */
  tilt: number;
  /** Balance: where the pelvis stands (z). */
  z: number;
}

/** The upper arm's direction (shoulder → elbow) for a side: down, a little out, tipped forward. */
function upperDir(side: 1 | -1, tilt: number): Vector3 {
  return new Vector3(side * 0.05, -1, 0).normalize().applyAxisAngle(X, -tilt);
}

/**
 * The forearm's direction: swung about the elbow's hinge to this point of the curl, with just
 * enough sideways lean that the wrist stays at its width on the bar.
 */
export function forearmDir(elbow: Vector3, upper: Vector3, side: 1 | -1, p: number, forearm: number): Vector3 {
  const bend = ((ELBOW.bottom + (ELBOW.top - ELBOW.bottom) * p) * Math.PI) / 180;
  const d = upper.clone().applyAxisAngle(X, -bend);
  const a = Math.max(-0.5, Math.min(0.5, (side * WRIST_X - elbow.x) / forearm));
  const yz = Math.hypot(d.y, d.z), k = Math.sqrt(1 - a * a) / yz;
  return new Vector3(a, d.y * k, d.z * k);
}

function goalFor(model: HumanModel, f: Pick<Fit, 'tilt'>, pelvis: Vector3, p: number): BodyGoal {
  const R = rigOf(model);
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
      grip: new Vector3((i ? -1 : 1) * 0.22, pelvis.y - 0.15, 0.1), axis: new Vector3(i ? 1 : -1, 0, 0), elbow: new Vector3(0, 0, -1), wristBack: 0,
      shoulderAim: new Vector3((i ? -1 : 1) * 0.22, pelvis.y + 0.2, 0),
    })) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
  for (let it = 0; it < 3; it++) {
    const s = solveBody(model, g);
    const grips = [0, 1].map((i) => {
      const side = (i === 0 ? 1 : -1) as 1 | -1;
      const sh = s.joints[i === 0 ? 'shoulder.L' : 'shoulder.R'];
      const up = upperDir(side, f.tilt);
      const elbow = sh.clone().add(up.clone().multiplyScalar(R.len.upperArm));
      const df = forearmDir(elbow, up, side, p, R.len.forearm);
      const wrist = elbow.clone().add(df.clone().multiplyScalar(R.len.forearm));
      // Underhand on the bar: the bar runs straight across the palms.
      const goal = { axis: new Vector3(-side, 0, 0), elbow: elbow.clone().sub(sh), wristBack: 0.06, shoulderAim: elbow };
      return { ...goal, grip: gripAt(model, i as 0 | 1, wrist, df, goal) };
    });
    // One rigid bar: both hands on the same line across, level and square.
    const y = (grips[0].grip.y + grips[1].grip.y) / 2, z = (grips[0].grip.z + grips[1].grip.z) / 2;
    for (const a of grips) { a.grip.y = y; a.grip.z = z; }
    g.arms = grips as BodyGoal['arms'];
  }
  return g;
}

/** The bar's centre: between the hands. */
const barOf = (g: BodyGoal) => new Vector3(0, g.arms[0].grip.y, g.arms[0].grip.z);

/** The front of the thighs, between hip and knee (rest units). */
const thighFront = (model: HumanModel) => {
  const out: number[] = [];
  for (let v = 0; v < model.vertices; v++) {
    const x = model.positions[v * 3], y = model.positions[v * 3 + 1], z = model.positions[v * 3 + 2];
    if (Math.abs(x) < 2.4 && y < 1.5 && y > -3.6 && z > 0) out.push(v);
  }
  return Uint32Array.from(out);
};

/** The bar's clearance from the thighs (m; negative = inside). */
export function thighClearance(model: HumanModel, g: BodyGoal, verts: Uint32Array): number {
  const s = solveBody(model, g), w = skinVertices(model, s.matrices, verts), bar = barOf(g);
  let m = Infinity;
  for (let j = 0; j < verts.length; j++) {
    if (Math.abs(w[j * 3]) > WRIST_X - 0.06) continue;
    m = Math.min(m, Math.hypot(w[j * 3 + 1] - bar.y, w[j * 3 + 2] - bar.z) - BAR.r);
  }
  return m;
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitBarbellCurl(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const f: Fit = { pelvisY: 0.95, tilt: 0.05, z: 0 };
  let lo = 0.7, hi = 1.2;
  for (let it = 0; it < 20; it++) {
    const y = (lo + hi) / 2;
    if (solveBody(model, goalFor(model, f, new Vector3(0, y, 0), 0)).knee[0] > 4) lo = y; else hi = y;
  }
  f.pelvisY = lo;
  // Tip the upper arms forward until the bar just clears the thighs at the bottom.
  const thighs = thighFront(model);
  let tlo = 0, thi = 0.45;
  for (let it = 0; it < 16; it++) {
    f.tilt = (tlo + thi) / 2;
    if (thighClearance(model, goalFor(model, f, new Vector3(0, f.pelvisY, 0), 0), thighs) < THIGH_GAP) tlo = f.tilt; else thi = f.tilt;
  }
  f.tilt = thi;
  // Balance over the middle of the feet across the curl, with the bar.
  const STEPS = 6;
  for (let it = 0; it < 4; it++) {
    let off = 0;
    for (let j = 0; j <= STEPS; j++) {
      const g = goalFor(model, f, new Vector3(0, f.pelvisY, f.z), j / STEPS);
      const s = solveBody(model, g);
      off += midFeet(s).z - systemCentre(s, barOf(g)).z;
    }
    f.z += off / (STEPS + 1);
  }
  fitCache.set(model, f);
  return f;
}

/** The centre of mass of the lifter and the bar. */
export function systemCentre(s: ReturnType<typeof solveBody>, bar: Vector3): Vector3 {
  return centreOfMass(s).multiplyScalar(MASS.body).add(bar.clone().multiplyScalar(MASS.bar)).multiplyScalar(1 / (MASS.body + MASS.bar));
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitBarbellCurl(model);
  const body = goalFor(model, f, new Vector3(0, f.pelvisY, f.z), p);
  return { body, props: { bar: barOf(body) } };
}

/** Hand vertices (for checks). */
export const handVerts = (model: HumanModel) => {
  const R = rigOf(model);
  const n = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((b) => R.bone[b + sd]);
  return verticesOf(model, [...n('.L'), ...n('.R')], 0.1);
};

export const barbellCurl: Clip = {
  id: 'ex-curl',
  seconds: 3.5,
  equipment: ['barbell'],
  aspect: 6 / 5,
  phases: [
    { until: PHASES.bottom, label: 'Arms down' },
    { until: PHASES.up, label: 'Curling' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.down, label: 'Lowering' },
  ],
  fov: 30,
  views: {
    // In front and to one side: the still upper arm and the forearm's arc; the near plate is
    // drawn see-through.
    threeQuarter: { azimuth: [[25, 70]], elevation: [0, 25], preferElevation: 10, preferAzimuth: [45], seeThrough: true },
    side: { azimuth: [[-10, 10]], elevation: [0, 20], preferElevation: 6, preferAzimuth: [0], seeThrough: true },
    front: { azimuth: [[80, 100]], elevation: [0, 20], preferElevation: 6, preferAzimuth: [90] },
  },
  occluders(frame: ClipFrame): Occluder[] {
    const bar = frame.props.bar;
    if (!bar) return [];
    return [1, -1].map((s) => {
      const a = s * (BAR.collar + 0.03), b = s * (BAR.collar + 0.077);
      return { kind: 'cylinderX', x0: Math.min(a, b), x1: Math.max(a, b), y: bar.y, z: bar.z, r: BAR.plateR } as Occluder;
    });
  },
  extent(frame: ClipFrame): Vector3[] {
    const bar = frame.props.bar;
    if (!bar) return [];
    const pts: Vector3[] = [];
    for (const s of [-1, 1]) {
      pts.push(new Vector3(s * BAR.half, bar.y, bar.z));
      for (const [dy, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pts.push(new Vector3(s * (BAR.collar + 0.077), bar.y + dy * BAR.plateR, bar.z + dz * BAR.plateR));
    }
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    fitBarbellCurl(model);
    return { sample: (t: number) => frameAt(model, curlAt(t)) };
  },
};
