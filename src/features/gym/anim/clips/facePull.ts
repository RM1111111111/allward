/**
 * Face pull with a rope, authored in real 3D (metres).
 *
 * Set-up: standing tall facing a cable column with the pulley a little above head height,
 * feet hip-width apart; the rope held in both hands, palms facing each other, the arms
 * reaching straight out towards the pulley.
 *
 * One repetition: the shoulder blades draw back, then the elbows lead out and up to
 * shoulder height while the hands pull the rope apart towards the face, finishing beside
 * the forehead with the forearms upright and the elbows level with the hands' line, like a
 * double-biceps pose. A short squeeze, then the arms reach slowly back out.
 *
 * Fitted to the figure when first used: knees almost straight; the column placed so the
 * arms are just straight at the start; the body balanced over the feet.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, rigOf, solveBody, type Solved } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, KitLayout, PreparedClip } from '../types';
import { progressAt, smoother } from './common';
import { cablePulley, columnFor, ropeFor } from './cableRope';

export const FEET = { half: 0.12, out: 0.1 };
/** The pulley's height (m), and how much cable shows between it and the rope at the start. */
export const COLUMN = { pulleyY: 1.78, slack: 0.12 };
/** Where the hands finish, from the middle of the head (m): out to each side, up, forward. */
export const FINISH = { out: 0.27, up: 0.0, forward: 0.0 };
/** The elbows' bend at the start (degrees): arms almost straight. */
export const START_ELBOW = 8;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);

/** Timing, 3.0 s: a moment reaching out, 1.0 s pulling, a squeeze, 1.5 s back out. */
export const PHASES = { out: 0.04, pull: 0.38, squeeze: 0.5, back: 1 };
const KEYS: [number, number, number][] = [[PHASES.out, 0, 0], [PHASES.pull, 0, 0.97], [PHASES.squeeze, 0.97, 1], [PHASES.back, 1, 0]];
/** How far pulled (0 = arms out, 1 = hands at the face). */
export const pullAt = (t: number) => progressAt(t, KEYS);

interface Fit {
  pelvisY: number;
  z: number;
  /** The shoulder-to-grip distance at the start (m). */
  reach: number;
  /** The hands' grips at the start and the finish (world). */
  start: [Vector3, Vector3];
  finish: [Vector3, Vector3];
  column: NonNullable<KitLayout['cable']>;
}

const leg = (s: number) => ({
  sole: new Vector3(s * FEET.half, 0, 0), toes: new Vector3(s * FEET.out, 0, 1), knee: new Vector3(s * 0.1, 0, 1).normalize(),
});

function baseGoal(pelvis: Vector3, p: number): BodyGoal {
  return {
    pelvis: pelvis.clone(),
    orient: axisAngle(X, -0.03),
    spine: [0, 0, 0, -0.02 * p, -0.02 * p],
    neck: 0.04,
    head: 0,
    retract: -0.04 + 0.26 * smoother(Math.min(1, p / 0.7)),
    depress: 0.06,
    arms: [0, 1].map((i) => ({
      grip: new Vector3((i ? -1 : 1) * 0.2, pelvis.y + 0.5, 0.5), axis: Y.clone(), elbow: new Vector3((i ? -1 : 1) * 0.4, -1, 0), wristBack: 0,
    })) as BodyGoal['arms'],
    legs: [leg(1), leg(-1)],
  };
}

/** The hands' path: from the start out at the pulley to the finish beside the face, the elbows rising out to the sides. */
function arms(f: Pick<Fit, 'start' | 'finish'>, p: number): BodyGoal['arms'] {
  const e = smoother(p);
  return [0, 1].map((i) => {
    const s = i === 0 ? 1 : -1;
    const grip = f.start[i].clone().lerp(f.finish[i], e);
    // The hands lift a touch on the way in (the elbows lead), and rejoin the finish.
    grip.y += 0.04 * Math.sin(Math.PI * e);
    // The elbow's point: down and out at the start, out to the side and a little back at the finish.
    const elbow = new Vector3(s * (0.35 + 0.65 * e), -1 + 0.95 * e, -0.35 * e).normalize();
    const axis = Y.clone().lerp(new Vector3(-s, 0, 0), e).normalize();
    return { grip, axis, elbow, wristBack: 0.05, shoulderAim: grip.clone().add(new Vector3(s * 0.2 * e, 0, 0)) };
  }) as BodyGoal['arms'];
}

/**
 * The whole pose. The hands follow the forearms: palms facing each other (thumbs up) at the
 * start; at the finish the palms face forward, thumbs in towards the face, the rope pulled
 * apart. Each grip's line is set square to the forearm as solved, so the wrists stay straight.
 */
function goalFor(model: HumanModel, f: Pick<Fit, 'pelvisY' | 'z' | 'start' | 'finish'>, p: number): BodyGoal {
  const g = { ...baseGoal(new Vector3(0, f.pelvisY, f.z), p), arms: arms(f, p) };
  const e = smoother(p);
  for (let it = 0; it < 3; it++) {
    const sv = solveBody(model, g);
    g.arms = g.arms.map((a, i) => {
      const s = i === 0 ? 1 : -1, sd = i === 0 ? '.L' : '.R';
      const df = sv.joints['wrist' + sd].clone().sub(sv.joints['elbow' + sd]).normalize();
      const want = Y.clone().lerp(df.clone().cross(new Vector3(0, 0, 1)).multiplyScalar(-s).normalize(), e);
      const axis = want.sub(df.clone().multiplyScalar(want.dot(df))).normalize();
      return { ...a, axis };
    }) as BodyGoal['arms'];
  }
  return g;
}

const midFeet = (s: Solved) => {
  const m = s.joints['heel.L'].clone().lerp(s.joints['toe.L'], 0.45).add(s.joints['heel.R'].clone().lerp(s.joints['toe.R'], 0.45)).multiplyScalar(0.5);
  m.y = 0;
  return m;
};

const fitCache = new WeakMap<HumanModel, Fit>();

export function fitFacePull(model: HumanModel): Fit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  const f: Fit = { pelvisY: 0.95, z: 0, reach: (R.len.upperArm + R.len.forearm) * 0.95, start: [new Vector3(), new Vector3()], finish: [new Vector3(), new Vector3()], column: { x: 0, z: 1, pulleyY: COLUMN.pulleyY, rest: 0 } };
  let lo = 0.7, hi = 1.2;
  for (let it = 0; it < 20; it++) {
    const y = (lo + hi) / 2;
    if (solveBody(model, baseGoal(new Vector3(0, y, 0), 0)).knee[0] > 6) lo = y; else hi = y;
  }
  f.pelvisY = lo;
  const place = () => {
    // Finish: beside the forehead, from the head's place with the blades drawn back.
    const sEnd = solveBody(model, baseGoal(new Vector3(0, f.pelvisY, f.z), 1));
    const h = sEnd.joints['headC'];
    f.finish = [1, -1].map((s) => new Vector3(h.x + s * FINISH.out, h.y + FINISH.up, h.z + FINISH.forward)) as [Vector3, Vector3];
    // Start: arms reaching straight towards the rope's clip, which hangs from the pulley's line.
    const sStart = solveBody(model, baseGoal(new Vector3(0, f.pelvisY, f.z), 0));
    const reach = f.reach;
    f.start = (['shoulder.L', 'shoulder.R'] as const).map((k, i) => {
      const sh = sStart.joints[k];
      const s = i === 0 ? 1 : -1;
      const toward = new Vector3(-s * 0.1, (COLUMN.pulleyY - 0.1 - sh.y) / reach, 1).normalize();
      return sh.clone().addScaledVector(toward, reach);
    }) as [Vector3, Vector3];
  };
  for (let it = 0; it < 3; it++) {
    place();
    let off = 0;
    for (const p of [0, 0.5, 1]) {
      const s = solveBody(model, goalFor(model, f, p));
      off += midFeet(s).z - centreOfMass(s).z;
    }
    f.z += off / 3;
    // Arms almost straight at the start.
    let a = (R.len.upperArm + R.len.forearm) * 0.8, b = (R.len.upperArm + R.len.forearm) * 1.2;
    for (let k = 0; k < 18; k++) {
      f.reach = (a + b) / 2;
      place();
      const s0 = solveBody(model, goalFor(model, f, 0));
      if (s0.elbow[0] > START_ELBOW) a = f.reach; else b = f.reach;
    }
  }
  place();
  // The column: its pulley just ahead of the rope's clip at the start.
  const clipAt = (p: number, col: NonNullable<KitLayout['cable']>) => {
    const g = goalFor(model, f, p);
    return ropeFor(g.arms, cablePulley(col)).clip;
  };
  let col = { x: 0, z: 1, pulleyY: COLUMN.pulleyY, rest: 0 };
  for (let it = 0; it < 4; it++) {
    const c0 = clipAt(0, col);
    const dy = COLUMN.pulleyY - c0.y;
    col = { ...col, z: c0.z + Math.sqrt(Math.max(0, COLUMN.slack ** 2 - dy * dy)) + 0.07 };
  }
  f.column = columnFor(0, col.z, COLUMN.pulleyY, Array.from({ length: 41 }, (_, k) => clipAt(k / 40, col)));
  fitCache.set(model, f);
  return f;
}

export function frameAt(model: HumanModel, p: number): ClipFrame {
  const f = fitFacePull(model);
  const body = goalFor(model, f, p);
  return { body, props: { rope: ropeFor(body.arms, cablePulley(f.column)) } };
}

export const facePull: Clip = {
  id: 'ex-face-pull',
  seconds: 3,
  equipment: ['cableColumn'],
  focus: 'arms',
  aspect: 5 / 6,
  phases: [
    { until: PHASES.out, label: 'Arms reaching out' },
    { until: PHASES.pull, label: 'Pulling to the face' },
    { until: PHASES.squeeze, label: 'Squeeze' },
    { until: PHASES.back, label: 'Reaching back out' },
  ],
  fov: 30,
  views: {
    // From behind and to one side: the elbows flaring out and the shoulder blades drawing together.
    threeQuarter: { azimuth: [[-160, -110], [-70, -20]], elevation: [5, 25], preferElevation: 12, preferAzimuth: [-135, -45] },
    side: { azimuth: [[-10, 10], [170, 190]], elevation: [0, 20], preferElevation: 6, preferAzimuth: [0, 180] },
    front: { azimuth: [[-100, -80]], elevation: [5, 25], preferElevation: 10, preferAzimuth: [-90] },
  },
  occluders(frame: ClipFrame): Occluder[] {
    const z = (frame.props.rope?.clip.z ?? 0.6) + 0.12;
    return [{ kind: 'box', min: [-0.32, 0, z], max: [0.32, 2.3, z + 0.5] }];
  },
  extent(frame: ClipFrame): Vector3[] {
    const r = frame.props.rope;
    return r ? [r.clip, ...r.ends] : [];
  },
  prepare(model: HumanModel): PreparedClip {
    const f = fitFacePull(model);
    return { sample: (t: number) => frameAt(model, pullAt(t)), kit: { cable: f.column } };
  },
};
