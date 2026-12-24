/**
 * Walking lunge with dumbbells, authored in real 3D (metres).
 *
 * Set-up: standing tall, a dumbbell in each hand at the sides, palms facing in.
 *
 * One loop is two lunges, one on each leg, travelling forward:
 * 1. From the bottom of a lunge (left foot in front, flat; right foot behind on the ball of the
 *    foot, back knee just off the floor), push through the front foot and stand up on it,
 *    bringing the back leg through.
 * 2. Step it forward a long step, landing heel first, the foot rolling flat.
 * 3. Lower into the lunge: the back foot (the old front one) rolls up onto its ball, the back
 *    knee sinks towards the floor, the front thigh comes to about level with the knee over the
 *    toes, the trunk upright.
 * 4. The same with the other leg.
 *
 * The camera goes with the walker: the clip is authored in a frame that moves forward at the
 * walk's average speed, so the figure stays in shot and the loop meets itself exactly; a
 * planted foot moves back in that frame at the same speed as the floor's painted lines
 * (`props.floor.travel`), so against the floor it stays put.
 *
 * Fitted to the figure when first used: where the ball and the heel of each foot rest for each
 * pitch of the foot (their skin on the floor); the stride and the bottom (front thigh about
 * level, front knee a little ahead of the ankle, back knee just off the floor); the top
 * (standing on the front leg, knee soft, the weight over the middle of that foot); and the
 * pelvis as the back foot leaves the floor (the weight over the front heel, the back knee still
 * a little bent) and as the front foot lands (its knee bent, the standing knee bending). The
 * weight moves onto the front foot before the back foot leaves, and the step lands ahead of
 * where the body's momentum is carrying it, as in a real walking step.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, gripAt, rigOf, skinVertices, solveBody, type Solved, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, PreparedClip } from '../types';
import { newton, regionOf, smoothTable } from './common';
import { DUMBBELL } from './dumbbellCurl';
import { hermite } from './burpee';

/** Feet: each foot's distance from the midline (m) and how far the toes turn out (radians). */
export const FEET = { half: 0.1, out: 0.05 };
/**
 * The bottom of the lunge: the front thigh's angle below level (degrees, hip a touch above the
 * knee), the front knee ahead of the ankle (m), the back knee's skin above the floor (m), and the
 * back heel's rise on the ball of the foot (radians).
 */
export const BOTTOM = { thigh: 4, kneeAhead: 0.06, kneeClear: 0.05, heel: 1.0 };
/** The top: the standing knee's bend (degrees). */
export const TOP_KNEE = 10;
/**
 * Knee bends (degrees) as the back foot leaves the floor (still a little bent) and as the front
 * foot lands (a little bent, reaching forward).
 */
export const KNEES = { offBack: 28, landFront: 40, landBack: 65 };
/** Where the weight is as the back foot leaves the floor: in from the standing foot's heel (m). */
export const COM_IN = { off: 0 };
/** Trunk lean forward from upright (radians) at the bottom and the top. */
export const LEAN = { bottom: 0.08, top: 0.03 };
/** The arms: angle out from the body (radians) and the elbow's slight bend (degrees). */
export const ARMS = { out: 0.17, elbow: 6 };
/** The pelvis sways towards the standing foot (m). */
export const SWAY = 0.025;
/**
 * The swinging foot (parts of one lunge): it pushes off its ball (the heel rising a further
 * `push` radians), leaves the floor at `off`, lifts `lift` at most, and lands heel first at
 * `land` (toes up `strike` radians), rolling flat by `flat`. The standing foot starts rolling up
 * onto its ball at `roll`. The standing pelvis is highest at `top`.
 */
export const STEP = { push: 0.25, lift: 0.07, off: 0.2, land: 0.72, strike: 0.2, flat: 0.82, roll: 0.72, top: 0.45 };

/** Two lunges in 4.6 s; each half of the loop is one lunge. */
export const SECONDS = 4.6;

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const D2R = Math.PI / 180;
/** The handles run front to back (palms facing in). */
const HANDLE = new Vector3(0, 0, 1);

/** One foot: its flat place (the ball's depth), pitch (+ toes up, − heel up) and lift off the floor. */
export interface FootState { bz: number; pitch: number; lift: number; toesFree: number }

export interface Fit {
  /** Each foot standing flat: its ball, heel and ankle joints (world, m, the ball at depth 0). */
  flat: { ball: Vector3; heel: Vector3; ankle: Vector3 }[];
  /** How far the ball (heel up) or heel (toes up) skin's contact lifts the joint as the foot tips, from flat. */
  ballUp: (heel: number) => number;
  heelUp: (toes: number) => number;
  /** The stride: from the back ball to the front ball (m); each lunge travels this far. */
  stride: number;
  /**
   * The pelvis (height and depth, the standing foot's ball at depth 0) at the bottom, as the back
   * foot leaves the floor, standing tallest, and as the front foot lands.
   */
  bottom: { y: number; z: number };
  off: { y: number; z: number };
  top: { y: number; z: number };
  land: { y: number; z: number };
  /** How far along the handle the middle of the hand sits from the grip point (m). */
  centre: number;
}

const toesDir = (i: number) => new Vector3((i ? -1 : 1) * Math.sin(FEET.out), 0, Math.cos(FEET.out));

/** The ankle for a foot's state: the flat foot turned about the ball (heel up) or the heel (toes up), then lifted. */
export function ankleOf(f: Pick<Fit, 'flat' | 'ballUp' | 'heelUp'>, i: number, s: FootState): Vector3 {
  const F = f.flat[i];
  const q = axisAngle(new Vector3().crossVectors(toesDir(i), Y), s.pitch);
  const pivot = s.pitch <= 0 ? F.ball : F.heel;
  const up = s.pitch <= 0 ? f.ballUp(-s.pitch) : f.heelUp(s.pitch);
  return F.ankle.clone().sub(pivot).applyQuaternion(q).add(pivot).add(new Vector3(0, up + s.lift, s.bz));
}

/** Both arms hanging straight down from where the shoulders are, the elbows a touch soft. */
function arms(model: HumanModel, shoulders: [Vector3, Vector3]): BodyGoal['arms'] {
  const R = rigOf(model);
  return [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    const u = new Vector3(s * Math.sin(ARMS.out), -Math.cos(ARMS.out), 0);
    const b = ARMS.elbow * D2R;
    const df = u.clone().multiplyScalar(Math.cos(b)).add(new Vector3(0, 0, Math.sin(b))).normalize();
    const elbow = shoulders[i].clone().addScaledVector(u, R.len.upperArm);
    const wrist = elbow.clone().addScaledVector(df, R.len.forearm);
    const goal = { axis: HANDLE.clone(), elbow: new Vector3(s * 0.25, 0, -1).normalize(), wristBack: 0, shoulderAim: elbow };
    return { ...goal, grip: gripAt(model, i as 0 | 1, wrist, df, goal) };
  }) as BodyGoal['arms'];
}

/** A pose: the pelvis, the trunk's lean, and both feet. */
export interface Pose { pelvis: Vector3; lean: number; feet: [FootState, FootState] }

export function goalOf(model: HumanModel, f: Pick<Fit, 'flat' | 'ballUp' | 'heelUp'>, P: Pose): BodyGoal {
  const g: BodyGoal = {
    pelvis: P.pelvis.clone(),
    orient: axisAngle(X, P.lean),
    spine: [0, 0, 0, 0.02, 0.03],
    neck: -0.3 * P.lean,
    head: 0,
    retract: 0.06,
    depress: 0.08,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.25, P.pelvis.y - 0.1, P.pelvis.z), axis: HANDLE.clone(), elbow: new Vector3(0, 0, -1), wristBack: 0,
    })) as BodyGoal['arms'],
    legs: [0, 1].map((i) => {
      const s = P.feet[i];
      return {
        sole: new Vector3(), toes: toesDir(i), knee: new Vector3((i ? -1 : 1) * 0.06, 0, 1).normalize(),
        ankle: ankleOf(f, i, s), footPitch: s.pitch,
        // On the floor the toes lie flat; in the air they follow the foot.
        toesPitch: s.pitch * s.toesFree,
      };
    }) as BodyGoal['legs'],
  };
  // The shoulders shift a little with the arms: settle them, then hang the arms.
  for (let it = 0; it < 2; it++) {
    const sv = solveBody(model, g);
    g.arms = arms(model, [sv.joints['shoulder.L'], sv.joints['shoulder.R']]);
  }
  return g;
}


/** Where each dumbbell's middle is: in the middle of the hand, along the handle from the grip point. */
export function bellsOf(f: Pick<Fit, 'centre'>, g: BodyGoal): Vector3[] {
  return g.arms.map((a) => a.grip.clone().addScaledVector(a.axis.clone().normalize(), f.centre));
}

/**
 * One lunge (s 0 → 1, on the floor's frame, the front ball at depth 0): from the bottom with
 * foot `a` in front to the bottom with foot `b` in front, one stride on. Foot `a` stands; `b`
 * swings through.
 */
export function lungePose(f: Fit, a: number, s: number): Pose {
  const b = 1 - a, L = f.stride;
  const k = (keys: [number, number, number?][]) => hermite(keys, s);
  const H = BOTTOM.heel;
  const feet: FootState[] = [];
  // The standing foot: flat, then rolling up onto its ball as the body lowers into the next lunge.
  feet[a] = { bz: 0, lift: 0, toesFree: 0, pitch: s <= STEP.roll ? 0 : k([[STEP.roll, 0], [1, -H]]) };
  // The swinging foot.
  let sw: FootState;
  if (s <= STEP.off) sw = { bz: -L, lift: 0, toesFree: 0, pitch: k([[0, -H], [STEP.off, -H - STEP.push]]) };
  else if (s < STEP.land) {
    // It passes the standing foot as the body stands tallest, then reaches forward as the hips come down.
    const pass = STEP.top;
    sw = {
      bz: k([[STEP.off, -L], [pass, 0, (2 * L) / (STEP.land - STEP.off) * 1.25], [STEP.land, L]]),
      lift: k([[STEP.off, 0], [pass, STEP.lift], [STEP.land, 0]]),
      toesFree: k([[STEP.off, 0], [pass, 1], [STEP.land, 1]]),
      pitch: k([[STEP.off, -H - STEP.push], [STEP.land, STEP.strike]]),
    };
  } else sw = { bz: L, lift: 0, toesFree: s < STEP.flat ? 1 : 0, pitch: s < STEP.flat ? k([[STEP.land, STEP.strike], [STEP.flat, 0]]) : 0 };
  feet[b] = sw;
  // The pelvis: up over the standing foot and down into the next lunge, swaying a little
  // towards the standing foot.
  const side = a === 0 ? 1 : -1;
  const pelvis = new Vector3(side * SWAY * Math.sin(Math.PI * s), pelvisAt(f, 'y', s), pelvisAt(f, 'z', s));
  const lean = k([[0, LEAN.bottom], [STEP.top, LEAN.top], [1, LEAN.bottom]]);
  return { pelvis, lean, feet: feet as [FootState, FootState] };
}

/**
 * The pelvis's height or depth through one lunge (floor's frame, the standing foot's ball at 0):
 * a smooth curve through its places at the bottom, as the back foot leaves the floor, standing
 * tallest, as the front foot lands, and at the next bottom, one stride on. Its speed at each
 * place is set by its neighbours on either side, the loop running on into the next lunge.
 */
export function pelvisAt(f: Pick<Fit, 'stride' | 'bottom' | 'off' | 'top' | 'land'>, c: 'y' | 'z', s: number): number {
  const L = c === 'z' ? f.stride : 0;
  const pts: [number, number][] = [
    [STEP.land - 1, f.land[c] - L], [0, f.bottom[c]], [STEP.off, f.off[c]], [STEP.top, f.top[c]],
    [STEP.land, f.land[c]], [1, f.bottom[c] + L], [1 + STEP.off, f.off[c] + L],
  ];
  const keys: [number, number, number][] = [];
  // (Standing tallest is the top of the rise: there the height is still.)
  for (let i = 1; i < pts.length - 1; i++) {
    keys.push([pts[i][0], pts[i][1], c === 'y' && i === 3 ? 0 : (pts[i + 1][1] - pts[i - 1][1]) / (pts[i + 1][0] - pts[i - 1][0])]);
  }
  return hermite(keys, s);
}

/** The pose at a point of the loop, in the frame that travels with the walker. */
export function poseAt(model: HumanModel, t: number): Pose {
  const f = fitWalkingLunge(model);
  const u = ((t % 1) + 1) % 1;
  const half = u < 0.5 ? 0 : 1, s = u * 2 - half;
  const P = lungePose(f, half, s);
  // Into the travelling frame: the floor's frame is one stride further on in the second lunge.
  const back = travelAt(f, u) - half * f.stride;
  P.pelvis.z -= back;
  for (const ft of P.feet) ft.bz -= back;
  return P;
}

/** How far the walker has travelled at a point of the loop (m): the frame's offset from the floor's. */
export function travelAt(f: Pick<Fit, 'stride' | 'bottom'>, u: number): number {
  return f.bottom.z + 2 * f.stride * u;
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitWalkingLunge(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  // Standing flat: each foot's ball, heel and ankle, the ball at depth 0.
  const stand: BodyGoal = {
    pelvis: new Vector3(0, 0.95, -0.05), orient: axisAngle(X, 0), spine: [0, 0, 0, 0, 0], neck: 0, head: 0, retract: 0.06, depress: 0.08,
    arms: [0, 1].map((i) => ({ grip: new Vector3(i ? -0.3 : 0.3, 0.8, 0.05), axis: HANDLE.clone(), elbow: new Vector3(0, 0, -1), wristBack: 0 })) as BodyGoal['arms'],
    legs: [0, 1].map((i) => ({ sole: new Vector3((i ? -1 : 1) * FEET.half, 0, 0), toes: toesDir(i), knee: new Vector3((i ? -1 : 1) * 0.06, 0, 1).normalize() })) as BodyGoal['legs'],
  };
  const s0 = solveBody(model, stand);
  const flat = [0, 1].map((i) => {
    const sd = i ? '.R' : '.L', dz = s0.joints['ball' + sd].z;
    const sh = (v: Vector3) => v.clone().setZ(v.z - dz);
    return { ball: sh(s0.joints['ball' + sd]), heel: sh(s0.joints['heel' + sd]), ankle: sh(s0.joints['ankle' + sd]) };
  });
  // The skin under the ball (heel up, toes flat) and under the heel (toes up, toes following), for each pitch.
  const footV = verticesOf(model, ['foot.L', 'toes.L'].map((b) => R.bone[b]).filter((b) => b !== undefined), 0.3);
  const lowAt = (pitch: number, toesFree: number) => {
    const fit0 = { flat, ballUp: () => 0, heelUp: () => 0 };
    const st: FootState = { bz: 0, pitch, lift: 0.3, toesFree };
    const g = { ...stand, legs: [0, 1].map((i) => ({ ...stand.legs[i], ankle: ankleOf(fit0, i, st), footPitch: pitch, toesPitch: pitch * toesFree })) as BodyGoal['legs'] };
    const s = solveBody(model, g);
    const w = skinVertices(model, s.matrices, footV);
    let low = Infinity;
    for (let n = 0; n < footV.length; n++) low = Math.min(low, w[n * 3 + 1]);
    return low - 0.3;
  };
  const base = lowAt(0, 0);
  const ballUp = smoothTable(Array.from({ length: 17 }, (_, j) => base - lowAt(-(j / 16) * 1.6, 0)));
  const heelUp = smoothTable(Array.from({ length: 9 }, (_, j) => base - lowAt((j / 8) * 0.4, 1)));
  const f: Fit = {
    flat, ballUp: (h) => ballUp(h / 1.6), heelUp: (p) => heelUp(p / 0.4), stride: 0.8,
    bottom: { y: 0.5, z: -0.4 }, off: { y: 0.7, z: -0.3 }, top: { y: 0.9, z: -0.1 }, land: { y: 0.8, z: 0 }, centre: 0,
  };
  // The bottom and the stride: front thigh at its angle, front knee a little ahead of the
  // ankle, back knee just off the floor.
  const kneeY = R.lm('knee.R').y;
  const kneeSkin = regionOf(model, (x, y, z) => x < -0.2 && Math.abs(y - kneeY) < 0.7 && z > 0);
  const bottomPose = (y: number, z: number, L: number): Pose => ({
    pelvis: new Vector3(0, y, z), lean: LEAN.bottom,
    feet: [{ bz: 0, pitch: 0, lift: 0, toesFree: 0 }, { bz: -L, pitch: -BOTTOM.heel, lift: 0, toesFree: 0 }],
  });
  const low = (s: Solved, v: Uint32Array) => { const w = skinVertices(model, s.matrices, v); let m = Infinity; for (let n = 0; n < v.length; n++) m = Math.min(m, w[n * 3 + 1]); return m; };
  const bt = newton(3, [0.55, -0.35, 0.8], ([y, z, L]) => {
    const s = solveBody(model, goalOf(model, f, bottomPose(y, z, L)));
    const hip = s.joints['hip.L'], knee = s.joints['knee.L'], ankle = s.joints['ankle.L'];
    const thigh = Math.asin((hip.y - knee.y) / R.len.thigh) / D2R;
    return [(thigh - BOTTOM.thigh) * D2R * 0.4, knee.z - ankle.z - BOTTOM.kneeAhead, low(s, kneeSkin) - BOTTOM.kneeClear];
  }).u;
  f.stride = bt[2];
  f.bottom = { y: bt[0], z: bt[1] };
  // The top: standing on the front foot, knee soft, the weight over the middle of that foot
  // (the swinging foot passing beside it). Knee angles change too sharply near straight to solve
  // for: the hip's distance from the ankle that gives each is used instead.
  const reach = (knee: number) => Math.sqrt(R.len.thigh ** 2 + R.len.shin ** 2 + 2 * R.len.thigh * R.len.shin * Math.cos(knee * D2R));
  const at = (s: number, y: number, z: number) => {
    const P = lungePose(f, 0, s);
    P.pelvis.set(SWAY * Math.sin(Math.PI * s), y, z);
    const g = goalOf(model, f, P);
    return { g, s: solveBody(model, g) };
  };
  const legGap = (q: { g: BodyGoal; s: Solved }, i: number, knee: number) =>
    q.s.joints[i ? 'hip.R' : 'hip.L'].distanceTo(q.g.legs[i].ankle!) - reach(knee);
  const midFoot = flat[0].ball.clone().lerp(flat[0].heel, 0.5);
  const tp = newton(2, [0.9, midFoot.z + 0.05], ([y, z]) => {
    const q = at(STEP.top, y, z);
    return [legGap(q, 0, TOP_KNEE), centreOfMass(q.s).z - midFoot.z];
  }).u;
  f.top = { y: tp[0], z: tp[1] };
  // As the back foot leaves the floor and as the front foot lands: the moving leg's knee bent as
  // set, and the weight just inside the standing foot (at its heel end as the body moves onto
  // it, at its toe end as the body moves off it).
  const heel = flat[0].heel.z;
  const of = newton(2, [0.7, -0.3], ([y, z]) => { const q = at(STEP.off, y, z); return [legGap(q, 1, KNEES.offBack), centreOfMass(q.s).z - (heel + COM_IN.off)]; }).u;
  f.off = { y: of[0], z: of[1] };
  const ld = newton(2, [0.75, 0.2], ([y, z]) => { const q = at(STEP.land, y, z); return [legGap(q, 1, KNEES.landFront), legGap(q, 0, KNEES.landBack)]; }).u;
  f.land = { y: ld[0], z: ld[1] };
  // The dumbbell in the middle of the hand.
  const hand = verticesOf(model, ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + '.L']), 0.1);
  {
    const g = goalOf(model, f, bottomPose(bt[0], bt[1], bt[2]));
    const s = solveBody(model, g);
    const w = skinVertices(model, s.matrices, hand);
    let a = Infinity, b = -Infinity;
    for (let j = 0; j < hand.length; j++) {
      const d = new Vector3(w[j * 3], w[j * 3 + 1], w[j * 3 + 2]).sub(g.arms[0].grip);
      const along = d.dot(HANDLE);
      if (d.sub(HANDLE.clone().multiplyScalar(along)).length() < DUMBBELL.headR) { a = Math.min(a, along); b = Math.max(b, along); }
    }
    f.centre = (a + b) / 2;
  }
  fitCache.set(model, f);
  return f;
}

/** How far apart the floor's painted lines are (m): a whole number of them in the loop's travel. */
export const lineGap = (f: Pick<Fit, 'stride'>) => (2 * f.stride) / Math.round((2 * f.stride) / 0.5);

export function frameAt(model: HumanModel, t: number): ClipFrame {
  const f = fitWalkingLunge(model);
  const body = goalOf(model, f, poseAt(model, t));
  const at = bellsOf(f, body);
  const u = ((t % 1) + 1) % 1;
  return {
    body,
    props: {
      dumbbells: body.arms.map((a, i) => ({ at: at[i], axis: a.axis.clone().normalize() })),
      floor: { travel: 2 * f.stride * u, gap: lineGap(f) },
    },
  };
}

export const walkingLunge: Clip = {
  id: 'ex-lunge',
  seconds: SECONDS,
  equipment: ['dumbbells', 'floorLines'],
  kit: { dumbbell: DUMBBELL },
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: STEP.top / 2, label: 'Push up, bring the right leg through' },
    { until: STEP.land / 2, label: 'Step forward' },
    { until: 0.5, label: 'Lower into the lunge' },
    { until: 0.5 + STEP.top / 2, label: 'Push up, bring the left leg through' },
    { until: 0.5 + STEP.land / 2, label: 'Step forward' },
    { until: 1, label: 'Lower into the lunge' },
  ],
  fov: 30,
  views: {
    // From the side and a little in front, as the camera walks alongside: the front knee over
    // the toes, the back knee sinking and the step through all read.
    threeQuarter: { azimuth: [[25, 60]], elevation: [5, 25], preferElevation: 12, preferAzimuth: [38] },
    side: { azimuth: [[-10, 10]], elevation: [0, 18], preferElevation: 8, preferAzimuth: [0] },
    front: { azimuth: [[70, 110]], elevation: [3, 25], preferElevation: 10, preferAzimuth: [85] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    const pts: Vector3[] = [];
    for (const d of frame.props.dumbbells ?? []) {
      const half = DUMBBELL.handle / 2 + DUMBBELL.headW;
      for (const s of [-1, 1]) pts.push(d.at.clone().addScaledVector(d.axis, s * half).setY(d.at.y - DUMBBELL.headR));
    }
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    fitWalkingLunge(model);
    return { sample: (t: number) => frameAt(model, t) };
  },
};

