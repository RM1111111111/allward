/**
 * Lying leg curl on a machine, authored in real 3D (metres).
 *
 * Set-up: lying face down on the machine's pad, hips and chest pressed into it, the knees just
 * past its end and in line with the lever's pivot, the roller pad on the backs of the lower
 * legs just above the heels; hands holding the handles in front, under the end of the pad.
 *
 * One repetition: the knees bend, curling the heels up towards the glutes until the lower legs
 * are past upright; a short squeeze, then a slow lowering to almost straight legs. The hips
 * stay down on the pad and only the lower legs move.
 *
 * Fitted to the figure when first used: the hips, thighs and chest resting on the pad; the
 * pivot on the knees' line; at each point the lever turned until the roller rests on the legs.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, rigOf, skinVertices, solveBody } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { lowest, progressAt, regionOf, smoothTable } from './common';

/** The pad's top (m). */
export const PAD = { top: 0.72 };
/** Knee bend (degrees) with the legs down and curled. */
export const KNEE = { down: 6, up: 112 };
/** The roller: radius (m), and how far up the leg from the ankle joint it sits. */
export const ROLLER = { r: 0.045, up: 0.07 };
const SINK = 0.004;

const X = new Vector3(1, 0, 0);
const D2R = Math.PI / 180;
/** Lying face down: the body's front faces down, its head towards +z. */
const PRONE = axisAngle(X, Math.PI / 2);

/** Timing, 3.0 s: a moment down, 1.0 s curling, a squeeze, 1.6 s lowering. */
export const PHASES = { down: 0.04, up: 0.36, squeeze: 0.46, lower: 1 };
const KEYS: [number, number, number][] = [[PHASES.down, 0, 0], [PHASES.up, 0, 0.97], [PHASES.squeeze, 0.97, 1], [PHASES.lower, 1, 0]];
/** How far curled (0 = legs down, 1 = curled). */
export const curlAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  pelvisY: number;
  tilt: number;
  knees: [Vector3, Vector3];
  arm: number;
  angle: (p: number) => number;
  machine: NonNullable<KitLayout['legMachine']>;
}

const bendAt = (p: number) => KNEE.down + (KNEE.up - KNEE.down) * p;
/** The lower leg's direction from the knee at a bend (thighs along the pad, legs towards −z). */
const shinDir = (bendDeg: number) => new Vector3(0, Math.sin(bendDeg * D2R), -Math.cos(bendDeg * D2R));
/** The back of the lower leg: square to it, away from the floor when straight. */
const shinBack = (bendDeg: number) => new Vector3(0, Math.cos(bendDeg * D2R), Math.sin(bendDeg * D2R));

function goalFor(model: HumanModel, f: Pick<Fit, 'pelvisY' | 'tilt'>, knees: [Vector3, Vector3] | null, grips: [Vector3, Vector3] | null, p: number): BodyGoal {
  const R = rigOf(model);
  const bend = bendAt(p);
  return {
    pelvis: new Vector3(0, f.pelvisY, 0),
    orient: axisAngle(X, f.tilt).multiply(PRONE.clone()),
    spine: [0, 0, 0, 0, 0],
    // The head lifted a little to look ahead past the pad's end.
    neck: -0.25,
    head: 0,
    retract: 0.04,
    depress: 0.04,
    arms: [0, 1].map((i) => {
      const s = i === 0 ? 1 : -1;
      return {
        grip: grips ? grips[i].clone() : new Vector3(s * 0.22, f.pelvisY - 0.1, 0.75),
        axis: new Vector3(-s, 0, 0), elbow: new Vector3(s * 0.4, 0, -1).normalize(), wristBack: -0.2,
      };
    }) as BodyGoal['arms'],
    legs: [0, 1].map((i) => {
      const s = i === 0 ? 1 : -1;
      const knee = knees ? knees[i] : new Vector3(s * 0.1, f.pelvisY, -0.45);
      return {
        sole: new Vector3(), toes: new Vector3(0, 0, 1),
        // The front of the knee faces the floor.
        knee: new Vector3(s * 0.05, -1, -0.2).normalize(),
        ankle: knee.clone().addScaledVector(shinDir(bend), R.len.shin * 0.999),
        // The ankle held about square: toes towards the floor with the legs down, back as they curl.
        footPitch: -Math.PI / 2 - bend * D2R,
      };
    }) as BodyGoal['legs'],
  };
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitLegCurl(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const kneeY = R.lm('knee.L').y;
  const hipY = R.lm('hip.L').y, shY = R.lm('shoulder.L').y;
  const hipsFront = regionOf(model, (x, y, z) => Math.abs(x) < 1.8 && y > hipY - 1.2 && y < hipY + 1.2 && z > 0);
  const chest = regionOf(model, (x, y, z) => Math.abs(x) < 1.5 && y > shY - 2 && y < shY - 0.3 && z > 0);
  const thighs = regionOf(model, (x, y, z) => Math.abs(x) < 2.4 && y > kneeY + 0.8 && y < hipY - 1.2 && z > 0);
  const top = PAD.top - SINK;
  const f: Pick<Fit, 'pelvisY' | 'tilt'> = { pelvisY: 0.85, tilt: 0 };
  let knees: [Vector3, Vector3] | null = null;
  let tip = 0;
  const kneesAt = () => {
    const s = solveBody(model, goalFor(model, f, knees, null, 0));
    return (['.L', '.R'] as const).map((sd) => s.joints['hip' + sd].clone().add(new Vector3(0, -Math.sin(tip), -Math.cos(tip)).multiplyScalar(R.len.thigh))) as [Vector3, Vector3];
  };
  for (let round = 0; round < 5; round++) {
    // Hips on the pad.
    f.pelvisY += top - lowest(model, solveBody(model, goalFor(model, f, knees, null, 0)), hipsFront);
    // The trunk tipped until the chest rests on the pad too.
    let lo = -0.3, hi = 0.3;
    for (let it = 0; it < 16; it++) {
      f.tilt = (lo + hi) / 2;
      const gap = lowest(model, solveBody(model, goalFor(model, f, knees, null, 0)), chest) - top;
      // Tipping the head end down (positive) lowers the chest.
      if (gap > 0) lo = f.tilt; else hi = f.tilt;
    }
    f.tilt = (lo + hi) / 2;
    // The thighs along the pad, tipped just enough to rest on it.
    let a = -0.3, b = 0.3;
    for (let it = 0; it < 16; it++) {
      tip = (a + b) / 2;
      knees = kneesAt();
      if (lowest(model, solveBody(model, goalFor(model, f, knees, null, 0)), thighs) < top) b = tip; else a = tip;
    }
    tip = a;
    knees = kneesAt();
  }
  const s0 = solveBody(model, goalFor(model, f, knees, null, 0));
  const k = s0.joints['knee.L'].clone().lerp(s0.joints['knee.R'], 0.5);
  const sh = s0.joints['shoulder.L'].clone().lerp(s0.joints['shoulder.R'], 0.5);
  // The pad from just above the knees to the top of the chest; the handles in front, under its end.
  const padZ0 = k.z + 0.06, padZ1 = sh.z + 0.02;
  const handleY = PAD.top - 0.07, handleZ = padZ1 + 0.2;
  const grips = [1, -1].map((s) => new Vector3(s * 0.2, handleY, handleZ)) as [Vector3, Vector3];
  // The roller on the backs of the lower legs above the heels, the lever turned to rest it there.
  const pivot = new Vector3(0, k.y, k.z);
  const along = R.len.shin - ROLLER.up;
  const legV = regionOf(model, (x, y) => Math.abs(x) < 3 && y < kneeY - 0.3 && y > R.lm('ankle.L').y - 0.2);
  const outAt = (s: ReturnType<typeof solveBody>, bend: number) => {
    const w = skinVertices(model, s.matrices, legV);
    let out = 0;
    for (let i = 0; i < legV.length; i++) {
      const d = new Vector3(w[i * 3], w[i * 3 + 1], w[i * 3 + 2]).sub(pivot);
      if (Math.abs(d.dot(shinDir(bend)) - along) < ROLLER.r * 1.2) out = Math.max(out, d.dot(shinBack(bend)));
    }
    return out + ROLLER.r + 0.002;
  };
  const arm = pivot.clone().addScaledVector(shinDir(KNEE.down), along).addScaledVector(shinBack(KNEE.down), outAt(s0, KNEE.down)).distanceTo(pivot);
  const rollerAt = (a: number) => pivot.clone().add(new Vector3(0, -Math.cos(a), Math.sin(a)).multiplyScalar(arm));
  const angles: number[] = Array.from({ length: 11 }, (_, k) => k / 10).map((p) => {
    const sp = solveBody(model, goalFor(model, f, knees, grips, p));
    const wl = skinVertices(model, sp.matrices, legV);
    const gapAt = (a: number) => {
      const r = rollerAt(a);
      let g = Infinity;
      for (let i = 0; i < legV.length; i++) g = Math.min(g, Math.hypot(wl[i * 3 + 1] - r.y, wl[i * 3 + 2] - r.z) - ROLLER.r);
      return g;
    };
    const bend = bendAt(p);
    const d = shinDir(bend).multiplyScalar(along).add(shinBack(bend).multiplyScalar(outAt(sp, bend)));
    const nominal = Math.atan2(d.z, -d.y);
    // The roller sits on the far side of the legs from the floor: turning the lever on (smaller angle) lifts it off.
    let lo = nominal - 0.2, hi = nominal + 0.2;
    for (let it = 0; it < 22; it++) {
      const a = (lo + hi) / 2;
      if (gapAt(a) > 0.001) lo = a; else hi = a;
    }
    return lo;
  });
  // Kept continuous through the curl (past upright the lever's angle would wrap round ±π).
  for (let i = 1; i < angles.length; i++) {
    while (angles[i] - angles[i - 1] > Math.PI) angles[i] -= 2 * Math.PI;
    while (angles[i] - angles[i - 1] < -Math.PI) angles[i] += 2 * Math.PI;
  }
  const fit: Fit = {
    ...f, knees: knees!, arm, angle: smoothTable(angles),
    machine: { kind: 'curl', pivotY: pivot.y, pivotZ: pivot.z, padR: ROLLER.r, rest: angles[0], padTop: PAD.top, padZ0, padZ1, handleY, handleZ },
  };
  fitCache.set(model, fit);
  return fit;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitLegCurl(model);
  const m = f.machine;
  const grips = [1, -1].map((s) => new Vector3(s * 0.2, m.handleY!, m.handleZ!)) as [Vector3, Vector3];
  const body = goalFor(model, f, f.knees, grips, p);
  const a = f.angle(p);
  return { body, props: { roller: new Vector3(0, m.pivotY, m.pivotZ).add(new Vector3(0, -Math.cos(a), Math.sin(a)).multiplyScalar(f.arm)) } };
}

export const legCurl: Clip = {
  id: 'ex-leg-curl',
  seconds: 3,
  equipment: ['legMachine'],
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: PHASES.down, label: 'Legs down' },
    { until: PHASES.up, label: 'Curling the heels up' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.lower, label: 'Lowering slowly' },
  ],
  fov: 30,
  views: {
    // From the left side (the lever is on the right): the knees' hinge and the hips down on the pad.
    threeQuarter: { azimuth: [[-50, -15], [15, 50]], elevation: [10, 30], preferElevation: 16, preferAzimuth: [-30, 30] },
    side: { azimuth: [[-10, 10]], elevation: [0, 20], preferElevation: 8, preferAzimuth: [0] },
    front: { azimuth: [[-110, -70]], elevation: [12, 32], preferElevation: 18, preferAzimuth: [-90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    const r = frame.props.roller;
    return r ? [r.clone().setX(0.2), r.clone().setX(-0.2)] : [];
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitLegCurl(model);
    return { sample: (t: number) => frameAt(model, curlAt(t)), kit: { legMachine: f.machine } };
  },
};
