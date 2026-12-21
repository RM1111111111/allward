/**
 * Goblet squat with one dumbbell, authored in real 3D (metres).
 *
 * Set-up: one dumbbell held upright against the chest, both hands under its top head (a fist
 * either side of the handle, the head resting on them), elbows pointing down. Feet a little
 * wider than the hips, toes turned out about 20°.
 *
 * One repetition: hips and knees bend together, sitting down between the legs, the knees
 * travelling out over the toes and the elbows passing inside the knees; the chest stays up,
 * so the trunk stays more upright than in a barbell back squat. Down until the hips are a
 * little below the knees, then straight back up. Heels stay down and the back stays flat; the
 * dumbbell stays against the chest.
 *
 * Fitted to the figure when first used: where the dumbbell sits against the chest, the
 * standing height, the depth, how far the trunk leans (so the ankles bend a natural amount at
 * the bottom), and at each depth where the hips must be for the body and dumbbell together to
 * balance over the feet.
 */
import { Matrix4, Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, rigOf, skinVertices, solveBody, type Solved, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, PreparedClip } from '../types';
import { progressAt, regionOf, smoothTable } from './common';
import { BELL } from './overheadTricepsExtension';

export { BELL };
/** Feet: half the distance between the ankles, and how far the toes turn out (radians). */
export const STANCE = { half: 0.19, out: (20 * Math.PI) / 180 };
export const MASS = { body: 80, dumbbell: 20 };
/** Bend of the ankles at the bottom (degrees from standing): the trunk lean is fitted to give it. */
export const ANKLE_BOTTOM = 38;
/** How far the hips go below the knees at the bottom (m). */
export const BELOW_KNEE = 0.05;
/** Each fist's grip line either side of the handle (m), and the gap between the dumbbell's heads and the chest. */
export const GRIP_HALF = 0.058;
export const CHEST_GAP = 0.006;
/** The top of the dumbbell above the shoulder joints (m): just under the chin. */
export const TOP_ABOVE = 0.05;

const X = new Vector3(1, 0, 0);

/** Timing, 4.0 s a repetition: a moment standing, 1.9 s down, a 0.25 s turn at the bottom, 1.5 s up. */
export const PHASES = { top: 0.03, down: 0.505, bottom: 0.57, up: 0.97 };
const KEYS: [number, number, number][] = [
  [PHASES.top, 0, 0], [PHASES.down, 0, 0.985], [PHASES.bottom, 0.985, 1], [PHASES.up, 1, 0], [1, 0, 0],
];
/** How deep the squat is (0 = standing, 1 = the bottom). */
export const depthAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  /** The dumbbell's centre and axis, in the upper back's own (rest model) space. */
  bellRest: Vector3;
  lean: number;
  standY: number;
  bottomY: number;
  z: (p: number) => number;
  /** How far the fists reach past their grip line (m). */
  fistTop: number;
}

const leanAt = (lean: number, p: number) => 0.03 + (lean - 0.03) * p;

function trunk(pelvis: Vector3, lean: number, p: number): BodyGoal {
  const a = leanAt(lean, p);
  const leg = (s: number) => ({
    sole: new Vector3(s * STANCE.half, 0, 0),
    toes: new Vector3(s * Math.sin(STANCE.out), 0, Math.cos(STANCE.out)),
    // Knees track out over the toes.
    knee: new Vector3(s * Math.sin(STANCE.out + 0.08), 0, Math.cos(STANCE.out + 0.08)),
  });
  return {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, a),
    // Flat back, chest up.
    spine: [0, 0, 0, 0.03, 0.05],
    neck: 0.1 - 0.5 * a,
    head: -0.05 * a,
    retract: 0.12,
    depress: 0.02,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.06, pelvis.y + 0.5, 0.25), axis: new Vector3(0, 0, 1), elbow: new Vector3(0, -1, 0), wristBack: 0.1,
    })) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
}

/** The dumbbell for a pose of the trunk: carried against the chest, upright with the trunk. */
function bellFor(model: HumanModel, s: Solved, bellRest: Vector3): { at: Vector3; axis: Vector3 } {
  const R = rigOf(model);
  const M = new Matrix4().fromArray(s.matrices, R.bone.spine01 * 16);
  const at = bellRest.clone().applyMatrix4(M);
  const axis = new Vector3(0, 1, 0).transformDirection(M);
  return { at, axis };
}

/** The hands under the top head, a fist either side of the handle, elbows down. */
function withArms(g: BodyGoal, bell: { at: Vector3; axis: Vector3 }, fistTop: number): BodyGoal {
  const top = bell.at.clone().addScaledVector(bell.axis, BELL.handle / 2 - 0.003 - fistTop);
  const fwd = new Vector3(0, 0, 1).applyQuaternion(g.orient);
  g.arms = [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    const side = new Vector3(s, 0, 0).applyQuaternion(g.orient);
    return {
      grip: top.clone().addScaledVector(side, GRIP_HALF),
      axis: bell.axis.clone().cross(X).normalize(),
      elbow: side.clone().multiplyScalar(0.08).addScaledVector(bell.axis, -1).addScaledVector(fwd, 0.1).normalize(),
      wristBack: 0.12,
      shoulderAim: top.clone().addScaledVector(side, 0.18).addScaledVector(bell.axis, -0.25),
    };
  }) as BodyGoal['arms'];
  return g;
}

export function goalAt(model: HumanModel, f: Pick<Fit, 'bellRest' | 'lean' | 'fistTop'>, pelvis: Vector3, p: number) {
  const g = trunk(pelvis, f.lean, p);
  const bell = bellFor(model, solveBody(model, g), f.bellRest);
  withArms(g, bell, f.fistTop);
  // Each fist's grip line square to its forearm (no bend at the wrist across it).
  const s = solveBody(model, g);
  g.arms.forEach((a, i) => {
    const sd = i ? '.R' : '.L';
    const df = s.joints['wrist' + sd].clone().sub(s.joints['elbow' + sd]).normalize();
    a.axis = df.cross(X).normalize();
  });
  return { goal: g, bell };
}

export function midFeet(s: Solved): Vector3 {
  const m = s.joints['heel.L'].clone().lerp(s.joints['toe.L'], 0.45).add(s.joints['heel.R'].clone().lerp(s.joints['toe.R'], 0.45)).multiplyScalar(0.5);
  m.y = 0;
  return m;
}

export function systemCentre(s: Solved, bell: Vector3): Vector3 {
  return centreOfMass(s).multiplyScalar(MASS.body).addScaledVector(bell, MASS.dumbbell).multiplyScalar(1 / (MASS.body + MASS.dumbbell));
}

/** How far a point is outside the dumbbell (its heads and handle; negative inside). */
export function bellClearance(p: Vector3, at: Vector3, axis: Vector3): number {
  const v = p.clone().sub(at);
  const u = Math.abs(v.dot(axis)), r = v.addScaledVector(axis, -v.dot(axis)).length();
  const a0 = BELL.handle / 2, a1 = a0 + BELL.headW;
  const du = u < a0 ? a0 - u : u > a1 ? u - a1 : -Math.min(u - a0, a1 - u);
  const dr = r - BELL.headR;
  const head = du < 0 && dr < 0 ? Math.max(du, dr) : Math.hypot(Math.max(du, 0), Math.max(dr, 0));
  const handle = u <= a0 ? r - 0.016 : Math.hypot(u - a0, Math.max(r - 0.016, 0));
  return Math.min(head, handle);
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitGobletSquat(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const shC = R.lm('shoulderC');
  // The front of the chest and the chin/neck, where the dumbbell's heads must not press in.
  const front = regionOf(model, (x, y, z) => Math.abs(x) < 1.4 && y > shC.y - 3.2 && y < shC.y + 3.5 && z > 0.3);
  const f: Fit = { bellRest: new Vector3(0, shC.y - 1.3, 2.2), lean: 0.4, standY: 0.95, bottomY: 0.5, z: () => 0, fistTop: 0.045 };

  // 1. Where the dumbbell sits: its top head's top a little below the collarbones, its heads
  //    just touching the chest.
  for (let it = 0; it < 3; it++) {
    const { goal, bell } = goalAt(model, f, new Vector3(0, 0.95, 0), 0);
    const s = solveBody(model, goal);
    const w = skinVertices(model, s.matrices, front);
    const topY = (s.joints['shoulder.L'].y + s.joints['shoulder.R'].y) / 2 + TOP_ABOVE;
    const want = bell.at.clone().addScaledVector(bell.axis, topY - BELL.handle / 2 - BELL.headW - bell.at.y);
    // Bring it back until its heads are CHEST_GAP from the skin.
    const pts = Array.from({ length: front.length }, (_, j) => new Vector3(w[j * 3], w[j * 3 + 1], w[j * 3 + 2]));
    const gap = (z: number) => {
      const at = want.clone().setZ(z);
      let m = Infinity;
      for (const q of pts) m = Math.min(m, bellClearance(q, at, bell.axis));
      return m;
    };
    let zlo = want.z - 0.4, zhi = want.z + 0.4;
    for (let k = 0; k < 24; k++) { const z = (zlo + zhi) / 2; if (gap(z) < CHEST_GAP) zlo = z; else zhi = z; }
    want.z = zhi;
    const M = new Matrix4().fromArray(s.matrices, R.bone.spine01 * 16);
    f.bellRest.copy(want.applyMatrix4(M.clone().invert()));
    // The fists' reach past the grip line, up the dumbbell (those under its head).
    const hand = verticesOf(model, ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + '.L']), 0.1);
    const wh = skinVertices(model, s.matrices, hand);
    let top = 0;
    for (let j = 0; j < hand.length; j++) {
      const q = new Vector3(wh[j * 3], wh[j * 3 + 1], wh[j * 3 + 2]);
      const off = q.clone().sub(bell.at), u = off.dot(bell.axis);
      if (off.addScaledVector(bell.axis, -u).length() > BELL.headR) continue;
      top = Math.max(top, q.sub(goal.arms[0].grip).dot(bell.axis));
    }
    f.fistTop = top;
  }

  const balance = (pelvis: Vector3, p: number) => {
    for (let i = 0; i < 5; i++) {
      const { goal, bell } = goalAt(model, f, pelvis, p);
      const s = solveBody(model, goal);
      pelvis.z += midFeet(s).z - systemCentre(s, bell.at).z;
    }
    return pelvis;
  };
  const standing = () => {
    let lo = 0.7, hi = 1.2;
    for (let it = 0; it < 18; it++) {
      const y = (lo + hi) / 2;
      const s = solveBody(model, goalAt(model, f, balance(new Vector3(0, y, 0), 0), 0).goal);
      if (s.knee[0] > 5) lo = y; else hi = y;
    }
    return lo;
  };
  const bottom = () => {
    let lo = 0.25, hi = 0.9, s: Solved | undefined;
    for (let it = 0; it < 18; it++) {
      const y = (lo + hi) / 2;
      s = solveBody(model, goalAt(model, f, balance(new Vector3(0, y, 0), 1), 1).goal);
      const thigh = (s.joints['hip.L'].y + s.joints['hip.R'].y - s.joints['knee.L'].y - s.joints['knee.R'].y) / 2;
      if (thigh > -BELOW_KNEE) hi = y; else lo = y;
    }
    return { y: hi, s: s! };
  };
  let lo = 0.1, hi = 1.0;
  for (let it = 0; it < 12; it++) {
    f.lean = (lo + hi) / 2;
    if (bottom().s.ankle[0] > ANKLE_BOTTOM) lo = f.lean; else hi = f.lean;
  }
  f.lean = (lo + hi) / 2;
  f.standY = standing();
  f.bottomY = bottom().y;
  const yAt = (p: number) => f.standY + (f.bottomY - f.standY) * p;
  const STEPS = 10;
  f.z = smoothTable(Array.from({ length: STEPS + 1 }, (_, j) => balance(new Vector3(0, yAt(j / STEPS), 0), j / STEPS).z));
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitGobletSquat(model);
  const y = f.standY + (f.bottomY - f.standY) * p;
  const { goal, bell } = goalAt(model, f, new Vector3(0, y, f.z(p)), p);
  return { body: goal, props: { dumbbells: [bell] } };
}

export const gobletSquat: Clip = {
  id: 'ex-goblet',
  seconds: 4,
  equipment: ['dumbbells'],
  kit: { dumbbell: BELL },
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: PHASES.top, label: 'Standing tall' },
    { until: PHASES.down, label: 'Sitting down' },
    { until: PHASES.bottom, label: 'Bottom' },
    { until: PHASES.up, label: 'Driving up' },
    { until: 1, label: 'Standing tall' },
  ],
  fov: 30,
  views: {
    // In front and to one side: hips, knees and ankles bend in full view, the dumbbell at the chest.
    threeQuarter: { azimuth: [[25, 60]], elevation: [5, 30], preferElevation: 14, preferAzimuth: [40] },
    side: { azimuth: [[-10, 10]], elevation: [0, 20], preferElevation: 8, preferAzimuth: [0] },
    front: { azimuth: [[75, 105]], elevation: [5, 25], preferElevation: 12, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    const pts: Vector3[] = [];
    for (const d of frame.props.dumbbells ?? []) for (const s of [-1, 1]) pts.push(d.at.clone().addScaledVector(d.axis, s * (BELL.handle / 2 + BELL.headW)));
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    fitGobletSquat(model);
    return { sample: (t: number) => frameAt(model, depthAt(t)) };
  },
};
