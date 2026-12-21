/**
 * Shared pieces for exercises with a rope on a cable column: where the rope's clip and strands
 * sit for the hands' grips, and where the column stands.
 */
import { Vector3 } from 'three';
import type { BodyGoal } from '../rig';
import type { KitLayout, PropState } from '../types';

/** The pulley's place on a cable column (world, m). */
export const cablePulley = (l: NonNullable<KitLayout['cable']>) => new Vector3(l.x, l.pulleyY, l.z - 0.07);

/** Each strand's length from the clip to the hand (m), and how far the knob sits past the fist. */
export const ROPE = { strand: 0.31, knob: 0.065, entry: 0.035 };

/**
 * The rope for the hands' grips: the clip pulled towards the pulley (the cable is taut), each
 * strand running from it into the fist on the thumb side and out to its knob past the little
 * finger.
 */
export function ropeFor(arms: BodyGoal['arms'], pulley: Vector3): NonNullable<PropState['rope']> {
  const g0 = arms[0].grip, g1 = arms[1].grip;
  const midG = g0.clone().lerp(g1, 0.5);
  const across = g0.clone().sub(g1);
  const half = across.length() / 2;
  across.normalize();
  const toward = pulley.clone().sub(midG);
  toward.sub(across.clone().multiplyScalar(toward.dot(across))).normalize();
  const clip = midG.clone().addScaledVector(toward, Math.sqrt(Math.max(1e-6, ROPE.strand ** 2 - half ** 2)));
  const via = arms.map((a) => a.grip.clone().addScaledVector(a.axis.clone().normalize(), ROPE.entry)) as [Vector3, Vector3];
  const ends = arms.map((a) => a.grip.clone().addScaledVector(a.axis.clone().normalize(), -ROPE.knob)) as [Vector3, Vector3];
  return { clip, via, ends };
}

/** A column placed for a rope's clip positions: its rest length the shortest cable over the movement (less 2 mm, so samples between those given never fall short of it). */
export function columnFor(x: number, z: number, pulleyY: number, clips: Vector3[]): NonNullable<KitLayout['cable']> {
  const l = { x, z, pulleyY, rest: 0 };
  const at = cablePulley(l);
  l.rest = Math.min(...clips.map((c) => at.distanceTo(c))) - 0.002;
  return l;
}
