/**
 * Incline barbell bench press, authored in real 3D (metres).
 *
 * Set-up: an adjustable bench at 30° with rack uprights beside the top of the back pad. The
 * lifter sits back with the upper back and head on the pad, feet planted, eyes under the
 * racked bar; grip a little wider than the shoulders, shoulder blades back and down.
 *
 * One repetition, with the flat bench press's timing: a moment at lockout over the shoulders,
 * lower under control to the upper chest just below the collarbones, a brief touch, press back
 * up over the shoulders. The elbows flare at about the same angle from the trunk as on the flat
 * bench, turned with it.
 *
 * Fitted to the figure when first used: the seated position on the pad, the lockout height
 * from the arms' length (elbows ~8°), and the touch where the chest's surface is.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { type BodyGoal, skinVertices, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { adjBench, fitSeated, inclined, type SeatedFit, seatedGoal } from './adjustableBench';
import { BAR, barAt, GRIP_HALF, PHASES } from './benchPress';

export { PHASES };
export const ANGLE = (30 * Math.PI) / 180;
/** Where the bar touches, measured down the trunk from the shoulder joints (m, towards the feet, along the pad). */
export const TOUCH_BELOW = 0.06;
/** Rack hooks below the lockout height, and the uprights behind the bar at lockout. */
const HOOK_BELOW = 0.05, RACK_BEHIND = 0.2, RACK_X = 0.56;

interface Fit { seat: SeatedFit; top: Vector3; bottom: Vector3; bench: NonNullable<KitLayout['adjBench']> }

/** The arms on the bar: hands a little wider than the shoulders, elbows out as on the flat bench, turned with the pad. */
function armsOn(bar: Vector3): BodyGoal['arms'] {
  const arm = (s: number) => ({
    grip: bar.clone().add(new Vector3(s * GRIP_HALF, 0, 0)),
    axis: new Vector3(-s, 0, 0),
    elbow: inclined(ANGLE, new Vector3(s * 0.62, -0.6, 0.5).normalize()),
    wristBack: 0.2,
  });
  return [arm(1), arm(-1)];
}

const shoulders = (s: Solved) => s.joints['shoulder.L'].clone().lerp(s.joints['shoulder.R'], 0.5);
const fitCache = new WeakMap<HumanModel, Fit>();

export function fitInclineBench(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const base = adjBench(ANGLE);
  // Seated, with the bar held at about mid-range over the chest while fitting.
  let bar = new Vector3(0, base.seatTop + 0.75, -0.15);
  const seat = fitSeated(model, base, 'incline-bench', () => armsOn(bar));
  const goal = (b: Vector3) => seatedGoal(seat, armsOn(b));
  const sh = shoulders(solveBody(model, goal(bar)));
  // Lockout: over the shoulder joints, elbows ~8°.
  let lo = sh.y + 0.3, hi = sh.y + 0.85;
  for (let it = 0; it < 24; it++) {
    const y = (lo + hi) / 2;
    if (solveBody(model, goal(new Vector3(0, y, sh.z + 0.01))).elbow[0] > 8) lo = y; else hi = y;
  }
  const top = new Vector3(0, lo, sh.z + 0.01);
  // Touch: on the upper chest, just below the collarbones, where the chest's surface is.
  const down = inclined(ANGLE, new Vector3(0, 0, 1));
  const touchZ = sh.z + down.z * TOUCH_BELOW;
  const chest: number[] = [];
  const P = model.positions;
  for (let v = 0; v < model.vertices; v++) {
    if (Math.abs(P[v * 3]) < 2.4 && P[v * 3 + 1] > 4 && P[v * 3 + 1] < 7.9 && P[v * 3 + 2] > 0) chest.push(v);
  }
  const chestV = Uint32Array.from(chest);
  let bottom = new Vector3(0, sh.y + 0.15, touchZ);
  for (let it = 0; it < 4; it++) {
    const s = solveBody(model, goal(bottom));
    const w = skinVertices(model, s.matrices, chestV);
    let need = -Infinity;
    for (let i = 0; i < chestV.length; i++) {
      const x = w[i * 3], y = w[i * 3 + 1], z = w[i * 3 + 2];
      const dz = z - touchZ;
      if (Math.abs(x) < GRIP_HALF - 0.08 && Math.abs(dz) < BAR.r) need = Math.max(need, y + Math.sqrt(BAR.r * BAR.r - dz * dz));
    }
    bottom = new Vector3(0, need - 0.002, touchZ);
  }
  bar = bottom;
  const bench = adjBench(ANGLE, { rack: { x: RACK_X, z: top.z - RACK_BEHIND, hookY: top.y - HOOK_BELOW } });
  const f: Fit = { seat, top, bottom, bench };
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, t: number): ClipFrame {
  const f = fitInclineBench(model);
  const bar = barAt(f, t);
  return { body: seatedGoal(f.seat, armsOn(bar)), props: { bar, hooks: f.bench.rack!.hookY } };
}

export const inclineBench: Clip = {
  id: 'ex-incline-bench',
  seconds: 3.8,
  equipment: ['adjBench', 'barbell'],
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
    threeQuarter: { azimuth: [[35, 65], [115, 145]], elevation: [12, 40], preferElevation: 22, preferAzimuth: [45, 135] },
    side: { azimuth: [[-10, 10], [170, 190]], elevation: [3, 25], preferElevation: 10, preferAzimuth: [0, 180], seeThrough: true },
    front: { azimuth: [[80, 100]], elevation: [10, 50], preferElevation: 25, preferAzimuth: [90] },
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
    return out;
  },
  extent(frame: ClipFrame): Vector3[] {
    const pts: Vector3[] = [];
    const bar = frame.props.bar;
    if (bar) {
      for (const s of [-1, 1]) for (const dy of [-1, 1]) for (const dz of [-1, 1]) {
        pts.push(new Vector3(s * BAR.half, bar.y, bar.z));
        pts.push(new Vector3(s * (BAR.collar + 0.077), bar.y + dy * BAR.plateR, bar.z + dz * BAR.plateR));
      }
    }
    const b = adjBench(ANGLE);
    for (const s of [-1, 1]) {
      pts.push(new Vector3(s * b.width / 2, b.seatTop + Math.sin(ANGLE) * b.backLen, b.hingeZ - Math.cos(ANGLE) * b.backLen));
      pts.push(new Vector3(s * 0.25, 0, b.hingeZ + b.seatLen), new Vector3(s * (RACK_X + 0.1), 0, -0.4));
    }
    return pts;
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitInclineBench(model);
    return { sample: (t: number) => frameAt(model, t), kit: { adjBench: f.bench } };
  },
};

