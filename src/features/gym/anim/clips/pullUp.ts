/**
 * Pull-up, authored in real 3D (metres).
 *
 * Set-up: hanging from a fixed bar with an overhand grip (palms facing forward) a little wider
 * than the shoulders, arms straight, shoulders up by the ears (a full, dead hang). Legs together
 * and still, a little in front of the body, knees soft, toes pointed, feet clear of the floor.
 *
 * One repetition: first the shoulders draw down and back, then the elbows drive down and out
 * to the sides, pulling the body straight up until the chin is over the bar, the chest rising
 * towards it. The body leans back a little as it rises, the head tipping back, so the face
 * passes behind the bar. A brief hold, then a slow lowering to the full hang. No swinging: the
 * body's centre of mass stays directly under the hands throughout.
 *
 * Fitted to the figure when first used: the hang is where the arms are almost straight; the top
 * is where the chin clears the bar; at every height the body is placed so its weight hangs
 * straight under the bar, leaning back just enough that the face, neck and chest stay clear of
 * the bar; the bar is set at the height that keeps the toes clear of the floor in the hang.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, rigOf, skinVertices, solveBody, type Solved, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { lowest, newton, progressAt, smoother, smoothTable } from './common';

/** The bar: radius, half its length between the uprights, its depth. Its height is fitted. */
export const BAR = { r: 0.016, half: 0.6, z: 0 };
/** Hands: half the distance between their centres along the bar (a little wider than the shoulders). */
export const GRIP = 0.27;
/** Elbow bend (degrees) in the dead hang: arms straight but not locked. */
export const HANG_ELBOW = 8;
/** In the hang, the toes this far above the floor (m). */
export const FEET_CLEAR = 0.12;
/** At the top, the bottom of the chin this far above the top of the bar (m). */
export const CHIN_OVER = 0;
/** The face, neck and chest stay at least this far from the bar's surface (m). */
export const CLEAR = 0.015;
/** How far the body leans back (radians): at the hang, and at least this much at the top. */
export const LEAN = { hang: 0.03, top: 0.18 };
/**
 * What sets one hanging pull apart from another: the hands' half-spacing, the grip (overhand:
 * palms forward, thumbs in; underhand: palms facing you, thumbs out), and which way the elbows
 * drive (as the elbow's pole, for the left arm).
 */
export interface PullSpec { grip: number; underhand: boolean; elbow: [number, number, number] }
/** The pull-up: overhand, a little wider than the shoulders, elbows down and out to the sides. */
export const OVERHAND: PullSpec = { grip: GRIP, underhand: false, elbow: [0.65, -0.4, 0.6] };
/** The chin-up: underhand, about shoulder-width, elbows down and forward in front of the body. */
export const UNDERHAND: PullSpec = { grip: 0.19, underhand: true, elbow: [0.3, -0.4, 0.9] };
/** Legs: held a little in front of the body (radians), knees soft (degrees), toes pointed (radians). */
export const LEGS = { forward: 0.1, knee: 12, point: 0.6 };

const X = new Vector3(1, 0, 0);
const D2R = Math.PI / 180;

/** Timing, 3.6 s a repetition: a moment in the hang, 1.2 s up, a brief hold, 1.9 s down. */
export const PHASES = { hang: 0.03, up: 0.37, top: 0.45, down: 0.97 };
const KEYS: [number, number, number][] = [
  [PHASES.hang, 0, 0], [PHASES.up, 0, 0.98], [PHASES.top, 0.98, 1], [PHASES.down, 1, 0], [1, 0, 0],
];
/** How far up the body is (0 = dead hang, 1 = chin over the bar). */
export const heightAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  /** The bar's height (its centre, m). */
  barY: number;
  /** Through the pull (0 = hang, 1 = top): pelvis height and depth, and the lean back. */
  y: (p: number) => number;
  z: (p: number) => number;
  lean: (p: number) => number;
}

/** Shoulders: up by the ears in the hang, drawn down and back as the pull starts, then held. */
export const depressAt = (p: number) => -0.12 + 0.36 * smoother(p / 0.35);
export const retractAt = (p: number) => 0.02 + 0.1 * smoother(p / 0.35);

function goalFor(model: HumanModel, pelvis: Vector3, lean: number, p: number, barY: number, spec: PullSpec = OVERHAND): BodyGoal {
  const R = rigOf(model);
  const orient = axisAngle(X, -lean);
  const at = (name: string) => R.lm(name).sub(R.pivot(R.bone.hips)).multiplyScalar(R.k).applyQuaternion(orient).add(pelvis);
  // Legs: together, a little forward, knees soft, toes pointed; they do not move against the trunk.
  const a = LEGS.forward + lean, k = LEGS.knee * D2R;
  const dir = (ang: number) => new Vector3(0, -Math.cos(ang), Math.sin(ang));
  const leg = (sd: string, s: number) => {
    const hip = at('hip' + sd);
    const ankle = hip.clone().addScaledVector(dir(a + k / 2), R.len.thigh).addScaledVector(dir(a - k / 2), R.len.shin);
    ankle.x -= s * 0.035;
    // The foot square to the shin, then pointed.
    return { sole: new Vector3(), toes: new Vector3(0, 0, 1), knee: new Vector3(0, 0.2, 1).normalize(), ankle, footPitch: a - k / 2 - LEGS.point };
  };
  return {
    pelvis: pelvis.clone(),
    orient,
    spine: [0, 0, 0, 0.03, 0.05],
    // The head tips back as the face comes up past the bar: eyes on the bar.
    neck: -0.05 - 0.2 * smoother(p),
    head: -0.05 * smoother(p),
    retract: retractAt(p),
    depress: depressAt(p),
    arms: [0, 1].map((i) => {
      const s = i === 0 ? 1 : -1;
      return {
        // On the bar, thumbs wrapped round (overhand: thumbs point in; underhand: out); the elbows
        // drive down (out to the sides, or forward), the forearms close to vertical.
        grip: new Vector3(s * spec.grip, barY, BAR.z), axis: new Vector3(spec.underhand ? s : -s, 0, 0),
        elbow: new Vector3(s * spec.elbow[0], spec.elbow[1], spec.elbow[2]).normalize(), wristBack: 0,
      };
    }) as BodyGoal['arms'],
    legs: [leg('.L', 1), leg('.R', -1)],
  };
}

const fitCache = new Map<PullSpec, WeakMap<HumanModel, Fit>>();

export function fitPullUp(model: HumanModel, spec: PullSpec = OVERHAND): Fit {
  if (!fitCache.has(spec)) fitCache.set(spec, new WeakMap());
  const cache = fitCache.get(spec)!;
  const hit = cache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  // The chin: the lowest point of the front of the head.
  const headC = R.lm('headC');
  const headVerts = verticesOf(model, [R.bone.head], 0.6).filter((v) => model.positions[v * 3 + 2] > headC.z + 0.3);
  let chin = headVerts[0];
  for (const v of headVerts) if (model.positions[v * 3 + 1] < model.positions[chin * 3 + 1]) chin = v;
  const chinVerts = Uint32Array.from([chin]);
  // What must stay clear of the bar: face, neck and the top of the chest (not the arms).
  const front = verticesOf(model, [R.bone.head, R.bone.neck, R.bone.spine01, R.bone.spine02, R.bone['clavicle.L'], R.bone['clavicle.R']], 0.3);
  const toes = verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5);

  const solveAt = (y: number, z: number, lean: number, p: number) => solveBody(model, goalFor(model, new Vector3(0, y, z), lean, p, 0, spec));
  /** The face, neck and chest's closest approach to the bar's surface (bar at height 0). */
  const clearance = (s: Solved) => {
    const w = skinVertices(model, s.matrices, front);
    let m = Infinity;
    for (let j = 0; j < front.length; j++) {
      if (Math.abs(w[j * 3]) > 0.2) continue;
      m = Math.min(m, Math.hypot(w[j * 3 + 1], w[j * 3 + 2] - BAR.z) - BAR.r);
    }
    return m;
  };
  const sway = (s: Solved) => centreOfMass(s).z - BAR.z;
  const elbow = (s: Solved) => (s.elbow[0] + s.elbow[1]) / 2;

  // The hang: arms almost straight, the weight straight under the bar.
  // (The elbow's angle changes too sharply near straight to solve for directly: search the height.)
  const under = (y: number, z0: number, lean: number, p: number) => newton(1, [z0], ([z]) => [sway(solveAt(y, z, lean, p))]).u[0];
  const hang = [-0.95, 0];
  {
    let lo = -1.3, hi = -0.8;
    for (let it = 0; it < 24; it++) {
      const y = (lo + hi) / 2;
      hang[1] = under(y, hang[1], LEAN.hang, 0);
      if (elbow(solveAt(y, hang[1], LEAN.hang, 0)) > HANG_ELBOW) hi = y; else lo = y;
    }
    hang[0] = hi;
    hang[1] = under(hi, hang[1], LEAN.hang, 0);
  }
  // The top: chin over the bar, weight under it, leaning back at least as set, more if the face
  // needs it to clear the bar.
  const chinY = (s: Solved) => skinVertices(model, s.matrices, chinVerts)[1];
  let top = newton(2, [hang[0] + 0.5, hang[1]], ([y, z]) => {
    const s = solveAt(y, z, LEAN.top, 1);
    return [chinY(s) - (BAR.r + CHIN_OVER), sway(s)];
  }).u.concat(LEAN.top);
  if (clearance(solveAt(top[0], top[1], top[2], 1)) < CLEAR) {
    top = newton(3, top, ([y, z, lean]) => {
      const s = solveAt(y, z, lean, 1);
      return [chinY(s) - (BAR.r + CHIN_OVER), sway(s), clearance(s) - CLEAR];
    }).u;
  }

  // In between: the pelvis rises steadily; at each height the weight hangs under the bar and the
  // body leans back by its planned amount, or more where the face needs room to pass the bar.
  const STEPS = 12;
  const path: number[][] = [];
  for (let j = 0; j <= STEPS; j++) {
    const p = j / STEPS;
    const y = hang[0] + (top[0] - hang[0]) * p;
    const plan = LEAN.hang + (top[2] - LEAN.hang) * smoother(p);
    const z0 = j ? path[j - 1][1] : hang[1];
    let zl = [under(y, z0, plan, p), plan];
    if (clearance(solveAt(y, zl[0], zl[1], p)) < CLEAR) {
      zl = newton(2, zl, ([z, lean]) => {
        const s = solveAt(y, z, lean, p);
        return [sway(s), clearance(s) - CLEAR];
      }).u;
    }
    path.push([y, ...zl]);
  }
  // The bar's height: toes clear of the floor in the hang.
  const barY = FEET_CLEAR - lowest(model, solveAt(hang[0], hang[1], LEAN.hang, 0), toes);
  const col = (k: number) => smoothTable(path.map((q) => q[k]));
  const yAt = col(0);
  const f: Fit = { barY, y: (p) => yAt(p) + barY, z: col(1), lean: col(2) };
  cache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, p: number, spec: PullSpec = OVERHAND): ClipFrame {
  const f = fitPullUp(model, spec);
  return { body: goalFor(model, new Vector3(0, f.y(p), f.z(p)), f.lean(p), p, f.barY, spec), props: {} };
}

/** Where the station stands, for a figure. */
export function stationOf(f: Pick<Fit, 'barY'>): NonNullable<KitLayout['pullUpBar']> {
  return { y: f.barY, z: BAR.z, half: BAR.half, r: BAR.r };
}

function pullClip(id: string, spec: PullSpec): Clip {
  return {
    id,
    seconds: 3.6,
    equipment: ['pullUpBar'],
    aspect: 5 / 6,
    phases: [
      { until: PHASES.hang, label: 'Dead hang' },
      { until: PHASES.up, label: 'Pulling up' },
      { until: PHASES.top, label: 'Chin over the bar' },
      { until: PHASES.down, label: 'Lowering' },
      { until: 1, label: 'Dead hang' },
    ],
    fov: 30,
    views: {
      // From behind and to one side: the lats and shoulder blades doing the work, the elbows
      // driving down, and the chin rising over the bar.
      threeQuarter: { azimuth: [[-70, -25]], elevation: [-5, 20], preferElevation: 6, preferAzimuth: [-45], seeThrough: true },
      side: { azimuth: [[-10, 10]], elevation: [-5, 15], preferElevation: 4, preferAzimuth: [0], seeThrough: true },
      front: { azimuth: [[80, 100]], elevation: [-5, 20], preferElevation: 6, preferAzimuth: [90] },
    },
    occluders(): Occluder[] {
      // The uprights (the bar crosses in front of the face by design and is not counted).
      const f = 0.07 / 2, x = BAR.half + 0.04 + f;
      return [-1, 1].map((s) => ({ kind: 'box', min: [s * x - f, 0, BAR.z - f], max: [s * x + f, 2.6, BAR.z + f] }) as Occluder);
    },
    extent(frame: ClipFrame): Vector3[] {
      const y = frame.body.arms[0].grip.y;
      return [-1, 1].map((s) => new Vector3(s * (Math.max(spec.grip, GRIP) + 0.12), y + 0.05, BAR.z));
    },
    prepare(model: HumanModel): PreparedClip {
      const f = fitPullUp(model, spec);
      return { sample: (t: number) => frameAt(model, heightAt(t), spec), kit: { pullUpBar: stationOf(f) } };
    },
  };
}

export const pullUp = pullClip('ex-pullup', OVERHAND);
export const chinUp = pullClip('ex-chinup', UNDERHAND);
