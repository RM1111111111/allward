/**
 * The stationary bike's saddle, shared by its model (equipment.ts), the clip's fit and its tests:
 * a short-nosed, padded saddle, wide at the back under the sit bones.
 *
 * Measured in the saddle's own frame: x across, z forward from its middle, the top at 0.
 */
import { Shape } from 'three';

export const SADDLE = {
  /** The back edge and the nose, from the saddle's middle (m). */
  rear: -0.08, nose: 0.15,
  /** Half the width at its widest (m). */
  halfWidth: 0.072,
  /** The pad's thickness under its flat top, and the rounding round its edge (m). */
  depth: 0.035, bevel: 0.012,
};
/** From the top of the pad to its underside. */
export const SADDLE_THICK = SADDLE.depth + 2 * SADDLE.bevel;

/** The saddle seen from above (x across, the shape's y = forward). */
export function saddleOutline(): Shape {
  const { rear: r, nose: n } = SADDLE, w = SADDLE.halfWidth / 0.09;
  const o = new Shape();
  o.moveTo(0, r);
  o.bezierCurveTo(0.09 * w, r, 0.085 * w, r + 0.09, 0.05 * w, r + 0.14);
  o.bezierCurveTo(0.03 * w, r + 0.17, 0.026 * w, n - 0.03, 0, n);
  o.bezierCurveTo(-0.026 * w, n - 0.03, -0.03 * w, r + 0.17, -0.05 * w, r + 0.14);
  o.bezierCurveTo(-0.085 * w, r + 0.09, -0.09 * w, r, 0, r);
  return o;
}

const POINTS = saddleOutline().getPoints(96);

/** Half the saddle's width at `z` forward of its middle, edge rounding included; -1 off its ends. */
export function saddleHalf(z: number): number {
  if (z < SADDLE.rear - SADDLE.bevel || z > SADDLE.nose + SADDLE.bevel) return -1;
  const zc = Math.min(SADDLE.nose, Math.max(SADDLE.rear, z));
  let w = 0;
  for (let i = 0; i < POINTS.length - 1; i++) {
    const a = POINTS[i], b = POINTS[i + 1];
    if ((a.y - zc) * (b.y - zc) <= 0 && a.y !== b.y) w = Math.max(w, Math.abs(a.x + ((b.x - a.x) * (zc - a.y)) / (b.y - a.y)));
  }
  return w + SADDLE.bevel;
}

/**
 * How far a point must move to leave the saddle (world m, saddle top at `top`, middle at `z0`),
 * up or sideways, whichever is shorter; null if it is not inside.
 */
export function outOfSaddle(x: number, y: number, z: number, top: number, z0: number): { up: number } | { side: number } | null {
  const hw = saddleHalf(z - z0);
  if (hw < 0 || Math.abs(x) >= hw || y >= top || y <= top - SADDLE_THICK) return null;
  const up = top - y, side = hw - Math.abs(x);
  return up <= side ? { up } : { side: Math.sign(x || 1) * side };
}
