/**
 * Kettlebell swing (two hands, to chest height), authored in real 3D (metres).
 *
 * Set-up: feet a little wider than the hips, the bell held by its handle in both hands with
 * straight arms.
 *
 * One swing: from the back of the swing (hips hinged, flat back, the bell high between the
 * legs behind the knees) the hips drive forward and the body stands tall; the bell floats up
 * on straight arms to about chest height, weightless for a moment. It falls back; the hips stay
 * tall until the arms meet the body, then hinge back as the bell passes between the legs. The
 * arms never lift it: the hips do the work. The knees bend only a little; this is not a squat.
 *
 * Fitted to the figure when first used, at each point of the swing: the hips' height and place
 * that keep the knees at their soft bend and the body and bell balanced over the middle of the
 * feet, the trunk's hinge following the arms' swing.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, PreparedClip } from '../types';
import { newton, smoothTable } from './common';
import { midFeet } from './deadlift';

/** A 16 kg kettlebell: the ball's radius; the handle's half-length and thickness; the handle's middle above the ball's centre (m). */
export const KB = { r: 0.096, handleHalf: 0.075, handleR: 0.017, handleUp: 0.15, mass: 16 };
/** Feet: half the distance between the ankles, and how far the toes turn out (radians). */
export const STANCE = { half: 0.2, out: (12 * Math.PI) / 180 };
/** Hands side by side on the handle: each hand's middle from the handle's (m). */
export const HANDS = 0.045;
/** The arms' angle forward of straight down (degrees): at the back of the swing and at the top. */
export const SWING = { back: -38, top: 82 };
/** The trunk's lean forward at the back of the swing (radians); upright at the top. */
export const HINGE = 1.0;
/** The knees' soft bend (degrees): standing tall, and hinged. */
export const KNEE = { tall: 8, hinged: 24 };
/** Elbow bend that counts as straight arms (degrees). */
export const ARM_BEND = 6;
const BODY_MASS = 80;

const X = new Vector3(1, 0, 0);
const D2R = Math.PI / 180;

/** The arms' angle through the swing: back of the swing at 0 (and 1), the top at 0.5, as a pendulum. */
export const armAt = (t: number) => (SWING.back + SWING.top) / 2 - ((SWING.top - SWING.back) / 2) * Math.cos(2 * Math.PI * t);
/** How far hinged (1 = the back of the swing) for the arms' angle: the hips open as the bell rises. */
export const hingeFor = (armDeg: number) => 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, (armDeg - SWING.back) / (SWING.top - SWING.back - 30))));

interface Fit {
  reach: number;
  y: (t: number) => number;
  z: (t: number) => number;
}

const square = (a: Vector3, along: Vector3) => { const d = along.clone().normalize(); return a.clone().addScaledVector(d, -a.dot(d)).normalize(); };
const armDir = (deg: number) => new Vector3(0, -Math.cos(deg * D2R), Math.sin(deg * D2R));

function goalFor(pelvis: Vector3, h: number, grip: Vector3, deg: number): BodyGoal {
  const leg = (s: number) => ({
    sole: new Vector3(s * STANCE.half, 0, 0),
    toes: new Vector3(s * Math.sin(STANCE.out), 0, Math.cos(STANCE.out)),
    knee: new Vector3(s * Math.sin(STANCE.out + 0.1), 0, Math.cos(STANCE.out + 0.1)),
  });
  const back = new Vector3(0, -Math.sin(deg * D2R), -Math.cos(deg * D2R));
  return {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, HINGE * h),
    // A flat, braced back.
    spine: [0, 0, 0, 0.02, 0.03],
    // The head in line with the back.
    neck: 0.05 * h,
    head: 0,
    retract: 0.06,
    depress: 0.08,
    arms: [0, 1].map((i) => {
      const s = i === 0 ? 1 : -1;
      return {
        grip: grip.clone().add(new Vector3(s * HANDS, 0, 0)),
        // The knuckles square to the arm (which runs in from the shoulder), so the wrist stays straight.
        axis: square(new Vector3(-s, 0, 0), grip.clone().add(new Vector3(s * HANDS, 0, 0)).sub(new Vector3(s * 0.18, pelvis.y + 0.5, pelvis.z))),
        elbow: back.clone().add(new Vector3(s * 0.35, 0, 0)).normalize(),
        wristBack: 0,
      };
    }) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
}

const shouldersOf = (s: Solved) => s.joints['shoulder.L'].clone().lerp(s.joints['shoulder.R'], 0.5);
/** The bell's ball centre for a handle middle and the arms' line: the bell hangs on along the arms. */
export const bellAt = (grip: Vector3, deg: number) => grip.clone().addScaledVector(armDir(deg), KB.handleUp);

/** The pose at a point of the swing for a pelvis: the handle on straight arms from the shoulders. */
function poseAt(model: HumanModel, pelvis: Vector3, t: number, reach: number): { g: BodyGoal; grip: Vector3; s: Solved } {
  const deg = armAt(t), h = hingeFor(deg);
  let grip = new Vector3(0, pelvis.y - 0.2, pelvis.z + 0.2);
  let s = solveBody(model, goalFor(pelvis, h, grip, deg));
  for (let k = 0; k < 2; k++) {
    grip = shouldersOf(s).addScaledVector(armDir(deg), reach);
    s = solveBody(model, goalFor(pelvis, h, grip, deg));
  }
  return { g: goalFor(pelvis, h, grip, deg), grip, s };
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitKettlebellSwing(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  // Straight arms: the reach from the shoulders' middle to the handle's, standing.
  let reach = 0.6;
  {
    const pelvis = new Vector3(0, 0.95, 0);
    let lo = 0.35, hi = 0.85;
    for (let k = 0; k < 22; k++) {
      reach = (lo + hi) / 2;
      if (poseAt(model, pelvis, 0.5, reach).s.elbow[0] > ARM_BEND) lo = reach; else hi = reach;
    }
    reach = (lo + hi) / 2;
  }
  // The swing is the same up as down: fitted from the back of the swing to the top, then mirrored.
  const N = 12;
  const rows: number[][] = [];
  let u = [0.9, -0.05];
  for (let k = 0; k <= N; k++) {
    const t = (0.5 * k) / N;
    const h = hingeFor(armAt(t));
    const knee = KNEE.tall + (KNEE.hinged - KNEE.tall) * h;
    u = newton(2, u, ([y, z]) => {
      const p = poseAt(model, new Vector3(0, y, z), t, reach);
      const bell = bellAt(p.grip, armAt(t));
      const com = centreOfMass(p.s).multiplyScalar(BODY_MASS).addScaledVector(bell, KB.mass).multiplyScalar(1 / (BODY_MASS + KB.mass));
      return [((p.s.knee[0] + p.s.knee[1]) / 2 - knee) * D2R * 0.4, com.z - midFeet(p.s).z];
    }).u;
    rows.push(u);
  }
  const half = (i: number) => smoothTable(rows.map((r) => r[i]));
  const col = (i: number) => { const g = half(i); return (t: number) => g(2 * Math.min(t, 1 - t)); };
  const fit: Fit = { reach, y: col(0), z: col(1) };
  fitCache.set(model, fit);
  return fit;
}

export function frameAt(model: HumanModel, t: number): ClipFrame {
  const f = fitKettlebellSwing(model);
  const p = poseAt(model, new Vector3(0, f.y(t), f.z(t)), t, f.reach);
  const deg = armAt(t);
  return { body: p.g, props: { kettlebell: { at: bellAt(p.grip, deg), up: armDir(deg).negate() } } };
}

export const kettlebellSwing: Clip = {
  id: 'ex-kb-swing',
  seconds: 2,
  equipment: ['kettlebell'],
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: 0.3, label: 'Hips drive forward' },
    { until: 0.7, label: 'Bell floats to chest height' },
    { until: 1, label: 'Hinge as the bell passes the legs' },
  ],
  fov: 30,
  views: {
    // From the side and a little in front: the hinge, the hips' snap and the bell's arc.
    threeQuarter: { azimuth: [[15, 45], [135, 165]], elevation: [5, 25], preferElevation: 12, preferAzimuth: [28, 152] },
    side: { azimuth: [[-10, 10], [170, 190]], elevation: [0, 16], preferElevation: 6, preferAzimuth: [0, 180] },
    front: { azimuth: [[75, 105]], elevation: [5, 25], preferElevation: 12, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    const k = frame.props.kettlebell;
    return k ? [k.at.clone().addScalar(KB.r), k.at.clone().addScalar(-KB.r)] : [];
  },
  prepare(model: HumanModel): PreparedClip {
    fitKettlebellSwing(model);
    return { sample: (t: number) => frameAt(model, t) };
  },
};
