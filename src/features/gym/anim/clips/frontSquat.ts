/**
 * Barbell front squat with the cross-arm hold, authored in real 3D (metres).
 *
 * Set-up: the bar rests across the front of the shoulders, on the front deltoids just in front
 * of the throat. The arms cross in front: each hand lies flat on top of the bar over the opposite
 * shoulder, pressing it into the shoulders, and the elbows are lifted high so the upper arms point
 * forward and the shoulders make a shelf. (The app's guide offers this hold for lifters whose
 * wrists are tight, and it is the hold the founder chose for this demonstration; the clean-grip
 * rack, with the hands let go onto the fingertips, is shown in the power clean.) The lifter has walked the bar back from the squat stands, in front.
 * Feet a little wider than the hips, toes turned out about 25°.
 *
 * One repetition: hips and knees bend together with the trunk much more upright than in the back
 * squat (the bar is in front, so the knees travel further forward over the toes), the elbows kept
 * up the whole way, down until the thighs are level with the floor; then straight back up. Heels
 * stay down and the bar stays over the middle of the feet.
 *
 * Fitted to the figure when first used: where the bar rests on the shoulders, the standing height,
 * the depth of parallel, the trunk's lean (so the ankles bend a natural amount at the bottom), and
 * at each depth where the hips must be for body and bar together to balance.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, rigOf, skinVertices, solveBody, type Solved, verticesOf } from '../rig';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { smoothTable } from './common';
import { BAR } from './benchPress';
import { backSquat, depthAt, midFeet, PHASES, STANCE, STANDS, systemCentre } from './backSquat';

export { PHASES, depthAt };
/**
 * The crossed arms: each hand lies flat on top of the bar this far across the middle, just inside
 * the opposite shoulder; the fingers point across and a little back. The elbows point forward and
 * out a little; the left forearm crosses above the right, so the left elbow is lifted and the right
 * lowered (they would otherwise meet). The elbows follow only part of the trunk's lean (`follow`),
 * so they stay up as the lifter squats.
 */
export const CROSS = { reach: 0.12, back: 0.6, elbowOut: 0.6, elbowDown: 0.15, topLift: 0.8, bottomDrop: 0.3, follow: 0.6 };
/** Ankle bend at the bottom (degrees): more than the back squat, as the trunk stays upright. */
export const ANKLE_BOTTOM = 38;
/** How close the bar comes to the throat (m): just short of touching. */
export const THROAT_CLEAR = 0.002;

const X = new Vector3(1, 0, 0);

export interface FrontFit {
  /** The bar's centre, in the upper back's own (rest model) space: it moves with the trunk. */
  barRest: Vector3;
  lean: number;
  standY: number;
  bottomY: number;
  z: (p: number) => number;
  barTop: number;
  barBottom: number;
  barZ: number;
}

const leanAt = (lean: number, p: number) => 0.02 + (lean - 0.02) * p;

function trunk(pelvis: Vector3, lean: number, p: number): BodyGoal {
  const a = leanAt(lean, p);
  const leg = (s: number) => ({
    sole: new Vector3(s * STANCE.half, 0, 0),
    toes: new Vector3(s * Math.sin(STANCE.out), 0, Math.cos(STANCE.out)),
    // Knees track out over the toes.
    knee: new Vector3(s * Math.sin(STANCE.out + 0.05), 0, Math.cos(STANCE.out + 0.05)),
  });
  return {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, a),
    // Chest up, upper back held tall: it carries the bar in front.
    spine: [0, 0.02, 0.04, 0.08, 0.08],
    // Eyes forward: the neck lifts the head part of the way as the trunk leans.
    neck: 0.1 - 0.5 * a,
    head: -0.04 * a,
    // Shoulders forward and up a little: the deltoids make the shelf.
    retract: -0.15,
    depress: -0.15,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.3, pelvis.y + 0.5, 0.3), axis: new Vector3(i ? 1 : -1, 0, 0), elbow: new Vector3(0, -1, 0), wristBack: 0.1,
    })) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
}

const chestOf = (model: HumanModel, s: Solved) => new Matrix4().fromArray(s.matrices, rigOf(model).bone.spine01 * 16);

/** Each hand flat on top of the bar over the opposite shoulder, the forearms crossed, elbows high. */
function withArms(g: BodyGoal, bar: Vector3): BodyGoal {
  g.arms = [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    const along = new Vector3(-s, 0, -CROSS.back).normalize();
    return {
      grip: bar.clone().add(new Vector3(-s * CROSS.reach, BAR.r, 0).applyQuaternion(g.orient)),
      // The knuckles run square to the fingers, across the top of the bar.
      axis: new Vector3(-s * along.z, 0, s * along.x).applyQuaternion(g.orient),
      // Set mostly level in the world, not with the trunk: the elbows stay up as the trunk leans.
      elbow: new Vector3(s * CROSS.elbowOut, -CROSS.elbowDown + (i === 0 ? CROSS.topLift : -CROSS.bottomDrop), 1).normalize().applyQuaternion(new Quaternion().slerp(g.orient, CROSS.follow)),
      wristBack: 0.1,
      hand: 'flat',
      palmAlong: along.applyQuaternion(g.orient),
    };
  }) as BodyGoal['arms'];
  return g;
}

/** The whole goal for a pelvis position and depth; the bar's centre with it. */
export function goalAt(model: HumanModel, f: Pick<FrontFit, 'barRest' | 'lean'>, pelvis: Vector3, p: number): { goal: BodyGoal; bar: Vector3 } {
  const g = trunk(pelvis, f.lean, p);
  const bar = f.barRest.clone().applyMatrix4(chestOf(model, solveBody(model, g)));
  return { goal: withArms(g, bar), bar };
}

const fitCache = new WeakMap<HumanModel, FrontFit>();

/** The body's vertices, without the hands (they hold the bar). */
export function bodyButHands(model: HumanModel): Uint32Array {
  const keep = model.bones.map((b, i) => (/^(hand|finger|thumb)/.test(b.name) ? -1 : i)).filter((i) => i >= 0);
  return verticesOf(model, keep, 0.5);
}

export function fitFrontSquat(model: HumanModel): FrontFit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  // Everything the bar must not pass into: the whole body but the hands, which hold it.
  const body = bodyButHands(model);
  const f: FrontFit = {
    barRest: new Vector3(), lean: 0.3, standY: 0.95, bottomY: 0.5, z: () => 0, barTop: 0, barBottom: 0, barZ: 0,
  };
  // A first guess in front of the shoulders, then where it really rests.
  {
    const s = solveBody(model, trunk(new Vector3(0, 0.95, 0), f.lean, 0));
    const c = s.joints['shoulder.L'].clone().lerp(s.joints['shoulder.R'], 0.5).add(new Vector3(0, 0.1, 0.08));
    f.barRest.copy(c.applyMatrix4(chestOf(model, s).invert()));
  }

  // 1. The bar settles back until it is just short of the throat, then down onto the shoulders.
  for (let it = 0; it < 4; it++) {
    for (const step of ['back', 'down'] as const) {
      const { goal, bar } = goalAt(model, f, new Vector3(0, 0.95, 0), 0);
      const s = solveBody(model, goal);
      const w = skinVertices(model, s.matrices, body);
      let room = Infinity;
      for (let j = 0; j < w.length / 3; j++) {
        if (Math.abs(w[j * 3]) > BAR.collar) continue;
        const dy = w[j * 3 + 1] - bar.y, dz = w[j * 3 + 2] - bar.z;
        if (step === 'back' && Math.abs(dy) < BAR.r && dz < 0) room = Math.min(room, -dz - Math.sqrt(BAR.r * BAR.r - dy * dy));
        if (step === 'down' && Math.abs(dz) < BAR.r && dy < 0) room = Math.min(room, -dy - Math.sqrt(BAR.r * BAR.r - dz * dz));
      }
      if (!Number.isFinite(room)) continue;
      const moved = step === 'back' ? bar.clone().add(new Vector3(0, 0, -(room - THROAT_CLEAR))) : bar.clone().add(new Vector3(0, -(room - 0.0005), 0));
      f.barRest.copy(moved.applyMatrix4(chestOf(model, s).invert()));
    }
  }

  const balance = (pelvis: Vector3, p: number) => {
    for (let i = 0; i < 5; i++) {
      const { goal, bar } = goalAt(model, f, pelvis, p);
      const s = solveBody(model, goal);
      pelvis.z += midFeet(s).z - systemCentre(s, bar).z;
    }
    return pelvis;
  };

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
  let lo = 0.05, hi = 0.9;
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

/** The stands, in front: the safety arms below the bar's lowest point. */
export function standsFor(f: FrontFit): NonNullable<KitLayout['stands']> {
  return { x: STANDS.x, z: f.barZ + STANDS.ahead, safety: f.barBottom - BAR.r - STANDS.safetyBelow, safetyZ: f.barZ - STANDS.reachBehind };
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitFrontSquat(model);
  const y = f.standY + (f.bottomY - f.standY) * p;
  const { goal, bar } = goalAt(model, f, new Vector3(0, y, f.z(p)), p);
  return { body: goal, props: { bar, hooks: f.barTop - STANDS.hooksBelow, stands: standsFor(f) } };
}

export const frontSquat: Clip = {
  ...backSquat,
  id: 'ex-front-squat',
  note: 'Shown with the cross-arm hold: hands flat on top of the bar, elbows high. With the clean grip the bar sits in the same place and the squat is the same.',
  phases: [
    { until: PHASES.top, label: 'Standing tall' },
    { until: PHASES.down, label: 'Lowering, elbows up' },
    { until: PHASES.bottom, label: 'Parallel' },
    { until: PHASES.up, label: 'Driving up' },
    { until: 1, label: 'Standing tall' },
  ],
  prepare(model: HumanModel): PreparedClip {
    const f = fitFrontSquat(model);
    return { sample: (t: number) => frameAt(model, depthAt(t)), kit: { stands: standsFor(f) } };
  },
};
