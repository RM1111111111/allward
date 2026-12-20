/**
 * Single-leg box squat, authored in real 3D (metres).
 *
 * Set-up: standing on the left leg just in front of a knee-high plyo box (behind
 * the lifter, towards −z), the right foot held just off the floor in front, arms
 * forward.
 *
 * One repetition: a slow, controlled descent: the hips sit back and down, the
 * standing knee bends forward in line with the toes, the trunk leans forward and the
 * arms reach out to balance, while the free leg straightens out in front with its
 * heel clear of the floor. The glutes touch the box lightly (no sitting, no rocking
 * back), then the lifter drives up through the whole standing foot.
 *
 * The clip is fitted to the figure when first used: the standing height is where
 * the knee is almost straight, the bottom is where the glutes meet the box, and at
 * every depth the body is shifted so its centre of mass stays over the middle of the
 * standing foot, as it must for the lifter to balance.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, rigOf, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { lowest, progressAt, regionOf, smoothTable } from './common';

/** A soft plyo box, 45 cm (18 in) high; its z is set by the fit. */
export const BOX = { width: 0.5, depth: 0.6, top: 0.45 };
/** The standing (left) foot: a little out from the midline, toes turned out slightly. */
export const STANCE = { x: 0.1, z: 0, out: 0.12 };
/** Gap between the standing heel and the box's front edge (m). */
export const HEEL_GAP = 0.06;
/** The pad gives a little where the glutes touch it (m). */
const SINK = 0.003;

const X = new Vector3(1, 0, 0);

/**
 * Timing (fractions of the loop), 4.0 s a repetition: a moment standing, 2.0 s down, a
 * light 0.25 s touch, 1.5 s up.
 */
export const PHASES = { stand: 0.04, down: 0.55, touch: 0.61, up: 0.98 };
const KEYS: [number, number, number][] = [
  [PHASES.stand, 0, 0], [PHASES.down, 0, 0.985], [PHASES.touch, 0.985, 1], [PHASES.up, 1, 0], [1, 0, 0],
];
/** How deep the squat is (0 = standing, 1 = glutes on the box). */
export const depthAt = (t: number) => progressAt(t, KEYS);

/** Pose parameters that follow the depth directly. */
export function shape(p: number) {
  const e = p * p * (3 - 2 * p);
  return {
    /** Forward lean of the pelvis and trunk (radians). */
    lean: 0.08 + 0.5 * e,
    /** Arms raised forward from hanging (radians). */
    arms: 0.55 + 0.95 * e,
    /** Free leg: ankle height above the floor (m), knee bend (radians). */
    footY: 0.17 - 0.06 * e,
    knee: 0.85 - 0.65 * e,
  };
}

interface Pose { pelvis: Vector3; p: number }
interface Fit {
  standY: number; bottomY: number;
  x: (p: number) => number; y: (p: number) => number; z: (p: number) => number;
  boxZ: number; boxX: number;
}

function goalFor(model: HumanModel, pose: Pose): BodyGoal {
  const R = rigOf(model);
  const sh = shape(pose.p);
  const orient = axisAngle(X, sh.lean);
  const base: BodyGoal = {
    pelvis: pose.pelvis.clone(),
    orient,
    spine: [0, 0, 0, 0.04, 0.04],
    // Eyes forward: the neck lifts the head as the trunk leans.
    neck: -0.7 * sh.lean,
    head: -0.1 * sh.lean,
    retract: 0.06,
    depress: 0.04,
    arms: [0, 1].map(() => ({ grip: new Vector3(), axis: new Vector3(0, 1, 0), elbow: new Vector3(0, -1, 0), wristBack: 0 })) as BodyGoal['arms'],
    legs: [
      { sole: new Vector3(STANCE.x, 0, STANCE.z), toes: new Vector3(STANCE.out, 0, 1), knee: new Vector3(0.12, 0, 1).normalize() },
      { sole: new Vector3(), toes: new Vector3(-0.08, 0, 1), knee: new Vector3(0, 0.3, 1).normalize() },
    ],
  };
  // Where the shoulders and the free hip are with this trunk (arms and legs do not move them).
  const at = (name: string) => R.lm(name).sub(R.pivot(R.bone.hips)).multiplyScalar(R.k).applyQuaternion(orient).add(pose.pelvis);
  // Free (right) leg, held out in front in the body's plane: the knee bend follows the depth, and the
  // thigh rises just enough to keep the ankle at its height above the floor (the heel never touches).
  const hip = at('hip.R');
  const lt = R.len.thigh, ls = R.len.shin;
  const ankleY = (th: number) => hip.y - lt * Math.cos(th) - ls * Math.cos(th - sh.knee);
  let lo = 0, hi = 1.6;
  for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2; if (ankleY(m) > sh.footY) hi = m; else lo = m; }
  const th = (lo + hi) / 2;
  const knee = hip.clone().add(new Vector3(-0.03, -Math.cos(th), Math.sin(th)).normalize().multiplyScalar(lt));
  base.legs[1].ankle = knee.add(new Vector3(-0.02, -Math.cos(th - sh.knee), Math.sin(th - sh.knee)).normalize().multiplyScalar(ls));
  // The foot hangs relaxed: square to the shin, toes eased down a little.
  base.legs[1].footPitch = th - sh.knee - 0.15;
  // Arms reach forward at shoulder width, palms down, hands relaxed.
  const reach = R.len.upperArm + R.len.forearm + 0.06;
  [0, 1].forEach((i) => {
    const s = i === 0 ? 1 : -1;
    const shoulder = at(i === 0 ? 'shoulder.L' : 'shoulder.R');
    const dir = new Vector3(-s * 0.1, -Math.cos(sh.arms), Math.sin(sh.arms)).normalize();
    const level = new Vector3(dir.x, 0, dir.z).normalize();
    base.arms[i] = {
      grip: shoulder.add(dir.multiplyScalar(reach)),
      hand: 'open',
      // Knuckles level across, index finger inwards.
      axis: new Vector3().crossVectors(level, new Vector3(0, 1, 0)).multiplyScalar(s).normalize(),
      elbow: new Vector3(s * 0.6, -1, -0.3).normalize(),
      wristBack: 0.05,
    };
  });
  return base;
}

/** The middle of the standing foot, on the floor. */
export function midFoot(s: Solved): Vector3 {
  const m = s.joints['heel.L'].clone().lerp(s.joints['toe.L'], 0.45);
  m.y = 0;
  return m;
}

const fitCache = new WeakMap<HumanModel, Fit>();

/** Fits the movement to the figure. Deterministic; done once per figure. */
export function fitBoxSquat(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const glutes = regionOf(model, (x, y, z) => Math.abs(x) < 2.2 && y > 0.4 && y < 3.2 && z < 0);

  // Balance: shift the pelvis until the centre of mass is over the middle of the standing foot.
  const balance = (pose: Pose) => {
    for (let i = 0; i < 6; i++) {
      const s = solveBody(model, goalFor(model, pose));
      const c = centreOfMass(s), m = midFoot(s);
      pose.pelvis.x += m.x - c.x;
      pose.pelvis.z += m.z - c.z;
    }
    return pose;
  };
  // Standing: the knee almost straight (about 5°).
  const standing = (): number => {
    let lo = 0.6, hi = 1.2;
    for (let it = 0; it < 20; it++) {
      const y = (lo + hi) / 2;
      const s = solveBody(model, goalFor(model, balance({ pelvis: new Vector3(STANCE.x, y, 0), p: 0 })));
      if (s.knee[0] > 5) lo = y; else hi = y;
    }
    return lo;
  };
  const standY = standing();
  // The box stands just behind the standing heel; the bottom is where the glutes reach its top.
  const s0 = solveBody(model, goalFor(model, balance({ pelvis: new Vector3(STANCE.x, standY, 0), p: 0 })));
  const front = s0.joints['heel.L'].z - HEEL_GAP;
  const boxZ = front - BOX.depth / 2;
  // Centred behind the lifter (who stands over the standing foot).
  const boxX = s0.joints['hip.L'].clone().add(s0.joints['hip.R']).multiplyScalar(0.5).x;
  const overBox = (x: number, z: number) => z < front && z > front - BOX.depth && Math.abs(x - boxX) < BOX.width / 2;
  let lo = 0.3, hi = standY;
  for (let it = 0; it < 20; it++) {
    const y = (lo + hi) / 2;
    const s = solveBody(model, goalFor(model, balance({ pelvis: new Vector3(STANCE.x, y, 0), p: 1 })));
    if (lowest(model, s, glutes, overBox) > BOX.top - SINK) hi = y; else lo = y;
  }
  const bottomY = hi;
  const yAt = (p: number) => standY + (bottomY - standY) * (p * p * (3 - 2 * p) * 0.35 + p * 0.65);

  const STEPS = 12;
  const poses = Array.from({ length: STEPS + 1 }, (_, j) => balance({ pelvis: new Vector3(STANCE.x, yAt(j / STEPS), 0), p: j / STEPS }));
  const out: Fit = {
    standY, bottomY, y: yAt,
    x: smoothTable(poses.map((q) => q.pelvis.x)),
    z: smoothTable(poses.map((q) => q.pelvis.z)),
    boxZ, boxX,
  };
  fitCache.set(model, out);
  return out;
}

export function poseAt(model: HumanModel, p: number): Pose {
  const f = fitBoxSquat(model);
  return { pelvis: new Vector3(f.x(p), f.y(p), f.z(p)), p };
}

export const singleLegBoxSquat: Clip = {
  id: 'ex-single-leg-box-squat',
  seconds: 4,
  equipment: ['box'],
  focus: 'legs',
  side: 1,
  aspect: 6 / 5,
  phases: [
    { until: PHASES.stand, label: 'Standing' },
    { until: PHASES.down, label: 'Sitting back' },
    { until: PHASES.touch, label: 'Touch the box' },
    { until: PHASES.up, label: 'Driving up' },
    { until: 1, label: 'Standing' },
  ],
  fov: 30,
  views: {
    // From the standing leg's side, in front: the knee over the toes and the hips going back both read.
    threeQuarter: { azimuth: [[25, 65]], elevation: [5, 30], preferElevation: 14, preferAzimuth: [40] },
    side: { azimuth: [[-10, 10]], elevation: [0, 20], preferElevation: 8, preferAzimuth: [0] },
    front: { azimuth: [[80, 100]], elevation: [0, 25], preferElevation: 10, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    const z = frame.props.boxZ ?? -0.4, x0 = frame.props.boxX ?? 0, pts: Vector3[] = [];
    for (const x of [x0 - BOX.width / 2, x0 + BOX.width / 2]) for (const dz of [-BOX.depth / 2, BOX.depth / 2]) {
      pts.push(new Vector3(x, 0, z + dz), new Vector3(x, BOX.top, z + dz));
    }
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitBoxSquat(model);
    const kit: KitLayout = { box: { ...BOX, z: f.boxZ, x: f.boxX } };
    return {
      kit,
      sample(t: number): ClipFrame {
        return { body: goalFor(model, poseAt(model, depthAt(t))), props: { boxZ: f.boxZ, boxX: f.boxX } };
      },
    };
  },
};
