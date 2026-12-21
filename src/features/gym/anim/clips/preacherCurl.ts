/**
 * Preacher curl with an EZ bar, authored in real 3D (metres).
 *
 * Set-up: sitting on a preacher bench, leaning in a little so the armpits sit at the top of the
 * sloping arm pad and the backs of the upper arms lie flat on it, feet planted. Underhand grip
 * on the EZ bar's wide (outer) angled sections, about shoulder-width.
 *
 * One repetition: the upper arms stay on the pad; only the elbows move, curling the bar from
 * almost straight arms up until the forearms are close to vertical, a short squeeze, then a
 * slow lowering (slower than the lift) back to almost straight — never a hard lock.
 *
 * The bench is placed to suit the figure when first used: the pad's surface is set under the
 * upper arms where their backs are, and its top edge just below the armpits.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, gripAt, rigOf, skinVertices, solveBody, type Solved, verticesOf } from '../rig';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { curlAt, PHASES } from './dumbbellCurl';
import { EZ, ezSection } from './ezBar';

export { PHASES, curlAt };
/** The arm pad's slope: the upper arms run down and forward at this angle from vertical. */
export const PAD_ANGLE = (52 * Math.PI) / 180;
/** Elbow bend at the bottom (almost straight) and the top (forearms near vertical), degrees. */
export const ELBOW = { bottom: 9, top: 118 };
/** Forward lean of the trunk (radians) and the seat. */
const LEAN = 0.16;
export const SEAT = { top: 0.6, z: 0 };
/** The upper arms angle in a little towards the middle of the pad. */
const UPPER_IN = 0.06;
/** The hand sits in the middle of the wide (outer) angled section. */
export const SECTION = ezSection('outer', 0.3);
const X = new Vector3(1, 0, 0);

interface Fit { pelvis: Vector3; pad: NonNullable<KitLayout['preacher']> }

const up = (s: number) => new Vector3(-s * UPPER_IN, -Math.cos(PAD_ANGLE), Math.sin(PAD_ANGLE)).normalize();
/** The pad's surface normal (out of the pad, towards the arms). */
export const PAD_N = new Vector3(0, Math.sin(PAD_ANGLE), Math.cos(PAD_ANGLE));

function bodyAt(pelvis: Vector3, arms: BodyGoal['arms']): BodyGoal {
  const leg = (s: number) => ({
    sole: new Vector3(s * 0.24, 0, pelvis.z + 0.5),
    toes: new Vector3(s * 0.25, 0, 1),
    knee: new Vector3(s * 0.25, 0.2, 1).normalize(),
  });
  return {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, LEAN),
    spine: [-0.03, -0.03, -0.02, 0, 0],
    neck: 0.12,
    head: 0.05,
    retract: 0.02,
    depress: 0.04,
    arms,
    legs: [leg(1), leg(-1)],
  };
}

/** One arm: upper arm on the pad, the forearm bent `bend` degrees off its line, leaning out by `lean`. */
function armAt(model: HumanModel, i: 0 | 1, shoulder: Vector3, bend: number, lean: number) {
  const R = rigOf(model);
  const s = i === 0 ? 1 : -1;
  const u = up(s);
  const elbow = shoulder.clone().addScaledVector(u, R.len.upperArm);
  const b = (bend * Math.PI) / 180;
  // The forearm folds up, away from the pad: in the plane of the upper arm and the pad's normal.
  const df = u.clone().multiplyScalar(Math.cos(b)).addScaledVector(PAD_N, Math.sin(b)).add(new Vector3(s * lean, 0, 0)).normalize();
  // The bar's bends rise towards the backs of the hands (away from the palms, which face the forearm's fold).
  const palm = PAD_N.clone().multiplyScalar(Math.cos(b)).addScaledVector(u, -Math.sin(b)).normalize();
  const w = palm.clone().negate();
  w.x = 0;
  w.normalize();
  // Underhand on the angled section: the thumb points out along it, turned part way towards neutral.
  const axis = new Vector3(s * SECTION.out[0], 0, 0).addScaledVector(w, SECTION.out[1]).normalize();
  const wrist = elbow.clone().addScaledVector(df, R.len.forearm);
  const reach = wrist.clone().sub(shoulder).normalize();
  const off = elbow.clone().sub(shoulder);
  const pole0 = off.sub(reach.clone().multiplyScalar(off.dot(reach)));
  // Near straight the elbow's direction is set by the pad: its point faces into the pad.
  const pole = pole0.lengthSq() > 1e-4 ? pole0.normalize() : PAD_N.clone().negate();
  const goal = { axis, elbow: pole, wristBack: 0.05, shoulderAim: elbow };
  return { goal: { ...goal, grip: gripAt(model, i, wrist, df, goal) }, w };
}

function armsAt(model: HumanModel, shoulders: [Vector3, Vector3], bend: number): { arms: BodyGoal['arms']; w: Vector3 } {
  let lo = -0.4, hi = 0.4;
  for (let it = 0; it < 22; it++) {
    const k = (lo + hi) / 2;
    if (armAt(model, 0, shoulders[0], bend, k).goal.grip.x < SECTION.mid[0]) lo = k; else hi = k;
  }
  const k = (lo + hi) / 2;
  const L = armAt(model, 0, shoulders[0], bend, k), Rr = armAt(model, 1, shoulders[1], bend, k);
  return { arms: [L.goal, Rr.goal] as BodyGoal['arms'], w: L.w };
}

const bendAt = (p: number) => ELBOW.bottom + (ELBOW.top - ELBOW.bottom) * p;

function frameFor(model: HumanModel, pelvis: Vector3, p: number): ClipFrame {
  const guess: [Vector3, Vector3] = [new Vector3(0.2, pelvis.y + 0.5, pelvis.z + 0.1), new Vector3(-0.2, pelvis.y + 0.5, pelvis.z + 0.1)];
  let a = armsAt(model, guess, bendAt(p));
  const body = bodyAt(pelvis, a.arms);
  for (let it = 0; it < 3; it++) {
    const s = solveBody(model, body);
    a = armsAt(model, [s.joints['shoulder.L'], s.joints['shoulder.R']], bendAt(p));
    body.arms = a.arms;
  }
  const g = body.arms[0].grip;
  const at = g.clone().addScaledVector(X, -SECTION.mid[0]).addScaledVector(a.w, -SECTION.mid[1]);
  at.x = 0;
  return { body, props: { ez: { at, w: a.w } } };
}

const fitCache = new WeakMap<HumanModel, Fit>();

/** Hips and thighs, by rest position (dm): what sits on the seat. */
function lowerBody(model: HumanModel): Uint32Array {
  const out: number[] = [];
  const P = model.positions;
  for (let v = 0; v < model.vertices; v++) if (P[v * 3 + 1] > -2 && P[v * 3 + 1] < 3.2) out.push(v);
  return Uint32Array.from(out);
}

export function fitPreacher(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  // Sit on the seat: lower the pelvis until the body (glutes and thighs) rests on its top.
  const pelvis = new Vector3(0, SEAT.top + 0.12, SEAT.z);
  const gv = lowerBody(model);
  for (let it = 0; it < 5; it++) {
    const s = solveBody(model, frameFor(model, pelvis, 0).body);
    const w = skinVertices(model, s.matrices, gv);
    let low = Infinity;
    for (let i = 0; i < gv.length; i++) {
      if (Math.abs(w[i * 3]) < 0.17 && Math.abs(w[i * 3 + 2] - SEAT.z) < 0.15) low = Math.min(low, w[i * 3 + 1]);
    }
    pelvis.y += SEAT.top - 0.004 - low;
  }
  // The pad under the upper arms: its surface where the backs of the upper arms are, all through
  // the curl (the arm's flesh changes shape a little as the elbow bends).
  const s = solveBody(model, frameFor(model, pelvis, 0).body);
  const sh = s.joints['shoulder.L'].clone().lerp(s.joints['shoulder.R'], 0.5);
  const upper = verticesOf(model, [R.bone['upperArm.L'], R.bone['upperArm.R']], 0.5);
  let back = Infinity;
  const along = new Vector3(0, -Math.cos(PAD_ANGLE), Math.sin(PAD_ANGLE));
  for (const p of [0, 0.25, 0.5, 0.75, 1]) {
    const w = skinVertices(model, solveBody(model, frameFor(model, pelvis, p).body).matrices, upper);
    for (let i = 0; i < upper.length; i++) {
      const d = new Vector3(w[i * 3], w[i * 3 + 1], w[i * 3 + 2]).sub(sh);
      // Only the part of the upper arm along the pad (not the shoulder cap).
      const u = d.dot(along);
      if (u > 0.1 && u < R.len.upperArm + 0.06) back = Math.min(back, d.dot(PAD_N));
    }
  }
  // The top edge: a little down the arm from the shoulder, below the armpit, and low enough that
  // the chest rests against the pad's back without pressing into it.
  const arms = new Set(Array.from(verticesOf(model, ['upperArm', 'forearm', 'hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb']
    .flatMap((n) => [R.bone[n + '.L'], R.bone[n + '.R']]), 0.3)));
  const trunk = Uint32Array.from(Array.from({ length: model.vertices }, (_, v) => v).filter((v) => !arms.has(v)));
  const wt = skinVertices(model, s.matrices, trunk);
  const padAt = (down: number) => {
    const topEdge = sh.clone().addScaledVector(PAD_N, back + 0.004).addScaledVector(along, down);
    return {
      seatTop: SEAT.top, seatZ: SEAT.z, top: [topEdge.y, topEdge.z] as [number, number], angle: PAD_ANGLE,
      len: R.len.upperArm + 0.1 - down, width: 0.56, thick: 0.08,
    };
  };
  const trunkIn = (pad: Fit['pad']) => {
    let m = Infinity;
    for (let i = 0; i < trunk.length; i++) m = Math.min(m, outsidePad(pad, new Vector3(wt[i * 3], wt[i * 3 + 1], wt[i * 3 + 2])));
    return m;
  };
  let lo = 0.05, hi = 0.2;
  for (let it = 0; it < 14; it++) {
    const d = (lo + hi) / 2;
    if (trunkIn(padAt(d)) < 0.003) lo = d; else hi = d;
  }
  const pad = padAt(hi);
  const f: Fit = { pelvis, pad };
  fitCache.set(model, f);
  return f;
}

/** How far a point is outside the arm pad (negative inside). */
export function outsidePad(pad: Fit['pad'], p: Vector3): number {
  const along = new Vector3(0, -Math.cos(pad.angle), Math.sin(pad.angle));
  const n = new Vector3(0, Math.sin(pad.angle), Math.cos(pad.angle));
  const d = p.clone().sub(new Vector3(0, pad.top[0], pad.top[1]));
  const dx = Math.abs(p.x) - pad.width / 2, h = d.dot(n), u = d.dot(along);
  if (dx < 0 && h < 0 && h > -pad.thick && u > 0 && u < pad.len) return Math.max(dx, h, -pad.thick - h, -u, u - pad.len);
  return 1;
}

/** The pose and bar at this point of the curl (0 = arms almost straight, 1 = top). */
export function frameAt(model: HumanModel, p: number): ClipFrame {
  return frameFor(model, fitPreacher(model).pelvis, p);
}

export const upperArmLine = (s: Solved, sd: '.L' | '.R') => s.joints['elbow' + sd].clone().sub(s.joints['shoulder' + sd]);

export const preacherCurl: Clip = {
  id: 'ex-preacher',
  seconds: 3.6,
  equipment: ['preacherBench', 'ezBar'],
  aspect: 6 / 5,
  phases: [
    { until: PHASES.bottom, label: 'Arms down' },
    { until: PHASES.up, label: 'Curling' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.down, label: 'Lowering' },
  ],
  fov: 30,
  views: {
    // From the side the elbows' bend is plain; three-quarters from the front, the pad and bar are clear.
    threeQuarter: { azimuth: [[25, 60], [120, 155]], elevation: [8, 32], preferElevation: 16, preferAzimuth: [45, 135] },
    side: { azimuth: [[-10, 10], [170, 190]], elevation: [0, 22], preferElevation: 8, preferAzimuth: [0, 180], seeThrough: true },
    front: { azimuth: [[75, 105]], elevation: [5, 35], preferElevation: 18, preferAzimuth: [90] },
  },
  occluders: () => [],
  extent(frame: ClipFrame): Vector3[] {
    const pts: Vector3[] = [];
    const ez = frame.props.ez;
    if (ez) {
      for (const s of [-1, 1]) for (const dy of [-1, 1]) for (const dz of [-1, 1]) {
        pts.push(new Vector3(s * EZ.half, ez.at.y + dy * EZ.plateR, ez.at.z + dz * EZ.plateR));
      }
    }
    for (const s of [-1, 1]) pts.push(new Vector3(s * 0.25, 0, SEAT.z), new Vector3(s * 0.25, 0, SEAT.z + 0.75));
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitPreacher(model);
    return { sample: (t: number) => frameAt(model, curlAt(t)), kit: { preacher: f.pad } };
  },
};
