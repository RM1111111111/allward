/**
 * Hanging leg raise, authored in real 3D (metres).
 *
 * Set-up: hanging from the pull-up bar, overhand, hands a little wider than the shoulders, arms
 * straight, shoulders drawn down a little (an active hang, not slumped), legs together.
 *
 * One repetition: with the legs nearly straight, raise them in front until they are a little
 * above level with the hips, the pelvis curling up at the top (the lower back rounding a little)
 * so the abs finish the movement; a brief hold, then lower slowly under control back to hanging
 * straight. No swinging: the body's centre of mass stays under the hands, so the trunk tips back
 * a little as the legs come up, just enough to balance them.
 *
 * Fitted to the figure when first used: the hang height (arms almost straight), and at each point
 * of the raise the body's place under the bar (weight under the hands) and its lean.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, rigOf, solveBody, type Solved, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, PreparedClip } from '../types';
import { lowest, newton, progressAt, smoother, smoothTable } from './common';
import { BAR, GRIP, HANG_ELBOW, stationOf } from './pullUp';

export { BAR };
/** Legs at the top: this far up from hanging straight, in the world (degrees; 90 = level with the hips). */
export const LEGS_UP = 100;
/** Knees kept almost straight (degrees), toes pointed (radians). */
export const KNEE = 8;
const POINT = 0.5;
/** In the hang, the toes this far above the floor (m). */
export const FEET_CLEAR = 0.12;

const X = new Vector3(1, 0, 0);
const D2R = Math.PI / 180;

/** Timing, 3.6 s: a moment hanging, 1.3 s up, a brief hold, 1.8 s down. */
export const PHASES = { hang: 0.04, up: 0.4, top: 0.48, down: 0.97 };
const KEYS: [number, number, number][] = [[PHASES.hang, 0, 0], [PHASES.up, 0, 0.98], [PHASES.top, 0.98, 1], [PHASES.down, 1, 0], [1, 0, 0]];
/** How far the legs have come up (0 = hanging, 1 = top). */
export const raiseAt = (t: number) => progressAt(t, KEYS);

interface Fit { barY: number; y: (p: number) => number; z: (p: number) => number; lean: (p: number) => number }

/** The legs' angle in the world, from hanging straight down (radians). */
export const legsAt = (p: number) => (2 + (LEGS_UP - 2) * smoother(p)) * D2R;
/** How much the pelvis curls up (lower back rounding), most at the top. */
const curlAt = (p: number) => smoother((p - 0.55) / 0.45);

function goalFor(model: HumanModel, pelvis: Vector3, lean: number, p: number, barY: number): BodyGoal {
  const R = rigOf(model);
  const c = curlAt(p);
  const orient = axisAngle(X, -lean);
  const at = (name: string) => R.lm(name).sub(R.pivot(R.bone.hips)).multiplyScalar(R.k).applyQuaternion(orient).add(pelvis);
  const a = legsAt(p), k = KNEE * D2R;
  const dir = (ang: number) => new Vector3(0, -Math.cos(ang), Math.sin(ang));
  const leg = (sd: string, s: number) => {
    const hip = at('hip' + sd);
    const ankle = hip.clone().addScaledVector(dir(a + k / 2), R.len.thigh).addScaledVector(dir(a - k / 2), R.len.shin);
    ankle.x -= s * 0.035;
    return { sole: new Vector3(), toes: new Vector3(0, 0, 1), knee: new Vector3(0, Math.sin(a), Math.cos(a)).normalize(), ankle, footPitch: a - k / 2 - POINT };
  };
  return {
    pelvis: pelvis.clone(),
    orient,
    // The lower back rounds a little at the top (negative = bending forward).
    spine: [-0.16 * c, -0.14 * c, -0.08 * c, 0.02, 0.04],
    neck: 0.04,
    head: 0,
    retract: 0.06,
    depress: 0.1,
    arms: [0, 1].map((i) => {
      const s = i === 0 ? 1 : -1;
      return {
        grip: new Vector3(s * GRIP, barY, BAR.z), axis: new Vector3(-s, 0, 0),
        elbow: new Vector3(s * 0.65, -0.4, 0.6).normalize(), wristBack: 0,
      };
    }) as BodyGoal['arms'],
    legs: [leg('.L', 1), leg('.R', -1)],
  };
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitLegRaise(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const toes = verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5);
  const solveAt = (y: number, z: number, lean: number, p: number) => solveBody(model, goalFor(model, new Vector3(0, y, z), lean, p, 0));
  const sway = (s: Solved) => centreOfMass(s).z - BAR.z;
  const elbow = (s: Solved) => (s.elbow[0] + s.elbow[1]) / 2;

  // At each point of the raise: the height where the arms are almost straight, and the place and
  // lean that keep the weight under the bar. The lean is what balances the raised legs: the
  // pelvis's depth is held under the shoulders' natural line by solving both together.
  const STEPS = 12;
  const path: number[][] = [];
  let y = -1.0, z = 0, lean = 0.03;
  for (let j = 0; j <= STEPS; j++) {
    const p = j / STEPS;
    // Lean and depth: weight under the bar, and the pelvis straight under the hands' line as far
    // as the lean allows (the body pivots about the hands).
    for (let pass = 0; pass < 3; pass++) {
      [z, lean] = newton(2, [z, lean], ([zz, ll]) => {
        const s = solveAt(y, zz, ll, p);
        const sh = s.joints['shoulder.L'].clone().lerp(s.joints['shoulder.R'], 0.5);
        // The shoulders under the hands (arms near vertical), and the weight under the bar.
        return [sh.z - BAR.z, sway(s)];
      }).u;
      let lo = y - 0.25, hi = y + 0.25;
      for (let it = 0; it < 22; it++) {
        const yy = (lo + hi) / 2;
        if (elbow(solveAt(yy, z, lean, p)) > HANG_ELBOW) hi = yy; else lo = yy;
      }
      y = hi;
    }
    path.push([y, z, lean]);
  }
  const barY = FEET_CLEAR - lowest(model, solveAt(path[0][0], path[0][1], path[0][2], 0), toes);
  const col = (k: number) => smoothTable(path.map((q) => q[k]));
  const yAt = col(0);
  const f: Fit = { barY, y: (p) => yAt(p) + barY, z: col(1), lean: col(2) };
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitLegRaise(model);
  return { body: goalFor(model, new Vector3(0, f.y(p), f.z(p)), f.lean(p), p, f.barY), props: {} };
}

export const hangingLegRaise: Clip = {
  id: 'ex-hlr',
  seconds: 3.6,
  equipment: ['pullUpBar'],
  focus: 'legs',
  aspect: 5 / 6,
  phases: [
    { until: PHASES.hang, label: 'Hanging' },
    { until: PHASES.up, label: 'Raising' },
    { until: PHASES.top, label: 'Squeeze' },
    { until: PHASES.down, label: 'Lowering' },
    { until: 1, label: 'Hanging' },
  ],
  fov: 30,
  views: {
    // From the front and to one side: the legs rising in front and the abs working.
    threeQuarter: { azimuth: [[25, 65], [115, 155]], elevation: [-5, 20], preferElevation: 4, preferAzimuth: [40, 140] },
    side: { azimuth: [[-10, 10], [170, 190]], elevation: [-5, 15], preferElevation: 3, preferAzimuth: [0, 180], seeThrough: true },
    front: { azimuth: [[80, 100]], elevation: [-5, 20], preferElevation: 5, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    const f = 0.07 / 2, x = BAR.half + 0.04 + f;
    return [-1, 1].map((s) => ({ kind: 'box', min: [s * x - f, 0, BAR.z - f], max: [s * x + f, 2.6, BAR.z + f] }) as Occluder);
  },
  extent(frame: ClipFrame): Vector3[] {
    const y = frame.body.arms[0].grip.y;
    return [-1, 1].map((s) => new Vector3(s * (GRIP + 0.12), y + 0.05, BAR.z));
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitLegRaise(model);
    return { sample: (t: number) => frameAt(model, raiseAt(t)), kit: { pullUpBar: stationOf(f) } };
  },
};
