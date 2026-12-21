/**
 * Dumbbell work on a bench, authored in real 3D (metres): the dumbbell bench press and the
 * dumbbell fly lying flat, the incline dumbbell press on a bench set to about 30°, and the
 * seated dumbbell shoulder press on a bench set almost upright.
 *
 * Set-up: the same flat bench and lying position as the barbell bench press (glutes, upper
 * back and head on the pad, shoulder blades pulled back and down, feet planted), without the
 * rack, a dumbbell in each hand.
 *
 * - Dumbbell bench press: palms towards the feet, the handles in one line across the body.
 *   From straight arms over the shoulders (the dumbbells close but not touching), the elbows
 *   travel down and out at about 45–60° from the body, the forearms upright under the
 *   dumbbells, until the handles are level with the chest; then press back up and in.
 * - Dumbbell fly: palms facing each other, the elbows held softly bent the whole way. The arms
 *   open out to the sides in a wide arc until the dumbbells are about level with the chest (a
 *   stretch across the chest), then hug back up to meet over it.
 *
 * - Incline dumbbell press: as the flat press, on a 30° incline; the dumbbells finish over the
 *   shoulders and come down to the sides of the upper chest.
 * - Seated shoulder press: sitting tall against an almost upright back pad, palms forward,
 *   from the dumbbells at about ear height (elbows under them, a little in front of the trunk)
 *   to straight arms overhead.
 *
 * All use the bench press's timing (a moment at the top, lower slowly, a brief pause, press).
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { type BodyGoal, gripAt, rigOf, skinVertices, solveBody, type Solved, verticesOf } from '../rig';
import type { ViewRange } from '../camera';
import type { CameraAngle, Clip, ClipFrame, EquipmentKind, KitLayout, PreparedClip } from '../types';
import { type AdjBench, adjBench, fitSeated, inclined, seatedGoal } from './adjustableBench';
import { barPhase, fitBench, lyingGoal, PAD, PHASES } from './benchPress';
import { DUMBBELL } from './dumbbellCurl';

/** The bench: the barbell bench's pad, as a plain bench with no rack. */
export const BENCH = { x: 0, z0: PAD.z0, z1: PAD.z1, top: PAD.top, width: PAD.width } satisfies NonNullable<KitLayout['bench']>;
export { DUMBBELL, PHASES };

export type LyingStyle = 'press' | 'fly';

/**
 * One exercise's arm path. `top`: the upper arm's direction from the shoulder at the top, in
 * the world (left arm; x is mirrored for the right). `bottom`: the same at the bottom, given
 * for the lifter lying flat (chest up, head towards −z) and turned with the back pad
 * (`bottomInTrunk`), or in the world. `bend` (the fly): the elbow's bend (degrees) at the top
 * and the bottom; the press keeps the forearms upright instead. `angle`: the back pad's angle
 * (0 = the flat bench).
 */
export interface DumbbellBenchSpec {
  style: LyingStyle; angle: number; top: Vector3; bottom: Vector3; bottomInTrunk: boolean; bend?: [number, number];
}
const deg = Math.PI / 180;
export const SPECS = {
  // The elbows travel out at about 55° from the trunk and drop a little below the shoulders.
  press: { style: 'press', angle: 0, top: new Vector3(0.06, 1, 0.02), bottom: new Vector3(0.8, -0.42, 0.56), bottomInTrunk: true },
  // Wide open, the upper arms a little below level with the shoulders, the elbows soft.
  fly: { style: 'fly', angle: 0, top: new Vector3(0.12, 1, 0.06), bottom: new Vector3(1, -0.2, 0.22), bottomInTrunk: true, bend: [14, 24] },
  // The flat press's bottom, turned with the 30° back pad: the dumbbells come down by the upper chest.
  incline: { style: 'press', angle: 30 * deg, top: new Vector3(0.06, 1, 0.02), bottom: new Vector3(0.8, -0.42, 0.5), bottomInTrunk: true },
  // Elbows out and down under the dumbbells, a little in front of the trunk; straight up overhead.
  shoulder: { style: 'press', angle: 80 * deg, top: new Vector3(0.1, 1, 0.02), bottom: new Vector3(0.78, -0.6, 0.2), bottomInTrunk: false },
} satisfies Record<string, DumbbellBenchSpec>;

const Y = new Vector3(0, 1, 0);

/** The forearm's direction: for the press, upright (a touch in at the top); for the fly, the upper arm's line turned up by the bend. */
function forearmDir(spec: DumbbellBenchSpec, upper: Vector3, side: number, p: number): Vector3 {
  if (spec.style === 'press') {
    // Stacked over the elbow, leaning in slightly at lockout so the dumbbells come together over the chest.
    return new Vector3(-side * 0.08 * (1 - p), 1, 0.02).normalize();
  }
  const [b0, b1] = spec.bend!;
  const bend = ((b0 + (b1 - b0) * p) * Math.PI) / 180;
  // Turn the upper arm's line towards the inside and up: in the plane of the upper arm and the vertical.
  let towards = Y.clone().sub(upper.clone().multiplyScalar(upper.dot(Y)));
  if (towards.lengthSq() < 1e-4) towards = new Vector3(-side, 0, 0);
  // Near the top the upper arm is almost vertical: bend in towards the middle then.
  towards.add(new Vector3(-side * 0.6 * (1 - p), 0, 0)).sub(upper.clone().multiplyScalar(upper.dot(towards)));
  return upper.clone().multiplyScalar(Math.cos(bend)).add(towards.normalize().multiplyScalar(Math.sin(bend))).normalize();
}

/** How the lifter lies or sits, as fitted, and the middle of the hand along the handle. */
interface Fit { body: (arms: BodyGoal['arms']) => BodyGoal; centre: number }

/** Upper arm direction at this point of the repetition (0 = top, 1 = bottom), for side ±1. */
function upperDir(spec: DumbbellBenchSpec, side: number, p: number): Vector3 {
  const m = (v: Vector3) => new Vector3(side * v.x, v.y, v.z).normalize();
  const ua = m(spec.top), ub = spec.bottomInTrunk ? inclined(spec.angle, m(spec.bottom)) : m(spec.bottom);
  // Spherical blend, so the elbow travels on an arc.
  const ang = ua.angleTo(ub), s = Math.sin(ang);
  return ua.multiplyScalar(Math.sin((1 - p) * ang) / s).add(ub.multiplyScalar(Math.sin(p * ang) / s)).normalize();
}

function arms(model: HumanModel, spec: DumbbellBenchSpec, shoulders: [Vector3, Vector3], p: number): BodyGoal['arms'] {
  const R = rigOf(model);
  return [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    const u = upperDir(spec, s, p);
    const elbow = shoulders[i].clone().add(u.clone().multiplyScalar(R.len.upperArm));
    const df = forearmDir(spec, u, s, p);
    const wrist = elbow.clone().add(df.clone().multiplyScalar(R.len.forearm));
    // Press: palms towards the feet (forward when seated), the handle across the body, thumbs pointing in.
    // Fly: palms facing each other, the handle along the bench, thumbs towards the head.
    const want = spec.style === 'press' ? new Vector3(-s, 0, 0) : new Vector3(0, 0, -1);
    const axis = want.sub(df.clone().multiplyScalar(want.dot(df))).normalize();
    // The elbow's point faces where the elbow is, off the shoulder–wrist line.
    const reach = wrist.clone().sub(shoulders[i]).normalize();
    const off = elbow.clone().sub(shoulders[i]);
    const pole = off.sub(reach.clone().multiplyScalar(off.dot(reach)));
    const goal = { axis, elbow: pole.lengthSq() > 1e-6 ? pole.normalize() : new Vector3(s, -0.3, 0.3).normalize(), wristBack: 0.06, shoulderAim: elbow };
    return { ...goal, grip: gripAt(model, i as 0 | 1, wrist, df, goal) };
  }) as BodyGoal['arms'];
}

function goalFor(model: HumanModel, body: Fit['body'], spec: DumbbellBenchSpec, p: number): BodyGoal {
  // The shoulders shift a little with the arms (the shoulder blades follow): settle them, then place the arms.
  const g = body(arms(model, spec, [new Vector3(0.22, PAD.top + 0.13, -0.13), new Vector3(-0.22, PAD.top + 0.13, -0.13)], p));
  for (let it = 0; it < 3; it++) {
    const s = solveBody(model, g);
    g.arms = arms(model, spec, [s.joints['shoulder.L'], s.joints['shoulder.R']], p);
  }
  return g;
}

/** Where each dumbbell's middle is: the middle of the hand along the handle. */
function bellsOf(f: Pick<Fit, 'centre'>, g: BodyGoal): Vector3[] {
  return g.arms.map((a) => a.grip.clone().add(a.axis.clone().normalize().multiplyScalar(f.centre)));
}

/** The adjustable bench for a spec (undefined for the flat bench). */
export const benchFor = (spec: DumbbellBenchSpec): AdjBench | undefined => (spec.angle > 0 ? adjBench(spec.angle) : undefined);

const fitCache = new Map<DumbbellBenchSpec, WeakMap<HumanModel, Fit>>();

export function fitDumbbellBench(model: HumanModel, spec: DumbbellBenchSpec): Fit {
  if (!fitCache.has(spec)) fitCache.set(spec, new WeakMap());
  const hit = fitCache.get(spec)!.get(model);
  if (hit) return hit;
  const adj = benchFor(spec);
  let body: Fit['body'];
  if (adj) {
    // Seated back on the bench, fitted with the arms in the middle of the movement.
    const seated = fitSeated(model, adj, `db:${spec.angle}`, (sf) => goalFor(model, (a) => seatedGoal(sf, a), spec, 0.5).arms);
    body = (a) => seatedGoal(seated, a);
  } else {
    const bench = fitBench(model);
    body = (a) => lyingGoal(bench, a);
  }
  const f: Fit = { body, centre: 0 };
  // The middle of the hand along the handle: the hand's span round the handle, halved.
  const g = goalFor(model, body, spec, 0);
  const s = solveBody(model, g), R = rigOf(model);
  const hand = verticesOf(model, ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + '.L']), 0.1);
  const w = skinVertices(model, s.matrices, hand);
  const ax = g.arms[0].axis.clone().normalize();
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < hand.length; j++) {
    const d = new Vector3(w[j * 3], w[j * 3 + 1], w[j * 3 + 2]).sub(g.arms[0].grip);
    const u = d.dot(ax);
    if (d.sub(ax.clone().multiplyScalar(u)).length() < DUMBBELL.headR) { lo = Math.min(lo, u); hi = Math.max(hi, u); }
  }
  f.centre = (lo + hi) / 2;
  fitCache.get(spec)!.set(model, f);
  return f;
}

/** The pose and dumbbells at this point of the repetition (0 = top, 1 = bottom). */
export function frameAt(model: HumanModel, spec: DumbbellBenchSpec, p: number): ClipFrame {
  const f = fitDumbbellBench(model, spec);
  const body = goalFor(model, f.body, spec, p);
  const at = bellsOf(f, body);
  return { body, props: { dumbbells: body.arms.map((a, i) => ({ at: at[i], axis: a.axis.clone().normalize() })) } };
}

/** The shoulder joints' midpoint. */
export const shoulderMid = (s: Solved) => s.joints['shoulder.L'].clone().lerp(s.joints['shoulder.R'], 0.5);

const LYING_VIEWS: Record<CameraAngle, ViewRange> = {
  threeQuarter: { azimuth: [[35, 65], [115, 145]], elevation: [18, 50], preferElevation: 32, preferAzimuth: [45, 135] },
  side: { azimuth: [[-10, 10], [170, 190]], elevation: [5, 30], preferElevation: 14, preferAzimuth: [0, 180], seeThrough: true },
  front: { azimuth: [[80, 100]], elevation: [15, 65], preferElevation: 38, preferAzimuth: [90] },
};
const SEATED_VIEWS: Record<CameraAngle, ViewRange> = {
  threeQuarter: { azimuth: [[30, 65], [115, 150]], elevation: [5, 30], preferElevation: 14, preferAzimuth: [50, 130] },
  side: { azimuth: [[-10, 10], [170, 190]], elevation: [0, 20], preferElevation: 8, preferAzimuth: [0, 180] },
  front: { azimuth: [[80, 100]], elevation: [0, 25], preferElevation: 10, preferAzimuth: [90] },
};

function dumbbellBenchClip(id: string, spec: DumbbellBenchSpec, labels: [string, string, string]): Clip {
  const adj = benchFor(spec);
  const kit: KitLayout = adj ? { dumbbell: DUMBBELL, adjBench: adj } : { dumbbell: DUMBBELL, bench: BENCH };
  const equipment: EquipmentKind[] = [adj ? 'adjBench' : 'utilityBench', 'dumbbells'];
  return {
    id,
    seconds: 3.8,
    equipment,
    kit,
    aspect: 6 / 5,
    phases: [
      { until: PHASES.holdTop, label: labels[0] },
      { until: PHASES.down, label: 'Lowering' },
      { until: PHASES.touch, label: labels[1] },
      { until: PHASES.up, label: labels[2] },
      { until: 1, label: labels[0] },
    ],
    fov: 30,
    views: spec.angle > 0.6 ? SEATED_VIEWS : LYING_VIEWS,
    occluders: () => [],
    extent(frame: ClipFrame): Vector3[] {
      const pts: Vector3[] = [];
      const half = DUMBBELL.handle / 2 + DUMBBELL.headW;
      for (const d of frame.props.dumbbells ?? []) {
        for (const k of [-1, 1]) pts.push(d.at.clone().addScaledVector(d.axis, k * half).add(new Vector3(0, DUMBBELL.headR, 0)));
      }
      for (const s of [-1, 1]) {
        if (adj) {
          const topZ = adj.hingeZ - Math.cos(adj.angle) * adj.backLen, topY = adj.seatTop + Math.sin(adj.angle) * adj.backLen;
          pts.push(new Vector3(s * adj.width / 2, topY, topZ), new Vector3(s * adj.width / 2, adj.seatTop, adj.hingeZ + adj.seatLen));
          pts.push(new Vector3(s * 0.25, 0, adj.hingeZ + adj.seatLen), new Vector3(s * 0.25, 0, topZ - 0.1));
        } else {
          pts.push(new Vector3(s * PAD.width / 2, PAD.top, PAD.z0), new Vector3(s * PAD.width / 2, PAD.top, PAD.z1));
          pts.push(new Vector3(s * 0.23, 0, PAD.z0 + 0.12), new Vector3(s * 0.23, 0, PAD.z1 - 0.12));
        }
      }
      return pts;
    },
    prepare(model: HumanModel): PreparedClip {
      fitDumbbellBench(model, spec);
      return { sample: (t: number) => frameAt(model, spec, barPhase(t).p), kit };
    },
  };
}

export const dumbbellBench = dumbbellBenchClip('ex-db-bench', SPECS.press, ['Lockout', 'Stretch', 'Pressing']);
export const dumbbellFly = dumbbellBenchClip('ex-db-fly', SPECS.fly, ['Arms up', 'Stretch', 'Squeezing up']);
export const inclineDumbbellPress = dumbbellBenchClip('ex-incline-db', SPECS.incline, ['Lockout', 'Stretch', 'Pressing']);
export const seatedDumbbellPress = dumbbellBenchClip('ex-db-shoulder', SPECS.shoulder, ['Arms overhead', 'Bottom', 'Pressing']);
