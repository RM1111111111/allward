/**
 * Rowing machine (indoor rower), authored in real 3D (metres).
 *
 * Set-up: sitting on the sliding seat, feet strapped to the angled footplates, the handle held
 * overhand in both hands with the arms straight.
 *
 * One stroke, drive then recovery (about 1 : 2):
 *  - the catch: shins near vertical, knees up between the arms, trunk leaning forward from the
 *    hips, arms long; the heels come a little off the plates;
 *  - the drive: the legs push first (the seat slides back, the trunk keeps its angle and the arms
 *    stay straight), then the trunk swings back past upright, then the arms pull the handle to
 *    the lower ribs: legs, body, arms;
 *  - the recovery in reverse: the arms straighten, the trunk swings forward over the hips, and
 *    only then do the knees bend and the seat slide forward: arms, body, legs.
 *
 * The handle runs level, at the lower ribs' height at the finish. Fitted to the figure when
 * first used: the seat under the buttocks at every point (the hips' height looked up from a
 * small table over the legs' and the trunk's positions); the seat's travel so the shins come
 * near vertical at the catch and the knees just straight at the finish; the footplates square
 * to the soles; the arms just straight at the catch.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, rigOf, skinVertices, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { lowest, regionOf, smoother } from './common';

/** The seat: its top (m), length along the rail and width, and how far its middle is behind the hip joints; its pad's thickness. */
export const SEAT = { top: 0.36, len: 0.3, width: 0.3, behind: 0.07, thick: 0.05 };
/** The feet: the ankles' height and depth with the heels down (m), half-width apart, and the plates' slope (radians, toes up). */
export const FEET = { y: 0.2, z: 0.75, half: 0.1, pitch: 0.75 };
/** How far the heels lift off the plates at the catch (radians, the foot turning about its ball). */
export const HEEL_LIFT = 0.4;
/** The shins' angle from vertical at the catch (degrees; negative: the knees a little short of over the ankles). */
export const CATCH_SHIN = -6;
/** The knees' bend at the finish (degrees): legs long. */
export const FINISH_KNEE = 7;
/** The trunk's lean forward from upright (radians): at the catch and at the finish (leaning back). */
export const LEAN = { catch: 0.4, finish: -0.28 };
/** The elbows' bend at the catch (degrees): arms straight. */
export const CATCH_ELBOW = 6;
/** The handle: grips' half-spacing (m), its half-length, its radius, and the gap left in front of the ribs at the finish. */
export const HANDLE = { half: 0.2, length: 0.27, r: 0.016, ribs: 0.055 };
/** The flywheel housing: its radius, its axle's height, and the gap from the handle at the catch to where the chain leaves it (m). */
export const HOUSING = { r: 0.26, y: 0.47, gap: 0.12 };
const SINK = 0.004;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);

/** Timing, 3.6 s a stroke (a demonstration pace): a 1.2 s drive and a 2.4 s recovery. */
export const PHASES = { drive: 1 / 3, arms: 0.52, body: 0.63, back: 1 };
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ramp = (u: number, a: number, b: number) => smoother(clamp01((u - a) / (b - a)));

export interface Stroke {
  /** The legs' push (0 = catch, 1 = straight), the trunk's swing (0 = forward, 1 = back), the arms' pull (0 = straight, 1 = at the ribs). */
  legs: number;
  body: number;
  arms: number;
}

/** Where in the stroke the rower is at time t (0–1 of the loop): legs, body, arms on the drive; arms, body, legs back. */
export function strokeAt(t: number): Stroke {
  const u = ((t % 1) + 1) % 1;
  if (u < PHASES.drive) {
    const d = u / PHASES.drive;
    return { legs: ramp(d, 0, 0.62), body: ramp(d, 0.28, 0.82), arms: ramp(d, 0.48, 1) };
  }
  const r = (u - PHASES.drive) / (1 - PHASES.drive);
  return { legs: 1 - ramp(r, 0.4, 1), body: 1 - ramp(r, 0.1, 0.45), arms: 1 - ramp(r, 0, 0.28) };
}

export interface ErgFit {
  /** The hip joints' depth at the catch and the finish (they move with the seat; the trunk pivots about them). */
  zCatch: number;
  zFinish: number;
  /** The hips' height on the seat over a grid of the legs' (rows, closer towards straight) and the trunk's (columns) positions. */
  heights: number[][];
  /** Each ankle with the heels down, and the ball of each foot (the heel lifts about it). */
  ankles: [Vector3, Vector3];
  balls: [Vector3, Vector3];
  /** The hip joints' middle from the pelvis's pivot, upright. */
  hip: Vector3;
  /**
   * The handle's height, and the arms' reach (shoulders' middle to the handle) with the arms
   * straight, over the legs (rows: catch, straight) and the trunk (columns): the shoulders move
   * a little with the trunk's angle, so one reach would bend or overstretch the elbows elsewhere.
   */
  handleY: number;
  reach: number[][];
  /** The handle's depth in front of the shoulders' middle at the finish. */
  finishAhead: number;
  erg: NonNullable<KitLayout['erg']>;
}

const lerp = (a: number, b: number, e: number) => a + (b - a) * e;

function legGoal(i: number, ankle: Vector3, pitch: number): BodyGoal['legs'][number] {
  // Knees in line over the feet, their fronts facing up and forward (between the arms at the catch);
  // the toes stay flat on the plate as the heel lifts.
  return {
    sole: new Vector3(), toes: new Vector3(0, 0, 1), knee: new Vector3((i ? -1 : 1) * 0.04, 1, 0.3).normalize(), ankle, footPitch: pitch, toesPitch: FEET.pitch,
  };
}

/** The heel's lift at a point of the leg drive: off the plate at the catch, down once the knees open. */
export const heelAt = (legs: number) => HEEL_LIFT * (1 - smoother(clamp01(legs / 0.35)));

/** The ankle with the heel lifted by `lift`, the foot turning about its ball. */
function liftedAnkle(ankle: Vector3, ball: Vector3, lift: number): Vector3 {
  const r = ankle.clone().sub(ball);
  const c = Math.cos(lift), s = Math.sin(lift);
  // A turn about x through the ball, flattening the foot: the heel comes up off the plate.
  return new Vector3(ankle.x, ball.y + r.y * c - r.z * s, ball.z + r.y * s + r.z * c);
}

/** The pose with the hip joints at depth `z` and the pelvis's pivot at height `y`: the trunk rocks about the hip joints, on the seat. */
function bodyGoal(f: Pick<ErgFit, 'ankles' | 'balls' | 'hip'>, z: number, y: number, st: Stroke): BodyGoal {
  const lift = heelAt(st.legs);
  const orient = axisAngle(X, lerp(LEAN.catch, LEAN.finish, st.body));
  return {
    pelvis: new Vector3(0, y, z - f.hip.clone().applyQuaternion(orient).z),
    orient,
    spine: [0, 0, 0, -0.03 * Math.max(0, 1 - st.body), -0.05 * Math.max(0, 1 - st.body)],
    neck: 0.04 + 0.08 * Math.max(0, 1 - st.body),
    head: 0,
    retract: -0.12 + 0.4 * st.arms,
    depress: 0.06,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * HANDLE.half, y + 0.3, z + 0.5), axis: new Vector3(i ? 1 : -1, 0, 0),
      elbow: new Vector3((i ? -1 : 1) * 0.5, -0.4, -1).normalize(), wristBack: 0,
    })) as BodyGoal['arms'],
    legs: [0, 1].map((i) => legGoal(i, liftedAnkle(f.ankles[i], f.balls[i], lift), FEET.pitch - lift)) as BodyGoal['legs'],
  };
}

const shouldersMid = (s: Solved) => s.joints['shoulder.L'].clone().lerp(s.joints['shoulder.R'], 0.5);

/** A value looked up bilinearly in a grid over two parameters, each 0–1. */
function bilinear(h: number[][], a01: number, b01: number): number {
  const n = h.length - 1, m = h[0].length - 1;
  const a = a01 * n, b = b01 * m;
  const i = Math.min(n - 1, Math.max(0, Math.floor(a))), j = Math.min(m - 1, Math.max(0, Math.floor(b)));
  const u = a - i, v = b - j;
  return lerp(lerp(h[i][j], h[i][j + 1], v), lerp(h[i + 1][j], h[i + 1][j + 1], v), u);
}

/** The hips' height for this point of the stroke (bilinear in the fitted grid). */
function heightAt(f: ErgFit, st: Stroke): number {
  const n = f.heights.length - 1, m = f.heights[0].length - 1;
  // The legs' rows are closer together towards straight, where the knees' last opening lifts the hips most.
  const a = n * (1 - Math.sqrt(Math.max(0, 1 - st.legs))), b = st.body * m;
  const i = Math.min(n - 1, Math.floor(a)), j = Math.min(m - 1, Math.floor(b));
  const u = a - i, v = b - j;
  const h = f.heights;
  return lerp(lerp(h[i][j], h[i][j + 1], v), lerp(h[i + 1][j], h[i + 1][j + 1], v), u);
}

export function goalAt(model: HumanModel, f: ErgFit, st: Stroke): BodyGoal {
  const g = bodyGoal(f, hipsZ(f, st), heightAt(f, st), st);
  const s0 = solveBody(model, g);
  const sh = shouldersMid(s0);
  // Straight arms: the grips on the handle's level line, the arms' length from the shoulders.
  const dy = f.handleY - sh.y;
  const r = bilinear(f.reach, st.legs, st.body);
  const straight = sh.z + Math.sqrt(Math.max(0, r * r - dy * dy));
  const hz = lerp(straight, sh.z + f.finishAhead, st.arms);
  g.arms = [0, 1].map((i) => {
    const s = i ? -1 : 1;
    return {
      grip: new Vector3(s * HANDLE.half, f.handleY, hz),
      axis: new Vector3(-s, 0, 0),
      // Elbows bending back past the sides and a little out.
      elbow: new Vector3(s * 0.55, -0.35, -1).normalize(),
      wristBack: 0,
    };
  }) as BodyGoal['arms'];
  // The handle square across each forearm's line, so the wrists stay flat.
  for (let it = 0; it < 2; it++) {
    const sv = solveBody(model, g);
    g.arms = g.arms.map((a, i) => {
      const sd = i === 0 ? '.L' : '.R';
      const df = sv.joints['wrist' + sd].clone().sub(sv.joints['elbow' + sd]).normalize();
      const axis = a.axis.clone().sub(df.multiplyScalar(a.axis.dot(df))).normalize();
      return { ...a, axis };
    }) as BodyGoal['arms'];
  }
  return g;
}

const fitCache = new WeakMap<HumanModel, ErgFit>();

export function fitRowingMachine(model: HumanModel): ErgFit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const seatV = regionOf(model, (x, y, z) => Math.abs(x) < 2.2 && y > 0.4 && y < 4.6 && z < 0.2);
  const floor = SEAT.top - SINK;
  const ankles: [Vector3, Vector3] = [new Vector3(FEET.half, FEET.y, FEET.z), new Vector3(-FEET.half, FEET.y, FEET.z)];
  // The balls of the feet with the heels down (from a pose with the feet on the plates).
  const balls: [Vector3, Vector3] = [ankles[0].clone(), ankles[1].clone()];
  const hip = new Vector3();
  const base = { ankles, balls, hip };
  const still: Stroke = { legs: 1, body: 0.5, arms: 0 };
  {
    const up = bodyGoal(base, 0, 0.45, still);
    up.orient = axisAngle(X, 0);
    const su = solveBody(model, up);
    hip.copy(su.joints['hip.L'].clone().lerp(su.joints['hip.R'], 0.5).sub(up.pelvis));
    const s = solveBody(model, bodyGoal(base, 0, 0.45, still));
    balls[0] = s.joints['ball.L'].clone();
    balls[1] = s.joints['ball.R'].clone();
  }
  const seatY = (z: number, st: Stroke) => {
    const onSeat = (x: number, zz: number) => Math.abs(x) < SEAT.width / 2 - 0.02 && Math.abs(zz - (z - SEAT.behind)) < SEAT.len / 2;
    let y = 0.45;
    for (let i = 0; i < 4; i++) y += floor - lowest(model, solveBody(model, bodyGoal(base, z, y, st)), seatV, onSeat);
    return y;
  };
  const shin = (s: Solved) => {
    const k = s.joints['knee.L'], a = s.joints['ankle.L'];
    return (Math.atan2(k.z - a.z, k.y - a.y) * 180) / Math.PI;
  };
  // The catch: the seat forward until the shins come near vertical (trunk forward, heels lifted).
  const atCatch: Stroke = { legs: 0, body: 0, arms: 0 };
  let lo = 0.05, hi = 0.6, y = 0.42;
  for (let it = 0; it < 18; it++) {
    const z = (lo + hi) / 2;
    if (it % 4 === 0) y = seatY(z, atCatch);
    if (shin(solveBody(model, bodyGoal(base, z, y, atCatch))) < CATCH_SHIN) lo = z; else hi = z;
  }
  const zCatch = lo;
  // The finish: back until the knees are just straight.
  const atFinish: Stroke = { legs: 1, body: 1, arms: 1 };
  lo = -0.6; hi = zCatch;
  for (let it = 0; it < 18; it++) {
    const z = (lo + hi) / 2;
    // (Checked with the trunk forward, upright and back: leaning moves the hips' joints.)
    const bent = Math.min(...[0, 0.5, 1].map((body) => {
      const st: Stroke = { legs: 1, body, arms: body };
      return solveBody(model, bodyGoal(base, z, seatY(z, st), st)).knee[0];
    }));
    if (bent < FINISH_KNEE) lo = z; else hi = z;
  }
  const zFinish = hi;
  // The hips' height over the grid.
  const reachGrid = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]];
  const N = 8, M = 4;
  const heights = Array.from({ length: N + 1 }, (_, i) => Array.from({ length: M + 1 }, (_, j) => {
    const legs = 1 - (1 - i / N) ** 2;
    return seatY(lerp(zCatch, zFinish, legs), { legs, body: j / M, arms: 0 });
  }));
  const f: ErgFit = {
    zCatch, zFinish, heights, ankles, balls, hip, handleY: 0, reach: [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], finishAhead: 0,
    erg: {} as NonNullable<KitLayout['erg']>,
  };

  // The finish: the handle a hand's depth in front of the lower ribs, at their height.
  const s1 = solveBody(model, bodyGoal(base, zFinish, heightAt(f, atFinish), atFinish));
  const hipsMid = s1.joints['hip.L'].clone().lerp(s1.joints['hip.R'], 0.5);
  const sh1 = shouldersMid(s1);
  const ribs = hipsMid.clone().lerp(sh1, 0.62);
  const trunkV = regionOf(model, (x, yy) => Math.abs(x) < 1.0 && yy > R.lm('hip.L').y && yy < R.lm('shoulder.L').y - 0.5);
  const wt = skinVertices(model, s1.matrices, trunkV);
  let front = -Infinity;
  for (let i = 0; i < trunkV.length; i++) if (Math.abs(wt[i * 3 + 1] - ribs.y) < 0.03) front = Math.max(front, wt[i * 3 + 2]);
  f.handleY = ribs.y;
  f.finishAhead = front + HANDLE.ribs - sh1.z;

  // The arms' reach where the elbows are just straight, over the legs and the trunk.
  for (const [i, legs] of [0, 1].entries()) for (let j = 0; j <= 4; j++) {
    const st: Stroke = { legs, body: j / 4, arms: 0 };
    lo = 0.3; hi = 0.8;
    for (let it = 0; it < 16; it++) {
      const r = (lo + hi) / 2;
      f.reach[i] = f.reach[i].map(() => r);
      if (solveBody(model, goalAt(model, f, st)).elbow[0] > CATCH_ELBOW) lo = r; else hi = r;
    }
    f.reach[i] = f.reach[i].map(() => 0);
    reachGrid[i][j] = lo;
  }
  f.reach = reachGrid;
  const catchZ = goalAt(model, f, atCatch).arms[0].grip.z;

  // The footplates: square to the soles with the heels down, just touching them.
  const s2 = solveBody(model, bodyGoal(base, zFinish, heightAt(f, still), still));
  const footV = regionOf(model, (x, yy) => x > 0 && yy < R.lm('ankle.L').y + 0.3);
  const wf = skinVertices(model, s2.matrices, footV);
  const sole = new Vector3(0, -Math.cos(FEET.pitch), Math.sin(FEET.pitch));
  let d = -Infinity;
  for (let i = 0; i < footV.length; i++) d = Math.max(d, new Vector3(wf[i * 3], wf[i * 3 + 1], wf[i * 3 + 2]).sub(ankles[0]).dot(sole));
  const up = new Vector3(0, Math.sin(FEET.pitch), Math.cos(FEET.pitch));
  const face = ankles[0].clone().addScaledVector(sole, d).addScaledVector(up, 0.06);
  // The strap across the forefoot: over the top of the foot near the ball.
  const ballOnPlate = balls[0].clone().sub(face).dot(up);
  let top = 0;
  for (let i = 0; i < footV.length; i++) {
    const v = new Vector3(wf[i * 3], wf[i * 3 + 1], wf[i * 3 + 2]).sub(face);
    if (Math.abs(v.dot(up) - (ballOnPlate - 0.03)) < 0.02) top = Math.max(top, -v.dot(sole));
  }
  f.erg = {
    seatTop: SEAT.top, seatLen: SEAT.len, seatWidth: SEAT.width, seatThick: SEAT.thick,
    railZ0: zFinish - SEAT.behind - SEAT.len / 2 - 0.25,
    foot: { y: face.y, z: face.z, tilt: FEET.pitch, half: FEET.half, strapAlong: ballOnPlate - 0.03, strapUp: top + 0.004 },
    housing: { y: HOUSING.y, z: catchZ + HOUSING.gap + Math.sqrt(HOUSING.r ** 2 - (f.handleY - HOUSING.y) ** 2), r: HOUSING.r },
    handle: { half: HANDLE.length, r: HANDLE.r },
  };
  fitCache.set(model, f);
  return f;
}

/** The hip joints' depth at this point of the stroke. */
export const hipsZ = (f: ErgFit, st: Stroke) => lerp(f.zCatch, f.zFinish, st.legs);
/** The seat's middle (depth) for hips at this depth. */
export const seatZFor = (hipZ: number) => hipZ - SEAT.behind;

export function frameAt(model: HumanModel, t: number): ClipFrame {
  const f = fitRowingMachine(model);
  const st = strokeAt(t);
  const body = goalAt(model, f, st);
  const mid = body.arms[0].grip.clone().lerp(body.arms[1].grip, 0.5);
  const h = f.erg.housing;
  // The machine's ends, for the camera to keep in view: the rail's back end and the housing's front top.
  const ends: [Vector3, Vector3] = [new Vector3(0, 0.1, f.erg.railZ0), new Vector3(0, h.y + h.r, h.z + h.r)];
  return { body, props: { erg: { seatZ: seatZFor(hipsZ(f, st)), handle: mid, ends } } };
}

export const rowingMachine: Clip = {
  id: 'ex-row-erg',
  seconds: 3.6,
  equipment: ['rowingMachine'],
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: PHASES.drive, label: 'Drive: legs, body, arms' },
    { until: PHASES.arms, label: 'Arms away' },
    { until: PHASES.body, label: 'Body over' },
    { until: PHASES.back, label: 'Slide to the catch' },
  ],
  fov: 30,
  views: {
    // From the side and a little in front: the legs driving, the trunk swinging, the handle's line.
    threeQuarter: { azimuth: [[20, 55]], elevation: [8, 24], preferElevation: 14, preferAzimuth: [35] },
    side: { azimuth: [[-10, 10]], elevation: [0, 16], preferElevation: 6, preferAzimuth: [0] },
    front: { azimuth: [[70, 110]], elevation: [12, 30], preferElevation: 18, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    const e = frame.props.erg;
    return e ? [e.handle, ...e.ends] : [];
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitRowingMachine(model);
    return { sample: (t: number) => frameAt(model, t), kit: { erg: f.erg } };
  },
};
