/**
 * An adjustable bench (metres) and the lifter sitting back on it, shared by the incline
 * presses and the seated dumbbell shoulder press.
 *
 * The bench: a flat seat from the hinge forward (towards +z, where the feet are) and a back pad
 * rising from the hinge towards the head end (−z) at `angle` above horizontal (about 30° for
 * an incline press, about 80° for seated pressing).
 *
 * The lifter sits on the seat with their back and head on the back pad, feet planted on the
 * floor in front. Fitted to the figure when first used: the pelvis is moved until the glutes
 * rest on the seat and the upper back rests on the back pad, then the head nods back onto it.
 */
import { Quaternion, Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, skinVertices, solveBody, type Solved } from '../rig';
import type { KitLayout } from '../types';

export type AdjBench = NonNullable<KitLayout['adjBench']>;

/** The bench at a back angle (radians): seat and back pad sizes, the hinge where they meet. */
export function adjBench(angle: number, extra: Partial<AdjBench> = {}): AdjBench {
  return { angle, seatTop: 0.45, hingeZ: 0, seatLen: 0.38, backLen: 0.86, width: 0.29, thick: 0.08, ...extra };
}

const X = new Vector3(1, 0, 0);
/** The standing figure turned to lie on its back, head towards −z (as on the flat bench). */
const LYING = axisAngle(X, -Math.PI / 2);
const SINK = 0.004;

/** The back pad's surface: a point on it and its normal (pointing out of the pad, towards the lifter). */
export function backPlane(b: AdjBench): { at: Vector3; n: Vector3; along: Vector3 } {
  const along = new Vector3(0, Math.sin(b.angle), -Math.cos(b.angle));
  const n = new Vector3(0, Math.cos(b.angle), Math.sin(b.angle));
  return { at: new Vector3(0, b.seatTop, b.hingeZ), n, along };
}

/** How far a point is outside the bench's pads (negative inside), for contact checks. */
export function outsideBench(b: AdjBench, p: Vector3): number {
  const half = b.width / 2;
  const dx = Math.abs(p.x) - half;
  // The seat: a slab from the hinge forward.
  const sy = p.y - b.seatTop, sz0 = b.hingeZ - p.z, sz1 = p.z - (b.hingeZ + b.seatLen);
  const seat = dx < 0 && sy < 0 && sy > -b.thick && sz0 < 0 && sz1 < 0 ? Math.max(dx, sy, sz0, sz1) : Infinity;
  // The back pad: a slab along its plane.
  const { at, n, along } = backPlane(b);
  const d = p.clone().sub(at), h = d.dot(n), u = d.dot(along);
  const back = dx < 0 && h < 0 && h > -b.thick && u > 0 && u < b.backLen ? Math.max(dx, h, -u, u - b.backLen) : Infinity;
  return Math.min(seat === Infinity ? 1 : seat, back === Infinity ? 1 : back);
}

export interface SeatedFit { pelvis: Vector3; angle: number; neck: number; orient: Quaternion }

const SPINE: BodyGoal['spine'] = [0.05, 0.05, 0.04, 0.08, 0.2];

/** The lifter sitting back on the bench as fitted, holding whatever these arms hold. */
export function seatedGoal(f: SeatedFit, arms: BodyGoal['arms']): BodyGoal {
  // Feet flat on the floor in front of the seat, a little wider than the hips.
  const forward = f.pelvis.z + 0.42 + 0.12 * Math.cos(f.angle);
  const leg = (s: number) => ({
    sole: new Vector3(s * 0.3, 0, forward),
    toes: new Vector3(s * 0.3, 0, 1),
    knee: new Vector3(s * 0.3, 1, 0.4).normalize(),
  });
  return {
    pelvis: f.pelvis.clone(),
    orient: f.orient.clone(),
    spine: SPINE,
    neck: f.neck,
    head: -f.neck * 0.45,
    retract: 0.14,
    depress: 0.06,
    arms,
    legs: [leg(1), leg(-1)],
  };
}

/** Body parts by their rest position (dm), for contact. */
function regions(model: HumanModel) {
  const glutes: number[] = [], back: number[] = [], head: number[] = [];
  const P = model.positions;
  for (let v = 0; v < model.vertices; v++) {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    if (Math.abs(x) > 2.2) continue;
    if (y > 0.4 && y < 3.2 && z < 0) glutes.push(v);
    else if (y > 4.5 && y < 8.4 && z < 0.2 && Math.abs(x) < 2.6) back.push(v);
    else if (y > 8.9 && z < 0.6) head.push(v);
  }
  return { glutes: Uint32Array.from(glutes), back: Uint32Array.from(back), head: Uint32Array.from(head) };
}

/** The lowest of these vertices measured along `n` from `at` (only those over the pad, |x| < half). */
function lowest(model: HumanModel, s: Solved, verts: Uint32Array, at: Vector3, n: Vector3, half: number): number {
  const w = skinVertices(model, s.matrices, verts);
  let low = Infinity;
  for (let i = 0; i < verts.length; i++) {
    if (Math.abs(w[i * 3]) > half) continue;
    low = Math.min(low, (w[i * 3] - at.x) * n.x + (w[i * 3 + 1] - at.y) * n.y + (w[i * 3 + 2] - at.z) * n.z);
  }
  return low;
}

const cache = new Map<string, WeakMap<HumanModel, SeatedFit>>();

/**
 * Fits the seated position for a bench and a set of arms (the arms change how the shoulders
 * sit, a little). `arms` is called with the fit so far, to place the hands for that pose.
 */
export function fitSeated(model: HumanModel, b: AdjBench, key: string, arms: (f: SeatedFit) => BodyGoal['arms']): SeatedFit {
  if (!cache.has(key)) cache.set(key, new WeakMap());
  const hit = cache.get(key)!.get(model);
  if (hit) return hit;
  const reg = regions(model);
  const { at, n } = backPlane(b);
  const seatAt = new Vector3(0, b.seatTop, 0), up = new Vector3(0, 1, 0);
  // Sitting back: the lying figure turned up by the back pad's angle.
  const f: SeatedFit = {
    pelvis: new Vector3(0, b.seatTop + 0.12, b.hingeZ + 0.16), angle: b.angle, neck: 0,
    orient: axisAngle(X, b.angle).multiply(LYING.clone()),
  };
  const half = b.width / 2;
  for (let it = 0; it < 10; it++) {
    const s = solveBody(model, seatedGoal(f, arms(f)));
    // Back onto the pad (along its normal), glutes down onto the seat.
    const gapBack = lowest(model, s, reg.back, at, n, half) - (-SINK);
    const gapSeat = lowest(model, s, reg.glutes, seatAt, up, half) - (-SINK);
    f.pelvis.addScaledVector(n, -gapBack);
    f.pelvis.y -= gapSeat;
  }
  // The head back on the pad: nod until it meets it.
  let lo = -0.8, hi = 0.5;
  for (let it = 0; it < 14; it++) {
    f.neck = (lo + hi) / 2;
    const gap = lowest(model, solveBody(model, seatedGoal(f, arms(f))), reg.head, at, n, half) + SINK;
    // Chin down (positive) lifts the back of the head off the pad.
    if (gap > 0) hi = f.neck; else lo = f.neck;
  }
  cache.get(key)!.set(model, f);
  return f;
}

/** Turns a direction given for the lifter lying flat (chest up, head towards −z) to suit this back angle. */
export const inclined = (angle: number, v: Vector3) => v.clone().applyAxisAngle(X, angle);
