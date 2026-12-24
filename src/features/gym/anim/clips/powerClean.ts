/**
 * Barbell power clean, authored in real 3D (metres).
 *
 * Set-up: as for the deadlift, the loaded bar on the floor over the middle of the feet, feet about
 * hip-width apart; the hands a little wider than for the deadlift (the clean grip, a hand's width
 * outside the legs), arms straight, back flat, shoulders a little in front of the bar.
 *
 * One repetition:
 *  1. The first pull: push the floor away, the bar rising close up the shins to above the knees,
 *     the back angle held (the deadlift's own fitted pull, with the wider grip).
 *  2. The second pull: the explosive jump. Hips drive through, knees and hips straighten fully and
 *     the lifter rises onto the balls of the feet, shrugging, arms still long, the bar brushing the
 *     top of the thighs.
 *  3. The pull under: the elbows lift high and out, keeping the bar close as it floats up the body,
 *     while the lifter drops; the elbows then whip round under the bar and forward, the hands
 *     loosening so it rolls back onto the fingers.
 *  4. The catch: the bar lands on the front of the shoulders (the clean-grip front rack: fingertips
 *     under the bar, elbows high and forward) as the lifter lands in a quarter squat, heels down,
 *     and absorbs the bar a little lower.
 *  5. Standing up tall with the bar racked; then the bar is lowered safely: elbows drop round and
 *     the hands close on the bar again as it comes down to the thighs, the knees giving a little,
 *     then the deadlift down to the floor.
 *
 * Authored, not captured: real cleans are faster (the whole pull under takes about a third of a
 * second); here the explosive part is slowed a little so it can be followed. Fitted to the figure
 * when first used: the pull is the deadlift's; at each key position of the rest, the hips' height
 * that gives the knee bend wanted, the bar's place clear of the body (or, racked, resting on the
 * shoulders where the front squat holds it), and where the hips must be for lifter and bar
 * together to balance over the feet (over the balls of the feet when up on the toes).
 */
import { Matrix4, Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import type { Occluder } from '../camera';
import { axisAngle, type BodyGoal, centreOfMass, gripAt, rigOf, skinVertices, solveBody, type Solved, verticesOf } from '../rig';
import type { Clip, ClipFrame, PreparedClip } from '../types';
import { clamp, newton } from './common';
import { BAR } from './benchPress';
import { deadlift, fitDeadlift, MASS, midFeet, pullGoal, STANCE } from './deadlift';
import { fitFrontSquat } from './frontSquat';

/**
 * The clean grip: where the bar's centre line passes through each closed hand, from the bar's
 * middle (m). The hands are centred about 30 cm out, the same place on the bar in the rack.
 */
export const CLEAN_GRIP = 0.337;
/**
 * The front rack's arms, set relative to the trunk (degrees, and radians for the wrist): the
 * upper arm raised `elevation` above level and turned `out` from straight ahead (negative: in,
 * towards the middle), the elbow bent `bend`, the forearm's plane rolled `roll` about the upper
 * arm, and the hand tipped back `wristBack`. With these the bar sits on the fingers' first
 * segments (RACK_FIT in the rig), at shoulder width, on the front deltoids.
 */
export const RACK = { elevation: 20, out: -28, bend: 134, roll: -50, wristBack: 1.3 };
/** How far in front of the front squat's resting place the bar sits in the clean-grip rack (m). */
export const RACK_AHEAD = 0.006;
/** Knee bend (degrees) at each key position. */
export const KNEES = { extension: 16, highPull: 20, turnover: 40, whip: 50, catch: 56, absorb: 64, stand: 5, unrack: 8, lowering: 12, dip: 18 };
/** Up on the toes at full extension (heel lift, radians), and still partly up as the elbows rise. */
export const HEEL = { extension: 0.42, highPull: 0.2 };
/** Trunk lean (radians forward of upright) at the key positions after the first pull. */
export const LEAN = { extension: -0.06, highPull: 0.0, turnover: 0.06, whip: 0.1, catch: 0.14, absorb: 0.16, stand: 0.03, unrack: 0.03, dip: 0.08 };
/** The shrug at full extension and as the elbows rise (shoulder elevation as negative depression, radians). */
export const SHRUG = { extension: -0.32, highPull: -0.3 };
/** The bar's clearance in front of the body while it travels up and down the trunk (m). */
export const CLEAR = { thighs: 0.008, chest: 0.015, turnover: 0.03, unrack: 0.03 };
/**
 * Where the bar is against the shoulder joints (m): below them at the high pull and half way
 * down when lowering; just below them at the turnover, still floating up the chest (racked, it sits
 * about 4 to 7 cm above them).
 */
export const BAR_AT = { highPull: 0.28, turnover: 0.04, whip: 0.02, lowering: 0.3 };
/**
 * The whip: the elbows' direction (left arm: out, up, forward), down and forwards under the bar,
 * and the hands part way round from the pull to the rack.
 */
export const WHIP = { elbow: [0.25, -0.85, 0.45] as [number, number, number], release: 0.7, wristBack: 1, aim: 0.7 };
/** How far (m) the lowered bar's own height is kept above the lockout's while the arms hold it. */
export const HANDBACK = 0.012;
/**
 * The turnover: the elbows out to the sides (their direction, left arm: out, up, forward), not
 * up past the head, before they whip round forwards under the bar; the hands loosening and
 * tipping back, and the shoulders starting to turn under.
 */
export const TURNOVER = { elbow: [0.95, 0.15, -0.15] as [number, number, number], release: 0.4, wristBack: 0.5, aim: 0.5 };
/**
 * Unracking, part way down: the upper arms `forward` of hanging (degrees, at least; more if the
 * bar needs it to clear the chest) and a little `out`, the forearms forward and raised `forearm`
 * above level under the bar, the hands closing (`release`) and tipped back `wristBack`.
 */
export const UNRACK = { forward: 12, out: 15, forearm: 65, release: 0.4, wristBack: 0.4 };

/** The time line, as fractions of the repetition. */
export const T = {
  knee: 0.14, power: 0.19, extension: 0.24, highPull: 0.29, turnover: 0.325, whip: 0.37, catch: 0.415, absorb: 0.46,
  stood: 0.57, hold: 0.595, unrack: 0.66, lowering: 0.69, hips: 0.74, lockout: 0.78, floor: 0.975,
};
/** Depth of the bar in the deadlift's pull (0 = lockout, 1 = floor) as it passes the knees, and at the power position. */
export const P = { knee: 0.44, power: 0.2 };

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const D = Math.PI / 180;

/** Everything that moves, as numbers that can be keyed and blended. */
interface Pose {
  py: number; pz: number; lean: number;
  /** 0 = the pull's flat back, 1 = the rack's tall chest. */
  chest: number;
  neck: number; head: number; retract: number; depress: number;
  heel: number;
  /** The hands: release (0 = closed round the bar, 1 = open in the rack), tip back. */
  release: number; wristBack: number;
  /** The left elbow's direction (the right mirrors it), in the world. */
  ex: number; ey: number; ez: number;
  /** How far the shoulders turn towards the rack's elbows instead of the hands (0–1). */
  aim: number;
  /** The bar's centre (keyed), and how far it is instead carried on the shoulders (0–1). */
  by: number; bz: number; rack: number;
  /** How far the bar's height is instead set by long arms, hanging just short of locked (0–1). */
  hang: number;
}
const CHANNELS = ['py', 'pz', 'lean', 'chest', 'neck', 'head', 'retract', 'depress', 'heel', 'release', 'wristBack', 'ex', 'ey', 'ez', 'aim', 'by', 'bz', 'rack', 'hang'] as const;
/**
 * The elbows' direction also kept as angles (round from out to the side towards the front, and up),
 * and how far (`polar`, 0–1) the direction follows them rather than its components: through the
 * catch, where it swings round from out to the side to the front.
 */
const POLAR = ['az', 'el', 'polar'] as const;
type Channel = (typeof CHANNELS)[number] | (typeof POLAR)[number];
type Keyed = Pose & Record<(typeof POLAR)[number], number>;

const SPINE = { pull: [0, 0, 0, 0.03, 0.05], rack: [0, 0.02, 0.04, 0.08, 0.08] };

/** The rack's upper arm and forearm directions (left arm, trunk upright: x left, z forward). */
export function rackArm(sx: number): { u: Vector3; d: Vector3 } {
  const e = RACK.elevation * D, o = RACK.out * D;
  const u = new Vector3(sx * Math.sin(o) * Math.cos(e), Math.sin(e), Math.cos(o) * Math.cos(e)).normalize();
  const up0 = Y.clone().sub(u.clone().multiplyScalar(u.y)).normalize().applyQuaternion(axisAngle(u, sx * RACK.roll * D));
  const d = u.clone().multiplyScalar(Math.cos(RACK.bend * D)).add(up0.multiplyScalar(Math.sin(RACK.bend * D))).normalize();
  return { u, d };
}

function trunkGoal(q: Pose): BodyGoal {
  const leg = (s: number) => ({
    sole: new Vector3(s * STANCE.half, 0, 0),
    toes: new Vector3(s * Math.sin(STANCE.out), 0, Math.cos(STANCE.out)),
    knee: new Vector3(s * Math.sin(STANCE.out + 0.08), 0, Math.cos(STANCE.out + 0.08)),
    heelRaise: q.heel > 1e-6 ? q.heel : undefined,
  });
  return {
    pelvis: new Vector3(0, q.py, q.pz),
    orient: axisAngle(X, q.lean),
    spine: SPINE.pull.map((v, i) => v + (SPINE.rack[i] - v) * q.chest) as BodyGoal['spine'],
    neck: q.neck,
    head: q.head,
    retract: q.retract,
    depress: q.depress,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * CLEAN_GRIP, q.py, 0.3), axis: new Vector3(i ? 1 : -1, 0, 0), elbow: new Vector3(0, -1, 0), wristBack: 0,
    })) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
}

const chestOf = (model: HumanModel, s: Solved) => new Matrix4().fromArray(s.matrices, rigOf(model).bone.spine01 * 16);

interface Fit {
  barRest: Vector3;
  pull: ReturnType<typeof fitDeadlift>;
  keys: { t: number; q: Keyed; slope?: Partial<Record<Channel, number>> }[];
  /** Depth of the bar in the pull at a time in the first pull or the lowering. */
  depth: (t: number) => number;
  /** The arms' reach, shoulder to the bar's centre line, held long (just short of locked). */
  reach: number;
}

/** The whole goal and the bar for a pose. */
export function goalOf(model: HumanModel, f: Pick<Fit, 'barRest' | 'reach'>, q: Pose): { goal: BodyGoal; bar: Vector3 } {
  const g = trunkGoal(q);
  const s = solveBody(model, g);
  const rack = f.barRest.clone().applyMatrix4(chestOf(model, s)).add(new Vector3(0, 0, RACK_AHEAD).applyQuaternion(g.orient));
  const bar = new Vector3(0, q.by, q.bz);
  if (q.hang > 0) {
    // Long arms: the height at which the hands, just short of locked, reach the bar.
    const sh = s.joints['shoulder.L'];
    const flat = Math.hypot(CLEAN_GRIP - sh.x, q.bz - sh.z);
    bar.y += (sh.y - Math.sqrt(Math.max(0, f.reach * f.reach - flat * flat)) - bar.y) * clamp(q.hang, 0, 1);
  }
  bar.lerp(rack, clamp(q.rack, 0, 1));
  g.arms = [0, 1].map((i) => {
    const sx = i === 0 ? 1 : -1;
    const sh = s.joints[i === 0 ? 'shoulder.L' : 'shoulder.R'];
    const grip = bar.clone().add(new Vector3(sx * CLEAN_GRIP, 0, 0));
    const elbow = new Vector3(sx * q.ex, q.ey, q.ez).normalize();
    const { u } = rackArm(sx);
    const towards = sh.clone().addScaledVector(u.applyQuaternion(g.orient), rigOf(model).len.upperArm);
    return {
      grip, axis: new Vector3(-sx, 0, 0), elbow, wristBack: q.wristBack,
      release: q.release > 1e-6 ? Math.min(1, q.release) : undefined,
      shoulderAim: grip.clone().lerp(towards, clamp(q.aim, 0, 1)),
    };
  }) as BodyGoal['arms'];
  return { goal: g, bar };
}

/** The pull's pose (the deadlift's fit with the clean grip) at a depth of the bar. */
function pullPose(model: HumanModel, pull: Fit['pull'], p: number): Pose {
  const g = pullGoal(new Vector3(0, pull.y(p), pull.z(p)), pull.lean(p), p, new Vector3(), CLEAN_GRIP);
  const bar = new Vector3(0, pull.lockY + (BAR.plateR - pull.lockY) * p, pull.topZ + (pull.floorZ - pull.topZ) * p);
  const e = new Vector3(0.3, 0, -1).normalize();
  return {
    py: pull.y(p), pz: pull.z(p), lean: pull.lean(p), chest: 0, neck: g.neck, head: g.head, retract: g.retract as number, depress: g.depress,
    heel: 0, release: 0, wristBack: 0, ex: e.x, ey: e.y, ez: e.z, aim: 0, by: bar.y, bz: bar.z, rack: 0, hang: 0,
  };
}

/**
 * Channels that stop at a limit (no heel lift below flat, no release past open, ...): between
 * their keys they must not overshoot, or the limit would put a corner in the motion.
 */
const LIMITED = new Set<Channel>(['py', 'pz', 'heel', 'release', 'aim', 'rack', 'hang', 'az', 'el', 'polar']);

/**
 * A smooth cubic through the keys of one channel (Catmull–Rom speeds, for uneven spacing; for a
 * limited channel, monotone between keys), or with given speeds.
 */
function channelAt(keys: Fit['keys'], c: Channel, t: number): number {
  const n = keys.length;
  const v = (i: number) => keys[i].q[c];
  const slope = (i: number) => {
    const given = keys[i].slope?.[c];
    if (given !== undefined) return given;
    if (i === 0 || i === n - 1) return 0;
    const a = (v(i) - v(i - 1)) / (keys[i].t - keys[i - 1].t), b = (v(i + 1) - v(i)) / (keys[i + 1].t - keys[i].t);
    const m = (a * (keys[i + 1].t - keys[i].t) + b * (keys[i].t - keys[i - 1].t)) / (keys[i + 1].t - keys[i - 1].t);
    if (!LIMITED.has(c)) return m;
    if (a * b <= 0) return 0;
    return Math.sign(m) * Math.min(Math.abs(m), 3 * Math.abs(a), 3 * Math.abs(b));
  };
  if (t <= keys[0].t) return v(0);
  for (let i = 0; i < n - 1; i++) {
    const t0 = keys[i].t, t1 = keys[i + 1].t;
    if (t > t1) continue;
    const h = t1 - t0, u = (t - t0) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * v(i) + (u3 - 2 * u2 + u) * slope(i) * h + (-2 * u3 + 3 * u2) * v(i + 1) + (u3 - u2) * slope(i + 1) * h;
  }
  return v(n - 1);
}

/**
 * A pose's elbow direction (ex, ey, ez) as angles: round from out to the side towards the front
 * (ex, radians, taken nearest `near`) and up (ey); and back to a direction.
 */
function toAngles(q: Pose, near = 0): Pose {
  const round = Math.atan2(q.ez, q.ex);
  const turn = 2 * Math.PI * Math.round((near - round) / (2 * Math.PI));
  return { ...q, ex: round + turn, ey: Math.atan2(q.ey, Math.hypot(q.ex, q.ez)), ez: 0 };
}
function fromAngles(q: Pose): Pose {
  return { ...q, ex: Math.cos(q.ey) * Math.cos(q.ex), ey: Math.sin(q.ey), ez: Math.cos(q.ey) * Math.sin(q.ex) };
}

/** Hermite from a value and speed to another (u from 0 to 1 over a span of length h). */
const cubic = (a: number, sa: number, b: number, sb: number, u: number, h: number) => {
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * sa * h + (-2 * u3 + 3 * u2) * b + (u3 - u2) * sb * h;
};

/** The body's vertices that held equipment must stay out of: all but the arms and hands. */
export function trunkAndLegs(model: HumanModel): Uint32Array {
  const keep = model.bones.map((b, i) => (/^(upperArm|forearm|hand|finger|thumb)/.test(b.name) ? -1 : i)).filter((i) => i >= 0);
  return verticesOf(model, keep, 0.5);
}

/** The lifter's and the bar's centre of mass together. */
export function systemCentre(s: Solved, bar: Vector3): Vector3 {
  return centreOfMass(s).multiplyScalar(MASS.body).add(bar.clone().multiplyScalar(MASS.bar)).multiplyScalar(1 / (MASS.body + MASS.bar));
}

/** Where lifter and bar must balance: over the middle of the feet, or the balls of the feet when up on the toes. */
export function balancePoint(s: Solved, heel: number): Vector3 {
  const mid = midFeet(s);
  if (heel <= 0) return mid;
  const ball = s.joints['ball.L'].clone().add(s.joints['ball.R']).multiplyScalar(0.5).setY(0);
  return mid.lerp(ball, clamp(heel / HEEL.highPull, 0, 1));
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitPowerClean(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const pull = fitDeadlift(model, CLEAN_GRIP);
  const front = fitFrontSquat(model);
  const f: Fit = { barRest: front.barRest.clone(), pull, keys: [], depth: () => 1, reach: 0 };
  const core = trunkAndLegs(model);
  const solve = (q: Pose) => { const { goal, bar } = goalOf(model, f, q); return { s: solveBody(model, goal), bar, goal }; };

  /** The bar's clearance in front of the body at its height (m), and how far it is above everything under it. */
  const clearance = (s: Solved, bar: Vector3) => {
    const w = skinVertices(model, s.matrices, core);
    let front = Infinity;
    for (let j = 0; j < core.length; j++) {
      if (Math.abs(w[j * 3]) > BAR.collar) continue;
      const dy = w[j * 3 + 1] - bar.y, dz = w[j * 3 + 2] - bar.z;
      front = Math.min(front, Math.hypot(dy, dz) - BAR.r);
    }
    return front;
  };
  // The arms' reach with the clean grip, from the shoulder to the bar's centre line in the palm.
  const lock = pullPose(model, pull, 0);
  const pullReach = (() => {
    const g = pullGoal(new Vector3(0, pull.y(0), pull.z(0)), pull.lean(0), 0, new Vector3(0, lock.by, lock.bz), CLEAN_GRIP);
    const s = solveBody(model, g);
    return s.joints['shoulder.L'].distanceTo(new Vector3(CLEAN_GRIP, lock.by, lock.bz));
  })();
  f.reach = pullReach - 0.002;


  /** Pushes the bar forward (or back) until it clears the body by `clear`. */
  const clearBy = (q: Pose, clear: number) => {
    for (let k = 0; k < 10; k++) {
      const r = solve(q);
      const c = clearance(r.s, r.bar);
      q.bz += clear - c;
      if (Math.abs(clear - c) < 2e-4) break;
    }
  };
  /** The bar at the end of long arms (just short of locked: `hang`), clear of the body by `clear`. */
  const hanging = (clear: number) => (s: Solved, q: Pose) => {
    q.hang = 1;
    for (let k = 0; k < 4; k++) {
      clearBy(q, clear);
      q.by = solve(q).bar.y;
    }
  };
  /** The bar at a height set from the body, clear of it by `clear`. */
  const atHeight = (y: (s: Solved) => number, clear: number) => (s: Solved, q: Pose) => { q.by = y(s); clearBy(q, clear); };

  /**
   * Fits a key: the pelvis's height (for the knee bend wanted) and place (for balance) together,
   * then (unless racked) the bar's place by `place`, damped; repeated until they agree.
   */
  const fitKey = (q: Pose, knee: number, place?: (s: Solved, q: Pose) => void) => {
    // The knee bend from how far the hip is from the planted ankle (which the pelvis does not
    // move; found with the legs well bent), so it keeps changing past straight.
    const R = rigOf(model), { thigh: a, shin: b } = R.len;
    const ankle = solve({ ...q, py: 0.7 }).s.joints['ankle.L'].clone();
    const legReach = a * a + b * b + 2 * a * b * Math.cos(knee * D);
    for (let it = 0; it < 40; it++) {
      const was = [q.py, q.pz, q.by, q.bz];
      const r = newton(2, [q.py, q.pz], ([y, z]) => {
        q.py = y; q.pz = z;
        const { s, bar } = solve(q);
        return [s.joints['hip.L'].distanceToSquared(ankle) - legReach, balancePoint(s, q.heel).z - systemCentre(s, bar).z];
      }, 0.05);
      q.py = r.u[0]; q.pz = r.u[1];
      if (q.rack >= 1 || !place) break;
      // The bar placed against the body moves the balance, which moves the body: halfway each time,
      // or the two can swing back and forth instead of settling.
      place(solve(q).s, q);
      q.by = (q.by + was[2]) / 2; q.bz = (q.bz + was[3]) / 2;
      if (Math.max(...[q.py, q.pz, q.by, q.bz].map((v, k) => Math.abs(v - was[k]))) < 2e-4) break;
    }
    return q;
  };

  const rackElbow = (lean: number) => {
    const { u, d } = rackArm(1);
    return u.sub(d).normalize().applyQuaternion(axisAngle(X, lean));
  };
  const withElbow = (q: Pose, e: Vector3) => { q.ex = e.x; q.ey = e.y; q.ez = e.z; return q; };
  const pullElbow = new Vector3(0.3, 0, -1).normalize();
  const highElbow = new Vector3(0.6, 0.6, -0.5).normalize();
  const rackNeck = (lean: number) => 0.1 - 0.5 * lean;
  const base = (over: Partial<Pose>): Pose => ({ ...lock, ...over });

  // 2. Full extension: up on the toes, hips through, shrugging, arms long.
  const extension = fitKey(base({
    lean: LEAN.extension, heel: HEEL.extension, depress: SHRUG.extension, retract: 0.15, neck: 0.04, head: 0,
  }), KNEES.extension, hanging(CLEAR.thighs));
  // 3. The high pull: elbows high and out, the bar floating up the chest; the lifter starting down.
  const highPull = fitKey(withElbow(base({
    lean: LEAN.highPull, heel: HEEL.highPull, depress: SHRUG.highPull, retract: 0.12, neck: 0.05, head: 0, wristBack: -0.1,
  }), highElbow), KNEES.highPull, atHeight((s) => s.joints['shoulder.L'].y - BAR_AT.highPull, CLEAR.chest));
  // 4. The catch, racked in a quarter squat (fitted before the turnover, which aims above it).
  const racked = (lean: number, knee: number) => fitKey(withElbow(base({
    lean, heel: 0, chest: 1, depress: -0.15, retract: -0.15, neck: rackNeck(lean), head: -0.04 * lean,
    release: 1, wristBack: RACK.wristBack, aim: 1, rack: 1,
  }), rackElbow(lean)), knee);
  const keep = (q: Pose) => { const { bar } = solve(q); q.by = bar.y; q.bz = bar.z; return q; };
  const caught = keep(racked(LEAN.catch, KNEES.catch));
  const absorbed = keep(racked(LEAN.absorb, KNEES.absorb));
  const stood = keep(racked(LEAN.stand, KNEES.stand));
  // The turnover: the bar near its highest, just above where it will land; elbows on their way round.
  const turnover = fitKey(withElbow(base({
    lean: LEAN.turnover, heel: 0, chest: 0.6, depress: -0.2, retract: -0.05, neck: rackNeck(LEAN.turnover), head: 0,
    release: TURNOVER.release, wristBack: TURNOVER.wristBack, aim: TURNOVER.aim,
  }), new Vector3(...TURNOVER.elbow).normalize()), KNEES.turnover, atHeight((s) => s.joints['shoulder.L'].y - BAR_AT.turnover, CLEAR.turnover));
  // The whip: the elbows thrown down and forwards under the bar (forearms upright, as at the top of
  // a curl), the hands rolling round it, on their way up into the rack.
  const whip = fitKey(withElbow(base({
    lean: LEAN.whip, heel: 0, chest: 0.85, depress: -0.17, retract: -0.1, neck: rackNeck(LEAN.whip), head: 0,
    release: WHIP.release, wristBack: WHIP.wristBack, aim: WHIP.aim,
  }), new Vector3(...WHIP.elbow).normalize()), KNEES.whip, atHeight((s) => s.joints['shoulder.L'].y - BAR_AT.whip, CLEAR.turnover));
  // 5. Unracking: the bar off the shoulders, forward and down, the hands closing on it again.
  //    The arms set directly: upper arms down and forward, forearms up under the bar, hands closing;
  //    the upper arms swing further forward until the bar clears the chest.
  const unracking = (s: Solved, q: Pose) => {
    const R = rigOf(model);
    const place = (fwd: number) => {
      const sh = solve(q).s.joints['shoulder.L'];
      const u = new Vector3(Math.sin(UNRACK.out * D), -Math.cos(fwd * D), Math.sin(fwd * D)).normalize();
      const elbow = sh.clone().addScaledVector(u, R.len.upperArm);
      const d = new Vector3(0, Math.sin(UNRACK.forearm * D), Math.cos(UNRACK.forearm * D));
      const wrist = elbow.clone().addScaledVector(d, R.len.forearm);
      const pole = u.clone().sub(d).normalize();
      const grip = gripAt(model, 0, wrist, d, { axis: new Vector3(-1, 0, 0), elbow: pole, wristBack: q.wristBack, release: q.release });
      q.ex = pole.x; q.ey = pole.y; q.ez = pole.z; q.by = grip.y; q.bz = grip.z;
      const r = solve(q);
      return clearance(r.s, r.bar);
    };
    let lo = UNRACK.forward, hi = 70;
    if (place(lo) >= CLEAR.unrack) return;
    for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if (place(m) < CLEAR.unrack) lo = m; else hi = m; }
    place(hi);
  };
  const unrack = fitKey(base({
    lean: LEAN.unrack, heel: 0, chest: 0.5, depress: -0.05, retract: -0.05, neck: rackNeck(LEAN.unrack), head: 0,
    release: UNRACK.release, wristBack: UNRACK.wristBack, aim: 0,
  }), KNEES.unrack, unracking);
  // The bar back down at the thighs, the knees giving a little to take it, arms long.
  // Half way down: the bar sliding down in front of the chest, elbows bent back and out.
  const lowering = fitKey(withElbow(base({
    lean: LEAN.unrack, heel: 0, chest: 0.2, depress: 0.02, retract: 0.02, neck: 0, head: 0, release: 0.1, wristBack: 0.15,
  }), new Vector3(0.6, -0.4, -0.7).normalize()), KNEES.lowering, atHeight((s) => s.joints['shoulder.L'].y - BAR_AT.lowering, CLEAR.unrack));
  const hips = fitKey(base({ lean: LEAN.dip }), KNEES.dip, hanging(CLEAR.thighs));
  // Its arms set the bar's height (hang 1); its own height only shapes the way to the lockout, where
  // the arms hand the bar back to the deadlift. Kept a little above the lockout's, so that on the
  // way the bar never asks for more than long arms.
  hips.by = Math.max(hips.by, lock.by + HANDBACK);

  // The first pull and the lowering are the deadlift's: their depth through time.
  // Through the knees the bar is already speeding up: its depth falling this fast (per unit of the repetition).
  const kneeSpeed = 1.8 * (1 - P.knee) / T.knee;
  const lift = (t: number) => cubic(1, 0, P.knee, -kneeSpeed, t / T.knee, T.knee);
  const lower = (t: number) => cubic(0, 0, 1, 0, (t - T.lockout) / (T.floor - T.lockout), T.floor - T.lockout);
  f.depth = (t: number) => (t <= T.knee ? lift(t) : t >= T.lockout ? (t >= T.floor ? 1 : lower(t)) : 0);
  // Keys from the knee to the lockout, with speeds at the knee matching the pull's.
  const atKnee = pullPose(model, pull, P.knee), eps = 1e-3;
  const a = pullPose(model, pull, P.knee - eps), b = pullPose(model, pull, P.knee + eps);
  const kneeSlope = Object.fromEntries(CHANNELS.map((c) => [c, ((a[c] - b[c]) / (2 * eps)) * kneeSpeed])) as Partial<Record<Channel, number>>;
  const zero = Object.fromEntries(CHANNELS.map((c) => [c, 0])) as Partial<Record<Channel, number>>;
  const keys: { t: number; q: Pose; slope?: Partial<Record<Channel, number>> }[] = [
    { t: T.knee, q: atKnee, slope: kneeSlope },
    // Its arms set the bar's height (hang 1); its own, a little higher, only shapes the way there.
    { t: T.power, q: { ...pullPose(model, pull, P.power), hang: 1, by: pullPose(model, pull, P.power).by + HANDBACK } },
    // The top of the jump: the hips at their highest.
    { t: T.extension, q: extension, slope: { py: 0 } },
    { t: T.highPull, q: highPull },
    { t: T.turnover, q: turnover },
    { t: T.whip, q: whip },
    { t: T.catch, q: caught },
    { t: T.absorb, q: absorbed, slope: { rack: 0 } },
    { t: T.stood, q: stood, slope: zero },
    { t: T.hold, q: { ...stood }, slope: zero },
    { t: T.unrack, q: unrack },
    { t: T.lowering, q: lowering },
    { t: T.hips, q: hips },
    { t: T.lockout, q: lock, slope: zero },
  ];
  // Through the catch the elbows' direction goes between keys as angles, so that it swings round
  // steadily from out to the side to the front.
  const polar = new Set([T.turnover, T.whip, T.catch]);
  let near = 0;
  f.keys = keys.map((k) => {
    const a = toAngles(k.q, near);
    near = a.ex;
    return { ...k, q: { ...k.q, az: a.ex, el: a.ey, polar: polar.has(k.t) ? 1 : 0 } };
  });
  fitCache.set(model, f);
  return f;
}

/** The pose at a time of the repetition. */
export function poseAt(model: HumanModel, t: number): Pose {
  const f = fitPowerClean(model);
  const u = ((t % 1) + 1) % 1;
  if (u <= T.knee || u >= T.lockout) return pullPose(model, f.pull, f.depth(u));
  const q = Object.fromEntries(CHANNELS.map((c) => [c, channelAt(f.keys, c, u)])) as unknown as Pose;
  const w = clamp(channelAt(f.keys, 'polar', u), 0, 1);
  if (w > 0) {
    const a = fromAngles({ ...q, ex: channelAt(f.keys, 'az', u), ey: channelAt(f.keys, 'el', u) });
    const e = new Vector3(q.ex, q.ey, q.ez).normalize().lerp(new Vector3(a.ex, a.ey, a.ez), w).normalize();
    q.ex = e.x; q.ey = e.y; q.ez = e.z;
  }
  return q;
}

export function frameAt(model: HumanModel, t: number): ClipFrame {
  const f = fitPowerClean(model);
  const { goal, bar } = goalOf(model, f, poseAt(model, t));
  return { body: goal, props: { bar } };
}

export const powerClean: Clip = {
  ...deadlift,
  id: 'ex-clean',
  seconds: 5,
  note: 'Slowed a little so each part can be followed: a real pull under is about a third of a second.',
  phases: [
    { until: T.knee, label: 'First pull' },
    { until: T.extension, label: 'Jump: hips through, onto the toes' },
    { until: T.catch, label: 'Pull under, elbows round' },
    { until: T.absorb, label: 'Catch on the shoulders' },
    { until: T.hold, label: 'Standing tall' },
    { until: T.lockout, label: 'Down to the thighs' },
    { until: 1, label: 'Lowering' },
  ],
  occluders(frame: ClipFrame): Occluder[] {
    return deadlift.occluders(frame);
  },
  prepare(model: HumanModel): PreparedClip {
    fitPowerClean(model);
    return { sample: (t: number) => frameAt(model, t) };
  },
};
