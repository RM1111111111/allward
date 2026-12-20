/**
 * Verification for the one-arm dumbbell row demonstration (shared checks in tests/helpers/clipChecks.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, verticesOf } from '../src/features/gym/anim/rig';
import { maskOf } from '../src/features/gym/anim/bodyMaterial';
import { DUMBBELL } from '../src/features/gym/anim/clips/dumbbellCurl';
import { BENCH, dumbbellRow, fitRow, PHASES, pullAt, systemCentre } from '../src/features/gym/anim/clips/dumbbellRow';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, sampleClip, skinner, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, dumbbellRow, N);
const skin = skinner(model, frames);
const f = fitRow(model);
const bench = f.bench;
const hang = frames[0];
const topIndex = frames.findIndex((fr) => fr.t >= (PHASES.up + PHASES.squeeze) / 2);
const top = frames[topIndex];
const meshFrames = [...Array.from({ length: N / 8 }, (_, i) => i * 8), topIndex];
const P = model.positions;
const handBones = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + sd]);
const gripHand = new Set(Array.from(verticesOf(model, handBones('.L'), 0.05)));
const flatHand = Array.from(verticesOf(model, handBones('.R'), 0.3));
const standingFoot = Array.from(verticesOf(model, [R.bone['foot.L']], 0.5));
const kneeY = R.lm('knee.R').y;
const benchKnee = Array.from({ length: model.vertices }, (_, v) => v).filter((v) => P[v * 3] < -0.2 && Math.abs(P[v * 3 + 1] - kneeY) < 0.7);
const low = (w: Float32Array, vs: number[]) => vs.reduce((m, v) => Math.min(m, w[v * 3 + 1]), Infinity);
const onPad = (x: number, z: number) => Math.abs(x - bench.x) < bench.width / 2 && z > bench.z0 && z < bench.z1;
const mid = (s: (typeof frames)[number]['s'], a: string) => s.joints[a + '.L'].clone().add(s.joints[a + '.R']).multiplyScalar(0.5);
const bell = (fr: (typeof frames)[number]) => fr.f.props.dumbbells![0];

/** Signed distance (m) of a point inside the convex outline of these points, seen from above (negative outside). */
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

/** How far a point is outside one of the dumbbell's heads (negative inside it). */
function outsideHeads(p: Vector3, at: Vector3, axis: Vector3): number {
  const h = DUMBBELL.headW / 2;
  let best = Infinity;
  for (const s of [-1, 1]) {
    const d = p.clone().sub(at.clone().addScaledVector(axis, s * (DUMBBELL.handle / 2 + h)));
    const a = Math.abs(d.dot(axis)), r = d.addScaledVector(axis, -d.dot(axis)).length();
    const dist = a <= h ? r - DUMBBELL.headR : r <= DUMBBELL.headR ? a - h : Math.hypot(r - DUMBBELL.headR, a - h);
    best = Math.min(best, dist);
  }
  return best;
}

describe('dumbbell row: contact with the bench and the floor', () => {
  test('the right knee rests on the pad by its skin, and stays put', () => {
    const k0 = hang.s.joints['knee.R'].clone();
    for (const { s } of frames) expect(s.joints['knee.R'].distanceTo(k0)).toBeLessThan(0.001);
    expect(onPad(k0.x, k0.z)).toBe(true);
    for (const i of meshFrames) expect(Math.abs(low(skin(i), benchKnee) - BENCH.top)).toBeLessThan(0.004);
    expect(hang.s.knee[1]).toBeGreaterThan(80);
    expect(hang.s.knee[1]).toBeLessThan(100);
  });

  test('the right palm lies flat on the pad under the shoulder and never slides', () => {
    const g0 = hang.s.grips[1].clone();
    for (const { s, f: fr } of frames) {
      expect(s.grips[1].distanceTo(g0)).toBeLessThan(0.001);
      expect(fr.body.arms[1].hand).toBe('flat');
    }
    expect(onPad(g0.x, g0.z)).toBe(true);
    const sh = hang.s.joints['shoulder.R'];
    expect(Math.abs(g0.x - sh.x)).toBeLessThan(0.05);
    expect(g0.z - sh.z).toBeGreaterThan(0);
    expect(g0.z - sh.z).toBeLessThan(0.1);
    for (const i of meshFrames) expect(Math.abs(low(skin(i), flatHand) - BENCH.top)).toBeLessThan(0.004);
  });

  test('the left foot stays planted flat on the floor, out to the side', () => {
    const a0 = hang.s.joints['ankle.L'].clone();
    for (const { s } of frames) expect(s.joints['ankle.L'].distanceTo(a0)).toBeLessThan(0.001);
    for (const i of meshFrames) expect(Math.abs(low(skin(i), standingFoot))).toBeLessThan(0.006);
    expect(a0.x - hang.s.joints['hip.L'].x).toBeGreaterThan(0.12);
    expect(a0.x - (bench.x + bench.width / 2)).toBeGreaterThan(0.25);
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

describe('dumbbell row: body', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('balanced over the knee, hand and foot: the weight (with the dumbbell) stays well inside where they touch', () => {
    for (const i of meshFrames) {
      // Where the skin actually touches: the right knee and shin and the right hand on the pad, the left foot on the floor.
      const w = skin(i), contacts: Vector3[] = [];
      for (let v = 0; v < model.vertices; v++) {
        const x = w[v * 3], y = w[v * 3 + 1], z = w[v * 3 + 2];
        if ((onPad(x, z) && Math.abs(y - BENCH.top) < 0.005) || y < 0.005) contacts.push(new Vector3(x, y, z));
      }
      expect(contacts.filter((c) => c.y > 0.2).length).toBeGreaterThan(20);
      expect(contacts.filter((c) => c.y < 0.2).length).toBeGreaterThan(20);
      expect(insideBy(systemCentre(frames[i].s, bell(frames[i]).at), contacts)).toBeGreaterThan(0.04);
    }
  });

  test('the back is flat and close to level, and the trunk does not twist or move', () => {
    const hips0 = mid(hang.s, 'hip'), shR0 = hang.s.joints['shoulder.R'];
    for (const { s, f: fr } of frames) {
      expect(Math.max(...fr.body.spine.map(Math.abs))).toBeLessThan(0.05);
      const hips = mid(s, 'hip'), sh = mid(s, 'shoulder');
      const rise = (Math.atan2(sh.y - hips.y, sh.z - hips.z) * 180) / Math.PI;
      expect(rise).toBeGreaterThan(5);
      expect(rise).toBeLessThan(25);
      expect(hips.distanceTo(hips0)).toBeLessThan(0.001);
      // The supporting shoulder holds still; the working one draws back with the blade only.
      expect(s.joints['shoulder.R'].distanceTo(shR0)).toBeLessThan(0.003);
      expect(Math.abs(s.joints['shoulder.L'].y - s.joints['shoulder.R'].y)).toBeLessThan(0.06);
    }
  });

  test('the head stays in line with the back', () => {
    for (const { s } of [hang, top]) {
      const hips = mid(s, 'hip'), sh = mid(s, 'shoulder');
      const line = sh.clone().sub(hips).normalize();
      const v = s.joints.headC.clone().sub(sh);
      expect(v.clone().sub(line.clone().multiplyScalar(v.dot(line))).length()).toBeLessThan(0.1);
    }
  });

  test('the working arm hangs almost straight, then the elbow drives up past the back, close to the body', () => {
    expect(hang.s.elbow[0]).toBeGreaterThan(2);
    expect(hang.s.elbow[0]).toBeLessThan(12);
    expect(top.s.elbow[0]).toBeGreaterThan(95);
    expect(top.s.elbow[0]).toBeLessThan(125);
    expect(top.s.joints['elbow.L'].y).toBeGreaterThan(top.s.joints['shoulder.L'].y + 0.05);
    for (const { s } of frames) expect(Math.abs(s.joints['elbow.L'].x - s.joints['shoulder.L'].x)).toBeLessThan(0.08);
    // The hand hangs under the shoulder and finishes beside the waist, closer to the hips.
    expect(Math.abs(hang.s.grips[0].z - hang.s.joints['shoulder.L'].z)).toBeLessThan(0.04);
    expect(top.s.grips[0].z).toBeLessThan(hang.s.grips[0].z - 0.15);
    expect(top.s.grips[0].y - hang.s.grips[0].y).toBeGreaterThan(0.3);
  });

  test('the elbow bends steadily through the pull: no overshoot', () => {
    const pull = frames.filter((fr) => fr.t <= (PHASES.up + PHASES.squeeze) / 2);
    for (let i = 1; i < pull.length; i++) expect(pull[i].s.elbow[0]).toBeGreaterThanOrEqual(pull[i - 1].s.elbow[0] - 0.2);
  });

  test('the supporting arm stays braced, the standing knee soft', () => {
    for (const { s } of frames) {
      expect(s.elbow[1]).toBeGreaterThan(5);
      expect(s.elbow[1]).toBeLessThan(15);
      expect(s.knee[0]).toBeGreaterThan(5);
      expect(s.knee[0]).toBeLessThan(25);
    }
  });

  test('joints stay within natural ranges', () => {
    for (const { s } of frames) {
      // The dumbbell hand keeps a straight wrist; the flat hand bends back under the arm.
      expect(s.wristBend[0]).toBeLessThan(20);
      expect(s.wristTwist[0]).toBeLessThan(45);
      expect(s.wristBend[1]).toBeLessThan(105);
      expect(s.wristTwist[1]).toBeLessThan(75);
      expect(s.elbow[0]).toBeLessThan(130);
      expect(s.ankle[0]).toBeLessThan(35);
    }
  });

  test('the fit is done once per figure', () => {
    expect(fitRow(model)).toBe(fitRow(model));
  });
});

describe('dumbbell row: the dumbbell', () => {
  test('one dumbbell, held in the left hand with a neutral grip (handle along the body)', () => {
    for (const fr of frames) {
      const d = fr.f.props.dumbbells!;
      expect(d).toHaveLength(1);
      expect(Math.abs(d[0].axis.z)).toBeGreaterThan(0.99);
      expect(fr.s.grips[0].distanceTo(fr.f.body.arms[0].grip)).toBeLessThan(0.002);
      expect(d[0].at.distanceTo(fr.s.grips[0])).toBeLessThan(0.1);
    }
  });

  test('clears the body, the bench and the floor all the way', () => {
    for (const i of meshFrames) {
      const w = skin(i), d = bell(frames[i]);
      let clear = Infinity;
      for (let v = 0; v < model.vertices; v++) {
        if (gripHand.has(v)) continue;
        clear = Math.min(clear, outsideHeads(new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]), d.at, d.axis));
      }
      expect(clear).toBeGreaterThan(0.01);
      expect(d.at.x - DUMBBELL.headR - (bench.x + bench.width / 2)).toBeGreaterThan(0.1);
      expect(d.at.y - DUMBBELL.headR).toBeGreaterThan(0.2);
    }
  });
});

describe('dumbbell row: movement', () => {
  test('starts and ends with the arm hanging, so the loop is seamless', () => {
    expect(pullAt(0)).toBe(0);
    expect(pullAt(PHASES.squeeze - 0.001)).toBeGreaterThan(0.97);
    expectSeamless(model, dumbbellRow);
  });

  test('moves smoothly: no jumps, snaps or teleporting', () => {
    expect(worstJerk(model, dumbbellRow, ['shoulder.L', 'elbow.L', 'wrist.L', 'headC'])).toBeLessThan(0.002);
  });

  test('never stops for long', () => {
    expect(longestStill(model, dumbbellRow, ['elbow.L', 'wrist.L'])).toBeLessThan(0.3);
  });

  test('lowers more slowly than it pulls', () => {
    expect(PHASES.down - PHASES.squeeze).toBeGreaterThan(1.3 * (PHASES.up - PHASES.hang));
  });
});

describe('dumbbell row: camera and highlighting', () => {
  test('every angle keeps the working arm, back and supports in clear view', () => {
    expectGoodCamera(model, dumbbellRow);
  });

  test('lats and upper back are the main muscles, on the working side only; rear shoulder and biceps assist', () => {
    const a = EXERCISE_ASSETS['ex-db-row'];
    expect(a.status).toBe('verified');
    expect(a.primary).toEqual(['lats', 'upperBack']);
    expect(a.secondary).toEqual(['rearDelts', 'biceps']);
    expect(dumbbellRow.side).toBe(1);
    for (const m of [...a.primary, ...a.secondary]) expect(model.muscles[m]?.index.length).toBeGreaterThan(100);
    const mask = maskOf(model, [...a.primary, ...a.secondary], dumbbellRow.side);
    let left = 0, right = 0;
    for (let v = 0; v < model.vertices; v++) { if (P[v * 3] > 0.5) left += mask[v]; else if (P[v * 3] < -0.5) right += mask[v]; }
    expect(left).toBeGreaterThan(200);
    expect(right).toBe(0);
  });
});
