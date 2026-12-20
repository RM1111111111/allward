/**
 * Standing barbell overhead press, authored in real 3D (metres).
 *
 * Set-up: standing tall with the bar unracked, held at the front of the shoulders on the heels
 * of the hands (just outside shoulder-width), forearms near vertical under it, elbows a little
 * out. Feet about hip-width apart; glutes squeezed and stomach braced; knees straight but soft.
 *
 * One repetition: the bar goes up in a near-vertical line, from just in front of the middle of
 * the feet to over it at lockout (it comes back a little as it passes the head). The body leans back a
 * little, only as far as the face needs to clear the bar; once the bar passes the forehead the
 * head and chest come forward "through the window", and the arms lock out with the shoulders
 * shrugged up under the bar, the bar over the middle of the head. Then the same path down to
 * the shoulders.
 *
 * Fitted to the figure when first used: where the bar sits at the shoulders; the lockout
 * height; at each height of the bar, how far the body leans back to clear the face; and where
 * the hips must be for lifter and bar together to balance over the feet.
 */
import { Matrix4, Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, rigOf, skinVertices, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, PreparedClip } from '../types';
import { progressAt, regionOf, smoothTable, smoother } from './common';
import { BAR } from './benchPress';

/** Feet: half the distance between the ankles, and how far the toes turn out (radians). */
export const STANCE = { half: 0.12, out: (8 * Math.PI) / 180 };
/** Hands: half the distance between their centres along the bar. */
export const GRIP = 0.26;
/** Masses (kg) for balance: the lifter, and the bar with its plates. */
export const MASS = { body: 80, bar: 40 };
/** The face keeps at least this far from the bar as it passes (m). */
export const FACE_CLEAR = 0.025;
/** Elbow bend at lockout (degrees), and knee bend throughout (soft, not locked). */
export const TOP_ELBOW = 5;
export const KNEE = 4;
/** The body's lean in the rack (radians; negative is back): a touch back, glutes squeezed. */
export const RACK_LEAN = -0.08;
/** In the rack the elbows sit a little out from under the bar (sideways part of their direction). */
const RACK_ELBOW_OUT = 0.5;
/**
 * The bar sits on the heels of the hands just in front of the shoulders, this far forward of
 * where it would touch them (m): resting right on the skin would fold the elbows further than
 * they bend.
 */
const RACK_OFF = 0.08;
/** How far the head tips back as the bar passes the face (radians). */
const NECK_BACK = 0.45;

const X = new Vector3(1, 0, 0);

/** Timing, 3.5 s a repetition: a moment in the rack position, 1.2 s up, a moment locked out, 1.5 s down. */
export const PHASES = { rack: 0.03, up: 0.38, top: 0.5, down: 0.95 };
const KEYS: [number, number, number][] = [
  [PHASES.rack, 1, 1], [PHASES.up, 1, 0.004], [PHASES.top, 0.004, 0], [PHASES.down, 0, 1], [1, 1, 1],
];
/** How low the bar is (0 = locked out overhead, 1 = at the shoulders). */
export const depthAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  /** The bar's centre where it sits at the front of the shoulders, in the upper back's rest space. */
  barRest: Vector3;
  /** The bar's line: its place in the rack and at lockout. */
  rackZ: number;
  topZ: number;
  rackY: number;
  topY: number;
  /** Through the press (0 = lockout, 1 = rack): pelvis height and place, and the body's lean. */
  y: (p: number) => number;
  z: (p: number) => number;
  lean: (p: number) => number;
}

/** The bar's centre for a depth: a straight line from the shoulders up to over the middle of the feet. */
export const barAt = (f: Pick<Fit, 'rackZ' | 'topZ' | 'rackY' | 'topY'>, p: number) =>
  new Vector3(0, f.topY + (f.rackY - f.topY) * p, f.topZ + (f.rackZ - f.topZ) * p);

/** The whole body without the arms, for a pelvis place, lean and depth. */
function trunk(pelvis: Vector3, lean: number, p: number): BodyGoal {
  const leg = (s: number) => ({
    sole: new Vector3(s * STANCE.half, 0, 0),
    toes: new Vector3(s * Math.sin(STANCE.out), 0, Math.cos(STANCE.out)),
    knee: new Vector3(s * Math.sin(STANCE.out), 0, Math.cos(STANCE.out)),
  });
  // Overhead the shoulder blades turn up and in under the bar (a shrug); in the rack they sit down.
  const up = smoother(1 - p);
  return {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, lean),
    // Ribs down, a braced trunk: a neutral spine.
    spine: [0, 0, 0, 0.02, 0.03],
    // Eyes forward; the head tips back out of the bar's way as it passes the face, and comes
    // through under it at the top.
    neck: 0.05 * up - NECK_BACK * Math.sin(Math.PI * Math.min(1, Math.max(0, (p - 0.45) / 0.6))) ** 2,
    head: 0,
    retract: 0.08 - 0.08 * up,
    depress: 0.02 - 0.24 * up,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * GRIP, pelvis.y + 0.6, 0.2), axis: new Vector3(i ? 1 : -1, 0, 0), elbow: new Vector3(0, -1, 0.3), wristBack: 0.2,
    })) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
}

/**
 * Arms on the bar: overhand, thumbs in. The elbows sit under the bar in the rack (below the
 * line from shoulder to hand) and travel out to the sides, a little in front, as the bar rises.
 */
function withArms(g: BodyGoal, bar: Vector3, p: number): BodyGoal {
  g.arms = [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    const elbow = new Vector3(s * RACK_ELBOW_OUT, -1, 0.05).normalize().lerp(new Vector3(s * 1, -0.3, 0.15).normalize(), smoother(1 - p)).normalize();
    return {
      grip: bar.clone().add(new Vector3(s * GRIP, 0, 0)),
      axis: new Vector3(-s, 0, 0),
      elbow,
      // The bar sits low in the palm over the forearm: the wrist tips back in the rack, less overhead.
      wristBack: 0.08 + 0.3 * p,
    };
  }) as BodyGoal['arms'];
  return g;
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

/** The face and head (everything above the chin). */
export function headRegion(model: HumanModel): Uint32Array {
  const R = rigOf(model);
  return regionOf(model, (_x, y) => y > R.lm('shoulderC').y + 1.6);
}

/**
 * How far the bar's surface is in front of the skin of `verts` at its height (m; negative
 * where it would be inside or behind them). Infinity when nothing of them is at its height.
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

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitOverheadPress(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const { thigh: t1, shin: t2 } = R.len;
  const legReach = Math.sqrt(t1 * t1 + t2 * t2 + 2 * t1 * t2 * Math.cos((KNEE * Math.PI) / 180));
  const shC = R.lm('shoulderC');
  // The front of the shoulders and the collarbones, where the bar rests.
  const shelf = regionOf(model, (x, y, z) => Math.abs(x) < 2.2 && y > shC.y - 0.9 && y < shC.y + 0.9 && z > 0);
  const head = headRegion(model);
  const mid = (s: Solved, a: string) => s.joints[a + '.L'].clone().add(s.joints[a + '.R']).multiplyScalar(0.5);
  const spineM = (s: Solved) => new Matrix4().fromArray(s.matrices, R.bone.spine01 * 16);

  /** Pose for a pelvis place, lean and depth with the bar at `bar`, the pelvis height set for soft knees. */
  const pose = (pelvis: Vector3, lean: number, p: number, bar: Vector3) => {
    for (let k = 0; k < 2; k++) {
      const s = solveBody(model, trunk(pelvis, lean, p));
      pelvis.y += legReach - s.joints['hip.L'].distanceTo(s.joints['ankle.L']);
    }
    return solveBody(model, withArms(trunk(pelvis, lean, p), bar, p));
  };
  const balance = (pelvis: Vector3, lean: number, p: number, bar: Vector3) => {
    let s = pose(pelvis, lean, p, bar);
    for (let k = 0; k < 6; k++) {
      pelvis.z += midFeet(s).z - systemCentre(s, bar).z;
      s = pose(pelvis, lean, p, bar);
    }
    return s;
  };

  // 1. The rack: the bar at the front of the shoulders, just below the chin (found by touching
  //    the skin, then held a little forward of it).
  const barRest = new Vector3(0, shC.y + 0.35, 2.2);
  for (let it = 0; it < 3; it++) {
    const pelvis = new Vector3(0, 0.95, 0);
    const s0 = solveBody(model, trunk(pelvis, 0, 1));
    const M = spineM(s0);
    const bar = barRest.clone().applyMatrix4(M);
    const w = skinVertices(model, s0.matrices, shelf);
    let room = Infinity;
    for (let j = 0; j < shelf.length; j++) {
      const dy = w[j * 3 + 1] - bar.y, dz = bar.z - w[j * 3 + 2];
      if (Math.abs(dy) >= BAR.r) continue;
      room = Math.min(room, dz - Math.sqrt(BAR.r * BAR.r - dy * dy));
    }
    barRest.copy(bar.add(new Vector3(0, 0, -(room - 0.001) + (it === 2 ? RACK_OFF : 0))).applyMatrix4(M.clone().invert()));
  }
  // In the rack the bar rides with the body, which leans back only a touch (glutes squeezed);
  // the hips are set so lifter and bar balance over the middle of the feet. The bar then sits a
  // little in front of the middle of the feet, and comes back over it as it rises past the head.
  const rackPelvis = new Vector3(0, 0.95, 0);
  let rackBar = new Vector3();
  for (let it = 0; it < 12; it++) {
    rackBar = barRest.clone().applyMatrix4(spineM(solveBody(model, trunk(rackPelvis, RACK_LEAN, 1))));
    const s = pose(rackPelvis, RACK_LEAN, 1, rackBar);
    rackPelvis.z += midFeet(s).z - systemCentre(s, rackBar).z;
  }
  const rackLean = RACK_LEAN;
  const rackZ = rackBar.z;

  // 2. Lockout: arms straight overhead, the bar over the middle of the feet with the shoulders
  //    under it, balanced.
  const topPelvis = rackPelvis.clone();
  let topLean = 0;
  const top = new Vector3(0, rackBar.y + 0.5, 0);
  for (let it = 0; it < 30; it++) {
    const s0 = pose(topPelvis, topLean, 0, top);
    top.z = midFeet(s0).z;
    let lo = top.y - 0.1, hi = top.y + 0.1;
    for (let k = 0; k < 14; k++) {
      top.y = (lo + hi) / 2;
      if (pose(topPelvis, topLean, 0, top).elbow[0] > TOP_ELBOW) lo = top.y; else hi = top.y;
    }
    const s = pose(topPelvis, topLean, 0, top);
    topPelvis.z += 0.8 * (midFeet(s).z - systemCentre(s, top).z);
    topLean += 1.2 * (top.z - mid(s, 'shoulder').z);
  }

  // 3. In between: the lean eases from the rack to lockout, leaning back further where the face
  //    needs room to clear the bar; the hips balance it.
  const line = { rackZ, topZ: top.z, rackY: rackBar.y, topY: top.y };
  const STEPS = 12;
  const ys: number[] = [], zs: number[] = [], leans: number[] = [];
  const pelvis = topPelvis.clone();
  for (let j = 0; j <= STEPS; j++) {
    const p = j / STEPS;
    const bar = barAt(line, p);
    let lean = topLean + (rackLean - topLean) * p;
    let s = balance(pelvis, lean, p, bar);
    if (j < STEPS && barClearance(model, s, head, bar) < FACE_CLEAR) {
      let lo = lean - 0.4, hi = lean;
      for (let k = 0; k < 14; k++) {
        const a = (lo + hi) / 2;
        s = balance(pelvis, a, p, bar);
        if (barClearance(model, s, head, bar) < FACE_CLEAR) hi = a; else lo = a;
      }
      lean = lo;
      s = balance(pelvis, lean, p, bar);
    }
    if (j === STEPS) {
      pelvis.copy(rackPelvis);
      lean = rackLean;
    }
    ys.push(pelvis.y); zs.push(pelvis.z); leans.push(lean);
  }
  const f: Fit = { barRest, ...line, y: smoothTable(ys), z: smoothTable(zs), lean: smoothTable(leans) };
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitOverheadPress(model);
  const bar = barAt(f, p);
  return { body: withArms(trunk(new Vector3(0, f.y(p), f.z(p)), f.lean(p), p), bar, p), props: { bar } };
}

function plates(bar: Vector3): Vector3[][] {
  return [-1, 1].map((s) => [
    new Vector3(s * (BAR.collar + 0.03), bar.y, bar.z), new Vector3(s * (BAR.collar + 0.077), bar.y, bar.z),
  ]);
}

export const overheadPress: Clip = {
  id: 'ex-ohp',
  seconds: 3.5,
  equipment: ['barbell'],
  focus: 'arms',
  aspect: 5 / 6,
  phases: [
    { until: PHASES.rack, label: 'Bar at the shoulders' },
    { until: PHASES.up, label: 'Pressing up' },
    { until: PHASES.top, label: 'Locked out' },
    { until: PHASES.down, label: 'Lowering' },
    { until: 1, label: 'Bar at the shoulders' },
  ],
  fov: 30,
  views: {
    // From in front and to one side: the straight bar path, the head moving back and through,
    // and the elbows.
    threeQuarter: { azimuth: [[25, 60]], elevation: [0, 25], preferElevation: 8, preferAzimuth: [40], seeThrough: true },
    side: { azimuth: [[-10, 10]], elevation: [0, 20], preferElevation: 6, preferAzimuth: [0], seeThrough: true },
    front: { azimuth: [[80, 100]], elevation: [0, 25], preferElevation: 8, preferAzimuth: [90] },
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
    fitOverheadPress(model);
    return { sample: (t: number) => frameAt(model, depthAt(t)) };
  },
};
