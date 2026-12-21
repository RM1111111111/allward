/**
 * Kneeling cable crunch with a rope, authored in real 3D (metres).
 *
 * Set-up: kneeling on a mat facing a cable column with the pulley set high, knees hip-width
 * apart, the tops of the feet on the mat behind; the rope held in both hands beside the
 * head, elbows in front, the trunk leaning forward a little with the hips above the knees.
 *
 * One repetition: the stomach curls the trunk down, rounding the spine from the ribs, the
 * elbows travelling towards the middle of the thighs while the hips stay over the knees and
 * the hands stay by the head (the arms do not pull). A short squeeze, then the trunk uncurls
 * slowly back up.
 *
 * Fitted to the figure when first used: the knees resting on the mat with the thighs upright;
 * the feet laid on the mat behind; the column placed in front so the cable runs up and
 * forward from the rope.
 */
import { Matrix4, Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, rigOf, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { lowest, progressAt, regionOf } from './common';
import { MAT } from './gluteBridge';
import { cablePulley, columnFor, ropeFor } from './cableRope';

export { MAT };
/** Knees: half the distance between them (m). */
export const KNEES = 0.11;
/** The feet laid laces-down behind (the foot turned over and pointed). */
export const POINT = -(Math.PI - 0.55);
/** The trunk's lean forward from the hips (radians), at rest and at the bottom. */
export const HIP = { rest: 0.2, bottom: 0.42 };
/** The curl at the bottom: flexion along the spine (radians, lower to upper), and the chin's tuck. */
export const CURL = { spine: [0.12, 0.17, 0.22, 0.24, 0.2], neck: [0.12, 0.3] };
/** The column: pulley height (m), and how far beyond the rope's furthest point its face stands. */
export const COLUMN = { pulleyY: 1.95, ahead: 0.3 };
const SINK = 0.004;

const X = new Vector3(1, 0, 0);

/** Timing, 3.0 s: a moment upright, 1.1 s curling down, a squeeze, 1.5 s up. */
export const PHASES = { top: 0.04, down: 0.4, squeeze: 0.5, up: 1 };
const KEYS: [number, number, number][] = [[PHASES.top, 0, 0], [PHASES.down, 0, 0.97], [PHASES.squeeze, 0.97, 1], [PHASES.up, 1, 0]];
/** How far curled (0 = upright, 1 = bottom). */
export const crunchAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  pelvisY: number;
  /** Each ankle's place (world), laid on the mat behind. */
  ankles: [Vector3, Vector3];
  /** The hands' place in the head's rest space (dm). */
  hand: Vector3;
  column: NonNullable<KitLayout['cable']>;
}

function trunk(f: Pick<Fit, 'pelvisY' | 'ankles'>, c: number): BodyGoal {
  return {
    pelvis: new Vector3(0, f.pelvisY, 0),
    orient: axisAngle(X, HIP.rest + (HIP.bottom - HIP.rest) * c),
    spine: CURL.spine.map((v) => -v * c) as BodyGoal['spine'],
    neck: CURL.neck[0] + (CURL.neck[1] - CURL.neck[0]) * c,
    head: 0,
    retract: 0.02 - 0.06 * c,
    depress: 0.04,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.15, f.pelvisY + 0.5, 0.2), axis: new Vector3(0, 1, 0), elbow: new Vector3(0, -1, 0.5).normalize(), wristBack: 0,
    })) as BodyGoal['arms'],
    legs: [0, 1].map((i) => ({
      sole: new Vector3(), toes: new Vector3(0, 0, 1),
      // The front of the knee faces forward and down, onto the mat.
      knee: new Vector3(0, -0.45, 1).normalize(),
      ankle: f.ankles[i].clone(), footPitch: POINT,
    })) as BodyGoal['legs'],
  };
}

/** The hands by the head, holding the rope: fists beside the ears, palms in, elbows in front pointing down. */
function withHands(model: HumanModel, g: BodyGoal, s: Solved, hand: Vector3): BodyGoal {
  const R = rigOf(model);
  const H = new Matrix4().fromArray(s.matrices, R.bone.head * 16);
  const C = new Matrix4().fromArray(s.matrices, R.bone.spine01 * 16);
  g.arms = [0, 1].map((i) => {
    const sg = i === 0 ? 1 : -1;
    return {
      grip: new Vector3(sg * hand.x, hand.y, hand.z).applyMatrix4(H),
      // The thumb side up and a little forward, where the rope comes in from the clip.
      axis: new Vector3(0, 1, 0.45).normalize().transformDirection(H),
      elbow: new Vector3(sg * 0.25, -1, 0.55).normalize().transformDirection(C),
      wristBack: 0.15,
    };
  }) as BodyGoal['arms'];
  return g;
}

export function goalAt(model: HumanModel, f: Fit, c: number): BodyGoal {
  const g = trunk(f, c);
  return withHands(model, g, solveBody(model, g), f.hand);
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitCableCrunch(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const floor = MAT.thick - SINK;
  const kneeY = R.lm('knee.L').y, ankleY = R.lm('ankle.L').y;
  // What rests on the mat: the front of the knee and the top of the shin; the top of the foot.
  const knees = regionOf(model, (x, y, z) => y > kneeY - 1.2 && y < kneeY + 0.4 && z > 0);
  const feet = regionOf(model, (x, y, z) => y < ankleY + 0.3 && z > -0.3);
  const f: Fit = { pelvisY: 0.75, ankles: [new Vector3(KNEES, 0.08, -0.4), new Vector3(-KNEES, 0.08, -0.4)], hand: new Vector3(), column: { x: 0, z: 1, pulleyY: COLUMN.pulleyY, rest: 0 } };
  const T = R.len.thigh, S = R.len.shin;
  for (let round = 0; round < 6; round++) {
    // Thighs upright under the hips; the shins back along the mat to the ankles.
    const s = solveBody(model, trunk(f, 0));
    for (const [i, sd] of [[0, '.L'], [1, '.R']] as const) {
      const hip = s.joints['hip' + sd];
      const knee = hip.clone().add(new Vector3(0, -T, 0));
      const a = f.ankles[i];
      a.x = hip.x;
      a.z = knee.z - Math.sqrt(Math.max(0, S * S - (knee.y - a.y) ** 2)) * 0.999;
    }
    // Knees down onto the mat (the hips' height), then the feet onto it (the ankles' height).
    f.pelvisY += floor - lowest(model, s, knees);
    const s2 = solveBody(model, trunk(f, 0));
    const lift = floor - lowest(model, s2, feet, (x, z) => z < -0.15);
    for (const a of f.ankles) a.y += lift;
  }
  // The hands. place by the head, in its rest space: beside the jaw, under the ears.
  const headC = R.lm('headC');
  const side = regionOf(model, (x, y, z) => Math.abs(y - (headC.y - 0.3)) < 0.4 && Math.abs(z - headC.z) < 0.6 && x > 0);
  let half = 0;
  for (const v of side) half = Math.max(half, model.positions[v * 3]);
  f.hand = new Vector3(half + 0.75, headC.y - 0.9, headC.z - 0.05);
  // The column in front, beyond where the rope reaches.
  const clipAt = (c: number, col: NonNullable<KitLayout['cable']>) => ropeFor(goalAt(model, f, c).arms, cablePulley(col)).clip;
  let col = { x: 0, z: 1, pulleyY: COLUMN.pulleyY, rest: 0 };
  for (let it = 0; it < 3; it++) col = { ...col, z: Math.max(...[0, 0.5, 1].map((c) => clipAt(c, col).z)) + COLUMN.ahead };
  f.column = columnFor(0, col.z, COLUMN.pulleyY, Array.from({ length: 41 }, (_, k) => clipAt(k / 40, col)));
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, c: number): ClipFrame {
  const f = fitCableCrunch(model);
  const body = goalAt(model, f, c);
  return { body, props: { rope: ropeFor(body.arms, cablePulley(f.column)) } };
}

export const cableCrunch: Clip = {
  id: 'ex-cable-crunch',
  seconds: 3,
  equipment: ['mat', 'cableColumn'],
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: PHASES.top, label: 'Upright' },
    { until: PHASES.down, label: 'Curling down' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.up, label: 'Uncurling' },
  ],
  fov: 30,
  views: {
    // From the side and a little behind: the spine's curl and the still hips both read.
    threeQuarter: { azimuth: [[-60, -20], [-160, -120], [15, 50]], elevation: [8, 30], preferElevation: 14, preferAzimuth: [-35, -145] },
    side: { azimuth: [[-10, 10], [170, 190]], elevation: [0, 20], preferElevation: 8, preferAzimuth: [0, 180] },
    front: { azimuth: [[-110, -70]], elevation: [10, 35], preferElevation: 18, preferAzimuth: [-90] },
  },
  occluders(frame: ClipFrame): Occluder[] {
    const z = (frame.props.rope?.clip.z ?? 0.6) + COLUMN.ahead - 0.05;
    return [{ kind: 'box', min: [-0.32, 0, z], max: [0.32, 2.3, z + 0.5] }];
  },
  extent(frame: ClipFrame): Vector3[] {
    const r = frame.props.rope;
    return r ? [r.clip, ...r.ends] : [];
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitCableCrunch(model);
    return { sample: (t: number) => frameAt(model, crunchAt(t)), kit: { mat: MAT, cable: f.column } };
  },
};
