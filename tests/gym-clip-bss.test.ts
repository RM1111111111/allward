/**
 * Verification for the Bulgarian split squat demonstration (shared checks in
 * tests/helpers/clipChecks.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, verticesOf } from '../src/features/gym/anim/rig';
import {
  balancePoint, BOTTOM, bulgarianSplitSquat, depthAt, fitSplitSquat, FRONT, PHASES, systemCentre,
} from '../src/features/gym/anim/clips/bulgarianSplitSquat';
import { DUMBBELL } from '../src/features/gym/anim/clips/dumbbellCurl';
import { BENCH } from '../src/features/gym/anim/clips/dumbbellRow';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, sampleClip, skinner, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, bulgarianSplitSquat, N);
const skin = skinner(model, frames);
const f = fitSplitSquat(model);
const top = frames[0];
const bottomIndex = frames.reduce((best, x, i) => (x.f.body.pelvis.y < frames[best].f.body.pelvis.y ? i : best), 0);
const bottom = frames[bottomIndex];
const meshFrames = [...Array.from({ length: N / 8 }, (_, i) => i * 8), bottomIndex];
const mid = (s: (typeof frames)[number]['s'], a: string) => s.joints[a + '.L'].clone().add(s.joints[a + '.R']).multiplyScalar(0.5);
const deg = (r: number) => (r * 180) / Math.PI;
const trunkLean = (s: (typeof frames)[number]['s']) => {
  const t = mid(s, 'shoulder').sub(mid(s, 'hip'));
  return deg(Math.atan2(t.z, t.y));
};
const onPad = (x: number, z: number) => Math.abs(x - f.bench.x) < f.bench.width / 2 && z > f.bench.z0 && z < f.bench.z1;
const handBones = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + sd]);
const handSet = new Set(Array.from(verticesOf(model, [...handBones('.L'), ...handBones('.R')], 0.05)));
const backFoot = Array.from(verticesOf(model, [R.bone['foot.R']], 0.5));
const frontFootVerts = Array.from(verticesOf(model, [R.bone['foot.L']], 0.5));
const kneeY = R.lm('knee.R').y;
const backKnee: number[] = [];
for (let v = 0; v < model.vertices; v++) {
  if (model.positions[v * 3] < -0.2 && Math.abs(model.positions[v * 3 + 1] - kneeY) < 0.7 && model.positions[v * 3 + 2] > 0) backKnee.push(v);
}

/** How far a point is inside the convex hull of points (on the floor plan); negative outside. */
function insideBy(p: Vector3, pts: Vector3[]): number {
  const q = pts.map((v) => [v.x, v.z]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: number[][] = [], upper: number[][] = [];
  for (const v of q) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], v) <= 0) lower.pop(); lower.push(v); }
  for (const v of [...q].reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], v) <= 0) upper.pop(); upper.push(v); }
  const hull = lower.slice(0, -1).concat(upper.slice(0, -1));
  let m = Infinity;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    m = Math.min(m, cross(a, b, [p.x, p.z]) / Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return m;
}

/** How far a point is outside one of a dumbbell's heads (negative inside it). */
function outsideHeads(p: Vector3, at: Vector3, axis: Vector3): number {
  const h = DUMBBELL.headW / 2;
  let best = Infinity;
  for (const s of [-1, 1]) {
    const d = p.clone().sub(at.clone().addScaledVector(axis, s * (DUMBBELL.handle / 2 + h)));
    const a = Math.abs(d.dot(axis)), r = d.addScaledVector(axis, -d.dot(axis)).length();
    best = Math.min(best, a <= h ? r - DUMBBELL.headR : r <= DUMBBELL.headR ? a - h : Math.hypot(r - DUMBBELL.headR, a - h));
  }
  return best;
}

describe('Bulgarian split squat: contact with the bench and the floor', () => {
  test('the top of the back foot rests on the pad by its skin, and the foot stays put', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      let low = Infinity, touching = 0;
      for (const v of backFoot) {
        const y = w[v * 3 + 1];
        if (!onPad(w[v * 3], w[v * 3 + 2])) continue;
        low = Math.min(low, y);
        if (Math.abs(y - BENCH.top) < 0.005) touching++;
      }
      expect(Math.abs(low - BENCH.top)).toBeLessThan(0.003);
      expect(touching).toBeGreaterThan(10);
      expect(frames[i].s.joints['ankle.R'].distanceTo(f.ankle)).toBeLessThan(0.001);
    }
  });

  test('the front foot stays planted flat on the floor, a long step in front of the bench', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      let low = Infinity, touching = 0;
      for (const v of frontFootVerts) {
        low = Math.min(low, w[v * 3 + 1]);
        if (w[v * 3 + 1] < 0.005) touching++;
      }
      expect(Math.abs(low)).toBeLessThan(0.006);
      expect(touching).toBeGreaterThan(20);
    }
    for (const { f: fr } of frames) expect(fr.body.legs[0].sole.distanceTo(new Vector3(FRONT.x, 0, 0))).toBeLessThan(1e-9);
    // Not standing too close to the bench: the front heel well clear of its end.
    expect(top.s.joints['heel.L'].z - f.bench.z1).toBeGreaterThan(0.4);
  });

  test('nothing sinks into the pad or the floor', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      for (let v = 0; v < model.vertices; v++) {
        const x = w[v * 3], y = w[v * 3 + 1], z = w[v * 3 + 2];
        expect(y).toBeGreaterThan(-0.006);
        if (onPad(x, z) && y < BENCH.top - 0.001) expect(BENCH.top - y > 0.08 ? 'under the pad' : 'in the pad').toBe('under the pad');
      }
    }
  });
});

describe('Bulgarian split squat: body', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('balanced: the weight (with the dumbbells) mostly over the front foot, well inside where the feet touch', () => {
    for (const { s, f: fr } of frames) {
      const bells = fr.props.dumbbells!.map((d) => d.at);
      const c = systemCentre(s, bells), b = balancePoint(s, f.ankle);
      expect(Math.hypot(c.x - b.x, c.z - b.z)).toBeLessThan(0.01);
    }
    for (const i of meshFrames) {
      const w = skin(i), contacts: Vector3[] = [];
      for (let v = 0; v < model.vertices; v++) {
        const x = w[v * 3], y = w[v * 3 + 1], z = w[v * 3 + 2];
        if ((onPad(x, z) && Math.abs(y - BENCH.top) < 0.005) || y < 0.005) contacts.push(new Vector3(x, y, z));
      }
      const bells = frames[i].f.props.dumbbells!.map((d) => d.at);
      expect(insideBy(systemCentre(frames[i].s, bells), contacts)).toBeGreaterThan(0.015);
    }
  });

  test('the bottom: front thigh about level, back knee just off the floor', () => {
    const s = bottom.s;
    const thigh = deg(Math.asin((s.joints['hip.L'].y - s.joints['knee.L'].y) / R.len.thigh));
    expect(thigh).toBeGreaterThan(0);
    expect(thigh).toBeLessThan(10);
    let low = Infinity;
    const w = skin(bottomIndex);
    for (const v of backKnee) low = Math.min(low, w[v * 3 + 1]);
    expect(low).toBeGreaterThan(BOTTOM.kneeClear - 0.01);
    expect(low).toBeLessThan(0.1);
    // The hips go straight down rather than forward: the back thigh ends close to vertical.
    const back = s.joints['knee.R'].clone().sub(s.joints['hip.R']);
    expect(deg(Math.atan2(Math.abs(back.z), -back.y))).toBeLessThan(30);
  });

  test('the top: standing tall on a soft front knee', () => {
    expect(top.s.knee[0]).toBeLessThan(15);
    expect(Math.abs(trunkLean(top.s))).toBeLessThan(10);
  });

  test('the front knee tracks over the toes and does not run past them', () => {
    for (const { s } of frames) {
      expect(s.joints['knee.L'].x - s.joints['ankle.L'].x).toBeGreaterThan(-0.005);
      expect(s.joints['knee.L'].z - s.joints['toe.L'].z).toBeLessThan(0.02);
    }
  });

  test('a slight forward lean, a flat back and the head in line', () => {
    for (const { s, f: fr } of frames) {
      const lean = trunkLean(s);
      expect(lean).toBeGreaterThan(0);
      expect(lean).toBeLessThan(32);
      expect(fr.body.spine).toEqual([0, 0, 0, 0.02, 0.03]);
      expect(fr.body.neck).toBeLessThanOrEqual(0);
      expect(fr.body.neck).toBeGreaterThan(-0.2);
    }
  });

  test('arms hang straight, the dumbbells straight down from the shoulders', () => {
    for (const { s } of frames) {
      for (const [i, sd] of [[0, '.L'], [1, '.R']] as const) {
        expect(s.elbow[i]).toBeLessThan(10);
        expect(Math.abs(s.joints['wrist' + sd].z - s.joints['shoulder' + sd].z)).toBeLessThan(0.07);
      }
    }
  });

  test('joints stay within natural ranges', () => {
    for (const { s } of frames) {
      expect(s.knee[0]).toBeLessThan(125);
      expect(s.knee[1]).toBeLessThan(140);
      expect(s.ankle[0]).toBeLessThan(40);
      expect(s.ankle[1]).toBeLessThan(65);
      for (const i of [0, 1]) expect(s.wristBend[i]).toBeLessThan(20);
    }
  });

  test('the fit is done once per figure', () => {
    expect(fitSplitSquat(model)).toBe(fitSplitSquat(model));
  });
});

describe('Bulgarian split squat: the dumbbells', () => {
  test('one in each hand, neutral grip (palms in), centred in the hand', () => {
    for (const { s, f: fr } of frames) {
      for (const i of [0, 1]) {
        const d = fr.props.dumbbells![i];
        expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.002);
        expect(d.axis.z).toBeCloseTo(1, 6);
        expect(d.at.distanceTo(s.grips[i])).toBeLessThan(0.1);
      }
    }
  });

  test('never pass into the body and stay off the floor', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      for (const d of frames[i].f.props.dumbbells!) {
        let clear = Infinity;
        for (let v = 0; v < model.vertices; v++) {
          if (handSet.has(v)) continue;
          clear = Math.min(clear, outsideHeads(new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]), d.at, d.axis));
        }
        expect(clear).toBeGreaterThan(0.01);
        expect(d.at.y - DUMBBELL.headR).toBeGreaterThan(0.1);
      }
    }
  });
});

describe('Bulgarian split squat: movement', () => {
  test('starts and ends standing tall, so the loop is seamless', () => {
    expect(depthAt(0)).toBe(0);
    expect(depthAt(1)).toBe(0);
    expect(depthAt((PHASES.down + PHASES.bottom) / 2)).toBeGreaterThan(0.98);
    expectSeamless(model, bulgarianSplitSquat);
  });

  test('moves smoothly: no jumps, snaps or teleporting', () => {
    expect(worstJerk(model, bulgarianSplitSquat, ['hip.L', 'knee.L', 'knee.R', 'shoulder.L', 'headC', 'wrist.L'])).toBeLessThan(0.002);
  });

  test('never stops for long', () => {
    expect(longestStill(model, bulgarianSplitSquat, ['hip.L', 'shoulder.L'])).toBeLessThan(0.35);
  });

  test('lowers more slowly than it rises', () => {
    expect(PHASES.down - PHASES.top).toBeGreaterThan(PHASES.up - PHASES.bottom);
  });
});

describe('Bulgarian split squat: camera and highlighting', () => {
  test('every angle keeps the front leg, the back knee and the bench foot in clear view', () => {
    expectGoodCamera(model, bulgarianSplitSquat);
  });

  test('quads and glutes work, adductors and hamstrings assist, on the front (left) leg', () => {
    expect(bulgarianSplitSquat.side).toBe(1);
    const a = EXERCISE_ASSETS['ex-bss'];
    expect(a.status).toBe('verified');
    expect(a.primary).toEqual(['quads', 'glutes']);
    expect(a.secondary).toEqual(['adductors', 'hamstrings']);
    for (const m of [...a.primary, ...a.secondary]) expect(model.muscles[m]?.index.length).toBeGreaterThan(100);
  });
});
