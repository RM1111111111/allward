/**
 * The figure's skeleton, posed in real 3D space.
 *
 * An exercise clip says where the body is (pelvis, spine, head), what each hand
 * holds and where each foot stands. This solves the rest: every bone keeps its
 * real length (no stretching), elbows and knees bend only as joints can, a hand
 * on a bar is placed so the bar sits in the palm with the fingers closed round
 * it, and a planted foot lies flat on the floor. The result is one 4×4 matrix
 * per bone for skinning, plus measurements the tests check (joint angles, how
 * far each hand is from its bar).
 *
 * World space is in metres: y up, the floor at y = 0.
 * Model ("rest") space is the figure's own: x = the figure's left, y up, z forward.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { HumanModel } from '../human/humanData';

/** The figure's standing height in metres (sole to the top of the head). */
export const BODY_HEIGHT = 1.78;

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Rotation taking the frame (d0 primary, s0 secondary) onto (d1, s1). d1 is matched exactly. */
export function aim(d0: Vector3, s0: Vector3, d1: Vector3, s1: Vector3): Quaternion {
  const frame = (d: Vector3, s: Vector3) => {
    const y = d.clone().normalize();
    const x = s.clone().sub(y.clone().multiplyScalar(s.dot(y)));
    if (x.lengthSq() < 1e-10) x.set(1, 0, 0).sub(y.clone().multiplyScalar(y.x));
    x.normalize();
    const z = new Vector3().crossVectors(x, y);
    return new Matrix4().makeBasis(x, y, z);
  };
  return new Quaternion().setFromRotationMatrix(frame(d1, s1).multiply(frame(d0, s0).transpose()));
}

export const axisAngle = (axis: Vector3, angle: number) => new Quaternion().setFromAxisAngle(axis.clone().normalize(), angle);
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

/**
 * Two-bone reach with fixed bone lengths. Returns the middle joint and the end.
 * The middle joint bends towards `pole` (a direction from the root).
 * If the target is out of reach the end stops short; `short` says by how much.
 */
export function twoBone(root: Vector3, target: Vector3, l1: number, l2: number, pole: Vector3) {
  const d = target.clone().sub(root);
  const want = d.length();
  const L = clamp(want, Math.abs(l1 - l2) + 1e-4, (l1 + l2) * 0.9995);
  const dh = want > 1e-9 ? d.multiplyScalar(1 / want) : new Vector3(0, -1, 0);
  const a = Math.acos(clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1));
  const p = pole.clone().sub(dh.clone().multiplyScalar(pole.dot(dh)));
  if (p.lengthSq() < 1e-10) p.copy(X).sub(dh.clone().multiplyScalar(dh.x));
  p.normalize();
  const mid = root.clone().add(dh.clone().multiplyScalar(Math.cos(a) * l1)).add(p.clone().multiplyScalar(Math.sin(a) * l1));
  const end = root.clone().add(dh.clone().multiplyScalar(L));
  // The hinge axis comes from the pole, so it stays steady even with the limb straight.
  const hinge = new Vector3().crossVectors(p, dh).normalize();
  return { mid, end, hinge, short: Math.max(0, want - L) };
}

/** What a hand does. */
export interface ArmGoal {
  /** The point on the bar's centre line that sits in this palm (world, m). */
  grip: Vector3;
  /** Along the bar, from the little-finger side of the hand towards the index finger. */
  axis: Vector3;
  /** Which way the point of the elbow faces (a world direction). */
  elbow: Vector3;
  /** How far the hand tips back from the line of the forearm (radians). */
  wristBack: number;
  /**
   * 'grip' (default): the hand is closed round a bar or handle whose centre line passes
   * through `grip`. 'flat': the hand lies open, palm down on a surface, and `grip` is the
   * point under the middle of the palm. 'open': the same, held in the air with the fingers
   * relaxed (`grip` is the middle of the palm), as when reaching forward for balance.
   */
  hand?: 'grip' | 'flat' | 'open';
  /**
   * The point the shoulder turns towards (part way, to keep the deltoid's shape); the hand if
   * not given. A curl gives the elbow, since there the upper arm stays still while the hand moves.
   */
  shoulderAim?: Vector3;
  /**
   * For a 'flat' hand: the way the fingers point along the surface, held whatever the forearm
   * does (as when the hands are planted for a push-up). If not given, the forearm's line over
   * the surface.
   */
  palmAlong?: Vector3;
  /**
   * For an 'open' hand: how far it has turned and opened towards lying flat (0 = open, 1 = as
   * 'flat'), for a hand coming down onto a surface or lifting off it without a jump in its shape.
   * `palmAlong` gives the flat hand's direction, `wristBack` its tip.
   */
  flat?: number;
  /**
   * For a 'grip' hand: how far it has let go of the bar (0 = closed round it, 1 = open, as an
   * 'open' hand), the fingers uncurling and the bar rolling out of the palm onto the fingers
   * (RACK_FIT), as when the elbows turn round under a bar to catch it on the shoulders. `grip`
   * stays the bar's centre.
   */
  release?: number;
}

/** What a foot does: planted flat on the floor, or (with `ankle`) held off it. */
export interface LegGoal {
  /** The point on the floor straight under the ankle (world, m). For a raised foot, ignored. */
  sole: Vector3;
  /** Which way the toes point, along the floor (the vertical part is ignored). */
  toes: Vector3;
  /** Which way the front of the knee faces (a world direction). */
  knee: Vector3;
  /** A raised foot: where the ankle joint is (world, m). */
  ankle?: Vector3;
  /** A raised foot: how far the toes are pulled up from flat (radians; negative points them). */
  footPitch?: number;
  /** A raised foot: the toes' own pitch from flat (radians), when they stay flat on a surface the heel lifts off; else they follow the foot. */
  toesPitch?: number;
  /**
   * A planted foot up on its toes: how far the heel is raised (radians), the foot turning about
   * the ball while the toes stay flat where they were (`sole` is the flat foot's point under the ankle).
   */
  heelRaise?: number;
}

export interface BodyGoal {
  /** Where the pelvis (the hips bone's pivot) is, in world metres. */
  pelvis: Vector3;
  /** The body's orientation: rest (model) space to world. */
  orient: Quaternion;
  /** Backward bend (extension) at each spine joint, spine05 (low) to spine01 (high), radians. */
  spine: [number, number, number, number, number];
  /**
   * Turn of the trunk about its own long axis (radians; positive turns the chest towards the
   * figure's left), shared along the spine as a real one is: a little in the lower back, most
   * of it through the upper back.
   */
  twist?: number;
  /** Neck and head nod (positive = chin down), radians. */
  neck: number;
  head: number;
  /** Shoulder blades pulled back and down, radians. `retract` may be [left, right] for one-arm work. */
  retract: number | [number, number];
  depress: number;
  /** [left, right] */
  arms: [ArmGoal, ArmGoal];
  legs: [LegGoal, LegGoal];
}

export interface Solved {
  /** One column-major 4×4 matrix per bone (rest model space → world metres). */
  matrices: Float32Array;
  /** Where each hand actually holds (world), [left, right]. */
  grips: [Vector3, Vector3];
  /** Joint angles in degrees, [left, right]. 0 = straight. */
  elbow: [number, number];
  knee: [number, number];
  /** How far the hand is turned from the forearm (degrees): bend, and twist about the forearm. */
  wristBend: [number, number];
  wristTwist: [number, number];
  /** How far the foot is turned from the shin, relative to standing (degrees). */
  ankle: [number, number];
  /** Joint centres (world), for tests and framing. */
  joints: Record<string, Vector3>;
}

export interface Rig {
  model: HumanModel;
  /** Metres per model unit. */
  k: number;
  bone: Record<string, number>;
  lm: (name: string) => Vector3;
  pivot: (b: number) => Vector3;
  /** Bone lengths in metres. */
  len: { upperArm: number; forearm: number; thigh: number; shin: number };
  /** The bar's centre in the closed hand, from the hand pivot, in rest space (model units), per side. */
  gripIn: [Vector3, Vector3];
  /** Where a bar's centre sits on the fingers of an open hand (RACK_FIT), in the same terms as gripIn. */
  rackIn: [Vector3, Vector3];
  /** Hand rest axes per side: across the knuckles (little finger → index) and along the hand (wrist → fingers). */
  handAcross: [Vector3, Vector3];
  handAlong: [Vector3, Vector3];
  palm: [Vector3, Vector3];
  /** The middle of the palm's surface, from the hand pivot, in rest space (model units), per side. */
  palmIn: [Vector3, Vector3];
  /** Rest direction of the foot along the floor (heel → toes) and the ankle's offset above the sole. */
  footFwd: [Vector3, Vector3];
  ankleAbove: [Vector3, Vector3];
}

const SIDES = ['.L', '.R'] as const;

/**
 * Where the bar's centre sits in a closed hand, as fractions: along the hand from the
 * wrist pivot towards the knuckles, and out from the palm (in bar radii past the palm
 * surface). Measured against the mesh; tests check the fingers wrap the bar without
 * passing into it.
 */
export const HAND_FIT = { along: 0.725, palmOut: 0.332, across: -0.369 };
/**
 * Where a bar's centre sits when it rests on the fingers of an open hand, palm up, as in the
 * front rack (fractions of the hand's length, like HAND_FIT): past the knuckles on the first
 * finger segments, a bar's radius off their skin. Fitted on the figure's front rack.
 */
export const RACK_FIT = { along: 1.15, palmOut: 0.413, across: HAND_FIT.across };
/**
 * Letting go of a bar, as a hand unhooks: over the release, the knuckles, the middle joints of the
 * fingers (`tips`), their end joints and the thumb each open over their own part of it (from, to),
 * and the bar rolls out of the palm onto the fingers over `roll`. Fitted on a power clean's catch
 * and unrack so that the opening fingers keep clear of the bar (within 3 mm): a quick flick of
 * the knuckles, then of the middle joints, as the hook comes off it (each about one frame at the
 * clean's speed), then the ends and the thumb slowly as the bar rolls onto the fingers.
 */
export const RELEASE = {
  knuckles: [0.19, 0.22] as [number, number], tips: [0.36, 0.39] as [number, number], ends: [0.66, 0.91] as [number, number],
  thumb: [0.36, 1] as [number, number], roll: [0.53, 0.97] as [number, number],
};
const easeInOut = (t: number) => t * t * (3 - 2 * t);
/** The finger curl part of the way through letting go of a bar (0 = gripping, 1 = an open hand). */
function released(u: number): typeof OPEN_HAND {
  const at = (a: number, b: number) => easeInOut(clamp((u - a) / (b - a), 0, 1));
  const k = at(...RELEASE.knuckles), m = at(...RELEASE.tips), e = at(...RELEASE.ends), t = at(...RELEASE.thumb);
  const mix = (key: keyof typeof OPEN_HAND, w: number) => ((GRIP_CURL as Partial<typeof OPEN_HAND>)[key] ?? 0) * (1 - w) + OPEN_HAND[key] * w;
  return { fingers: mix('fingers', k), tips: mix('tips', m), ends: mix('ends', e), thumb: mix('thumb', t), thumbIn: mix('thumbIn', t), thumbOut: mix('thumbOut', t) };
}
/** Finger curl round a bar (radians at the knuckle, middle and end joints of the fingers; thumb). */
export const GRIP_CURL = { fingers: 1.603, tips: 1.914, ends: 1.179, thumb: 1.743, thumbIn: 0.787 };
/** An open hand resting on a surface: fingers almost straight, thumb relaxed beside them. */
export const FLAT_HAND = { fingers: -0.252, tips: 0.12, ends: 0.183, thumb: 0.324, thumbIn: -0.837, thumbOut: 0.149 };
/** A relaxed open hand held in the air: fingers gently bent, thumb loosely beside them. */
export const OPEN_HAND = { fingers: 0.18, tips: 0.25, ends: 0.12, thumb: 0.3, thumbIn: -0.5, thumbOut: 0.1 };
/** How the trunk's turn is shared along the spine, spine05 (low) to spine01 (high): mostly through the upper back. */
export const TWIST_SHARE = [0.06, 0.1, 0.2, 0.3, 0.34];

/** How much of the hand's twist about the forearm the far half of the forearm takes. */
export const FOREARM_SHARE = 0.5;

const rigCache = new WeakMap<HumanModel, Rig>();

export function rigOf(model: HumanModel): Rig {
  const hit = rigCache.get(model);
  if (hit) return hit;
  const L = model.landmarks;
  const lm = (n: string) => new Vector3(...L[n]);
  const bone: Record<string, number> = {};
  model.bones.forEach((b, i) => (bone[b.name] = i));
  const pivot = (b: number) => new Vector3(...model.bones[b].pivot);
  const k = BODY_HEIGHT / (L.headTop[1] - L.sole[1]);
  const gripIn: Vector3[] = [], rackIn: Vector3[] = [], handAcross: Vector3[] = [], handAlong: Vector3[] = [], palm: Vector3[] = [], palmIn: Vector3[] = [], footFwd: Vector3[] = [], ankleAbove: Vector3[] = [];
  SIDES.forEach((sd, i) => {
    const wrist = pivot(bone['hand' + sd]);
    const knuckles = lm('index' + sd).add(lm('pinky' + sd)).multiplyScalar(0.5);
    const across = lm('index' + sd).sub(lm('pinky' + sd)).normalize();
    const along = knuckles.clone().sub(wrist);
    along.sub(across.clone().multiplyScalar(along.dot(across))).normalize();
    // The palm faces the body's midline in the rest pose.
    const p = new Vector3().crossVectors(along, across).normalize().multiplyScalar(sd === '.L' ? 1 : -1);
    const handLen = knuckles.distanceTo(wrist);
    gripIn.push(along.clone().multiplyScalar(handLen * HAND_FIT.along)
      .add(p.clone().multiplyScalar(handLen * HAND_FIT.palmOut))
      .add(across.clone().multiplyScalar(handLen * HAND_FIT.across)));
    rackIn.push(along.clone().multiplyScalar(handLen * RACK_FIT.along)
      .add(p.clone().multiplyScalar(handLen * RACK_FIT.palmOut))
      .add(across.clone().multiplyScalar(handLen * RACK_FIT.across)));
    handAcross.push(across); handAlong.push(along); palm.push(p);
    // The palm's surface: the furthest the hand's skin reaches on the palm side, halfway
    // between the wrist and the knuckles.
    const hb = bone['hand' + sd];
    let depth = 0;
    for (let v = 0; v < model.vertices; v++) {
      let w = 0;
      for (let j = 0; j < 4; j++) if (model.skinIndex[v * 4 + j] === hb) w += model.skinWeight[v * 4 + j] / 255;
      if (w < 0.6) continue;
      const q = new Vector3(model.positions[v * 3], model.positions[v * 3 + 1], model.positions[v * 3 + 2]).sub(wrist);
      const a = q.dot(along) / handLen;
      if (a > 0.35 && a < 0.65 && Math.abs(q.dot(across)) < handLen * 0.25) depth = Math.max(depth, q.dot(p));
    }
    palmIn.push(along.clone().multiplyScalar(handLen * 0.5).add(p.clone().multiplyScalar(depth)));
    const ankle = lm('ankle' + sd);
    const fwd = lm('toeTip' + sd).sub(lm('heel' + sd)); fwd.y = 0; fwd.normalize();
    footFwd.push(fwd);
    ankleAbove.push(new Vector3(0, ankle.y - L.sole[1], 0));
  });
  const d = (a: string, b: string) => lm(a).distanceTo(lm(b)) * k;
  const r: Rig = {
    model, k, bone, lm, pivot,
    len: { upperArm: d('shoulder.L', 'elbow.L'), forearm: d('elbow.L', 'wrist.L'), thigh: d('hip.L', 'knee.L'), shin: d('knee.L', 'ankle.L') },
    gripIn: gripIn as [Vector3, Vector3], rackIn: rackIn as [Vector3, Vector3], handAcross: handAcross as [Vector3, Vector3], handAlong: handAlong as [Vector3, Vector3],
    palm: palm as [Vector3, Vector3], palmIn: palmIn as [Vector3, Vector3], footFwd: footFwd as [Vector3, Vector3], ankleAbove: ankleAbove as [Vector3, Vector3],
  };
  rigCache.set(model, r);
  return r;
}

const deg = (r: number) => (r * 180) / Math.PI;
const angleOf = (q: Quaternion) => deg(2 * Math.acos(clamp(Math.abs(q.w), 0, 1)));

/** Splits q into a twist about `axis` and the swing left over; returns both angles in degrees. */
function swingTwist(q: Quaternion, axis: Vector3): { swing: number; twist: number } {
  const p = new Vector3(q.x, q.y, q.z);
  const proj = axis.clone().multiplyScalar(p.dot(axis));
  const tw = new Quaternion(proj.x, proj.y, proj.z, q.w);
  if (tw.lengthSq() < 1e-12) return { swing: angleOf(q), twist: 0 };
  tw.normalize();
  const sw = q.clone().multiply(tw.clone().invert());
  let t = angleOf(tw);
  if (t > 180) t = 360 - t;
  return { swing: angleOf(sw), twist: t };
}

/**
 * The hand's rotation for a forearm direction: knuckles along `goal.axis` (across a bar, or
 * across the surface an open hand lies on), the hand continuing the forearm, tipped back a little.
 */
function handTurn(R: Rig, i: number, goal: ArmGoal, df: Vector3): Quaternion {
  if (goal.hand === 'open' && goal.flat) {
    const open = handTurn(R, i, { ...goal, flat: undefined }, df);
    // Lying flat, the knuckles run across the fingers' direction along the surface.
    const along = (goal.palmAlong ?? df).clone().setY(0).normalize();
    const across = new Vector3().crossVectors(along, Y).multiplyScalar(i === 0 ? 1 : -1).normalize();
    return open.slerp(handTurn(R, i, { ...goal, hand: 'flat', axis: across }, df), goal.flat);
  }
  if (goal.hand === 'flat') {
    // An open hand lies on a level surface: along the forearm's line over the surface, tipped by `wristBack`.
    const level = (goal.palmAlong ?? df).clone().setY(0).normalize();
    const along = level.multiplyScalar(Math.cos(goal.wristBack)).add(new Vector3(0, Math.sin(goal.wristBack), 0));
    return aim(R.handAcross[i], R.handAlong[i], goal.axis, along);
  }
  const q0 = aim(R.handAcross[i], R.handAlong[i], goal.axis, df);
  const back = R.palm[i].clone().negate().applyQuaternion(q0);
  const along = df.clone().multiplyScalar(Math.cos(goal.wristBack)).add(back.multiplyScalar(Math.sin(goal.wristBack)));
  return aim(R.handAcross[i], R.handAlong[i], goal.axis, along);
}

/**
 * Where a hand holds (the handle's centre) when the wrist is at `wrist` and the forearm
 * points along `df`, for a grip described by `goal` (its `grip` is ignored). Lets a clip
 * move a hand round a fixed elbow, as in a curl.
 */
export function gripAt(model: HumanModel, side: 0 | 1, wrist: Vector3, df: Vector3, goal: Omit<ArmGoal, 'grip'>): Vector3 {
  const R = rigOf(model);
  const q = handTurn(R, side, { ...goal, grip: wrist }, df.clone().normalize());
  return wrist.clone().add(inHandOf(R, side, goal).clone().applyQuaternion(q).multiplyScalar(R.k));
}

/**
 * Where the held point sits in the hand (rest-model units): the bar in the closed palm, the
 * middle of an open palm, or, for a hand letting go (`release`), the bar rolling from the palm
 * out onto the fingers.
 */
function inHandOf(R: Rig, i: number, goal: Pick<ArmGoal, 'hand' | 'release'>): Vector3 {
  if (goal.hand === 'flat' || goal.hand === 'open') return R.palmIn[i];
  if (!goal.release) return R.gripIn[i];
  const [from, to] = RELEASE.roll;
  return R.gripIn[i].clone().lerp(R.rackIn[i], easeInOut(clamp((goal.release - from) / (to - from), 0, 1)));
}

/**
 * Body segments' share of the body's mass and where along each segment its centre lies
 * (adult averages, after Winter's tables). Sums to 1.
 */
export const SEGMENT_MASS = {
  head: 0.081, trunk: 0.497, upperArm: 0.028, forearm: 0.016, hand: 0.006, thigh: 0.1, shin: 0.0465, foot: 0.0145,
} as const;

/** The body's centre of mass (world, m) for a solved pose. */
export function centreOfMass(s: Solved): Vector3 {
  const J = s.joints, m = SEGMENT_MASS;
  const c = new Vector3();
  const add = (p: Vector3, w: number) => c.add(p.clone().multiplyScalar(w));
  const along = (a: Vector3, b: Vector3, f: number) => a.clone().lerp(b, f);
  const hipC = along(J['hip.L'], J['hip.R'], 0.5), shC = along(J['shoulder.L'], J['shoulder.R'], 0.5);
  add(J.headC, m.head);
  add(along(hipC, shC, 0.5), m.trunk);
  (['.L', '.R'] as const).forEach((sd, i) => {
    add(along(J['shoulder' + sd], J['elbow' + sd], 0.436), m.upperArm);
    add(along(J['elbow' + sd], J['wrist' + sd], 0.43), m.forearm);
    add(along(J['wrist' + sd], s.grips[i], 0.5), m.hand);
    add(along(J['hip' + sd], J['knee' + sd], 0.433), m.thigh);
    add(along(J['knee' + sd], J['ankle' + sd], 0.433), m.shin);
    add(along(J['heel' + sd], J['toe' + sd], 0.45), m.foot);
  });
  return c;
}

export function solveBody(model: HumanModel, g: BodyGoal): Solved {
  const R = rigOf(model);
  const { k, bone } = R;
  const n = model.bones.length;
  const Q: Quaternion[] = new Array(n);
  const M: Matrix4[] = new Array(n);
  const tmp = new Matrix4();

  const posed = (b: number): Vector3 => {
    const parent = model.bones[b].parent;
    if (parent < 0) return g.pelvis.clone();
    return R.pivot(b).applyMatrix4(M[parent]);
  };
  const build = (b: number) => {
    const P = posed(b);
    const pv = model.bones[b].pivot;
    M[b] = new Matrix4().makeTranslation(P.x, P.y, P.z)
      .multiply(tmp.makeRotationFromQuaternion(Q[b]))
      .multiply(new Matrix4().makeScale(k, k, k))
      .multiply(new Matrix4().makeTranslation(-pv[0], -pv[1], -pv[2]));
  };
  const set = (name: string, q: Quaternion) => { const b = bone[name]; Q[b] = q; build(b); };
  /** A rotation given in the body's rest axes, applied after a parent rotation. */
  const local = (parent: Quaternion, q: Quaternion) => parent.clone().multiply(q);

  // ── Trunk, neck and head ──
  set('hips', g.orient.clone());
  let q = g.orient.clone();
  const turn = g.twist ?? 0;
  ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'].forEach((name, i) => {
    q = local(q, axisAngle(X, -g.spine[i]));
    if (turn) q = local(q, axisAngle(Y, turn * TWIST_SHARE[i]));
    set(name, q);
  });
  const qChest = q;
  const qNeck = local(qChest, axisAngle(X, g.neck));
  set('neck', qNeck);
  set('head', local(qNeck, axisAngle(X, g.head)));

  const out: Omit<Solved, 'matrices'> = {
    grips: [new Vector3(), new Vector3()], elbow: [0, 0], knee: [0, 0], wristBend: [0, 0], wristTwist: [0, 0], ankle: [0, 0], joints: {},
  };

  // ── Arms ──
  SIDES.forEach((sd, i) => {
    const goal = g.arms[i];
    const s = i === 0 ? 1 : -1;
    // Shoulder blade: back (about the body's up axis) and down (about its forward axis).
    const back = typeof g.retract === 'number' ? g.retract : g.retract[i];
    const qClav = local(qChest, axisAngle(Y, s * back).multiply(axisAngle(Z, -s * g.depress)));
    set('clavicle' + sd, qClav);
    const sh0 = R.lm('shoulder' + sd), el0 = R.lm('elbow' + sd), wr0 = R.pivot(bone['hand' + sd]);
    const u0 = el0.clone().sub(sh0).normalize(), f0 = wr0.clone().sub(el0).normalize();
    const n0 = new Vector3().crossVectors(u0, f0).normalize();
    // The shoulder bone carries the top of the arm and the front of the shoulder; it turns
    // part of the way with the arm so the deltoid and chest keep their shape.
    const reachRest = wr0.clone().sub(sh0).normalize().applyQuaternion(qClav);
    const reachNow = (goal.shoulderAim ?? goal.grip).clone().sub(R.pivot(bone['upperArm' + sd]).applyMatrix4(M[bone['clavicle' + sd]]));
    set('shoulder' + sd, qClav.clone().slerp(new Quaternion().setFromUnitVectors(reachRest, reachNow.normalize()).multiply(qClav), 0.3));
    const root = posed(bone['upperArm' + sd]);
    const lu = R.len.upperArm, lf = R.len.forearm;

    const handQ = (df: Vector3) => handTurn(R, i, goal, df);
    const inHand = inHandOf(R, i, goal);
    const wristFor = (qh: Quaternion) => goal.grip.clone().sub(inHand.clone().applyQuaternion(qh).multiplyScalar(k));
    let df = goal.grip.clone().sub(root).normalize();
    let qh = handQ(df);
    let ik = twoBone(root, wristFor(qh), lu, lf, goal.elbow);
    for (let it = 0; it < 5; it++) {
      df = ik.end.clone().sub(ik.mid).normalize();
      qh = handQ(df);
      ik = twoBone(root, wristFor(qh), lu, lf, goal.elbow);
    }
    // With the elbow tightly bent, the hand's turn and the forearm's line can feed each other
    // back and forth without settling; if so, settle them gently (half a step at a time).
    const miss = () => ik.end.clone().add(inHand.clone().applyQuaternion(handQ(ik.end.clone().sub(ik.mid).normalize())).multiplyScalar(k)).distanceTo(goal.grip);
    for (let it = 0; it < 60 && miss() > 2e-4; it++) {
      df = df.clone().add(ik.end.clone().sub(ik.mid).normalize()).normalize();
      qh = handQ(df);
      ik = twoBone(root, wristFor(qh), lu, lf, goal.elbow);
    }
    const du = ik.mid.clone().sub(root).normalize();
    df = ik.end.clone().sub(ik.mid).normalize();
    // Rest hinge n0 is cross(upper, fore); the solved hinge is cross(pole, reach), the same sense.
    const qUpper = aim(u0, n0, du, ik.hinge);
    set('upperArm' + sd, qUpper);
    const qFore = aim(f0, n0, df, ik.hinge);
    set('forearm' + sd, qFore);
    qh = handQ(df);
    set('hand' + sd, qh);
    // Half the hand's turn about the forearm is taken by the far half of the forearm (as the
    // radius rolls over the ulna), so the skin twists along the forearm instead of pinching at the wrist.
    const rel = qFore.clone().invert().multiply(qh);
    const pr = new Vector3(rel.x, rel.y, rel.z).projectOnVector(f0);
    const twist = new Quaternion(pr.x, pr.y, pr.z, rel.w);
    if (twist.lengthSq() > 1e-12) set('forearmTwist' + sd, qFore.clone().multiply(new Quaternion().slerp(twist.normalize(), FOREARM_SHARE)));
    // Fingers close round the bar: each joint turns about the knuckle line, towards the palm.
    // (An open hand keeps only a slight natural bend.)
    const between = (a: Partial<typeof OPEN_HAND>, b: Partial<typeof FLAT_HAND>, u: number) =>
      Object.fromEntries(Object.keys(b).map((key) => [key, (a[key as keyof typeof a] ?? 0) + ((b[key as keyof typeof b] ?? 0) - (a[key as keyof typeof a] ?? 0)) * u])) as typeof OPEN_HAND;
    const curl: Record<'fingers' | 'tips' | 'ends' | 'thumb' | 'thumbIn', number> & { thumbOut?: number } = goal.hand === 'flat' ? FLAT_HAND
      : goal.hand === 'open' ? (goal.flat ? between(OPEN_HAND, FLAT_HAND, Math.min(1, goal.flat)) : OPEN_HAND)
        : goal.release ? released(goal.release) : GRIP_CURL;
    const curlAxis = R.handAcross[i].clone().multiplyScalar(-s);
    const qFing = qh.clone().multiply(axisAngle(curlAxis, curl.fingers));
    set('fingers' + sd, qFing);
    const qTips = qFing.clone().multiply(axisAngle(curlAxis, curl.tips));
    set('fingerTips' + sd, qTips);
    set('fingerEnds' + sd, qTips.clone().multiply(axisAngle(curlAxis, curl.ends)));
    let qThumb = qh.clone().multiply(axisAngle(R.handAlong[i].clone().multiplyScalar(s), curl.thumb)).multiply(axisAngle(curlAxis, curl.thumbIn));
    if (curl.thumbOut) qThumb = qh.clone().multiply(axisAngle(R.palm[i], s * curl.thumbOut)).multiply(qh.clone().invert()).multiply(qThumb);
    set('thumb' + sd, qThumb);

    out.grips[i] = R.pivot(bone['hand' + sd]).add(inHand).applyMatrix4(M[bone['hand' + sd]]);
    out.elbow[i] = deg(du.angleTo(df));
    const st = swingTwist(qFore.clone().invert().multiply(qh), R.handAlong[i]);
    out.wristBend[i] = st.swing; out.wristTwist[i] = st.twist;
    out.joints['shoulder' + sd] = root;
    out.joints['elbow' + sd] = ik.mid;
    out.joints['wrist' + sd] = ik.end;
  });

  // ── Legs ──
  SIDES.forEach((sd, i) => {
    const goal = g.legs[i];
    const hp0 = R.lm('hip' + sd), kn0 = R.lm('knee' + sd), an0 = R.lm('ankle' + sd);
    const t0 = kn0.clone().sub(hp0).normalize(), s0 = an0.clone().sub(kn0).normalize();
    const n0 = new Vector3().crossVectors(t0, s0).normalize();
    const root = posed(bone['thigh' + sd]);
    // A flat foot: the rest foot (flat, standing) turned about the vertical to point the toes.
    // A raised foot is then pitched about its own across axis (toes up for positive).
    const toes = goal.toes.clone(); toes.y = 0; toes.normalize();
    const qFlat = new Quaternion().setFromUnitVectors(R.footFwd[i], toes);
    let qFoot = qFlat.clone();
    if (goal.footPitch) qFoot = axisAngle(new Vector3().crossVectors(toes, Y), goal.footPitch).multiply(qFoot);
    let ankle = goal.ankle?.clone() ?? goal.sole.clone().add(R.ankleAbove[i].clone().multiplyScalar(k));
    if (goal.heelRaise && !goal.ankle) {
      // Up on the toes: the foot turns about the ball, which stays where the flat foot put it.
      const ball = R.lm('toe' + sd).sub(R.lm('ankle' + sd)).applyQuaternion(qFlat).multiplyScalar(k).add(ankle);
      const lift = axisAngle(new Vector3().crossVectors(toes, Y), -goal.heelRaise);
      qFoot = lift.clone().multiply(qFlat);
      ankle = ankle.sub(ball).applyQuaternion(lift).add(ball);
    }
    const ik = twoBone(root, ankle, R.len.thigh, R.len.shin, goal.knee);
    const dt = ik.mid.clone().sub(root).normalize(), ds = ik.end.clone().sub(ik.mid).normalize();
    // Rest hinge n0 = cross(thigh, shin) with the knee bulging forward, towards the pole: the same sense.
    const hinge = ik.hinge;
    const qThigh = aim(t0, n0, dt, hinge);
    set('thigh' + sd, qThigh);
    const qShin = aim(s0, n0, ds, hinge);
    set('shin' + sd, qShin);
    set('foot' + sd, qFoot);
    const toeBone = bone['toes' + sd];
    const qToes = goal.heelRaise && !goal.ankle ? qFlat
      : goal.ankle && goal.toesPitch !== undefined ? axisAngle(new Vector3().crossVectors(toes, Y), goal.toesPitch).multiply(qFlat) : qFoot;
    if (toeBone !== undefined) set('toes' + sd, qToes);
    out.knee[i] = deg(dt.angleTo(ds));
    out.ankle[i] = angleOf(qShin.clone().invert().multiply(qFoot));
    out.joints['hip' + sd] = root;
    out.joints['knee' + sd] = ik.mid;
    out.joints['ankle' + sd] = ik.end;
    out.joints['heel' + sd] = R.lm('heel' + sd).applyMatrix4(M[bone['foot' + sd]]);
    out.joints['toe' + sd] = R.lm('toeTip' + sd).applyMatrix4(M[toeBone ?? bone['foot' + sd]]);
    out.joints['ball' + sd] = R.lm('toe' + sd).applyMatrix4(M[bone['foot' + sd]]);
  });

  // Anything not set follows its parent.
  for (let b = 0; b < n; b++) if (!M[b]) { Q[b] = Q[model.bones[b].parent] ?? g.orient; build(b); }

  const matrices = new Float32Array(n * 16);
  M.forEach((mat, b) => matrices.set(mat.elements, b * 16));
  out.joints.neck = posed(bone.neck);
  out.joints.head = posed(bone.head);
  // Centre of the head, and the middle of the chest's surface (for framing and visibility checks).
  out.joints.headC = R.lm('headC').applyMatrix4(M[bone.head]);
  out.joints.chest = new Vector3(0, R.lm('shoulderC').y - 0.9, 1.25).applyMatrix4(M[bone.spine01]);
  return { matrices, ...out };
}

/** Skins rest vertices with a solved pose on the CPU (tests and contact checks; the renderer skins on the GPU). */
export function skinVertices(model: HumanModel, matrices: Float32Array, verts: ArrayLike<number>, out?: Float32Array): Float32Array {
  const res = out ?? new Float32Array(verts.length * 3);
  const P = model.positions, W = model.skinWeight, I = model.skinIndex;
  for (let n = 0; n < verts.length; n++) {
    const v = verts[n];
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    let ox = 0, oy = 0, oz = 0;
    for (let j = 0; j < 4; j++) {
      const w = W[v * 4 + j] / 255;
      if (!w) continue;
      const e = I[v * 4 + j] * 16;
      ox += w * (matrices[e] * x + matrices[e + 4] * y + matrices[e + 8] * z + matrices[e + 12]);
      oy += w * (matrices[e + 1] * x + matrices[e + 5] * y + matrices[e + 9] * z + matrices[e + 13]);
      oz += w * (matrices[e + 2] * x + matrices[e + 6] * y + matrices[e + 10] * z + matrices[e + 14]);
    }
    res[n * 3] = ox; res[n * 3 + 1] = oy; res[n * 3 + 2] = oz;
  }
  return res;
}

/** Vertices mostly carried by the given bones (weight ≥ min). */
export function verticesOf(model: HumanModel, bones: number[], min = 0.5): Uint32Array {
  const set = new Set(bones);
  // A foot includes its toes (split off at the ball so a heel can rise; see humanData.ts).
  model.bones.forEach((b, i) => { if (b.name.startsWith('toes.') && set.has(b.parent)) set.add(i); });
  const out: number[] = [];
  for (let v = 0; v < model.vertices; v++) {
    let w = 0;
    for (let j = 0; j < 4; j++) if (set.has(model.skinIndex[v * 4 + j])) w += model.skinWeight[v * 4 + j] / 255;
    if (w >= min) out.push(v);
  }
  return Uint32Array.from(out);
}
