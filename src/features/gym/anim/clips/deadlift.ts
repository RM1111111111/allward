/**
 * Conventional barbell deadlift, authored in real 3D (metres).
 *
 * Set-up: the loaded bar rests on the floor on its plates, over the middle of the feet. Feet
 * about hip-width apart, toes turned out a little; the hands grip the bar overhand just
 * outside the legs, arms straight. The back is flat (neutral from the hips to the head), the
 * chest up, the shoulders a little in front of the bar, the hips above the knees.
 *
 * One repetition: push the floor away. The bar travels straight up, sliding close up the
 * shins and thighs, the hips and knees straightening together until the lifter stands tall
 * with the bar against the thighs (hips through, not leaning back). Then the same path down:
 * hips back first, knees bending once the bar is past them, until the plates touch the floor
 * again for a brief dead stop.
 *
 * Fitted to the figure when first used, at each height of the bar: the hips' height that keeps
 * the arms straight, the trunk's lean that keeps the legs just behind the bar, and where the
 * hips must be for the lifter and the bar together to balance over the feet.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, rigOf, skinVertices, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, PreparedClip } from '../types';
import { progressAt, regionOf, smoothTable } from './common';
import { BAR } from './benchPress';

/** Feet: half the distance between the ankles, and how far the toes turn out (radians). */
export const STANCE = { half: 0.11, out: (10 * Math.PI) / 180 };
/** Hands: half the distance between their centres along the bar (just outside the legs). */
export const GRIP = 0.28;
/** Masses (kg) for balance: the lifter, and the bar with its plates. */
export const MASS = { body: 80, bar: 60 };
/** How far the legs' skin stays behind the bar's surface as it travels (m). */
export const CLEAR = 0.008;
/** At the set-up the shins come right up to the bar (m). */
export const START_CLEAR = 0.003;
/** Elbow bend that counts as straight arms (degrees), and knee bend at the top. */
export const ARM_BEND = 6;
export const TOP_KNEE = 5;
/** The trunk at lockout (radians forward of upright): standing tall, hips through, not leaning back. */
export const LEAN_TOP = 0.03;
/** How far the shoulders sit in front of the bar at the set-up, at least (m). */
export const START_AHEAD = 0.03;
/**
 * On the floor the bar sits over the middle of the feet: this far ahead of their exact middle
 * (m), where the shins can come up to it with the hips above the knees.
 */
export const FLOOR_AHEAD = 0.03;

const X = new Vector3(1, 0, 0);

/** Timing, 4.5 s a repetition: a dead stop on the floor, 1.6 s up, a moment standing tall, 1.8 s down. */
export const PHASES = { floor: 0.03, up: 0.39, top: 0.53, down: 0.96 };
const KEYS: [number, number, number][] = [
  [PHASES.floor, 1, 1], [PHASES.up, 1, 0.004], [PHASES.top, 0.004, 0], [PHASES.down, 0, 1], [1, 1, 1],
];
/** How low the bar is (0 = standing tall at lockout, 1 = plates on the floor). */
export const depthAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  /** The bar's height at lockout (its centre, m), and its place along the floor at lockout and on the floor. */
  lockY: number;
  topZ: number;
  floorZ: number;
  /** Through the lift (0 = lockout, 1 = floor): pelvis height and place, and the trunk's lean. */
  y: (p: number) => number;
  z: (p: number) => number;
  lean: (p: number) => number;
}

/** The bar's centre through the lift: a straight line from the floor (over mid-foot) to lockout (on the thighs). */
export const barAt = (f: Pick<Fit, 'lockY' | 'topZ' | 'floorZ'>, p: number) =>
  new Vector3(0, f.lockY + (BAR.plateR - f.lockY) * p, f.topZ + (f.floorZ - f.topZ) * p);

/**
 * The lifter's goal at a pelvis place, trunk lean and depth (0 = lockout, 1 = floor), the hands
 * `grip` either side of the bar's middle (the deadlift's own grip unless given; the power clean
 * shares this pull with a wider one).
 */
export function pullGoal(pelvis: Vector3, lean: number, p: number, bar: Vector3, grip = GRIP): BodyGoal {
  const leg = (s: number) => ({
    sole: new Vector3(s * STANCE.half, 0, 0),
    toes: new Vector3(s * Math.sin(STANCE.out), 0, Math.cos(STANCE.out)),
    // Knees track out over the toes.
    knee: new Vector3(s * Math.sin(STANCE.out + 0.08), 0, Math.cos(STANCE.out + 0.08)),
  });
  return {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, lean),
    // A flat, braced back; the chest up a touch.
    spine: [0, 0, 0, 0.03, 0.05],
    // The head in line with the back, eyes on the floor a couple of metres ahead.
    neck: -0.12 * p,
    head: 0,
    // Shoulders pulled down and back by the lats; squeezed back at the top.
    retract: 0.06 + 0.14 * (1 - p),
    depress: 0.08,
    arms: [0, 1].map((i) => {
      const s = i === 0 ? 1 : -1;
      return {
        grip: bar.clone().add(new Vector3(s * grip, 0, 0)),
        // Overhand: the thumbs point in, towards each other.
        axis: new Vector3(-s, 0, 0),
        // The point of the elbow faces back and a little out.
        elbow: new Vector3(s * 0.3, 0, -1).normalize(),
        wristBack: 0,
      };
    }) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
}

/** The middle of the feet (halfway from heel to toes), on the floor. */
export function midFeet(s: Solved): Vector3 {
  const m = s.joints['heel.L'].clone().lerp(s.joints['toe.L'], 0.5).add(s.joints['heel.R'].clone().lerp(s.joints['toe.R'], 0.5)).multiplyScalar(0.5);
  m.y = 0;
  return m;
}

/** The centre of mass of the lifter and the bar. */
export function systemCentre(s: Solved, bar: Vector3): Vector3 {
  return centreOfMass(s).multiplyScalar(MASS.body).add(bar.clone().multiplyScalar(MASS.bar)).multiplyScalar(1 / (MASS.body + MASS.bar));
}

/**
 * How far the bar's surface is in front of the skin of `verts` at its height (m; negative
 * where the bar would be inside or behind them).
 */
export function barClearance(model: HumanModel, s: Solved, verts: Uint32Array, bar: Vector3): number {
  const w = skinVertices(model, s.matrices, verts);
  let m = Infinity;
  for (let i = 0; i < verts.length; i++) {
    const dy = w[i * 3 + 1] - bar.y, dz = w[i * 3 + 2] - bar.z;
    if (Math.abs(dy) > 0.03) continue;
    m = Math.min(m, dz < 0 ? Math.hypot(dy, dz) - BAR.r : -Math.hypot(dy, dz) - BAR.r);
  }
  return m;
}

/** The front of the legs, between the hands: thighs, knees and shins. */
export function legFront(model: HumanModel): Uint32Array {
  const R = rigOf(model);
  const hipY = R.lm('hip.L').y;
  return regionOf(model, (x, y, z) => Math.abs(x) < 2.0 && y < hipY + 0.3 && y > R.lm('ankle.L').y + 0.4 && z > -0.5);
}

const fitCache = new WeakMap<HumanModel, Map<number, Fit>>();

/** The pull fitted to the figure, for the deadlift's grip or (the power clean) another hand width. */
export function fitDeadlift(model: HumanModel, grip = GRIP): Fit {
  const hit = fitCache.get(model)?.get(grip);
  if (hit) return hit;
  const R = rigOf(model);
  const legs = legFront(model);
  const { thigh: t1, shin: t2 } = R.len;
  const reach = (a: number, b: number, bendDeg: number) => Math.sqrt(a * a + b * b + 2 * a * b * Math.cos((bendDeg * Math.PI) / 180));
  const legReach = reach(t1, t2, TOP_KNEE);
  const mid = (s: Solved, a: string) => s.joints[a + '.L'].clone().add(s.joints[a + '.R']).multiplyScalar(0.5);

  // 1. Lockout: standing tall, knees almost straight, the trunk upright, the bar hanging at
  //    the end of straight arms (hands just outside the thighs, so a little forward of
  //    vertical) and resting against the front of the thighs; lifter and bar balanced over
  //    the feet. This sets the bar's line for the whole lift.
  const bar = new Vector3(0, 0.75, 0.1);
  const pelvis = new Vector3(0, 0.95, 0);
  const topLean = LEAN_TOP;
  const pose = () => solveBody(model, pullGoal(pelvis, topLean, 0, bar, grip));
  let s = pose();
  for (let it = 0, span = 0.1; it < 25; it++) {
    // The bar's height where the arms hang just short of locked (searched more narrowly as it settles).
    let lo = bar.y - span, hi = bar.y + span;
    for (let k = 0; k < 12; k++) {
      bar.y = (lo + hi) / 2;
      if (pose().elbow[0] > ARM_BEND) hi = bar.y; else lo = bar.y;
    }
    s = pose();
    const dy = legReach - s.joints['hip.L'].distanceTo(s.joints['ankle.L']);
    const dz = CLEAR - barClearance(model, s, legs, bar);
    const dp = 0.8 * (midFeet(s).z - systemCentre(s, bar).z);
    pelvis.y += dy;
    bar.z += dz;
    pelvis.z += dp;
    s = pose();
    span = Math.max(0.005, 4 * Math.max(Math.abs(dy), Math.abs(dz), Math.abs(dp)));
    if (Math.max(Math.abs(dy), Math.abs(dz), Math.abs(dp)) < 2e-5) break;
  }
  // Straight arms, measured from the shoulder to where the hand holds the bar.
  const gripOf = (b: Vector3) => b.clone().add(new Vector3(grip, 0, 0));
  const armReach = s.joints['shoulder.L'].distanceTo(gripOf(bar));
  const line = { lockY: bar.y, topZ: bar.z, floorZ: midFeet(s).z + FLOOR_AHEAD };
  const topAhead = mid(s, 'shoulder').z - bar.z;

  // 2. Below lockout: for a bar height and how far the shoulders are ahead of the bar, the
  //    pelvis and lean that keep the arms straight, put the shoulders there, and balance.
  type State = [number, number, number];
  const solve = (p: number, ahead: number, x: State): { x: State; s: Solved; ok: boolean } => {
    const b = barAt(line, p);
    const at = (u: State) => solveBody(model, pullGoal(new Vector3(0, u[0], u[1]), u[2], p, b, grip));
    const res = (q: Solved): State => [q.joints['shoulder.L'].distanceTo(gripOf(b)) - armReach, mid(q, 'shoulder').z - b.z - ahead, systemCentre(q, b).z - midFeet(q).z];
    let u: State = [...x];
    let q = at(u);
    for (let it = 0; it < 8; it++) {
      const r = res(q);
      if (Math.max(...r.map(Math.abs)) < 2e-4) break;
      // Newton's method with a numerical Jacobian.
      const J = [0, 1, 2].map((k) => {
        const v: State = [...u];
        v[k] += 1e-3;
        return res(at(v)).map((rv, i) => (rv - r[i]) / 1e-3);
      }); // J[k][i] = d r_i / d u_k
      const m = [[J[0][0], J[1][0], J[2][0]], [J[0][1], J[1][1], J[2][1]], [J[0][2], J[1][2], J[2][2]]];
      const det = (A: number[][]) => A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
      const D = det(m);
      if (!Number.isFinite(D) || Math.abs(D) < 1e-12) break;
      const du = [0, 1, 2].map((k) => det(m.map((row, i) => row.map((c, j) => (j === k ? -r[i] : c)))) / D);
      const scale = Math.min(1, 0.15 / Math.max(...du.map(Math.abs)));
      u = u.map((v, k) => v + du[k] * scale) as State;
      q = at(u);
    }
    return { x: u, s: q, ok: Math.max(...res(q).map(Math.abs)) < 1e-3 };
  };

  // 3. The set-up: the shoulders just far enough ahead of the bar that the shins come close
  //    to it without touching.
  const STEPS = 10;
  let x: State = [pelvis.y, pelvis.z, topLean];
  const path: State[] = [];
  for (let j = 0; j <= STEPS; j++) {
    const p = j / STEPS;
    x = solve(p, topAhead + (START_AHEAD - topAhead) * p, x).x;
    path.push(x);
  }
  // (Too far ahead and the arms cannot reach the bar at all: treated as too far.)
  let lo = -0.05, hi = 0.25;
  for (let it = 0; it < 14; it++) {
    const ahead = (lo + hi) / 2;
    const r = solve(1, ahead, path[STEPS]);
    if (!r.ok || barClearance(model, r.s, legs, barAt(line, 1)) > START_CLEAR) hi = ahead; else lo = ahead;
  }
  // Never behind the bar: the shoulders sit a little in front of it (not squatting the lift).
  const startAhead = Math.max(hi, START_AHEAD);
  // 4. In between, the shoulders' lead shrinks smoothly from the set-up to lockout; wherever
  //    that would bring the legs into the bar, the shoulders lead a little more.
  x = [pelvis.y, pelvis.z, topLean];
  const ys: number[] = [], zs: number[] = [], leans: number[] = [];
  for (let j = 0; j <= STEPS; j++) {
    const p = j / STEPS;
    let ahead = topAhead + (startAhead - topAhead) * p;
    let r = solve(p, ahead, x);
    const b = barAt(line, p);
    for (let k = 0; k < 12 && j > 0 && barClearance(model, r.s, legs, b) < CLEAR - 1e-3; k++) {
      ahead += 0.01;
      r = solve(p, ahead, r.x);
    }
    x = r.x;
    ys.push(x[0]); zs.push(x[1]); leans.push(x[2]);
  }
  const f: Fit = { ...line, y: smoothTable(ys), z: smoothTable(zs), lean: smoothTable(leans) };
  if (!fitCache.has(model)) fitCache.set(model, new Map());
  fitCache.get(model)!.set(grip, f);
  return f;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitDeadlift(model);
  const bar = barAt(f, p);
  return { body: pullGoal(new Vector3(0, f.y(p), f.z(p)), f.lean(p), p, bar), props: { bar } };
}

function plates(bar: Vector3): Vector3[][] {
  return [-1, 1].map((s) => [
    new Vector3(s * (BAR.collar + 0.03), bar.y, bar.z), new Vector3(s * (BAR.collar + 0.077), bar.y, bar.z),
  ]);
}

export const deadlift: Clip = {
  id: 'ex-deadlift',
  seconds: 4.5,
  equipment: ['barbell'],
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: PHASES.floor, label: 'Set' },
    { until: PHASES.up, label: 'Pushing the floor away' },
    { until: PHASES.top, label: 'Standing tall' },
    { until: PHASES.down, label: 'Lowering' },
    { until: 1, label: 'Set' },
  ],
  fov: 30,
  views: {
    // From in front and to one side, nearer the side than the front: the flat back, the hips
    // and knees, and the bar's path close to the legs, with the long bar foreshortened so the
    // lifter fills the frame. The near plates are drawn see-through where they cross the body.
    threeQuarter: { azimuth: [[18, 40]], elevation: [5, 30], preferElevation: 14, preferAzimuth: [24], seeThrough: true },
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
    fitDeadlift(model);
    return { sample: (t: number) => frameAt(model, depthAt(t)) };
  },
};
