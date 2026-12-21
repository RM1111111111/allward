/**
 * Parallel-bar dips, authored in real 3D (metres).
 *
 * Set-up: supported on a dip station's parallel bars, hands about shoulder-width apart with the
 * palms facing in (thumbs forward), arms straight and shoulders pressed down. Knees bent with
 * the feet behind, clear of the floor; the trunk leaning a little forward.
 *
 * One repetition: bend the elbows (pointing straight back, not out) to lower the body, leaning
 * further forward as it goes, until the upper arms are about level with the floor; then press
 * back up to straight arms. The body's weight stays over the hands all the way.
 *
 * Fitted to the figure when first used: at each depth, the body's place and height so the
 * elbows bend the right amount with the weight over the hands; the bars' height so the feet just
 * clear the floor at the bottom.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, rigOf, solveBody, type Solved, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { lowest, newton, progressAt, smoothTable } from './common';

/** The station: bar half-spacing, radius and length (m). */
export const STATION = { half: 0.25, r: 0.02, len: 0.9 };
/** Elbow bend at the top and the bottom (degrees). */
export const ELBOW = { top: 6, bottom: 102 };
/** Trunk lean forward from upright (radians), at the top and the bottom. */
export const LEAN = { top: 0.16, bottom: 0.42 };
/** Knee bend (degrees) and how far the thighs come forward of the trunk (radians). */
export const LEGS = { knee: 85, hip: 0.25 };
/** The bars' height (m): a standard station; at least FEET_CLEAR under the body at the bottom. */
export const BAR_HEIGHT = 1.2;
export const FEET_CLEAR = 0.1;

const X = new Vector3(1, 0, 0);
const D2R = Math.PI / 180;

/** Timing, 3.2 s: a moment at the top, 1.6 s down, a brief pause, 1.1 s up. */
export const PHASES = { top: 0.04, down: 0.54, bottom: 0.6, up: 0.96 };
const KEYS: [number, number, number][] = [[PHASES.top, 0, 0], [PHASES.down, 0, 0.985], [PHASES.bottom, 0.985, 1], [PHASES.up, 1, 0], [1, 0, 0]];
/** How deep (0 = arms straight, 1 = the bottom). */
export const depthAt = (t: number) => progressAt(t, KEYS);

interface Fit { barY: number; y: (p: number) => number; z: (p: number) => number }

const leanAt = (p: number) => LEAN.top + (LEAN.bottom - LEAN.top) * p;
/** The shoulders: pressed down at the top, rising a little as the body sinks. */
export const depressAt = (p: number) => 0.16 - 0.2 * p;

function goalFor(model: HumanModel, pelvis: Vector3, p: number, barY: number): BodyGoal {
  const R = rigOf(model);
  const lean = leanAt(p);
  const orient = axisAngle(X, lean);
  const at = (name: string) => R.lm(name).sub(R.pivot(R.bone.hips)).multiplyScalar(R.k).applyQuaternion(orient).add(pelvis);
  // Legs: thighs a little forward of the trunk's line, knees bent with the feet behind.
  const thigh = LEGS.hip - lean;
  const shin = thigh - LEGS.knee * D2R;
  const dir = (ang: number) => new Vector3(0, -Math.cos(ang), Math.sin(ang));
  const leg = (sd: string, s: number) => {
    const hip = at('hip' + sd);
    const ankle = hip.clone().addScaledVector(dir(thigh), R.len.thigh).addScaledVector(dir(shin), R.len.shin);
    ankle.x -= s * 0.05;
    return {
      sole: new Vector3(), toes: new Vector3(0, 0, 1), knee: new Vector3(0, Math.sin(thigh + 0.5), Math.cos(thigh + 0.5)).normalize(),
      ankle, footPitch: shin - Math.PI / 2 - 0.35,
    };
  };
  return {
    pelvis: pelvis.clone(),
    orient,
    spine: [0, 0, 0.02, 0.04, 0.04],
    // The head in line with the trunk, eyes forward and a little down.
    neck: 0.1 - 0.3 * lean,
    head: 0,
    retract: 0.08,
    depress: depressAt(p),
    arms: [0, 1].map((i) => {
      const s = i === 0 ? 1 : -1;
      return {
        grip: new Vector3(s * STATION.half, barY, 0), axis: new Vector3(0, 0, 1),
        // Elbows straight back, close to the body.
        elbow: new Vector3(s * 0.12, 0, -1).normalize(), wristBack: 0.25,
      };
    }) as BodyGoal['arms'],
    legs: [leg('.L', 1), leg('.R', -1)],
  };
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitDips(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const feet = verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5);
  const solveAt = (y: number, z: number, p: number) => solveBody(model, goalFor(model, new Vector3(0, y, z), p, 0));
  const elbow = (s: Solved) => (s.elbow[0] + s.elbow[1]) / 2;
  const STEPS = 10;
  const path: number[][] = [];
  let y = 0, z = 0;
  for (let j = 0; j <= STEPS; j++) {
    const p = j / STEPS;
    const want = ELBOW.top + (ELBOW.bottom - ELBOW.top) * p;
    // The height that gives the elbow bend (lower = more bend), and the place that keeps the
    // weight over the hands, solved in turn until both hold.
    for (let pass = 0; pass < 4; pass++) {
      let lo = y - 0.5, hi = y + 0.3;
      for (let it = 0; it < 24; it++) {
        const yy = (lo + hi) / 2;
        if (elbow(solveAt(yy, z, p)) > want) lo = yy; else hi = yy;
      }
      y = (lo + hi) / 2;
      z = newton(1, [z], ([zz]) => [centreOfMass(solveAt(y, zz, p)).z]).u[0];
    }
    path.push([y, z]);
  }
  const bottom = solveAt(path[STEPS][0], path[STEPS][1], 1);
  const barY = Math.max(BAR_HEIGHT, FEET_CLEAR - lowest(model, bottom, feet));
  const yAt = smoothTable(path.map((q) => q[0])), zAt = smoothTable(path.map((q) => q[1]));
  const f: Fit = { barY, y: (p) => yAt(p) + barY, z: zAt };
  fitCache.set(model, f);
  return f;
}

export function stationOf(f: Pick<Fit, 'barY'>): NonNullable<KitLayout['dipStation']> {
  return { y: f.barY, z: 0, half: STATION.half, r: STATION.r, len: STATION.len };
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitDips(model);
  return { body: goalFor(model, new Vector3(0, f.y(p), f.z(p)), p, f.barY), props: {} };
}

export const dips: Clip = {
  id: 'ex-dips',
  seconds: 3.2,
  equipment: ['dipStation'],
  focus: 'arms',
  aspect: 5 / 6,
  phases: [
    { until: PHASES.top, label: 'Arms straight' },
    { until: PHASES.down, label: 'Lowering' },
    { until: PHASES.bottom, label: 'Upper arms level' },
    { until: PHASES.up, label: 'Pressing up' },
    { until: 1, label: 'Arms straight' },
  ],
  fov: 30,
  views: {
    // From in front and to one side: the elbows bending back and the lean, past the near bar's end.
    threeQuarter: { azimuth: [[25, 65], [115, 155]], elevation: [0, 25], preferElevation: 10, preferAzimuth: [45, 135], seeThrough: true },
    side: { azimuth: [[-10, 10], [170, 190]], elevation: [0, 20], preferElevation: 6, preferAzimuth: [0, 180], seeThrough: true },
    front: { azimuth: [[80, 100]], elevation: [0, 25], preferElevation: 8, preferAzimuth: [90] },
  },
  occluders(frame: ClipFrame): Occluder[] {
    const y = frame.body.arms[0].grip.y, s = 0.03, e = STATION.len / 2;
    const out: Occluder[] = [];
    for (const sx of [-1, 1]) {
      const x = sx * (STATION.half + 0.02);
      for (const dz of [-1, 1]) out.push({ kind: 'box', min: [x - s, 0, dz * e - 2 * s], max: [x + s, y, dz * e] });
    }
    return out;
  },
  extent(frame: ClipFrame): Vector3[] {
    const y = frame.body.arms[0].grip.y;
    return [-1, 1].flatMap((sx) => [-1, 1].map((dz) => new Vector3(sx * STATION.half, y, dz * 0.2)));
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitDips(model);
    return { sample: (t: number) => frameAt(model, depthAt(t)), kit: { dipStation: stationOf(f) } };
  },
};
