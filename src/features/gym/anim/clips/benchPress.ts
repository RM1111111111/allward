/**
 * Barbell bench press, authored in real 3D (metres).
 *
 * Set-up: a flat bench along z with the rack uprights at the head end. The
 * lifter lies on it, head towards −z, eyes under the bar's racked position;
 * shoulder blades pulled back and down, a moderate arch, glutes and upper back
 * on the pad, feet planted flat on the floor.
 *
 * One repetition: a short hold at lockout over the shoulders, a controlled
 * descent to the lower chest, a brief touch, then a press back up and slightly
 * back towards the face (the usual J-shaped bar path), ending where it started.
 *
 * The clip is fitted to the figure when first used: the pelvis is lowered until
 * the glutes and upper back rest on the pad, the head is nodded until it rests
 * too, the lockout height is set from the figure's own arm length, and the bar
 * touches the chest exactly where the chest's surface is.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, rigOf, skinVertices, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, PreparedClip } from '../types';

/** Bench pad (top surface height, width, end positions along z, thickness), metres. */
export const PAD = { top: 0.44, width: 0.29, z0: -0.6, z1: 0.62, thick: 0.08 };
/** Olympic barbell: 2.2 m, 28 mm shaft, 50 mm sleeves, inner collars 1.31 m apart. */
export const BAR = { half: 1.1, r: 0.014, sleeveR: 0.025, collar: 0.655, plateR: 0.225 };
/** Rack uprights at the head end: centre x, z, and the hook height below lockout. */
export const RACK = { x: 0.56, z: -0.5, below: 0.05 };
/** Half the distance between the centres of the hands on the bar. */
export const GRIP_HALF = 0.41;
/** The pad gives a little under the body (m). */
const SINK = 0.004;

const X = new Vector3(1, 0, 0);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const smoother = (x: number) => { const t = clamp(x, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };

/**
 * Timing, as fractions of the loop: a moment at the top, lower, touch, press, back to the top.
 * At 3.8 s a repetition: about 0.3 s at lockout (split across the loop's join), 1.9 s down,
 * a 0.2 s touch without bouncing, 1.4 s up. Every phase eases in and out (zero speed and
 * acceleration where they meet), so there are no jolts and the loop joins seamlessly.
 */
export const PHASES = { holdTop: 0.04, down: 0.55, touch: 0.6, up: 0.96 };

/** How far down the bar is (0 = lockout, 1 = on the chest) and whether it is on the way up. */
export function barPhase(t: number): { p: number; rising: boolean } {
  const u = ((t % 1) + 1) % 1;
  const { holdTop, down, touch, up } = PHASES;
  if (u < holdTop) return { p: 0, rising: false };
  if (u < down) return { p: smoother((u - holdTop) / (down - holdTop)), rising: false };
  if (u < touch) return { p: 1, rising: true };
  if (u < up) return { p: 1 - smoother((u - touch) / (up - touch)), rising: true };
  return { p: 0, rising: true };
}

/** Body parts by their rest position, for contact checks. */
function regions(model: HumanModel) {
  const glutes: number[] = [], upperBack: number[] = [], head: number[] = [];
  const P = model.positions;
  for (let v = 0; v < model.vertices; v++) {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    if (Math.abs(x) > 2.2) continue;
    if (y > 0.4 && y < 3.2 && z < 0) glutes.push(v);
    else if (y > 4.5 && y < 8.4 && z < 0.2 && Math.abs(x) < 2.6) upperBack.push(v);
    else if (y > 8.9 && z < 0.6) head.push(v);
  }
  return { glutes: Uint32Array.from(glutes), upperBack: Uint32Array.from(upperBack), head: Uint32Array.from(head) };
}

/** The lowest skinned point of these vertices that lies over the pad. */
function lowestOverPad(model: HumanModel, s: Solved, verts: Uint32Array): number {
  const w = skinVertices(model, s.matrices, verts);
  let low = Infinity;
  for (let i = 0; i < verts.length; i++) {
    const x = w[i * 3], y = w[i * 3 + 1], z = w[i * 3 + 2];
    if (Math.abs(x) < PAD.width / 2 && z > PAD.z0 && z < PAD.z1 && y < low) low = y;
  }
  return low;
}

export interface BenchFit {
  pelvis: Vector3; tilt: number; neck: number;
  top: Vector3; bottom: Vector3;
}

const BASE = axisAngle(X, -Math.PI / 2); // standing figure → lying on its back, head towards −z
const SPINE: BodyGoal['spine'] = [0.07, 0.07, 0.05, 0.12, 0.34];

/** What sets one barbell press on the flat bench apart from another. */
export interface BenchSpec {
  /** Half the distance between the hands' centres on the bar (m). */
  gripHalf: number;
  /** Elbow pole, as (side, down, towards the feet) before normalising: how far the elbows flare. */
  elbow: [number, number, number];
  /** Where the bar touches, measured from the shoulder joints towards the feet (m). */
  touchAhead: number;
}
/** The regular bench press: a grip wider than the shoulders, elbows out at about 45–70°. */
export const WIDE: BenchSpec = { gripHalf: GRIP_HALF, elbow: [0.62, -0.6, 0.5], touchAhead: 0.16 };
/** Close-grip bench press: hands at shoulder width, elbows tucked in by the sides, touching lower. */
export const CLOSE: BenchSpec = { gripHalf: 0.25, elbow: [0.34, -0.6, 0.7], touchAhead: 0.2 };

function goalFor(f: Pick<BenchFit, 'pelvis' | 'tilt' | 'neck'>, bar: Vector3, spec: BenchSpec = WIDE): BodyGoal {
  const elbow = (s: number) => new Vector3(s * spec.elbow[0], spec.elbow[1], spec.elbow[2]).normalize();
  const arm = (s: number) => ({
    grip: bar.clone().add(new Vector3(s * spec.gripHalf, 0, 0)),
    axis: new Vector3(-s, 0, 0),
    elbow: elbow(s),
    wristBack: 0.2,
  });
  return lyingGoal(f, [arm(1), arm(-1)]);
}

/**
 * The lifter lying on the flat bench as fitted (glutes, upper back and head on the pad, shoulder
 * blades pulled back and down, feet planted), holding whatever these arms hold.
 */
export function lyingGoal(f: Pick<BenchFit, 'pelvis' | 'tilt' | 'neck'>, arms: BodyGoal['arms']): BodyGoal {
  const leg = (s: number) => ({
    sole: new Vector3(s * 0.34, 0, f.pelvis.z + 0.5),
    toes: new Vector3(s * 0.32, 0, 1),
    knee: new Vector3(s * 0.38, 1, 0.25).normalize(),
  });
  return {
    pelvis: f.pelvis.clone(),
    orient: axisAngle(X, f.tilt).multiply(BASE.clone()),
    spine: SPINE,
    neck: f.neck,
    head: -f.neck * 0.45,
    retract: 0.16,
    depress: 0.06,
    arms,
    legs: [leg(1), leg(-1)],
  };
}

const fitCache = new Map<BenchSpec, WeakMap<HumanModel, BenchFit>>();

/** Fits the set-up to the figure. Deterministic; done once per figure. */
export function fitBench(model: HumanModel, spec: BenchSpec = WIDE): BenchFit {
  if (!fitCache.has(spec)) fitCache.set(spec, new WeakMap());
  const cache = fitCache.get(spec)!;
  const hit = cache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const reg = regions(model);
  const f: BenchFit = { pelvis: new Vector3(0, PAD.top + 0.1, 0.32), tilt: 0, neck: 0, top: new Vector3(), bottom: new Vector3() };
  const shoulders = (s: Solved) => s.joints['shoulder.L'].clone().add(s.joints['shoulder.R']).multiplyScalar(0.5);
  const armLen = R.len.upperArm + R.len.forearm;
  let bar = new Vector3(0, PAD.top + 0.6, 0);

  // 1. Rest the glutes and upper back on the pad: tilt until both touch, lowering the pelvis to suit.
  const rest = () => {
    for (let i = 0; i < 3; i++) {
      const s = solveBody(model, goalFor(f, bar, spec));
      f.pelvis.y += PAD.top - SINK - lowestOverPad(model, s, reg.glutes);
    }
  };
  let lo = -0.2, hi = 0.7;
  for (let it = 0; it < 14; it++) {
    f.tilt = (lo + hi) / 2;
    rest();
    const s = solveBody(model, goalFor(f, bar, spec));
    const sh = shoulders(s);
    bar = new Vector3(0, sh.y + armLen * 0.9, sh.z);
    const gap = lowestOverPad(model, s, reg.upperBack) - (PAD.top - SINK);
    // Tilting further (positive) lifts the chest end.
    if (gap > 0) hi = f.tilt; else lo = f.tilt;
  }
  rest();

  // 2. Rest the head: nod until the back of the head meets the pad.
  lo = -0.8; hi = 0.4;
  for (let it = 0; it < 14; it++) {
    f.neck = (lo + hi) / 2;
    const gap = lowestOverPad(model, solveBody(model, goalFor(f, bar, spec)), reg.head) - (PAD.top - SINK);
    // Chin down (positive) lifts the back of the head.
    if (gap > 0) hi = f.neck; else lo = f.neck;
  }

  // 3. Lockout: the bar over the shoulder joints, arms straight but not locked hard (elbows ~8°).
  const s0 = solveBody(model, goalFor(f, bar, spec));
  const sh = shoulders(s0);
  lo = sh.y + armLen * 0.6; hi = sh.y + armLen + 0.25;
  for (let it = 0; it < 24; it++) {
    const y = (lo + hi) / 2;
    const s = solveBody(model, goalFor(f, new Vector3(0, y, sh.z + 0.01), spec));
    if (s.elbow[0] > 8) lo = y; else hi = y;
  }
  f.top = new Vector3(0, lo, sh.z + 0.01);

  // 4. Touch: the bar comes down onto the lower chest. Its height is where the chest's surface is
  // (with the arms in the bottom position), so it touches without sinking in.
  const touchZ = sh.z + spec.touchAhead;
  const chest: number[] = [];
  const P = model.positions;
  for (let v = 0; v < model.vertices; v++) {
    if (Math.abs(P[v * 3]) < 2.4 && P[v * 3 + 1] > 4 && P[v * 3 + 1] < 7.6 && P[v * 3 + 2] > 0) chest.push(v);
  }
  const chestV = Uint32Array.from(chest);
  let bottom = new Vector3(0, PAD.top + 0.25, touchZ);
  for (let it = 0; it < 4; it++) {
    const s = solveBody(model, goalFor(f, bottom, spec));
    const w = skinVertices(model, s.matrices, chestV);
    let need = -Infinity;
    for (let i = 0; i < chestV.length; i++) {
      const x = w[i * 3], y = w[i * 3 + 1], z = w[i * 3 + 2];
      const dz = z - touchZ;
      if (Math.abs(x) < spec.gripHalf - 0.08 && Math.abs(dz) < BAR.r) need = Math.max(need, y + Math.sqrt(BAR.r * BAR.r - dz * dz));
    }
    bottom = new Vector3(0, need - 0.002, touchZ);
  }
  f.bottom = bottom;
  cache.set(model, f);
  return f;
}

/** Where the bar is at a point in the loop: straight down, then up and back (a J curve). */
export function barAt(f: Pick<BenchFit, 'top' | 'bottom'>, t: number): Vector3 {
  const { p, rising } = barPhase(t);
  const dz = f.bottom.z - f.top.z;
  // Lowering: a near-straight diagonal. Pressing: back towards the face early, then straight up.
  const zf = rising ? p * p : Math.pow(p, 1.15);
  return new Vector3(0, f.top.y + (f.bottom.y - f.top.y) * p, f.top.z + dz * zf);
}

export function benchClip(id: string, spec: BenchSpec): Clip {
  return {
    id,
    seconds: 3.8,
    equipment: ['flatBench', 'barbell'],
    aspect: 6 / 5,
    phases: [
      { until: PHASES.holdTop, label: 'Lockout' },
      { until: PHASES.down, label: 'Lowering' },
      { until: PHASES.touch, label: 'Touch' },
      { until: PHASES.up, label: 'Pressing' },
      { until: 1, label: 'Lockout' },
    ],
    fov: 30,
    views: {
      // From either side at the foot end. From the head end the rack is in the way, and from
      // lower or more side-on the near plate hides the chest and head at the bottom of the rep.
      threeQuarter: { azimuth: [[35, 65], [115, 145]], elevation: [15, 50], preferElevation: 30, preferAzimuth: [45, 135] },
      // Straight from the side the near plate sits right over the chest, so it is drawn see-through.
      side: { azimuth: [[-10, 10], [170, 190]], elevation: [5, 30], preferElevation: 14, preferAzimuth: [0, 180], seeThrough: true },
      front: { azimuth: [[80, 100]], elevation: [15, 65], preferElevation: 38, preferAzimuth: [90] },
    },
    occluders(frame: ClipFrame): Occluder[] {
      const out: Occluder[] = [];
      const bar = frame.props.bar;
      if (bar) {
        for (const s of [-1, 1]) {
          const a = s * (BAR.collar + 0.03), b = s * (BAR.collar + 0.077);
          out.push({ kind: 'cylinderX', x0: Math.min(a, b), x1: Math.max(a, b), y: bar.y, z: bar.z, r: BAR.plateR });
        }
      }
      const top = (frame.props.hooks ?? 1.1) + 0.16;
      for (const s of [-1, 1]) out.push({ kind: 'box', min: [s * RACK.x - 0.03, 0, RACK.z - 0.03], max: [s * RACK.x + 0.03, top, RACK.z + 0.03] });
      return out;
    },
    extent(frame: ClipFrame): Vector3[] {
      const pts: Vector3[] = [];
      const bar = frame.props.bar;
      if (bar) {
        for (const s of [-1, 1]) {
          pts.push(new Vector3(s * BAR.half, bar.y, bar.z));
          for (const dy of [-1, 1]) for (const dz of [-1, 1]) {
            pts.push(new Vector3(s * (BAR.collar + 0.03), bar.y + dy * BAR.plateR, bar.z + dz * BAR.plateR));
            pts.push(new Vector3(s * (BAR.collar + 0.077), bar.y + dy * BAR.plateR, bar.z + dz * BAR.plateR));
          }
        }
      }
      const top = (frame.props.hooks ?? 1.1) + 0.16;
      for (const s of [-1, 1]) {
        pts.push(new Vector3(s * PAD.width / 2, PAD.top, PAD.z0), new Vector3(s * PAD.width / 2, PAD.top, PAD.z1));
        pts.push(new Vector3(s * 0.25, 0, PAD.z1 - 0.12));
        pts.push(new Vector3(s * (RACK.x + 0.1), 0, RACK.z - 0.04), new Vector3(s * (RACK.x + 0.1), 0, RACK.z + 0.04));
        pts.push(new Vector3(s * (RACK.x + 0.03), top, RACK.z - 0.03), new Vector3(s * (RACK.x + 0.03), top, RACK.z + 0.03));
      }
      return pts;
    },
    prepare(model: HumanModel): PreparedClip {
      const f = fitBench(model, spec);
      return {
        sample(t: number): ClipFrame {
          const bar = barAt(f, t);
          return { body: goalFor(f, bar, spec), props: { bar, hooks: f.top.y - RACK.below } };
        },
      };
    },
  };
}

export const benchPress = benchClip('ex-bench', WIDE);
export const closeGripBench = benchClip('ex-cgbp', CLOSE);
