/**
 * Skull crusher (lying triceps extension) with an EZ bar, authored in real 3D (metres).
 *
 * Set-up: lying on a plain flat bench as fitted for the bench press (glutes, upper back and
 * head on the pad, feet planted), holding an EZ bar on its close (inner) grip, palms turned
 * part way from facing the feet, arms straight over the shoulders.
 *
 * One repetition: the upper arms stay still, tipped a little back towards the head (so the
 * triceps stay loaded at the top); only the elbows bend, lowering the bar in an arc towards
 * the forehead until it is a few centimetres short of it; then the elbows straighten again.
 * The elbows stay about shoulder-width apart, never flaring out.
 *
 * Fitted to the figure when first used: how far the elbows bend at the bottom is found so the
 * bar stops a set distance short of the head, and the forearms lean in just enough to reach
 * the bar's grip sections.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { type BodyGoal, gripAt, rigOf, skinVertices, solveBody } from '../rig';
import type { Clip, ClipFrame, PreparedClip } from '../types';
import { barPhase, type BenchFit, fitBench, lyingGoal, PAD, PHASES } from './benchPress';
import { EZ, ezClearance, ezSection } from './ezBar';
import { BENCH } from './lyingDumbbell';

export { PHASES };
/** The upper arms' tilt back from vertical, towards the head (radians). */
export const UPPER_TILT = 0.1;
/** The upper arms angle in a little, so the elbows sit a touch inside the shoulders (not flared). */
export const UPPER_IN = 0.14;
/** Elbow bend at the top (degrees); the bottom is fitted, up to `BEND_MAX`. */
export const BEND_TOP = 3;
export const BEND_MAX = 128;
/** How close the bar comes to the head at the bottom (m). */
export const HEAD_GAP = 0.035;

const X = new Vector3(1, 0, 0);
/** The hand sits a little towards the outer end of the close grip, so the fingers clear the bend in the middle. */
export const SECTION = ezSection('inner', 0.55);

interface Fit { bench: BenchFit; bendBottom: number }

/** The bar's bends rise away from the palms' side: at right angles to the bar and the forearm. */
const bendDir = (df: Vector3) => X.clone().cross(new Vector3(0, df.y, df.z)).normalize();

/** One arm (side 0 = left): the forearm leaning in by `lean`, bent `bend` degrees from the upper arm's line. */
function armAt(model: HumanModel, i: 0 | 1, shoulder: Vector3, bend: number, lean: number) {
  const R = rigOf(model);
  const s = i === 0 ? 1 : -1;
  const up = new Vector3(-s * UPPER_IN, Math.cos(UPPER_TILT), -Math.sin(UPPER_TILT)).normalize();
  const elbow = shoulder.clone().addScaledVector(up, R.len.upperArm);
  const a = UPPER_TILT + (bend * Math.PI) / 180;
  const df = new Vector3(-s * lean, Math.cos(a), -Math.sin(a)).normalize();
  const w = bendDir(df);
  // Overhand on the angled section: the thumb points in along it, towards the bar's middle.
  const axis = new Vector3(-s * SECTION.out[0], 0, 0).addScaledVector(w, -SECTION.out[1]).normalize();
  const wrist = elbow.clone().addScaledVector(df, R.len.forearm);
  // The elbow stays put: its point faces where the elbow is, off the shoulder–wrist line.
  const reach = wrist.clone().sub(shoulder).normalize();
  const off = elbow.clone().sub(shoulder);
  const pole = off.sub(reach.clone().multiplyScalar(off.dot(reach))).normalize();
  const goal = { axis, elbow: pole, wristBack: 0.04, shoulderAim: elbow };
  return { goal: { ...goal, grip: gripAt(model, i, wrist, df, goal) }, w };
}

/** Both arms, the forearms leaning in so each hand lands on the middle of its grip section. */
function armsAt(model: HumanModel, shoulders: [Vector3, Vector3], bend: number): { arms: BodyGoal['arms']; w: Vector3 } {
  let lo = -0.2, hi = 0.6;
  for (let it = 0; it < 22; it++) {
    const k = (lo + hi) / 2;
    if (armAt(model, 0, shoulders[0], bend, k).goal.grip.x > SECTION.mid[0]) lo = k; else hi = k;
  }
  const k = (lo + hi) / 2;
  const L = armAt(model, 0, shoulders[0], bend, k), Rr = armAt(model, 1, shoulders[1], bend, k);
  return { arms: [L.goal, Rr.goal] as BodyGoal['arms'], w: L.w };
}

function frameFor(model: HumanModel, f: Fit, p: number): ClipFrame {
  const bend = BEND_TOP + (f.bendBottom - BEND_TOP) * p;
  const guess: [Vector3, Vector3] = [new Vector3(0.22, PAD.top + 0.13, -0.13), new Vector3(-0.22, PAD.top + 0.13, -0.13)];
  let a = armsAt(model, guess, bend);
  const body = lyingGoal(f.bench, a.arms);
  // The shoulders shift a little with the arms (the shoulder blades follow): settle them, then place the arms.
  for (let it = 0; it < 3; it++) {
    const s = solveBody(model, body);
    a = armsAt(model, [s.joints['shoulder.L'], s.joints['shoulder.R']], bend);
    body.arms = a.arms;
  }
  const g = body.arms[0].grip;
  const at = g.clone().addScaledVector(X, -SECTION.mid[0]).addScaledVector(a.w, -SECTION.mid[1]);
  at.x = 0;
  return { body, props: { ez: { at, w: a.w } } };
}

const fitCache = new WeakMap<HumanModel, Fit>();

/** Head and neck vertices, by their rest position. */
function headVerts(model: HumanModel): Uint32Array {
  const out: number[] = [];
  for (let v = 0; v < model.vertices; v++) if (model.positions[v * 3 + 1] > 8.6) out.push(v);
  return Uint32Array.from(out);
}

/** The bar's closest approach to the head at this pose (m). */
export function headClearance(model: HumanModel, fr: ClipFrame, verts = headVerts(model)): number {
  const s = solveBody(model, fr.body);
  const w = skinVertices(model, s.matrices, verts);
  let m = Infinity;
  for (let i = 0; i < verts.length; i++) m = Math.min(m, ezClearance(new Vector3(w[i * 3], w[i * 3 + 1], w[i * 3 + 2]), fr.props.ez!.at, fr.props.ez!.w));
  return m;
}

export function fitSkullCrusher(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const f: Fit = { bench: fitBench(model), bendBottom: BEND_MAX };
  const verts = headVerts(model);
  if (headClearance(model, frameFor(model, f, 1), verts) < HEAD_GAP) {
    let lo = 60, hi = BEND_MAX;
    for (let it = 0; it < 16; it++) {
      f.bendBottom = (lo + hi) / 2;
      if (headClearance(model, frameFor(model, f, 1), verts) > HEAD_GAP) lo = f.bendBottom; else hi = f.bendBottom;
    }
    f.bendBottom = lo;
  }
  fitCache.set(model, f);
  return f;
}

/** The pose and bar at this point of the repetition (0 = arms straight, 1 = bar by the forehead). */
export function frameAt(model: HumanModel, p: number): ClipFrame {
  return frameFor(model, fitSkullCrusher(model), p);
}

export const skullCrusher: Clip = {
  id: 'ex-skull',
  seconds: 3.6,
  equipment: ['utilityBench', 'ezBar'],
  kit: { bench: BENCH },
  aspect: 6 / 5,
  phases: [
    { until: PHASES.holdTop, label: 'Arms straight' },
    { until: PHASES.down, label: 'Lowering' },
    { until: PHASES.touch, label: 'Stretch' },
    { until: PHASES.up, label: 'Extending' },
    { until: 1, label: 'Arms straight' },
  ],
  fov: 30,
  views: {
    // From the side the elbows' bend is plain; from the foot end three-quarters, the bar is clear of the face.
    threeQuarter: { azimuth: [[25, 60], [120, 155]], elevation: [15, 45], preferElevation: 26, preferAzimuth: [40, 140] },
    side: { azimuth: [[-10, 10], [170, 190]], elevation: [5, 30], preferElevation: 12, preferAzimuth: [0, 180], seeThrough: true },
    front: { azimuth: [[80, 100]], elevation: [15, 65], preferElevation: 38, preferAzimuth: [90] },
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
    for (const s of [-1, 1]) {
      pts.push(new Vector3(s * PAD.width / 2, PAD.top, PAD.z0), new Vector3(s * PAD.width / 2, PAD.top, PAD.z1));
      pts.push(new Vector3(s * 0.23, 0, PAD.z0 + 0.12), new Vector3(s * 0.23, 0, PAD.z1 - 0.12));
    }
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    fitSkullCrusher(model);
    return { sample: (t: number) => frameAt(model, barPhase(t).p), kit: { bench: BENCH } };
  },
};
