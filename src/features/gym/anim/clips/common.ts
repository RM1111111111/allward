/**
 * Helpers shared by the exercise clips: easing, body regions picked by their rest
 * position, contact measurements on the skinned mesh, and smooth lookup tables for
 * values a clip fits once per figure.
 */
import type { HumanModel } from '../../human/humanData';
import { skinVertices, type Solved } from '../rig';

export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Smootherstep: 0 → 1 with zero speed and acceleration at both ends. */
export const smoother = (x: number) => { const t = clamp(x, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };

/** Vertices whose rest position (model units: x left, y up, z forward) passes the test. */
export function regionOf(model: HumanModel, test: (x: number, y: number, z: number) => boolean): Uint32Array {
  const P = model.positions, out: number[] = [];
  for (let v = 0; v < model.vertices; v++) if (test(P[v * 3], P[v * 3 + 1], P[v * 3 + 2])) out.push(v);
  return Uint32Array.from(out);
}

/** The lowest skinned point (y) of these vertices, among those the filter accepts (by world x, z). */
export function lowest(model: HumanModel, s: Solved, verts: Uint32Array, over: (x: number, z: number) => boolean = () => true): number {
  const w = skinVertices(model, s.matrices, verts);
  let low = Infinity;
  for (let i = 0; i < verts.length; i++) {
    const y = w[i * 3 + 1];
    if (y < low && over(w[i * 3], w[i * 3 + 2])) low = y;
  }
  return low;
}

/**
 * A smooth curve through values fitted at evenly spaced points of 0–1 (Catmull–Rom), for
 * reading in-between poses without the corners linear interpolation would leave.
 */
export function smoothTable(values: number[]): (u: number) => number {
  const n = values.length - 1;
  return (u: number) => {
    const x = clamp(u, 0, 1) * n;
    const i = Math.min(n - 1, Math.floor(x)), f = x - i;
    // Past the ends, carry on in a straight line (a better end slope than repeating the last value).
    const p1 = values[i], p2 = values[i + 1];
    const p0 = i > 0 ? values[i - 1] : 2 * p1 - p2, p3 = i + 2 <= n ? values[i + 2] : 2 * p2 - p1;
    return 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
  };
}

/** A repetition's progress (0 = start position, 1 = the far end) through phases given as [until, from, to] keys. */
export function progressAt(t: number, keys: [number, number, number][]): number {
  const u = ((t % 1) + 1) % 1;
  let start = 0;
  for (const [until, from, to] of keys) {
    if (u < until) return from + (to - from) * smoother((u - start) / (until - start));
    start = until;
  }
  return keys[keys.length - 1][2];
}
