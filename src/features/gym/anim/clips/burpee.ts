/**
 * Burpee, authored in real 3D (metres).
 *
 * Set-up: standing tall on an exercise mat, feet about hip-width apart, arms by the sides.
 *
 * One repetition:
 * 1. Squat down and put the hands flat on the mat just in front of the feet, shoulder-width,
 *    heels coming up a little.
 * 2. With the weight on the hands, jump the feet back into a high plank, landing on the toes
 *    (tucked under) with the body in one straight line.
 * 3. A push-up: the body stays rigid and pivots about the toes, chest to a few centimetres off
 *    the mat, then pushed back up.
 * 4. Jump the feet back in, landing behind the hands in the squat.
 * 5. Push off the hands, stand and jump straight up, arms swinging overhead, toes pointed in
 *    the air; land softly on the balls of the feet, heels down, knees and hips giving, and stand
 *    tall again.
 *
 * Fitted to the figure when first used: where the balls of the feet rest for each heel angle
 * (their skin on the mat), the plank (hands under the shoulders, elbows almost straight, legs
 * straight in line with the trunk), the push-up's depth, the squat (arms almost straight to the
 * hands, knees deeply bent), and the standing pose (knees almost straight, balanced over the
 * middle of the feet). The flights are real throws: the hips follow a parabola under gravity.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, rigOf, skinVertices, solveBody, type Solved, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { newton, regionOf, smoother, smoothTable } from './common';

/** The mat: long enough for the plank behind the hands and the standing feet in front of them. */
export const MAT = { width: 0.9, z0: -1.2, z1: 0.7, thick: 0.01 } satisfies NonNullable<KitLayout['mat']>;
const FLOOR = MAT.thick;
/** Feet: half the gap between them (m) and how far the toes turn out (radians). */
export const FEET = { half: 0.1, out: 0.08 };
/** Where the balls of the feet rest in the plank (z, m). */
export const PLANK_BALLS_Z = -0.9;
/** The hands on the mat: out from the shoulders (m) and turned out (as the push-up). */
export const HANDS = { out: 0.07, turn: 0.15 };
/** The plank: elbows at the top (degrees), the chest's gap above the mat at the bottom (m), the feet (heel up, radians). */
export const PLANK = { elbow: 8, chestGap: 0.06, heel: Math.PI / 2 - 0.35 };
/**
 * The squat with the hands down: the hands ahead of the balls of the feet (m), heels up
 * (radians), the shoulders just behind the hands (m), elbows almost straight (degrees), trunk
 * pitched forward and the back rounded a little (radians).
 */
export const SQUAT = { ahead: 0.3, heel: 0.45, over: 0.05, elbow: 6, pitch: 1.15, bend: 0.3 };
/** The feet's kick back and in: how high they lift (m), and how far the hips swing up round the shoulders on the way (radians). */
export const KICK = { lift: 0.14, pitch: 0.5 };
/**
 * The jump: time in the air (s); the heels at take-off and landing (on the balls of the feet) and
 * at the top (toes pointed); the knees' bend at take-off, at landing (a little more, to take the
 * fall) and at the top (degrees).
 * The legs are still straightening as the feet leave the mat and finish in the air, so the knees
 * never snap straight; the ankles' last push (heels rising, radians per part of the rise) helps.
 */
export const JUMP = { flight: 0.36, heel: 0.55, pointed: 0.55, knee: 38, landKnee: 50, top: 7, heelSpeed: 4 };
/** Standing: knees' bend (degrees). */
export const STAND_KNEE = 6;
const G = 9.81;

/** The loop: 4.6 s, in parts of it. */
export const SECONDS = 4.6;
export const PHASES = { stand: 0.04, down: 0.2, back: 0.33, low: 0.45, up: 0.55, in: 0.68, end: 1 };
/** Inside the rise-and-jump part: take-off and landing (its own 0–1). */
const RISE = 0.38;
const FLIGHT = JUMP.flight / (SECONDS * (PHASES.end - PHASES.in));
const SETTLE_AT = RISE + FLIGHT + 0.15;
/** Take-off and landing, and when the landing is absorbed (parts of the loop). */
export const JUMP_AT = {
  takeoff: PHASES.in + (PHASES.end - PHASES.in) * RISE,
  landing: PHASES.in + (PHASES.end - PHASES.in) * (RISE + FLIGHT),
  settled: PHASES.in + (PHASES.end - PHASES.in) * SETTLE_AT,
  /** The hands leave the mat as the push off it starts. */
  pushOff: PHASES.in,
};

const X = new Vector3(1, 0, 0), UP = new Vector3(0, 1, 0);

/** Every number that sets the body's pose; poses are blended number by number. */
export interface Pose {
  /** Pelvis height and depth (m). */
  py: number; pz: number;
  /** Trunk pitched forward (radians), back rounded (radians, total), neck (chin down +). */
  pitch: number; bend: number; neck: number;
  /** Arms in the air: swing from hanging (0) forward and up (π overhead), out to the side, reach (share of full). */
  phi: number; spread: number; reach: number;
  /** How far the hands are on the mat (1) rather than free (0), and how flat they are. */
  w: number; flat: number;
  /** Feet: balls' depth (m) and half-spacing, heel up (radians, about the ball), lift off the mat (m), toes following the foot (0 flat). */
  bz: number; half: number; heel: number; lift: number; toesFree: number;
  /** Which way the knees face: turned from forward (0) towards down (radians, about the left–right axis). */
  kp: number;
}
const KEYS = ['py', 'pz', 'pitch', 'bend', 'neck', 'phi', 'spread', 'reach', 'w', 'flat', 'bz', 'half', 'heel', 'lift', 'toesFree', 'kp'] as const;

/** A cubic through keys [time, value, slope per unit time] (slope 0 if not given): smooth in value and speed. */
export function hermite(keys: [number, number, number?][], t: number): number {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, p0, s0 = 0] = keys[i], [t1, p1, s1 = 0] = keys[i + 1];
    if (t > t1) continue;
    const h = t1 - t0, u = (t - t0) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * s0 * h + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * s1 * h;
  }
  return keys[keys.length - 1][1];
}
/** Smooth 0 → 1 with zero speed at both ends. */
const ease = (u: number) => hermite([[0, 0], [1, 1]], u);
const mix = (a: Pose, b: Pose, e: number): Pose => Object.fromEntries(KEYS.map((k) => [k, a[k] + (b[k] - a[k]) * e])) as unknown as Pose;

export interface Fit {
  /** Each foot, flat on the mat: the ankle from the ball of the foot (world, m). */
  r: [Vector3, Vector3];
  /** The ball of the foot's joint above the mat with its skin resting on it, for a heel angle. */
  ballUp: (heel: number) => number;
  /** The hands' places on the mat (the middle of each palm, its height). */
  hands: [Vector3, Vector3];
  /** The plank's body angle above the mat at the top and the bottom (radians). */
  top: number;
  bottom: number;
  stand: Pose;
  squat: Pose;
  /** At take-off (on the balls of the feet, legs nearly straight), and the hips' speed up at take-off and down at landing (m/s). */
  takeoff: Pose;
  speed: { up: number; down: number };
  /** Full reach from the shoulder to the middle of the palm (m). */
  armLen: number;
  plankTop: Pose;
  /** The knees' speed as the feet leave the mat and as they land (radians per part of the rise). */
  knees: { takeoff: number; landing: number };
  /** The hips' height at take-off and landing, and how far they drop as the landing is absorbed (m). */
  rise: { py0: number; py1: number; dip: number };
  /** The shoulders' middle in the squat and at the plank's top. */
  shoulders: { squat: Vector3; plank: Vector3 };
}

/** Each ankle for a pose: the foot turned about the ball, then lifted. */
function anklesOf(f: Pick<Fit, 'r' | 'ballUp'>, P: Pose): [Vector3, Vector3] {
  return [0, 1].map((i) => {
    const s = i ? -1 : 1, r = f.r[i];
    const c = Math.cos(P.heel), sn = Math.sin(P.heel);
    const ball = new Vector3(s * P.half, FLOOR + f.ballUp(P.heel) + P.lift, P.bz);
    return new Vector3(ball.x + r.x, ball.y + r.y * c - r.z * sn, ball.z + r.y * sn + r.z * c);
  }) as [Vector3, Vector3];
}

/** The planted hands' way along the mat. */
const palmAlong = (s: number) => new Vector3(s * HANDS.turn, 0, 1).normalize();
/** The point of the elbow on the mat: back towards the feet and out, at about 45° from the body (as the push-up). */
const plantedElbow = (s: number) => new Vector3(s * 0.7, 0.35, -0.8).normalize();

/** The pose as a goal for the solver; free hands are placed from the shoulders the trunk puts them at. */
export function goalOf(model: HumanModel, f: Pick<Fit, 'r' | 'ballUp' | 'hands' | 'armLen'>, P: Pose): BodyGoal {
  const q = axisAngle(X, P.pitch);
  const ankles = anklesOf(f, P);
  const legs = ankles.map((ankle, i) => {
    const s = i ? -1 : 1;
    return {
      sole: new Vector3(),
      toes: new Vector3(s * Math.sin(FEET.out), 0, Math.cos(FEET.out)),
      knee: new Vector3(s * 0.08, 0, 1).applyAxisAngle(X, P.kp).normalize(),
      ankle,
      footPitch: -P.heel,
      // On the mat the toes lie flat; in the air they follow the foot part way.
      toesPitch: -P.heel * 0.6 * P.toesFree,
    };
  }) as BodyGoal['legs'];
  const planted = (i: number) => {
    const s = i ? -1 : 1, along = palmAlong(s);
    return {
      grip: f.hands[i].clone(), hand: 'open' as const, flat: 1, palmAlong: along,
      axis: new Vector3().crossVectors(along, UP).multiplyScalar(s).normalize(), elbow: plantedElbow(s), wristBack: 0,
    };
  };
  const spine = [0.16, 0.2, 0.24, 0.22, 0.18].map((x) => -x * P.bend) as BodyGoal['spine'];
  const goal: BodyGoal = {
    pelvis: new Vector3(0, P.py, P.pz), orient: q, spine, neck: P.neck, head: 0, retract: 0.04, depress: 0.05,
    arms: [planted(0), planted(1)] as BodyGoal['arms'], legs,
  };
  if (P.w >= 1) return goal;
  for (let it = 0; it < 2; it++) {
    const sv = solveBody(model, goal);
    const J = sv.joints;
    const up = J['shoulder.L'].clone().add(J['shoulder.R']).sub(J['hip.L']).sub(J['hip.R']).normalize();
    const fwd = new Vector3().crossVectors(X, up).normalize();
    goal.arms = [0, 1].map((i) => {
      const s = i ? -1 : 1, p = planted(i);
      const d = up.clone().multiplyScalar(-Math.cos(P.phi)).addScaledVector(fwd, Math.sin(P.phi)).addScaledVector(X, s * P.spread).normalize();
      const free = J[i ? 'shoulder.R' : 'shoulder.L'].clone().addScaledVector(d, P.reach * f.armLen);
      const swing = fwd.clone().multiplyScalar(Math.cos(P.phi)).addScaledVector(up, Math.sin(P.phi)).normalize();
      const pole = swing.clone().negate().addScaledVector(X, s * 0.3).normalize();
      // The elbow turns towards its place on the mat early; the hand follows its own path, which
      // ends (and starts again) exactly at its place, so it is planted only once it is there.
      return {
        grip: free, hand: 'open' as const, flat: P.flat, palmAlong: p.palmAlong,
        axis: swing, elbow: pole.lerp(p.elbow, P.w).normalize(), wristBack: 0,
      };
    }) as BodyGoal['arms'];
  }
  return goal;
}

/**
 * The high plank at a body angle above the mat: legs straight in line with the trunk, the balls
 * of the feet resting at their place, the body pivoting about them.
 */
export function plankPose(model: HumanModel, f: Pick<Fit, 'r' | 'ballUp'>, a: number): Pose {
  const R = rigOf(model);
  const pitch = Math.PI / 2 - a, q = axisAngle(X, pitch);
  const hip0 = R.pivot(R.bone.hips);
  const off = (name: string) => R.lm(name).sub(hip0).multiplyScalar(R.k).applyQuaternion(q);
  const hipMid = off('hip.L').add(off('hip.R')).multiplyScalar(0.5);
  const line = hipMid.clone().sub(off('shoulderC')).normalize();
  const P: Pose = {
    py: 0, pz: 0, pitch, bend: 0, neck: -0.12, phi: 0, spread: 0, reach: 1, w: 1, flat: 1,
    bz: PLANK_BALLS_Z, half: FEET.half, heel: PLANK.heel, lift: 0, toesFree: 0, kp: pitch,
  };
  const ankles = anklesOf(f, P);
  const ankleMid = ankles[0].clone().add(ankles[1]).multiplyScalar(0.5);
  // Each leg at (almost) full length from its hip: the hips' middle that far up the line.
  const dx = Math.abs(ankles[0].x - off('hip.L').x);
  const reach = Math.sqrt(((R.len.thigh + R.len.shin) * 0.998) ** 2 - dx * dx);
  const pelvis = ankleMid.addScaledVector(line, -reach).sub(hipMid);
  P.py = pelvis.y; P.pz = pelvis.z;
  return P;
}

/**
 * The feet's kick back to the plank (0 → 1) from the squat; run backwards it is the jump in. The
 * weight is on the hands: the shoulders move straight from over the hands in the squat to over
 * them in the plank while the hips swing up round them, so the legs straighten as the feet fly back.
 */
export function kickPose(model: HumanModel, f: Fit, u: number): Pose {
  // Quintic: the legs straighten into the plank (and leave it) without a jolt at the knees.
  const e = smoother(u), arc = Math.sin(Math.PI * e);
  const P = mix(f.squat, f.plankTop, e);
  P.pitch += KICK.pitch * arc;
  P.lift = KICK.lift * arc;
  P.toesFree = arc;
  const want = f.shoulders.squat.clone().lerp(f.shoulders.plank, e);
  for (let it = 0; it < 3; it++) {
    const J = solveBody(model, goalOf(model, f, P)).joints;
    const sh = J['shoulder.L'].clone().add(J['shoulder.R']).multiplyScalar(0.5);
    P.py += want.y - sh.y; P.pz += want.z - sh.z;
  }
  return P;
}

const rad = (d: number) => (d * Math.PI) / 180;

/**
 * How high the pelvis sits above the feet's lift for a pose with the knees bent so far (radians):
 * the hip joint is the thigh and shin's reach from the ankle. On the mat it gives the hips' height;
 * in the air, from the hips' height, how far the feet have left the mat.
 */
function legGap(model: HumanModel, f: Pick<Fit, 'r' | 'ballUp'>, P: Pose, knee: number): number {
  const R = rigOf(model);
  const h = R.lm('hip.L').sub(R.pivot(R.bone.hips)).multiplyScalar(R.k).applyQuaternion(axisAngle(X, P.pitch));
  const A = anklesOf(f, { ...P, lift: 0 })[0];
  const a = R.len.thigh, b = R.len.shin;
  const d2 = a * a + b * b + 2 * a * b * Math.cos(knee);
  return A.y - h.y + Math.sqrt(Math.max(d2 - (h.x - A.x) ** 2 - (P.pz + h.z - A.z) ** 2, 0));
}

/** The knees' bend in the air (radians, the rise's own time u): straightening from take-off, bending again for landing. */
function airKnee(f: Pick<Fit, 'knees'>, u: number): number {
  return hermite([
    [RISE, rad(JUMP.knee), f.knees.takeoff], [RISE + FLIGHT * 0.4, rad(JUMP.top)], [RISE + FLIGHT, rad(JUMP.landKnee), f.knees.landing],
  ], u);
}

/** Everything but the hips' height and the feet's lift in the rise (its own time u). */
function riseChannels(f: Pick<Fit, 'squat' | 'stand' | 'takeoff'>, u: number): Pose {
  const Q = f.squat, S = f.stand, T = f.takeoff;
  const land = RISE + FLIGHT;
  const k = (keys: [number, number, number?][]) => hermite(keys, u);
  return {
    py: 0, lift: 0,
    pz: k([[0, Q.pz], [RISE, T.pz], [land, T.pz], [1, S.pz]]),
    pitch: k([[0, Q.pitch], [RISE, T.pitch], [land, T.pitch], [SETTLE_AT + 0.06, 0.12], [1, S.pitch]]),
    bend: k([[0, Q.bend], [RISE, T.bend], [land, T.bend], [SETTLE_AT + 0.06, 0.06], [1, S.bend]]),
    neck: k([[0, Q.neck], [RISE, T.neck], [land, T.neck], [1, S.neck]]),
    // The arm in the air from the squat's hand on the mat: it rises with the trunk as it pushes off,
    // swings on up through take-off to overhead at the top of the jump and comes down through the landing.
    phi: k([[0, Q.phi], [RISE + FLIGHT / 2, T.phi], [1, S.phi]]),
    spread: k([[0, Q.spread], [RISE + FLIGHT / 2, T.spread], [1, S.spread]]),
    reach: k([[0, Q.reach], [RISE, T.reach], [land, T.reach], [1, S.reach]]),
    w: k([[0, 1], [0.25, 0]]),
    flat: k([[0, 1], [0.02, 1], [0.4, 0]]),
    bz: Q.bz, half: Q.half,
    // The last push is the ankles': the heels are rising as the feet leave the mat, and still rising as they land.
    heel: k([[0, Q.heel], [RISE * 0.6, 0.2], [RISE, T.heel, JUMP.heelSpeed], [RISE + FLIGHT / 2, JUMP.pointed], [land, T.heel, -JUMP.heelSpeed], [SETTLE_AT, 0], [1, 0]]),
    toesFree: u <= RISE || u >= land ? 0 : Math.sin((Math.PI * (u - RISE)) / FLIGHT),
    kp: 0,
  };
}

/**
 * Stand, jump and land (0 → 1, the last part of the loop): hands push off, arms swing overhead.
 * On the mat the hips are where the legs put them; in the air they follow a real throw, and the
 * feet are where the legs reach; the knees' speed at take-off and landing is fitted so the two meet
 * without a jolt.
 */
export function risePose(model: HumanModel, f: Fit, u: number): Pose {
  const P = riseChannels(f, u);
  const land = RISE + FLIGHT, span = SECONDS * (PHASES.end - PHASES.in);
  const { py0, py1, dip } = f.rise;
  if (u <= RISE) {
    P.py = hermite([[0, f.squat.py], [RISE, py0, f.speed.up * span]], u);
  } else if (u >= land) {
    // The fall taken, then up to standing; the knees ease into straight without a jolt.
    P.py = u < SETTLE_AT
      ? hermite([[land, py1, f.speed.down * span], [SETTLE_AT, f.stand.py - dip]], u)
      : f.stand.py - dip * (1 - smoother((u - SETTLE_AT) / (1 - SETTLE_AT)));
  } else {
    const dt = u - RISE;
    P.py = py0 + f.speed.up * span * dt - (G * span * span * dt * dt) / 2;
    P.lift = Math.max(P.py - legGap(model, f, P, airKnee(f, u)), 0);
  }
  return P;
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitBurpee(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const palm = R.palmIn[0].length() * R.k;
  const f: Fit = {
    r: [new Vector3(), new Vector3()], ballUp: () => 0, hands: [new Vector3(), new Vector3()], top: 0.3, bottom: 0.1,
    stand: {} as Pose, squat: {} as Pose, takeoff: {} as Pose, speed: { up: 0, down: 0 }, plankTop: {} as Pose,
    shoulders: { squat: new Vector3(), plank: new Vector3() },
    knees: { takeoff: 0, landing: 0 }, rise: { py0: 0, py1: 0, dip: 0 },
    armLen: R.len.upperArm + R.len.forearm + palm,
  };
  // Standing flat: each ankle from the ball of its foot.
  const flatLegs = [0, 1].map((i) => {
    const s = i ? -1 : 1;
    return { sole: new Vector3(s * FEET.half, 0, 0), toes: new Vector3(s * Math.sin(FEET.out), 0, Math.cos(FEET.out)), knee: new Vector3(s * 0.08, 0, 1).normalize() };
  }) as BodyGoal['legs'];
  const base: BodyGoal = {
    pelvis: new Vector3(0, 0.95, 0), orient: axisAngle(X, 0), spine: [0, 0, 0, 0, 0], neck: 0, head: 0, retract: 0.04, depress: 0.05,
    arms: [0, 1].map((i) => ({ grip: new Vector3(i ? -0.3 : 0.3, 0.8, 0.05), axis: new Vector3(0, 0, 1), elbow: new Vector3(0, 0, -1), wristBack: 0, hand: 'open' as const })) as BodyGoal['arms'],
    legs: flatLegs,
  };
  {
    const s = solveBody(model, base);
    f.r = [0, 1].map((i) => s.joints[i ? 'ankle.R' : 'ankle.L'].clone().sub(s.joints[i ? 'ball.R' : 'ball.L'])) as [Vector3, Vector3];
  }
  // How high the ball's joint sits above the skin that rests on the mat, for each heel angle (toes flat).
  const feet = verticesOf(model, ['foot.L', 'toes.L'].map((b) => R.bone[b]).filter((b) => b !== undefined), 0.3);
  const ups = Array.from({ length: 17 }, (_, j) => {
    const heel = (j / 16) * 1.6;
    const P = { heel, half: FEET.half, bz: 0, lift: 0.3 } as Pose;
    const g = { ...base, legs: anklesOf({ r: f.r, ballUp: () => 0 }, P).map((ankle, i) => ({ ...flatLegs[i], ankle, footPitch: -heel, toesPitch: 0 })) as BodyGoal['legs'] };
    const s = solveBody(model, g);
    const w = skinVertices(model, s.matrices, feet);
    let low = Infinity;
    for (let n = 0; n < feet.length; n++) low = Math.min(low, w[n * 3 + 1]);
    return s.joints['ball.L'].y - low;
  });
  f.ballUp = smoothTable(ups);
  // The flat hand's palm above the mat (the middle of the palm to its lowest skin), measured in the plank.
  const handVerts = verticesOf(model, ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + '.L']), 0.3);
  f.hands = [new Vector3(0.25, FLOOR, -0.05), new Vector3(-0.25, FLOOR, -0.05)];
  const plankAt = (a: number) => solveBody(model, goalOf(model, f, plankPose(model, f, a)));
  // The plank: hands under the shoulders a little out, the top where the elbows are almost straight.
  for (let round = 0; round < 4; round++) {
    let lo = 0.05, hi = 0.7;
    for (let it = 0; it < 20; it++) {
      const a = (lo + hi) / 2;
      if (plankAt(a).elbow[0] > PLANK.elbow) lo = a; else hi = a;
    }
    f.top = (lo + hi) / 2;
    const s = plankAt(f.top);
    const lift = s.grips[0].y - Math.min(...Array.from(skinVertices(model, s.matrices, handVerts)).filter((_, n) => n % 3 === 1));
    f.hands = [0, 1].map((i) => {
      const sh = s.joints[i ? 'shoulder.R' : 'shoulder.L'];
      return new Vector3(sh.x + (i ? -1 : 1) * HANDS.out, FLOOR + lift, sh.z + 0.04);
    }) as [Vector3, Vector3];
  }
  // The push-up's bottom: the chest just above the mat.
  const shC = R.lm('shoulderC');
  const chest = regionOf(model, (x, y, z) => Math.abs(x) < 1.6 && y > shC.y - 2.6 && y < shC.y - 0.4 && z > 0.6);
  const lowOf = (s: Solved, v: Uint32Array) => { const w = skinVertices(model, s.matrices, v); let m = Infinity; for (let n = 0; n < v.length; n++) m = Math.min(m, w[n * 3 + 1]); return m; };
  {
    let lo = -0.1, hi = f.top;
    for (let it = 0; it < 22; it++) {
      const a = (lo + hi) / 2;
      if (lowOf(plankAt(a), chest) - FLOOR > PLANK.chestGap) hi = a; else lo = a;
    }
    f.bottom = hi;
  }
  // The squat: feet behind the hands, the hips placed so the arms are almost straight and the knees deeply bent.
  const handsZ = (f.hands[0].z + f.hands[1].z) / 2;
  const squat: Pose = {
    py: 0.5, pz: handsZ - SQUAT.ahead - 0.2, pitch: SQUAT.pitch, bend: SQUAT.bend, neck: -0.25,
    phi: 0, spread: 0, reach: 1, w: 1, flat: 1, bz: handsZ - SQUAT.ahead, half: FEET.half, heel: SQUAT.heel, lift: 0, toesFree: 0, kp: 0,
  };
  const at = (P: Pose) => solveBody(model, goalOf(model, f, P));
  const sq = newton(2, [squat.py, squat.pz], ([py, pz]) => {
    const s = at({ ...squat, py, pz });
    const sh = s.joints['shoulder.L'];
    // Out of reach the elbow cannot straighten further: the hand's miss steers it back.
    return [(s.elbow[0] - SQUAT.elbow) / 60 - s.grips[0].distanceTo(f.hands[0]) * 5, (sh.z - (handsZ - SQUAT.over)) * 3];
  });
  squat.py = sq.u[0]; squat.pz = sq.u[1];
  // The free arm that reaches the hands from there (so the hands land and lift off without a jump).
  {
    const s = at(squat), J = s.joints;
    const up = J['shoulder.L'].clone().add(J['shoulder.R']).sub(J['hip.L']).sub(J['hip.R']).normalize();
    const fwd = new Vector3().crossVectors(X, up).normalize();
    const d = f.hands[0].clone().sub(J['shoulder.L']);
    squat.reach = d.length() / f.armLen;
    d.normalize();
    squat.spread = d.x / Math.hypot(d.dot(up), d.dot(fwd));
    squat.phi = Math.atan2(d.dot(fwd), -d.dot(up));
  }
  f.squat = squat;
  // Standing: knees almost straight, balanced over the middle of the feet.
  const stand: Pose = {
    py: 0.95, pz: squat.bz - 0.05, pitch: 0.02, bend: 0, neck: 0.05, phi: 0.06, spread: 0.12, reach: 0.97, w: 0, flat: 0,
    bz: squat.bz, half: FEET.half, heel: 0, lift: 0, toesFree: 0, kp: 0,
  };
  for (let round = 0; round < 3; round++) {
    let lo = 0.6, hi = 1.2;
    for (let it = 0; it < 18; it++) {
      stand.py = (lo + hi) / 2;
      if (at(stand).knee[0] > STAND_KNEE) lo = stand.py; else hi = stand.py;
    }
    stand.py = lo;
    const s = at(stand);
    const mid = s.joints['ball.L'].clone().add(s.joints['heel.L']).multiplyScalar(0.5);
    stand.pz += mid.z - centreOfMass(s).z;
  }
  f.stand = stand;
  // Take-off: up on the balls of the feet, legs nearly straight, arms overhead.
  const takeoff: Pose = { ...stand, heel: JUMP.heel, pitch: 0.0, bend: -0.05, neck: 0, phi: Math.PI - 0.25, spread: 0.18, reach: 0.97 };
  {
    let lo = 0.6, hi = 1.3;
    for (let it = 0; it < 18; it++) {
      takeoff.py = (lo + hi) / 2;
      if (at(takeoff).knee[0] > JUMP.knee) lo = takeoff.py; else hi = takeoff.py;
    }
    takeoff.py = lo;
    const s = at(takeoff);
    takeoff.pz += s.joints['ball.L'].z - centreOfMass(s).z;
  }
  f.takeoff = takeoff;
  // The rise: the knees' speed as the feet leave the mat and land, so the legs' length runs on
  // smoothly through both (the hips at the throw's speed, the feet starting to rise from rest).
  {
    const span = SECONDS * (PHASES.end - PHASES.in), land = RISE + FLIGHT, e = 1e-4;
    const gapAt = (u: number) => legGap(model, f, riseChannels(f, u), airKnee(f, u));
    // The throw from the hips' height at take-off to theirs at landing, in the flight's time.
    f.rise.py0 = gapAt(RISE);
    f.rise.py1 = gapAt(land);
    f.speed.up = (f.rise.py1 - f.rise.py0) / JUMP.flight + (G * JUMP.flight) / 2;
    f.speed.down = f.speed.up - G * JUMP.flight;
    const fitSpeed = (set: (x: number) => void, speed: () => number, want: number) => {
      let a = -10, b = -20;
      set(a);
      let fa = speed() - want;
      for (let it = 0; it < 10; it++) {
        set(b);
        const fb = speed() - want;
        if (Math.abs(fb) < 1e-7 || fb === fa) break;
        const c = b - (fb * (b - a)) / (fb - fa);
        a = b; fa = fb; b = c;
      }
      set(b);
    };
    fitSpeed((x) => { f.knees.takeoff = x; }, () => (gapAt(RISE + e) - gapAt(RISE)) / e, f.speed.up * span);
    fitSpeed((x) => { f.knees.landing = -x; }, () => (gapAt(land) - gapAt(land - e)) / e, f.speed.down * span);
    // Deep enough that the fall stops without the hips overshooting it.
    f.rise.dip = Math.max(f.stand.py - f.rise.py1 - (f.speed.down * span * (SETTLE_AT - land)) / 2.6, 0.05);
  }
  f.plankTop = plankPose(model, f, f.top);
  const shoulderMid = (P: Pose) => { const J = at(P).joints; return J['shoulder.L'].clone().add(J['shoulder.R']).multiplyScalar(0.5); };
  f.shoulders = { squat: shoulderMid(squat), plank: shoulderMid(f.plankTop) };
  fitCache.set(model, f);
  return f;
}

/** The pose at a point of the loop. */
export function poseAt(model: HumanModel, t: number): Pose {
  const f = fitBurpee(model);
  const u = ((t % 1) + 1) % 1;
  const local = (a: number, b: number) => (u - a) / (b - a);
  if (u < PHASES.stand) return { ...f.stand };
  if (u < PHASES.down) {
    // Squatting down, the hands reaching to the mat and landing as the hips arrive.
    const e = smoother(local(PHASES.stand, PHASES.down));
    const P = mix(f.stand, f.squat, e);
    // The free hand arrives at its place on the mat as the hips do; the arm settles onto it.
    P.w = hermite([[0, 0], [0.55, 0], [1, 1]], e);
    P.flat = hermite([[0, 0], [0.25, 0], [1, 1]], local(PHASES.stand, PHASES.down));
    return P;
  }
  if (u < PHASES.back) return kickPose(model, f, local(PHASES.down, PHASES.back));
  if (u < PHASES.low) return plankPose(model, f, f.top + (f.bottom - f.top) * ease(local(PHASES.back, PHASES.low)));
  if (u < PHASES.up) return plankPose(model, f, f.bottom + (f.top - f.bottom) * ease(local(PHASES.low, PHASES.up)));
  if (u < PHASES.in) return kickPose(model, f, 1 - local(PHASES.up, PHASES.in));
  return risePose(model, f, local(PHASES.in, PHASES.end));
}

export function frameAt(model: HumanModel, t: number): ClipFrame {
  const f = fitBurpee(model);
  return { body: goalOf(model, f, poseAt(model, t)), props: {} };
}

export const burpee: Clip = {
  id: 'ex-burpee',
  seconds: SECONDS,
  equipment: ['mat'],
  kit: { mat: MAT },
  aspect: 6 / 5,
  phases: [
    { until: PHASES.stand, label: 'Standing tall' },
    { until: PHASES.down, label: 'Squat, hands to the floor' },
    { until: PHASES.back, label: 'Jump the feet back' },
    { until: PHASES.low, label: 'Push-up: lowering' },
    { until: PHASES.up, label: 'Push-up: pushing up' },
    { until: PHASES.in, label: 'Jump the feet in' },
    { until: PHASES.in + (PHASES.end - PHASES.in) * RISE, label: 'Stand and jump' },
    { until: PHASES.in + (PHASES.end - PHASES.in) * (RISE + FLIGHT), label: 'In the air' },
    { until: 1, label: 'Land softly' },
  ],
  fov: 30,
  views: {
    // From the side and a little in front, raised: the plank's straight line, the squat and the jump.
    threeQuarter: { azimuth: [[25, 60]], elevation: [10, 28], preferElevation: 16, preferAzimuth: [40] },
    side: { azimuth: [[-10, 10]], elevation: [2, 16], preferElevation: 8, preferAzimuth: [0] },
    front: { azimuth: [[60, 110]], elevation: [12, 35], preferElevation: 22, preferAzimuth: [80] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(): Vector3[] {
    return [-1, 1].flatMap((s) => [new Vector3(s * MAT.width / 2, 0, MAT.z0), new Vector3(s * MAT.width / 2, 0, MAT.z1)]);
  },
  prepare(model: HumanModel): PreparedClip {
    fitBurpee(model);
    return { sample: (t: number) => frameAt(model, t) };
  },
};
