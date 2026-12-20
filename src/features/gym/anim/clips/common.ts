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

/**
 * Solves a small square system r(u) = 0: Newton's method with a numerical Jacobian, damped
 * (least squares with a small ridge) so a step stays sensible where a condition stops responding
 * for a moment, as when a limb reaches full stretch.
 */
export function newton(n: number, u0: number[], res: (u: number[]) => number[], maxStep = 0.08): { u: number[]; err: number } {
  let u = [...u0];
  let r = res(u);
  for (let it = 0; it < 30; it++) {
    if (Math.max(...r.map(Math.abs)) < 5e-5) break;
    // J[i][k] = d r_i / d u_k
    const J = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let k = 0; k < n; k++) {
      const v = [...u]; v[k] += 1e-3;
      const rv = res(v);
      for (let i = 0; i < n; i++) J[i][k] = (rv[i] - r[i]) / 1e-3;
    }
    // (JᵀJ + λI) du = -Jᵀr, by Gaussian elimination with partial pivoting.
    const A = Array.from({ length: n }, (_, a) => {
      const row = Array.from({ length: n }, (_, b) => J.reduce((m, Ji) => m + Ji[a] * Ji[b], 0) + (a === b ? 1e-6 : 0));
      return [...row, -J.reduce((m, Ji, i) => m + Ji[a] * r[i], 0)];
    });
    for (let c = 0; c < n; c++) {
      let piv = c;
      for (let i = c + 1; i < n; i++) if (Math.abs(A[i][c]) > Math.abs(A[piv][c])) piv = i;
      [A[c], A[piv]] = [A[piv], A[c]];
      for (let i = c + 1; i < n; i++) {
        const m = A[i][c] / A[c][c];
        for (let j = c; j <= n; j++) A[i][j] -= m * A[c][j];
      }
    }
    const du = new Array<number>(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let sum = A[i][n];
      for (let j = i + 1; j < n; j++) sum -= A[i][j] * du[j];
      du[i] = sum / A[i][i];
    }
    const scale = Math.min(1, maxStep / Math.max(...du.map(Math.abs)));
    // Take the step, halving it until it helps.
    let best = Infinity, next = u, rNext = r;
    for (let h = scale; h > scale / 64; h /= 2) {
      const v = u.map((x, k) => x + du[k] * h), rv = res(v);
      const e = Math.max(...rv.map(Math.abs));
      if (e < best) { best = e; next = v; rNext = rv; }
      if (e < Math.max(...r.map(Math.abs))) break;
    }
    u = next; r = rNext;
  }
  return { u, err: Math.max(...r.map(Math.abs)) };
}
