/**
 * Lat pulldown, authored in real 3D (metres).
 *
 * Set-up: seated on a lat pulldown machine facing its column, thighs level and held under the
 * knee roller, feet flat; an overhand grip on the lat bar a little wider than the shoulders,
 * arms straight overhead with the shoulders drawn up by the stretch; the trunk leaning back a
 * little, chest up.
 *
 * One repetition: the shoulder blades draw down and back first, then the elbows drive down
 * and out towards the sides, pulling the bar straight down in front of the face to the upper
 * chest; the trunk leans back a few degrees more (not a swing). A brief squeeze, then the bar
 * rises slowly until the arms are straight again. The cable runs straight up from the bar to
 * the pulley over it, and the weight stack in front rises as the bar comes down.
 *
 * Fitted to the figure when first used: the seat is set so the thighs are level with the
 * knees bent square and the feet flat; the knee roller just touches the thighs; the bottom is
 * the bar touching the upper chest; the top is straight up from there where the elbows are
 * just short of straight; the pulley is above that line.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, skinVertices, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { lowest, newton, progressAt, regionOf, smoother, smoothTable } from './common';

/** The lat bar: its shaft's radius, the straight middle's half length, the angled ends. */
export const LAT_BAR = { r: 0.014, straight: 0.42, end: 0.6, drop: 0.06 };
/** Half the distance between the hands (a little wider than the shoulders). */
export const GRIP = 0.31;
/** Feet: half the distance between them, toes turned out a little. */
export const FEET = { half: 0.15, out: 0.12 };
/** The knees, bent square (degrees). */
export const KNEE = 90;
/** Lean back from upright (radians): with the arms up, and with the bar at the chest. */
export const LEAN = { top: 0.17, bottom: 0.29 };
/** Elbow bend at the top (degrees): straight but not locked. */
export const TOP_ELBOW = 9;
/** At the bottom the bar's surface just touches the upper chest (m)... */
export const TOUCH = 0.004;
/** ...at the top of the chest: this height on the figure standing at rest (model units, dm). */
export const CHEST_Y = 6.7;
/** The seat's cushion gives a little (m). */
const SINK = 0.008;
/** Knee roller: radius and half the length of each roller (one each side of the arm). */
export const ROLLER = { r: 0.055, half: 0.12, gap: 0.035 };
/** The pulley's wheel radius, and how far it is above the bar at the top (m). */
export const PULLEY = { r: 0.055, above: 0.55 };

const X = new Vector3(1, 0, 0);

/** Timing, 3.4 s a repetition: a moment at the top, 1.1 s down, a brief squeeze, 1.7 s up. */
export const PHASES = { top: 0.04, pull: 0.36, squeeze: 0.46, up: 0.96 };
const KEYS: [number, number, number][] = [
  [PHASES.top, 0, 0], [PHASES.pull, 0, 0.97], [PHASES.squeeze, 0.97, 1], [PHASES.up, 1, 0], [1, 0, 0],
];
/** How far the bar has come down (0 = arms straight overhead, 1 = at the chest). */
export const pullAt = (t: number) => progressAt(t, KEYS);

/** Shoulders: drawn up by the stretch at the top, set down and back as the pull starts, then held. */
export const depressAt = (p: number) => -0.14 + 0.4 * smoother(p / 0.35);
export const retractAt = (p: number) => 0.02 + 0.16 * smoother(p / 0.4);
export const leanAt = (p: number) => LEAN.top + (LEAN.bottom - LEAN.top) * smoother(p);

interface Fit {
  feetZ: number;
  seatTop: number;
  /** Pelvis height through the pull (0 = top, 1 = bottom); its depth is fixed at 0. */
  y: (p: number) => number;
  top: Vector3;
  bottom: Vector3;
  /** The knee roller's axis: height and depth. */
  roller: { y: number; z: number };
}

function goalFor(pelvis: Vector3, feetZ: number, p: number, bar: Vector3): BodyGoal {
  const leg = (s: number) => ({
    sole: new Vector3(s * FEET.half, 0, feetZ),
    toes: new Vector3(s * Math.sin(FEET.out), 0, Math.cos(FEET.out)),
    knee: new Vector3(s * 0.15, 0.1, 1).normalize(),
  });
  return {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, -leanAt(p)),
    // Chest up: the upper back extends a little more as the bar comes to the chest.
    spine: [0, 0.01, 0.02, 0.04 + 0.04 * smoother(p), 0.06 + 0.06 * smoother(p)],
    // The head level, eyes forward, however far the trunk leans back (the bar passes in front of
    // the face).
    neck: 0.6 * leanAt(p) - 0.02,
    head: 0.3 * leanAt(p),
    retract: retractAt(p),
    depress: depressAt(p),
    arms: [0, 1].map((i) => {
      const s = i === 0 ? 1 : -1;
      return {
        grip: bar.clone().add(new Vector3(s * GRIP, 0, 0)),
        // Overhand: palms forward, thumbs round the bar.
        axis: new Vector3(-s, 0, 0),
        // The elbows drive down and out towards the sides, a little in front of the body.
        elbow: new Vector3(s * 0.75, -0.45, 0.35).normalize(),
        wristBack: 0,
      };
    }) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
}

const mid = (s: Solved, a: string) => s.joints[a + '.L'].clone().add(s.joints[a + '.R']).multiplyScalar(0.5);

/** The glutes and the backs of the thighs, which rest on the seat. */
export const seatRegion = (model: HumanModel) => regionOf(model, (x, y, z) => Math.abs(x) < 2.3 && y > -0.5 && y < 2.2 && z < 0.3);
/** The tops of the thighs, under the knee roller. */
export const thighTops = (model: HumanModel) => regionOf(model, (x, y, z) => Math.abs(x) < 2.4 && y > -4.8 && y < -0.5 && z > 0);
/** The front of the trunk, neck and face, which the bar passes. */
export const frontRegion = (model: HumanModel) => regionOf(model, (x, y, z) => Math.abs(x) < 1.6 && y > 5.2 && z > 0.2);

/** The closest approach of the bar's straight middle to these vertices (m; its surface), and the vertex. */
export function barContact(model: HumanModel, s: Solved, verts: Uint32Array, bar: Vector3): { gap: number; v: number } {
  const w = skinVertices(model, s.matrices, verts);
  let gap = Infinity, v = -1;
  for (let i = 0; i < verts.length; i++) {
    if (Math.abs(w[i * 3] - bar.x) > GRIP - 0.07) continue;
    const d = Math.hypot(w[i * 3 + 1] - bar.y, w[i * 3 + 2] - bar.z) - LAT_BAR.r;
    if (d < gap) { gap = d; v = verts[i]; }
  }
  return { gap, v };
}
export const barGap = (model: HumanModel, s: Solved, verts: Uint32Array, bar: Vector3) => barContact(model, s, verts, bar).gap;

/** How far the roller's surface is from the thighs (m; negative = pressing in). */
export function rollerGap(model: HumanModel, s: Solved, verts: Uint32Array, roller: { y: number; z: number }): number {
  const w = skinVertices(model, s.matrices, verts);
  let gap = Infinity;
  for (let i = 0; i < verts.length; i++) {
    const ax = Math.abs(w[i * 3]);
    if (ax < ROLLER.gap || ax > ROLLER.gap + 2 * ROLLER.half) continue;
    gap = Math.min(gap, Math.hypot(w[i * 3 + 1] - roller.y, w[i * 3 + 2] - roller.z) - ROLLER.r);
  }
  return gap;
}

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitLatPulldown(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const seat = seatRegion(model), thighs = thighTops(model), front = frontRegion(model);
  const park = (pel: Vector3) => pel.clone().add(new Vector3(0, 1.2, 0.35));

  // Seated: knees square and the thighs level, at the top's lean.
  const legsAt = ([y, fz]: number[]) => solveBody(model, goalFor(new Vector3(0, y, 0), fz, 0, park(new Vector3(0, y, 0))));
  const [y0, feetZ] = newton(2, [0.5, 0.45], (u) => {
    const s = legsAt(u);
    return [(s.knee[0] - KNEE) / 60, mid(s, 'knee').y - mid(s, 'hip').y];
  }).u;
  const seatTop = lowest(model, legsAt([y0, feetZ]), seat) + SINK;

  // At each point of the pull the pelvis rests on the seat (the lean rolls it a little).
  const pelvisAt = (p: number, bar: (pel: Vector3) => Vector3) => {
    const pel = new Vector3(0, y0, 0);
    for (let k = 0; k < 3; k++) pel.y += seatTop - SINK - lowest(model, solveBody(model, goalFor(pel, feetZ, p, bar(pel))), seat);
    return pel;
  };

  // The bottom: the bar straight in front of the upper chest, just touching it.
  const pelB = pelvisAt(1, park);
  const chestOf = (pel: Vector3, bar: Vector3) => solveBody(model, goalFor(pel, feetZ, 1, bar));
  const sB = chestOf(pelB, park(pelB));
  const sh = mid(sB, 'shoulder');
  // At a height, come in from well in front of the body (never round behind it) until the bar
  // meets the chest; then choose the height where it meets the top of the chest.
  const meet = (y: number) => {
    const gapAt = (z: number) => { const b = new Vector3(0, y, z); return barGap(model, chestOf(pelB, b), front, b); };
    let hi = sh.z + 0.5, lo = hi;
    while (gapAt(lo) > TOUCH && lo > sh.z - 0.2) { hi = lo; lo -= 0.02; }
    for (let it = 0; it < 12; it++) {
      const z = (lo + hi) / 2;
      if (gapAt(z) > TOUCH) hi = z; else lo = z;
    }
    const b = new Vector3(0, y, hi);
    return { bar: b, restY: model.positions[barContact(model, chestOf(pelB, b), front, b).v * 3 + 1] };
  };
  let ylo = sh.y - 0.2, yhi = sh.y + 0.05;
  for (let it = 0; it < 12; it++) {
    const y = (ylo + yhi) / 2;
    if (meet(y).restY < CHEST_Y) ylo = y; else yhi = y;
  }
  const bottom = meet(yhi).bar;

  // The top: straight up from there until the elbows are just short of straight.
  const pelT = pelvisAt(0, park);
  let hlo = 0.2, hhi = 0.9;
  for (let it = 0; it < 20; it++) {
    const h = (hlo + hhi) / 2;
    const b = bottom.clone().setY(bottom.y + h);
    if (solveBody(model, goalFor(pelT, feetZ, 0, b)).elbow[0] > TOP_ELBOW) hlo = h; else hhi = h;
  }
  const top = bottom.clone().setY(bottom.y + hlo);

  const barAt = (p: number) => top.clone().lerp(bottom, p);
  const STEPS = 10;
  const ys = Array.from({ length: STEPS + 1 }, (_, j) => pelvisAt(j / STEPS, () => barAt(j / STEPS)).y);

  // The knee roller: over the thighs a little behind the knees, just touching them.
  const sT = solveBody(model, goalFor(new Vector3(0, ys[0], 0), feetZ, 0, top));
  const roller = { y: 0, z: mid(sT, 'knee').z - 0.13 };
  let rlo = 0.3, rhi = 1.2;
  for (let it = 0; it < 18; it++) {
    roller.y = (rlo + rhi) / 2;
    let gap = Infinity;
    for (const j of [0, STEPS / 2, STEPS]) {
      const s = solveBody(model, goalFor(new Vector3(0, ys[j], 0), feetZ, j / STEPS, barAt(j / STEPS)));
      gap = Math.min(gap, rollerGap(model, s, thighs, roller));
    }
    if (gap > 0.001) rhi = roller.y; else rlo = roller.y;
  }
  roller.y = rhi;

  const f: Fit = { feetZ, seatTop, y: smoothTable(ys), top, bottom, roller };
  fitCache.set(model, f);
  return f;
}

export const barAt = (f: Fit, p: number) => f.top.clone().lerp(f.bottom, p);

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitLatPulldown(model);
  const bar = barAt(f, p);
  return { body: goalFor(new Vector3(0, f.y(p), 0), f.feetZ, p, bar), props: { bar, pulldown: machineOf(f) } };
}

/** Where the machine stands, placed to suit the figure. */
export function machineOf(f: Fit): NonNullable<KitLayout['pulldown']> {
  const columnZ = f.feetZ + 0.32;
  return {
    seatTop: f.seatTop, seatZ: -0.04, rollerY: f.roller.y, rollerZ: f.roller.z, roller: ROLLER,
    barTopY: f.top.y, barZ: f.top.z, pulleyY: f.top.y + PULLEY.above, pulleyR: PULLEY.r,
    columnZ, stackZ: columnZ + 0.17, bar: LAT_BAR,
  };
}

export const latPulldown: Clip = {
  id: 'ex-lat-pulldown',
  seconds: 3.4,
  equipment: ['latPulldown'],
  aspect: 5 / 6,
  phases: [
    { until: PHASES.top, label: 'Arms straight' },
    { until: PHASES.pull, label: 'Pulling down' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.up, label: 'Arms rising' },
    { until: 1, label: 'Arms straight' },
  ],
  fov: 30,
  views: {
    // From behind and to one side: the back and lats that do the work, the elbows driving
    // down to the sides and the bar coming to the chest.
    threeQuarter: { azimuth: [[-65, -25]], elevation: [5, 30], preferElevation: 14, preferAzimuth: [-40] },
    side: { azimuth: [[-10, 10]], elevation: [0, 20], preferElevation: 8, preferAzimuth: [0] },
    // From in front and well to one side: straight ahead, the machine's column and weight stack
    // stand between the camera and the lifter (as in a gym), so the view looks past them.
    front: { azimuth: [[25, 50], [130, 155]], elevation: [5, 35], preferElevation: 16, preferAzimuth: [40, 140] },
  },
  occluders(frame: ClipFrame): Occluder[] {
    const m = frame.props.pulldown;
    if (!m) return [];
    return [
      { kind: 'box', min: [-0.06, 0, m.columnZ - 0.06], max: [0.06, m.pulleyY, m.columnZ + 0.06] },
      { kind: 'box', min: [-0.16, 0, m.stackZ - 0.08], max: [0.16, 1.25, m.stackZ + 0.08] },
    ];
  },
  extent(frame: ClipFrame): Vector3[] {
    const pts: Vector3[] = [];
    const bar = frame.props.bar;
    if (bar) for (const s of [-1, 1]) pts.push(new Vector3(s * LAT_BAR.end, bar.y - LAT_BAR.drop, bar.z), new Vector3(s * LAT_BAR.straight, bar.y + 0.06, bar.z));
    // The seat and the feet.
    for (const s of [-1, 1]) pts.push(new Vector3(s * 0.2, 0, -0.25), new Vector3(s * 0.2, 0, 0.75));
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    const machine = machineOf(fitLatPulldown(model));
    return { sample: (t: number) => frameAt(model, pullAt(t)), kit: { pulldown: machine } };
  },
};
