/**
 * Barbell bent-over row, authored in real 3D (metres).
 *
 * Set-up: feet hip-width, knees bent about 24°, hinged forward to a fixed trunk angle (about
 * 60° from upright, back flat), the bar hanging at arm's length under the shoulders with an
 * overhand grip a little wider than the shoulders.
 *
 * One repetition: the trunk and legs stay still (that is what separates it from a deadlift or
 * Romanian deadlift, which move the hips). The shoulder blades draw back, then the elbows
 * drive up and back, about 50° out from the body, until the bar touches the lower ribs. A
 * short squeeze, a slower lowering to straight arms, and a moment hanging.
 *
 * Fitted to the figure when first used:
 * - straight arms are measured from the figure's own arm length;
 * - the hips' height and place are solved so the knees hold their set bend and the lifter and
 *   bar stay balanced over the middle of the feet across the pull;
 * - the bar's path is a straight line from the hang to the first touch of the lower ribs,
 *   tipped back just enough that it meets the body below the chest (found from the skin).
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, skinVertices, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, PreparedClip } from '../types';
import { newton, progressAt, regionOf, smoother } from './common';
import { BAR } from './benchPress';
import { barClearance, legFront, midFeet } from './deadlift';

/** Feet: half the distance between the ankles, and how far the toes turn out (radians). */
export const STANCE = { half: 0.12, out: (8 * Math.PI) / 180 };
/** Hands: half the distance between their centres along the bar (a little wider than the shoulders). */
export const GRIP = 0.27;
/** The knees' bend, held through the whole set (degrees). */
export const KNEE = 24;
/** The trunk's fixed angle forward from upright (radians, about 60°: the chest about 30–40° above level). */
export const LEAN = 1.05;
/** Elbow bend that counts as straight arms at the hang (degrees). */
export const ARM_BEND = 6;
/** How close the bar comes to the body at the top (m): touching, not pressing in. */
export const TOUCH = 0.004;
/** Where on the front of the trunk the bar should arrive: the lower ribs (rest height, model units). */
export const RIBS_Y = 4.95;
/** Lifter and bar (kg), for balance. */
export const MASS = { body: 80, bar: 50 };

const X = new Vector3(1, 0, 0);

/** Timing, 3.4 s a repetition: 1.0 s pull, a squeeze, 1.75 s lowering, a moment hanging. */
export const PHASES = { hang: 0.03, up: 0.33, squeeze: 0.42, down: 0.95 };
const KEYS: [number, number, number][] = [
  [PHASES.hang, 0, 0], [PHASES.up, 0, 0.97], [PHASES.squeeze, 0.97, 1], [PHASES.down, 1, 0], [1, 0, 0],
];
/** How far the bar has come up (0 = hanging, 1 = at the ribs). */
export const pullAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  pelvis: Vector3;
  /** The bar at the hang and at the top. */
  hang: Vector3;
  top: Vector3;
}

export const barAt = (f: Fit, u: number) => f.hang.clone().lerp(f.top, u);

/** The centre of mass of the lifter and the bar. */
export function systemCentre(s: Solved, bar: Vector3): Vector3 {
  return centreOfMass(s).multiplyScalar(MASS.body).add(bar.clone().multiplyScalar(MASS.bar)).multiplyScalar(1 / (MASS.body + MASS.bar));
}

function goalFor(pelvis: Vector3, bar: Vector3, u: number): BodyGoal {
  const leg = (s: number) => ({
    sole: new Vector3(s * STANCE.half, 0, 0),
    toes: new Vector3(s * Math.sin(STANCE.out), 0, Math.cos(STANCE.out)),
    knee: new Vector3(s * Math.sin(STANCE.out + 0.08), 0, Math.cos(STANCE.out + 0.08)),
  });
  // The shoulder blades lead the pull: most of their travel happens in the first part.
  const blades = smoother(u / 0.6);
  return {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, LEAN),
    // A flat, braced back.
    spine: [0, 0, 0, 0.02, 0.04],
    // The head in line with the back; the eyes on the floor a little ahead.
    neck: -0.12,
    head: 0,
    retract: 0.02 + 0.22 * blades,
    depress: 0.08,
    arms: [0, 1].map((i) => {
      const s = i === 0 ? 1 : -1;
      return {
        grip: bar.clone().add(new Vector3(s * GRIP, 0, 0)),
        // Overhand: the thumbs point in, towards each other.
        axis: new Vector3(-s, 0, 0),
        // The elbows travel up and back, angled out from the body.
        elbow: new Vector3(s * 0.8, 0.15, -1).normalize(),
        wristBack: 0,
      };
    }) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
}

/** The front of the trunk from the chest down to the waist, where the bar could touch. */
function trunkFront(model: HumanModel): Uint32Array {
  return regionOf(model, (x, y, z) => Math.abs(x) < 1.6 && y > 3.6 && y < 7.4 && z > 0.3);
}

/** How far the bar's surface is from the skin of `verts` (m), and the nearest vertex. */
function barGap(model: HumanModel, s: Solved, verts: Uint32Array, bar: Vector3): { gap: number; v: number } {
  const w = skinVertices(model, s.matrices, verts);
  let gap = Infinity, v = -1;
  for (let i = 0; i < verts.length; i++) {
    if (Math.abs(w[i * 3] - bar.x) > GRIP - 0.06) continue;
    const d = Math.hypot(w[i * 3 + 1] - bar.y, w[i * 3 + 2] - bar.z) - BAR.r;
    if (d < gap) { gap = d; v = verts[i]; }
  }
  return { gap, v };
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitBarbellRow(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const front = trunkFront(model);

  // Straight arms: the distance from the shoulder to the hand's grip with the elbows just short
  // of locked, measured with the arms hanging.
  const pelvis0 = new Vector3(0, 0.85, -0.12);
  const shoulderOf = (pel: Vector3) => solveBody(model, goalFor(pel, new Vector3(0, 0.4, 0.3), 0)).joints['shoulder.L'];
  const reachAt = (pel: Vector3) => {
    const sh = shoulderOf(pel);
    let lo = 0.3, hi = 0.8;
    for (let k = 0; k < 24; k++) {
      const d = (lo + hi) / 2;
      const bar = new Vector3(0, sh.y - Math.sqrt(Math.max(0, d * d - (GRIP - sh.x) ** 2)), sh.z);
      if (solveBody(model, goalFor(pel, bar, 0)).elbow[0] > ARM_BEND) lo = d; else hi = d;
    }
    return (lo + hi) / 2;
  };
  let reach = reachAt(pelvis0);
  // The bar hanging at arm's length under the shoulders.
  const hangOf = (pel: Vector3) => {
    const sh = shoulderOf(pel);
    return new Vector3(0, sh.y - Math.sqrt(reach * reach - (GRIP - sh.x) ** 2), sh.z);
  };

  // The top of the pull for a hang: along a line tipped back by `tip`, the first touch of the
  // trunk (the bar's surface `TOUCH` from the skin).
  const topFor = (pel: Vector3, hang: Vector3, tip: number) => {
    const dir = new Vector3(0, Math.cos(tip), -Math.sin(tip));
    let lo = 0, hi = 0.6;
    for (let k = 0; k < 22; k++) {
      const m = (lo + hi) / 2;
      const bar = hang.clone().addScaledVector(dir, m);
      const s = solveBody(model, goalFor(pel, bar, 1));
      if (barGap(model, s, front, bar).gap > TOUCH) lo = m; else hi = m;
    }
    const bar = hang.clone().addScaledVector(dir, lo);
    const s = solveBody(model, goalFor(pel, bar, 1));
    return { bar, s, v: barGap(model, s, front, bar).v };
  };
  const restY = (v: number) => model.positions[v * 3 + 1];

  // Hips: the knees at their bend, and the lifter and bar balanced over mid-foot on average
  // across the pull (the bar comes back a little as it rises). Two passes: the top depends on
  // the hips, the balance on the top.
  let pel = pelvis0.clone(), tip = 0.25, top = new Vector3();
  for (let pass = 0; pass < 3; pass++) {
    const shift = pass === 0 ? 0 : (() => {
      const hang = hangOf(pel);
      const a = systemCentre(solveBody(model, goalFor(pel, hang, 0)), hang).z;
      const b = systemCentre(solveBody(model, goalFor(pel, top, 1)), top).z;
      return (b - a) / 2;
    })();
    const u = newton(2, [pel.y, pel.z], ([y, z]) => {
      const p = new Vector3(0, y, z), hang = hangOf(p);
      const s = solveBody(model, goalFor(p, hang, 0));
      return [((s.knee[0] + s.knee[1]) / 2 - KNEE) * (Math.PI / 180) * 0.4, systemCentre(s, hang).z + shift - midFeet(s).z];
    }).u;
    pel = new Vector3(0, u[0], u[1]);
    // Straight arms measured again where the hips now are (the shoulders' height changes).
    reach = reachAt(pel);
    // Tip the path back until the bar meets the trunk at the lower ribs.
    const hang = hangOf(pel);
    let lo = 0, hi = 0.9;
    for (let k = 0; k < 14; k++) {
      tip = (lo + hi) / 2;
      if (restY(topFor(pel, hang, tip).v) > RIBS_Y) lo = tip; else hi = tip;
    }
    top = topFor(pel, hang, tip).bar;
  }
  const f: Fit = { pelvis: pel, hang: hangOf(pel), top };
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, u: number): ClipFrame {
  const f = fitBarbellRow(model);
  const bar = barAt(f, u);
  return { body: goalFor(f.pelvis, bar, u), props: { bar } };
}

/** How far the hanging bar is in front of the legs (for the tests). */
export function hangClearance(model: HumanModel): number {
  const f = fitBarbellRow(model);
  return barClearance(model, solveBody(model, goalFor(f.pelvis, f.hang, 0)), legFront(model), f.hang);
}

function plates(bar: Vector3): Vector3[][] {
  return [-1, 1].map((s) => [
    new Vector3(s * (BAR.collar + 0.03), bar.y, bar.z), new Vector3(s * (BAR.collar + 0.077), bar.y, bar.z),
  ]);
}

export const barbellRow: Clip = {
  id: 'ex-row',
  seconds: 3.4,
  equipment: ['barbell'],
  aspect: 6 / 5,
  phases: [
    { until: PHASES.hang, label: 'Arms straight' },
    { until: PHASES.up, label: 'Pulling' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.down, label: 'Lowering' },
    { until: 1, label: 'Arms straight' },
  ],
  fov: 30,
  views: {
    // From behind and to one side: the back that does the work, the shoulder blades drawing
    // together and the elbows driving past the trunk, with the bar still in view.
    threeQuarter: { azimuth: [[-60, -25]], elevation: [8, 35], preferElevation: 20, preferAzimuth: [-40], seeThrough: true },
    side: { azimuth: [[-10, 10]], elevation: [0, 20], preferElevation: 8, preferAzimuth: [0], seeThrough: true },
    front: { azimuth: [[75, 105]], elevation: [5, 30], preferElevation: 15, preferAzimuth: [90] },
  },
  occluders(frame: ClipFrame): Occluder[] {
    const bar = frame.props.bar;
    if (!bar) return [];
    return plates(bar).map(([a, b]) => ({ kind: 'cylinderX', x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), y: bar.y, z: bar.z, r: BAR.plateR }) as Occluder);
  },
  extent(frame: ClipFrame): Vector3[] {
    const pts: Vector3[] = [];
    const bar = frame.props.bar;
    if (bar) {
      for (const s of [-1, 1]) {
        pts.push(new Vector3(s * BAR.half, bar.y, bar.z));
        for (const dy of [-1, 1]) for (const dz of [-1, 1]) {
          pts.push(new Vector3(s * (BAR.collar + 0.077), bar.y + dy * BAR.plateR, bar.z + dz * BAR.plateR));
        }
      }
    }
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    fitBarbellRow(model);
    return { sample: (t: number) => frameAt(model, pullAt(t)) };
  },
};
