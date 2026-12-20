/**
 * Barbell back squat (high bar), authored in real 3D (metres).
 *
 * Set-up: the bar sits across the top of the upper back (on the trapezius, below the
 * neck), the hands grip it a little wider than the shoulders with the elbows pointing
 * down and back, and the shoulder blades are squeezed to make a shelf. The lifter has
 * walked the bar back from the squat stands, which stand in front with their safety arms
 * set just below the bar's lowest point. Feet a little wider than the hips, toes turned
 * out about 25°.
 *
 * One repetition: hips and knees bend together, the knees travelling out over the toes
 * and the trunk leaning forward only as much as balance needs, down until the thighs are
 * level with the floor (parallel); then straight back up. Heels stay down, the back stays
 * flat, and the bar stays over the middle of the feet all the way.
 *
 * Fitted to the figure when first used: where the bar rests on the back, the standing
 * height, the depth of parallel, how far the trunk leans (so that the ankles bend a
 * natural amount at the bottom), and at each depth where the hips must be for the body
 * and bar together to balance over the feet.
 */
import { Matrix4, Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, rigOf, skinVertices, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { progressAt, regionOf, smoothTable } from './common';
import { BAR } from './benchPress';

/** Feet: half the distance between the ankles, and how far the toes turn out (radians). */
export const STANCE = { half: 0.2, out: (25 * Math.PI) / 180 };
/** Hands: half the distance between them along the bar (at the bar's rings). */
export const GRIP = 0.43;
/** The bar lies a little diagonally across each palm (radians), as it does with the forearms angled out to the hands. */
export const PALM_ANGLE = 0.22;
/** Masses (kg) for balance: the lifter, and the bar with its plates. */
export const MASS = { body: 80, bar: 60 };
/** Bend of the ankles at the bottom (degrees from standing): the trunk lean is fitted to give it. */
export const ANKLE_BOTTOM = 34;
/**
 * Squat stands: uprights at ±x, this far in front of the bar (the lifter has walked it
 * back), the hooks this far below the bar's standing height, the safety arms this far
 * below its lowest point, reaching back past it.
 */
export const STANDS = { x: 0.56, ahead: 0.45, hooksBelow: 0.05, safetyBelow: 0.07, reachBehind: 0.2 };

const X = new Vector3(1, 0, 0);

/** Timing, 4.0 s a repetition: a moment standing, 1.9 s down, a 0.25 s turn at the bottom, 1.5 s up. */
export const PHASES = { top: 0.03, down: 0.505, bottom: 0.57, up: 0.97 };
const KEYS: [number, number, number][] = [
  [PHASES.top, 0, 0], [PHASES.down, 0, 0.985], [PHASES.bottom, 0.985, 1], [PHASES.up, 1, 0], [1, 0, 0],
];
/** How deep the squat is (0 = standing, 1 = parallel). */
export const depthAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  /** The bar's centre, in the upper back's own (rest model) space. */
  barRest: Vector3;
  /** Trunk lean at the bottom (radians from upright). */
  lean: number;
  standY: number;
  bottomY: number;
  /** Pelvis z through the squat (balance). */
  z: (p: number) => number;
  /** Bar heights: standing and at the bottom (for the stands). */
  barTop: number;
  barBottom: number;
  barZ: number;
}

/** The trunk's lean at a depth: a little standing, growing with the depth. */
const leanAt = (lean: number, p: number) => 0.04 + (lean - 0.04) * p;

function trunk(pelvis: Vector3, lean: number, p: number): BodyGoal {
  const a = leanAt(lean, p);
  const leg = (s: number) => {
    const out = new Vector3(s * Math.sin(STANCE.out), 0, Math.cos(STANCE.out));
    return {
      sole: new Vector3(s * STANCE.half, 0, 0),
      toes: out,
      // Knees track out over the toes.
      knee: new Vector3(s * Math.sin(STANCE.out + 0.05), 0, Math.cos(STANCE.out + 0.05)),
    };
  };
  return {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, a),
    // Flat back, chest up a touch.
    spine: [0, 0, 0, 0.04, 0.06],
    // Eyes forward and a little down: the neck lifts the head part of the way as the trunk leans.
    neck: 0.12 - 0.55 * a,
    head: -0.05 * a,
    // Shoulder blades squeezed together to make a shelf for the bar.
    retract: 0.24,
    depress: -0.02,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.3, pelvis.y + 0.6, -0.1), axis: new Vector3(i ? 1 : -1, 0, 0), elbow: new Vector3(0, -1, -0.5), wristBack: 0.15,
    })) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
}

/** Where the bar is for a pose of the trunk: carried by the upper back. */
function barFor(model: HumanModel, s: Solved, barRest: Vector3): Vector3 {
  const R = rigOf(model);
  return barRest.clone().applyMatrix4(new Matrix4().fromArray(s.matrices, R.bone.spine01 * 16));
}

/** Hands on the bar a little wider than the shoulders, palms forward, elbows down and back. */
function withArms(g: BodyGoal, bar: Vector3): BodyGoal {
  g.arms = [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    return {
      grip: bar.clone().add(new Vector3(s * GRIP, 0, 0)),
      // Directions are set in the trunk's frame, so they lean with it.
      axis: new Vector3(-s * Math.cos(PALM_ANGLE), Math.sin(PALM_ANGLE), 0).applyQuaternion(g.orient),
      elbow: new Vector3(s * 0.8, -1, -0.5).normalize().applyQuaternion(g.orient),
      wristBack: 0.1,
      // The shoulders stay down and back under the bar (not shrugged up towards the hands).
      shoulderAim: bar.clone().add(new Vector3(s * GRIP, -0.4, -0.2).applyQuaternion(g.orient)),
    };
  }) as BodyGoal['arms'];
  return g;
}

/** The whole goal for a pelvis position, lean and depth; the bar's centre with it. */
export function goalAt(model: HumanModel, f: Pick<Fit, 'barRest' | 'lean'>, pelvis: Vector3, p: number): { goal: BodyGoal; bar: Vector3 } {
  const g = trunk(pelvis, f.lean, p);
  const bar = barFor(model, solveBody(model, g), f.barRest);
  return { goal: withArms(g, bar), bar };
}

/** The middle of the feet, on the floor. */
export function midFeet(s: Solved): Vector3 {
  const m = s.joints['heel.L'].clone().lerp(s.joints['toe.L'], 0.45).add(s.joints['heel.R'].clone().lerp(s.joints['toe.R'], 0.45)).multiplyScalar(0.5);
  m.y = 0;
  return m;
}

/** The centre of mass of the lifter and the bar. */
export function systemCentre(s: Solved, bar: Vector3): Vector3 {
  return centreOfMass(s).multiplyScalar(MASS.body).add(bar.clone().multiplyScalar(MASS.bar)).multiplyScalar(1 / (MASS.body + MASS.bar));
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitBackSquat(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const shC = R.lm('shoulderC');
  // The upper back where the bar can rest: the trapezius each side of the spine, above the shoulder joints.
  const shelf = regionOf(model, (x, y, z) => Math.abs(x) < 1.7 && y > shC.y - 0.2 && y < shC.y + 1.3 && z < 0.2);
  const neck = regionOf(model, (x, y, z) => Math.abs(x) < 0.9 && y > shC.y + 0.9 && z < 0.4);
  const f: Fit = {
    barRest: new Vector3(0, shC.y + 0.55, -1.0), lean: 0.6, standY: 0.95, bottomY: 0.5, z: () => 0, barTop: 0, barBottom: 0, barZ: 0,
  };

  const balance = (pelvis: Vector3, p: number) => {
    for (let i = 0; i < 5; i++) {
      const { goal, bar } = goalAt(model, f, pelvis, p);
      const s = solveBody(model, goal);
      pelvis.z += midFeet(s).z - systemCentre(s, bar).z;
    }
    return pelvis;
  };

  // 1. Where the bar rests: on the shelf of the upper back, about 5–6 cm above the shoulder
  //    joints, just touching the skin (and clear of the neck), with the arms in place on it.
  for (let it = 0; it < 3; it++) {
    const { goal, bar } = goalAt(model, f, new Vector3(0, 0.95, 0), 0);
    const s = solveBody(model, goal);
    const w = skinVertices(model, s.matrices, shelf), wn = skinVertices(model, s.matrices, neck);
    // How far the bar may come forward (+z) at its height before it presses into the skin.
    let room = Infinity;
    const scan = (pts: Float32Array) => {
      for (let j = 0; j < pts.length / 3; j++) {
        const dy = pts[j * 3 + 1] - bar.y, dz = pts[j * 3 + 2] - bar.z;
        if (Math.abs(dy) >= BAR.r) continue;
        room = Math.min(room, dz - Math.sqrt(BAR.r * BAR.r - dy * dy));
      }
    };
    scan(w); scan(wn);
    const M = new Matrix4().fromArray(s.matrices, R.bone.spine01 * 16);
    const moved = bar.clone().add(new Vector3(0, 0, room - 0.001));
    f.barRest.copy(moved.applyMatrix4(M.clone().invert()));
  }

  // 2. Standing tall, knees almost straight; 3. the bottom, thighs level (hip joint at knee height);
  //    the trunk's lean at the bottom chosen so the ankles bend a natural amount.
  const standing = () => {
    let lo = 0.7, hi = 1.2;
    for (let it = 0; it < 18; it++) {
      const y = (lo + hi) / 2;
      const s = solveBody(model, goalAt(model, f, balance(new Vector3(0, y, 0), 0), 0).goal);
      if (s.knee[0] > 5) lo = y; else hi = y;
    }
    return lo;
  };
  const bottom = () => {
    let lo = 0.3, hi = 0.9, s: Solved | undefined;
    for (let it = 0; it < 18; it++) {
      const y = (lo + hi) / 2;
      s = solveBody(model, goalAt(model, f, balance(new Vector3(0, y, 0), 1), 1).goal);
      const thigh = (s.joints['hip.L'].y + s.joints['hip.R'].y - s.joints['knee.L'].y - s.joints['knee.R'].y) / 2;
      if (thigh > 0) hi = y; else lo = y;
    }
    return { y: hi, s: s! };
  };
  let lo = 0.3, hi = 1.1;
  for (let it = 0; it < 12; it++) {
    f.lean = (lo + hi) / 2;
    // More lean sends the hips back and the knees less far forward: the ankles bend less.
    if (bottom().s.ankle[0] > ANKLE_BOTTOM) lo = f.lean; else hi = f.lean;
  }
  f.lean = (lo + hi) / 2;
  f.standY = standing();
  f.bottomY = bottom().y;

  // 4. Balance at each depth.
  const yAt = (p: number) => f.standY + (f.bottomY - f.standY) * p;
  const STEPS = 10;
  const zs = Array.from({ length: STEPS + 1 }, (_, j) => balance(new Vector3(0, yAt(j / STEPS), 0), j / STEPS).z);
  f.z = smoothTable(zs);
  const top = goalAt(model, f, new Vector3(0, f.standY, f.z(0)), 0).bar;
  const low = goalAt(model, f, new Vector3(0, f.bottomY, f.z(1)), 1).bar;
  f.barTop = top.y;
  f.barBottom = low.y;
  f.barZ = top.z;
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitBackSquat(model);
  const y = f.standY + (f.bottomY - f.standY) * p;
  const { goal, bar } = goalAt(model, f, new Vector3(0, y, f.z(p)), p);
  return { body: goal, props: { bar, hooks: f.barTop - STANDS.hooksBelow, stands: standsFor(f) } };
}

/** The stands for this figure. */
export function standsFor(f: Fit): NonNullable<KitLayout['stands']> {
  return { x: STANDS.x, z: f.barZ + STANDS.ahead, safety: f.barBottom - BAR.r - STANDS.safetyBelow, safetyZ: f.barZ - STANDS.reachBehind };
}

function plates(bar: Vector3): Vector3[][] {
  return [-1, 1].map((s) => [
    new Vector3(s * (BAR.collar + 0.03), bar.y, bar.z), new Vector3(s * (BAR.collar + 0.077), bar.y, bar.z),
  ]);
}

export const backSquat: Clip = {
  id: 'ex-squat',
  seconds: 4,
  equipment: ['squatStands', 'barbell'],
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: PHASES.top, label: 'Standing tall' },
    { until: PHASES.down, label: 'Lowering' },
    { until: PHASES.bottom, label: 'Parallel' },
    { until: PHASES.up, label: 'Driving up' },
    { until: 1, label: 'Standing tall' },
  ],
  fov: 30,
  views: {
    // From in front and to one side: the hips, knees and ankles bend in full view, and the
    // bar's plates sit clear of the body.
    // The stands' near upright stands about 40° round from straight in front, so the view
    // looks past it on the side away from the body.
    threeQuarter: { azimuth: [[25, 60]], elevation: [5, 30], preferElevation: 14, preferAzimuth: [40], seeThrough: true },
    // Straight from the side the near plates sit over the shoulders, so they are drawn see-through.
    side: { azimuth: [[-10, 10]], elevation: [0, 20], preferElevation: 8, preferAzimuth: [0], seeThrough: true },
    // From in front, between the uprights.
    front: { azimuth: [[80, 100]], elevation: [0, 25], preferElevation: 10, preferAzimuth: [90] },
  },
  occluders(frame: ClipFrame): Occluder[] {
    const out: Occluder[] = [];
    const bar = frame.props.bar;
    if (bar) {
      for (const [a, b] of plates(bar)) {
        out.push({ kind: 'cylinderX', x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), y: bar.y, z: bar.z, r: BAR.plateR });
      }
    }
    const st = frame.props.stands;
    if (st) {
      const top = (frame.props.hooks ?? 1.4) + 0.28;
      for (const s of [-1, 1]) {
        // Upright, and the safety arm reaching back from it.
        out.push({ kind: 'box', min: [s * st.x - 0.035, 0, st.z - 0.035], max: [s * st.x + 0.035, top, st.z + 0.035] });
        out.push({ kind: 'box', min: [s * st.x - 0.025, st.safety - 0.05, st.safetyZ], max: [s * st.x + 0.025, st.safety, st.z] });
      }
    }
    return out;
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
    const f = fitBackSquat(model);
    return { sample: (t: number) => frameAt(model, depthAt(t)), kit: { stands: standsFor(f) } };
  },
};
