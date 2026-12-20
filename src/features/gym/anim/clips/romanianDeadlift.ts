/**
 * Romanian deadlift (barbell), authored in real 3D (metres).
 *
 * Set-up: standing tall holding the bar at the hips with an overhand grip just outside the
 * legs, arms straight, feet hip-width apart, knees softly bent.
 *
 * One repetition: a hip hinge. The hips push back and the trunk tips forward with a flat back,
 * the bar sliding down the front of the thighs, until it is just below the knees (a strong
 * stretch in the hamstrings). The knees keep the same soft bend all the way: this is not a
 * squat. Then the glutes drive the hips forward to stand tall again. The bar never touches
 * the floor: it moves straight up and down, close to the legs, over the middle of the feet.
 *
 * Fitted to the figure when first used, at each depth: the hips' height and place, the trunk's
 * lean and the bar's place along the floor that together keep the arms straight, the knees at
 * their set bend, the bar just in front of the legs, and the lifter and bar balanced over the
 * middle of the feet. (Four conditions, four unknowns, solved together.)
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, PreparedClip } from '../types';
import { progressAt, smoothTable } from './common';
import { BAR } from './benchPress';
import { barClearance, legFront, midFeet, systemCentre } from './deadlift';

/** Feet: half the distance between the ankles, and how far the toes turn out (radians). */
export const STANCE = { half: 0.11, out: (8 * Math.PI) / 180 };
/** Hands: half the distance between their centres along the bar (just outside the legs). */
export const GRIP = 0.28;
/** The knees' soft bend, held through the whole movement (degrees). */
export const KNEE = 20;
/** Elbow bend that counts as straight arms (degrees). */
export const ARM_BEND = 6;
/** How far the bar's surface stays in front of the legs' skin (m): sliding down them, not dragging. */
export const CLEAR = 0.006;
/** The trunk at the top (radians forward of upright): standing tall. */
export const LEAN_TOP = 0.03;
/** At the bottom, the bar's centre this far below the knee joints (m): "just below the knees". */
export const BELOW_KNEE = 0.05;

const X = new Vector3(1, 0, 0);

/** Timing, 4.0 s a repetition: 1.8 s down, a brief stretch, 1.7 s up, a moment standing tall. */
export const PHASES = { top: 0.02, down: 0.47, bottom: 0.52, up: 0.94 };
const KEYS: [number, number, number][] = [
  [PHASES.top, 0, 0], [PHASES.down, 0, 0.98], [PHASES.bottom, 0.98, 1], [PHASES.up, 1, 0], [1, 0, 0],
];
/** How deep the hinge is (0 = standing tall, 1 = bar just below the knees). */
export const depthAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  /** The bar's height at the top and the bottom (its centre, m). */
  topY: number;
  bottomY: number;
  /** Through the hinge (0 = top, 1 = bottom): pelvis height and place, the trunk's lean, and the bar's place along the floor. */
  y: (p: number) => number;
  z: (p: number) => number;
  lean: (p: number) => number;
  barZ: (p: number) => number;
}

export const barAt = (f: Fit, p: number) => new Vector3(0, f.topY + (f.bottomY - f.topY) * p, f.barZ(p));

function goalFor(pelvis: Vector3, lean: number, p: number, bar: Vector3): BodyGoal {
  const leg = (s: number) => ({
    sole: new Vector3(s * STANCE.half, 0, 0),
    toes: new Vector3(s * Math.sin(STANCE.out), 0, Math.cos(STANCE.out)),
    knee: new Vector3(s * Math.sin(STANCE.out + 0.05), 0, Math.cos(STANCE.out + 0.05)),
  });
  return {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, lean),
    // A flat, braced back; the chest proud.
    spine: [0, 0, 0, 0.02, 0.04],
    // The head in line with the back (eyes going to the floor a little ahead as the trunk tips).
    neck: -0.06 * Math.max(0, p),
    head: 0,
    // The lats hold the bar in against the legs: shoulders down and back.
    retract: 0.1,
    depress: 0.1,
    arms: [0, 1].map((i) => {
      const s = i === 0 ? 1 : -1;
      return {
        grip: bar.clone().add(new Vector3(s * GRIP, 0, 0)),
        // Overhand: the thumbs point in, towards each other.
        axis: new Vector3(-s, 0, 0),
        elbow: new Vector3(s * 0.3, 0, -1).normalize(),
        wristBack: 0,
      };
    }) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
}

/**
 * Solves a small square system r(u) = 0: Newton's method with a numerical Jacobian, damped
 * (least squares with a small ridge) so a step stays sensible where a condition stops responding
 * for a moment, as when a limb reaches full stretch.
 */
function newton(n: number, u0: number[], res: (u: number[]) => number[], maxStep = 0.08): { u: number[]; err: number } {
  let u = [...u0];
  let r = res(u);
  for (let it = 0; it < 30; it++) {
    if (Math.max(...r.map(Math.abs)) < 5e-5) break;
    // J[i][k] = d r_i / d u_k
    const J = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let k = 0; k < n; k++) {
      const v = [...u]; v[k] += 1e-3;
      const rv = res(v);
      for (let i = 0; i < n; i++) J[i][k] = (rv[i] - r[i]) / 1e-3;
    }
    // (JᵀJ + λI) du = -Jᵀr, by Gaussian elimination with partial pivoting.
    const A = Array.from({ length: n }, (_, a) => {
      const row = Array.from({ length: n }, (_, b) => J.reduce((m, Ji) => m + Ji[a] * Ji[b], 0) + (a === b ? 1e-6 : 0));
      return [...row, -J.reduce((m, Ji, i) => m + Ji[a] * r[i], 0)];
    });
    for (let c = 0; c < n; c++) {
      let piv = c;
      for (let i = c + 1; i < n; i++) if (Math.abs(A[i][c]) > Math.abs(A[piv][c])) piv = i;
      [A[c], A[piv]] = [A[piv], A[c]];
      for (let i = c + 1; i < n; i++) {
        const m = A[i][c] / A[c][c];
        for (let j = c; j <= n; j++) A[i][j] -= m * A[c][j];
      }
    }
    const du = new Array<number>(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let sum = A[i][n];
      for (let j = i + 1; j < n; j++) sum -= A[i][j] * du[j];
      du[i] = sum / A[i][i];
    }
    const scale = Math.min(1, maxStep / Math.max(...du.map(Math.abs)));
    // Take the step, halving it until it helps.
    let best = Infinity, next = u, rNext = r;
    for (let h = scale; h > scale / 64; h /= 2) {
      const v = u.map((x, k) => x + du[k] * h), rv = res(v);
      const e = Math.max(...rv.map(Math.abs));
      if (e < best) { best = e; next = v; rNext = rv; }
      if (e < Math.max(...r.map(Math.abs))) break;
    }
    u = next; r = rNext;
  }
  return { u, err: Math.max(...r.map(Math.abs)) };
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitRomanianDeadlift(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const legs = legFront(model);
  const gripOf = (b: Vector3) => b.clone().add(new Vector3(GRIP, 0, 0));

  // Straight arms, measured from the shoulder to where the hand holds the bar: found in a
  // standing pose by lowering the bar until the elbows are just short of locked.
  let armReach: number;
  {
    const bar = new Vector3(0, 0.75, 0.1), pelvis = new Vector3(0, 0.95, 0);
    let lo = 0.4, hi = 1.0;
    for (let k = 0; k < 24; k++) {
      bar.y = (lo + hi) / 2;
      if (solveBody(model, goalFor(pelvis, LEAN_TOP, 0, bar)).elbow[0] > ARM_BEND) hi = bar.y; else lo = bar.y;
    }
    const s = solveBody(model, goalFor(pelvis, LEAN_TOP, 0, bar));
    armReach = s.joints['shoulder.L'].distanceTo(gripOf(bar));
  }

  /** The four conditions for a pose and bar: straight arms, the set knee bend, the bar just in front of the legs, balance. */
  const conditions = (s: Solved, bar: Vector3) => [
    s.joints['shoulder.L'].distanceTo(gripOf(bar)) - armReach,
    ((s.knee[0] + s.knee[1]) / 2 - KNEE) * (Math.PI / 180) * 0.4,
    barClearance(model, s, legs, bar) - CLEAR,
    systemCentre(s, bar).z - midFeet(s).z,
  ];

  // The top: the trunk upright; the bar's height comes out of the arms' length.
  const top = newton(4, [0.9, -0.03, 0.76, 0.08], ([y, z, by, bz]) => {
    const bar = new Vector3(0, by, bz);
    return conditions(solveBody(model, goalFor(new Vector3(0, y, z), LEAN_TOP, 0, bar)), bar);
  }).u;
  const topY = top[2];

  // How deep: the bar just below the knees. The knees hardly move in a hinge (their bend is
  // held and the shins stay near vertical), so their height at the top sets it.
  const topPose = solveBody(model, goalFor(new Vector3(0, top[0], top[1]), LEAN_TOP, 0, new Vector3(0, top[2], top[3])));
  const bottomY = (topPose.joints['knee.L'].y + topPose.joints['knee.R'].y) / 2 - BELOW_KNEE;

  // Below the top: the bar at its height for the depth; the trunk's lean comes out. Each depth
  // starts from the one above it.
  const STEPS = 10;
  const path: number[][] = [[top[0], top[1], LEAN_TOP, top[3]]];
  for (let j = 1; j <= STEPS; j++) {
    const p = j / STEPS;
    path.push(newton(4, path[j - 1], ([y, z, lean, bz]) => {
      const bar = new Vector3(0, topY + (bottomY - topY) * p, bz);
      return conditions(solveBody(model, goalFor(new Vector3(0, y, z), lean, p, bar)), bar);
    }).u);
  }
  const col = (k: number) => smoothTable(path.map((u) => u[k]));
  const f: Fit = { topY, bottomY, y: col(0), z: col(1), lean: col(2), barZ: col(3) };
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitRomanianDeadlift(model);
  const bar = barAt(f, p);
  return { body: goalFor(new Vector3(0, f.y(p), f.z(p)), f.lean(p), p, bar), props: { bar } };
}

function plates(bar: Vector3): Vector3[][] {
  return [-1, 1].map((s) => [
    new Vector3(s * (BAR.collar + 0.03), bar.y, bar.z), new Vector3(s * (BAR.collar + 0.077), bar.y, bar.z),
  ]);
}

export const romanianDeadlift: Clip = {
  id: 'ex-rdl',
  seconds: 4,
  equipment: ['barbell'],
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: PHASES.top, label: 'Standing tall' },
    { until: PHASES.down, label: 'Hips back' },
    { until: PHASES.bottom, label: 'Hamstring stretch' },
    { until: PHASES.up, label: 'Hips forward' },
    { until: 1, label: 'Standing tall' },
  ],
  fov: 30,
  views: {
    // From in front and to one side, nearer the side: the hips travelling back, the flat back,
    // the still shins and the bar's straight path close to the legs. The near plates are drawn
    // see-through where they cross the body.
    threeQuarter: { azimuth: [[18, 40]], elevation: [5, 30], preferElevation: 14, preferAzimuth: [26], seeThrough: true },
    side: { azimuth: [[-10, 10]], elevation: [0, 20], preferElevation: 6, preferAzimuth: [0], seeThrough: true },
    front: { azimuth: [[80, 100]], elevation: [0, 25], preferElevation: 10, preferAzimuth: [90] },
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
    fitRomanianDeadlift(model);
    return { sample: (t: number) => frameAt(model, depthAt(t)) };
  },
};
