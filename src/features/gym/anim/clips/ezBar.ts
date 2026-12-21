/**
 * An EZ curl bar (metres): a short bar whose shaft bends in a shallow W, so the hands hold it
 * on angled sections, turned part way from palms-up (or palms-down) towards palms-in, which
 * is easier on the wrists. Used by the skull crusher and the preacher curl.
 *
 * The bar's own frame: x along the bar; `w` the direction the bends rise towards (at right
 * angles to x). A clip places it with its middle `at` and the world direction of `w`.
 */
import { Vector3 } from 'three';

/** Shaft and sleeves: 1.2 m long, 28 mm shaft, inner collars ±0.39 m, small plates. */
export const EZ = { half: 0.6, r: 0.014, sleeveR: 0.025, collar: 0.39, plateR: 0.15, plateT: 0.032 };

/**
 * The shaft's centre line for x ≥ 0 (mirrored for x < 0), as (x, w) points from the middle out:
 * a short straight middle, the inner (close) grip angling up, the outer (wide) grip angling
 * back down, then straight to the collar.
 */
export const EZ_LINE: readonly [number, number][] = [[0, 0], [0.065, 0], [0.175, 0.035], [0.285, 0], [EZ.collar, 0]];

export type EzGrip = 'inner' | 'outer';

/**
 * For the left hand (x > 0): the point on the grip section where the middle of the hand goes
 * (bar frame), `along` of the way from its inner end to its outer end, and the section's
 * direction from its inner end to its outer end. The right hand mirrors x.
 */
export function ezSection(grip: EzGrip, along = 0.5): { mid: [number, number]; out: [number, number] } {
  const [a, b] = grip === 'inner' ? [EZ_LINE[1], EZ_LINE[2]] : [EZ_LINE[2], EZ_LINE[3]];
  const dx = b[0] - a[0], dw = b[1] - a[1], n = Math.hypot(dx, dw);
  return { mid: [a[0] + dx * along, a[1] + dw * along], out: [dx / n, dw / n] };
}

/** World position of a point given in the bar's frame. */
export function ezPoint(at: Vector3, w: Vector3, x: number, ww: number): Vector3 {
  return at.clone().add(new Vector3(x, 0, 0)).addScaledVector(w, ww);
}

/** How far a point is outside the shaft (m; negative inside). Sleeves and plates are not included. */
export function ezClearance(p: Vector3, at: Vector3, w: Vector3): number {
  const d = p.clone().sub(at);
  const x = d.x, ww = d.dot(w);
  // The third direction, at right angles to both.
  const n = new Vector3(1, 0, 0).cross(w).normalize();
  const nn = d.dot(n);
  const ax = Math.abs(x);
  if (ax > EZ.collar) return Infinity;
  let best = Infinity;
  for (let i = 0; i + 1 < EZ_LINE.length; i++) {
    const [x0, w0] = EZ_LINE[i], [x1, w1] = EZ_LINE[i + 1];
    const ex = x1 - x0, ew = w1 - w0;
    const t = Math.max(0, Math.min(1, ((ax - x0) * ex + (ww - w0) * ew) / (ex * ex + ew * ew)));
    best = Math.min(best, Math.hypot(ax - (x0 + ex * t), ww - (w0 + ew * t), nn));
  }
  return best - EZ.r;
}
