/**
 * Jump rope (basic bounce), authored in real 3D (metres).
 *
 * Set-up: standing tall on the balls of the feet, feet a little apart; a handle in each hand,
 * elbows close to the sides and bent, hands a little in front of the hips and out to the sides.
 *
 * One loop is one turn of the rope and one small jump: the rope comes over the head from behind
 * and down in front; the feet leave the floor (only a few centimetres, toes pointed) just as it
 * reaches them, it passes under them, and they land softly on the balls of the feet, the heels
 * staying off the floor and the knees giving a little. The wrists turn the rope in small
 * circles; the elbows stay by the sides.
 *
 * Fitted to the figure when first used: where the balls of the feet are, the hips' depth so the
 * body balances over them, the rope's length so it just brushes the floor at the bottom and
 * clears the head at the top.
 */
import { Vector3 } from 'three';
import type { HumanModel } from '../../human/humanData';
import { axisAngle, type BodyGoal, centreOfMass, rigOf, skinVertices, solveBody, verticesOf } from '../rig';
import type { Occluder } from '../camera';
import type { Clip, ClipFrame, PreparedClip } from '../types';
import { smoother } from './common';

/** Feet: half the gap between the ankles (m), and how far the toes turn out (radians). */
export const FEET = { half: 0.09, out: 0.06 };
/** The jump: how high the balls of the feet leave the floor (m), and the share of the loop on the floor. */
export const HOP = { height: 0.035, contact: 0.5 };
/** The heels' lift (radians, the foot turning about its ball): least at mid-landing, most in the air (toes pointed). */
export const HEEL = { stance: 0.22, air: 0.46 };
/** How much the knees and hips give on landing (m the hips drop), and the knees' slight bend held throughout (degrees). */
export const GIVE = 0.02;
export const KNEE = 7;
/** The handles: half-length (m) and radius; the hands' circles (m) as the wrists turn the rope. */
export const HANDLE = { half: 0.075, r: 0.014 };
export const WRIST_CIRCLE = 0.025;
/** The hands' place: out from the middle, below the hips' pivot and in front of it (m). */
export const HANDS = { out: 0.27, below: 0.02, ahead: 0.16 };
/** Gaps the rope keeps: above the floor at the bottom, and from the head as it goes over (m). */
export const ROPE = { floor: 0.006, head: 0.1, points: 40, bulge: 0.08 };
const BALANCE_AHEAD = 0.0;

const X = new Vector3(1, 0, 0);

/** The rope's angle about the hands' line at a point of the loop: 0 straight down, rising behind, over the top and down in front. */
export const ropeAngle = (u: number) => 2 * Math.PI * (u - 0.75) + 0.12;

/** How high the balls of the feet are off the floor at a point of the loop (0 on the floor). */
export function liftAt(u: number): number {
  const v = ((u % 1) + 1) % 1;
  return v < HOP.contact ? 0 : HOP.height * Math.sin((Math.PI * (v - HOP.contact)) / (1 - HOP.contact));
}
/** How far the hips drop on landing (0 in the air): matched to the flight so the bounce is smooth. */
export function giveAt(u: number): number {
  const v = ((u % 1) + 1) % 1;
  return v < HOP.contact ? GIVE * Math.sin((Math.PI * v) / HOP.contact) : 0;
}
/** The heels' lift about the balls of the feet. */
export const heelAt = (u: number) => HEEL.stance + (HEEL.air - HEEL.stance) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (u - 0.25)));

export interface RopeFit {
  /** Each ankle and ball of the foot, standing flat. */
  ankles: [Vector3, Vector3];
  balls: [Vector3, Vector3];
  /** The hips' pivot standing (knees at the held bend, heels at their stance lift) and its depth. */
  y0: number;
  z: number;
  /** The rope's reach from the hands' line at the bottom, and the extra at the top. */
  reach: number;
  extra: number;
  /** The middle of the hand along the handle, from the grip point (m). */
  handCentre: number;
}

function legGoal(f: Pick<RopeFit, 'ankles' | 'balls'>, i: number, u: number): BodyGoal['legs'][number] {
  const s = i ? -1 : 1;
  const a = heelAt(u), lift = liftAt(u);
  const ball = f.balls[i], r = f.ankles[i].clone().sub(ball);
  const c = Math.cos(a), sn = Math.sin(a);
  // The foot turns about its ball (heel up, toes down), then the whole foot lifts.
  const ankle = new Vector3(ball.x + r.x, ball.y + r.y * c - r.z * sn + lift, ball.z + r.y * sn + r.z * c);
  const toes = new Vector3(s * Math.sin(FEET.out), 0, Math.cos(FEET.out));
  // In the air the toes point down with the foot; on the floor they lie flat.
  return {
    sole: new Vector3(), toes, knee: new Vector3(s * 0.08, 0.1, 1).normalize(), ankle, footPitch: -a,
    toesPitch: -a * 0.6 * smoother(lift / HOP.height),
  };
}

/** The ankle's rise from standing flat, for this heel lift (the hips rise with it). */
const ankleRise = (f: Pick<RopeFit, 'ankles' | 'balls'>, a: number) => {
  const r = f.ankles[0].clone().sub(f.balls[0]);
  return r.y * Math.cos(a) - r.z * Math.sin(a) - r.y;
};

function bodyGoal(f: Pick<RopeFit, 'ankles' | 'balls' | 'y0' | 'z'>, u: number): BodyGoal {
  const y = f.y0 + ankleRise(f, heelAt(u)) - ankleRise(f, HEEL.stance) + liftAt(u) - giveAt(u);
  const pelvis = new Vector3(0, y, f.z);
  const th = ropeAngle(u) + 0.6;
  return {
    pelvis,
    orient: axisAngle(X, 0.04),
    spine: [0, 0, 0, 0.02, 0.02],
    neck: 0.06,
    head: 0,
    retract: 0.06,
    depress: 0.1,
    arms: [0, 1].map((i) => {
      const s = i ? -1 : 1;
      // The hands circle a little with the rope (the wrists lead it slightly).
      const circle = new Vector3(0, -Math.cos(th), -Math.sin(th)).multiplyScalar(WRIST_CIRCLE);
      return {
        grip: new Vector3(s * HANDS.out, y - HANDS.below, f.z + HANDS.ahead).add(circle),
        // The handle held upright in the fist, the rope leaving below the little finger.
        axis: new Vector3(-s * 0.25, 1, 0.2).normalize(),
        elbow: new Vector3(s * 0.25, -0.2, -1).normalize(),
        wristBack: 0,
        shoulderAim: new Vector3(s * 0.25, y - 0.1, f.z),
      };
    }) as BodyGoal['arms'],
    legs: [legGoal(f, 0, u), legGoal(f, 1, u)],
  };
}

/** The pose, with each handle squared across its forearm so the wrists stay nearly straight. */
function goalAt(model: HumanModel, f: Parameters<typeof bodyGoal>[0], u: number): BodyGoal {
  const g = bodyGoal(f, u);
  for (let it = 0; it < 2; it++) {
    const sv = solveBody(model, g);
    g.arms = g.arms.map((a, i) => {
      const sd = i === 0 ? '.L' : '.R';
      const df = sv.joints['wrist' + sd].clone().sub(sv.joints['elbow' + sd]).normalize();
      const axis = a.axis.clone().sub(df.multiplyScalar(a.axis.dot(df))).normalize();
      return { ...a, axis };
    }) as BodyGoal['arms'];
  }
  return g;
}

const fitCache = new WeakMap<HumanModel, RopeFit>();

export function fitJumpRope(model: HumanModel): RopeFit {
  const hit = fitCache.get(model);
  if (hit) return hit;
  const R = rigOf(model);
  // Standing flat: where the ankles and the balls of the feet are.
  const flat: BodyGoal['legs'] = [0, 1].map((i) => {
    const s = i ? -1 : 1;
    return { sole: new Vector3(s * FEET.half, 0, 0), toes: new Vector3(s * Math.sin(FEET.out), 0, Math.cos(FEET.out)), knee: new Vector3(s * 0.08, 0, 1).normalize() };
  }) as BodyGoal['legs'];
  const f: RopeFit = { ankles: [new Vector3(), new Vector3()], balls: [new Vector3(), new Vector3()], y0: 0.95, z: 0, reach: 0, extra: 0, handCentre: 0 };
  {
    const g = bodyGoal(f, 0.25);
    g.legs = flat;
    g.pelvis = new Vector3(0, 0.9, 0);
    const s = solveBody(model, g);
    f.ankles = [s.joints['ankle.L'].clone(), s.joints['ankle.R'].clone()];
    f.balls = [s.joints['ball.L'].clone(), s.joints['ball.R'].clone()];
  }
  // The hips' height for the held knee bend at mid-landing, and their depth for balance over the balls of the feet.
  const at = (u: number) => solveBody(model, bodyGoal(f, u));
  for (let round = 0; round < 3; round++) {
    let lo = 0.6, hi = 1.2;
    for (let it = 0; it < 18; it++) {
      f.y0 = (lo + hi) / 2;
      if (at(0).knee[0] > KNEE) lo = f.y0; else hi = f.y0;
    }
    f.y0 = lo;
    const s = at(0.25);
    const balls = f.balls[0].clone().lerp(f.balls[1], 0.5);
    f.z += balls.z + BALANCE_AHEAD - centreOfMass(s).z;
  }
  // The middle of the hand along the handle.
  {
    const g = goalAt(model, f, 0.25), s = solveBody(model, g);
    const hand = verticesOf(model, ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + '.L']), 0.1);
    const w = skinVertices(model, s.matrices, hand), ax = g.arms[0].axis.clone().normalize();
    let a = Infinity, b = -Infinity;
    for (let j = 0; j < hand.length; j++) {
      const d = new Vector3(w[j * 3], w[j * 3 + 1], w[j * 3 + 2]).sub(g.arms[0].grip);
      const u = d.dot(ax);
      if (d.addScaledVector(ax, -u).length() < 0.05) { a = Math.min(a, u); b = Math.max(b, u); }
    }
    f.handCentre = (a + b) / 2;
  }
  // The rope: just brushing the floor at the bottom, clear of the head at the top.
  const bottomU = 0.75 - 0.12 / (2 * Math.PI);
  const hb = handlesOf(f, goalAt(model, f, bottomU));
  const lineY = (hb[0].end.y + hb[1].end.y) / 2;
  f.reach = lineY - ROPE.floor;
  // The extra length at the top: the least that keeps the rope clear of the head all the way over.
  const head = verticesOf(model, [R.bone.head, R.bone.neck], 0.5);
  const heads = Array.from({ length: 16 }, (_, k) => {
    const u = k / 16, g = goalAt(model, f, u), h = handlesOf(f, g);
    return { u, w: skinVertices(model, solveBody(model, g).matrices, head), ends: [h[0].end, h[1].end] as [Vector3, Vector3] };
  });
  const clear = () => Math.min(...heads.map(({ u, w, ends }) => {
    let d = Infinity;
    for (const p of ropePoints(f, ends, ropeAngle(u))) for (let j = 0; j < head.length; j += 3) d = Math.min(d, Math.hypot(w[j * 3] - p.x, w[j * 3 + 1] - p.y, w[j * 3 + 2] - p.z));
    return d;
  }));
  let lo = 0, hi = 0.5;
  for (let it = 0; it < 12; it++) {
    f.extra = (lo + hi) / 2;
    if (clear() < ROPE.head) lo = f.extra; else hi = f.extra;
  }
  f.extra = hi;
  fitCache.set(model, f);
  return f;
}

/** Each handle: its middle, its line (towards the top, out of the thumb side), and its bottom end where the rope leaves. */
export function handlesOf(f: Pick<RopeFit, 'handCentre'>, g: BodyGoal): { at: Vector3; axis: Vector3; end: Vector3 }[] {
  return g.arms.map((a) => {
    const axis = a.axis.clone().normalize();
    const at = a.grip.clone().addScaledVector(axis, f.handCentre);
    return { at, axis, end: at.clone().addScaledVector(axis, -HANDLE.half) };
  });
}

/** The rope's points from the left handle's end to the right's, swung to angle `th` about the line between them. */
export function ropePoints(f: Pick<RopeFit, 'reach' | 'extra'>, ends: [Vector3, Vector3], th: number): Vector3[] {
  const out: Vector3[] = [];
  const n = new Vector3(0, -Math.cos(th), -Math.sin(th));
  const reach = f.reach + f.extra * (0.5 - 0.5 * Math.cos(th));
  const half = ends[0].distanceTo(ends[1]) / 2;
  for (let k = 0; k <= ROPE.points; k++) {
    const phi = -Math.PI / 2 + (Math.PI * k) / ROPE.points;
    // A wide U, flat across the bottom (a squared ellipse), bowing out a little past the hands.
    const sp = Math.sign(Math.sin(phi)) * Math.sqrt(Math.abs(Math.sin(phi))), cp = Math.sqrt(Math.abs(Math.cos(phi)));
    const along = (sp * (1 + (ROPE.bulge / half) * cp) + 1) / 2;
    out.push(ends[0].clone().lerp(ends[1], along).addScaledVector(n, reach * cp));
  }
  return out;
}

export function frameAt(model: HumanModel, t: number): ClipFrame {
  const f = fitJumpRope(model);
  const u = ((t % 1) + 1) % 1;
  const body = goalAt(model, f, u);
  const h = handlesOf(f, body);
  return {
    body,
    props: { jumpRope: { handles: h.map(({ at, axis }) => ({ at, axis })) as [{ at: Vector3; axis: Vector3 }, { at: Vector3; axis: Vector3 }], rope: ropePoints(f, [h[0].end, h[1].end], ropeAngle(u)) } },
  };
}

export const jumpRope: Clip = {
  id: 'ex-jump-rope',
  seconds: 0.6,
  equipment: ['jumpRope'],
  focus: 'legs',
  aspect: 6 / 5,
  phases: [
    { until: HOP.contact, label: 'Landing on the balls of the feet' },
    { until: 1, label: 'Small jump as the rope passes' },
  ],
  fov: 30,
  views: {
    threeQuarter: { azimuth: [[25, 60]], elevation: [4, 18], preferElevation: 10, preferAzimuth: [40] },
    side: { azimuth: [[-10, 10]], elevation: [0, 14], preferElevation: 6, preferAzimuth: [0] },
    front: { azimuth: [[75, 105]], elevation: [4, 20], preferElevation: 10, preferAzimuth: [90] },
  },
  occluders(): Occluder[] {
    return [];
  },
  extent(frame: ClipFrame): Vector3[] {
    const r = frame.props.jumpRope;
    return r ? r.rope.filter((_, k) => k % 4 === 0) : [];
  },
  prepare(model: HumanModel): PreparedClip {
    fitJumpRope(model);
    return { sample: (t: number) => frameAt(model, t) };
  },
};

