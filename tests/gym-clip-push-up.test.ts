/**
 * Verification for the push-up demonstration (shared checks in tests/helpers/clipChecks.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, verticesOf } from '../src/features/gym/anim/rig';
import { CHEST_GAP, depthAt, fitPushUp, MAT, PHASES, pushUp, TOES_Z } from '../src/features/gym/anim/clips/pushUp';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, sampleClip, skinner, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, pushUp, N);
const skin = skinner(model, frames);
const bottomIndex = frames.findIndex((f) => f.t >= (PHASES.down + PHASES.bottom) / 2);
const bottom = frames[bottomIndex];
const top = frames[0];
const meshFrames = [...Array.from({ length: N / 8 }, (_, i) => i * 8), bottomIndex];
const handBones = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + sd]);
const handList = Array.from(verticesOf(model, [...handBones('.L'), ...handBones('.R')], 0.3));
const footList = Array.from(verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5));
const handSet = new Set(handList), footSet = new Set(footList);
const P = model.positions;
const region = (test: (x: number, y: number, z: number) => boolean) =>
  Array.from({ length: model.vertices }, (_, v) => v).filter((v) => test(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]));
const shC = R.lm('shoulderC');
const chest = region((x, y, z) => Math.abs(x) < 1.6 && y > shC.y - 2.6 && y < shC.y - 0.4 && z > 0.6);
const head = region((_x, y) => y > 8.6);
const low = (w: Float32Array, vs: number[]) => vs.reduce((m, v) => Math.min(m, w[v * 3 + 1]), Infinity);
const mid = (s: (typeof frames)[number]['s'], a: string) => s.joints[a + '.L'].clone().add(s.joints[a + '.R']).multiplyScalar(0.5);
const lowestOther = (w: Float32Array) => {
  let m = Infinity;
  for (let v = 0; v < model.vertices; v++) if (!handSet.has(v) && !footSet.has(v)) m = Math.min(m, w[v * 3 + 1]);
  return m;
};

describe('push-up: contact with the mat', () => {
  test('palms rest flat on the mat and never slide', () => {
    const h0 = [top.s.grips[0].clone(), top.s.grips[1].clone()];
    for (const { s, f } of frames) {
      for (const i of [0, 1]) {
        expect(s.grips[i].distanceTo(h0[i])).toBeLessThan(0.001);
        expect(f.body.arms[i].hand).toBe('flat');
      }
    }
    for (const i of meshFrames) {
      const w = skin(i);
      for (const side of [1, -1]) {
        const lo = low(w, handList.filter((v) => Math.sign(w[v * 3]) === side));
        expect(Math.abs(lo - MAT.thick)).toBeLessThan(0.004);
      }
    }
  });

  test('the toes stay tucked on the mat at one place: the body pivots about them', () => {
    const t0 = mid(top.s, 'toe');
    expect(Math.abs(t0.z - TOES_Z)).toBeLessThan(0.002);
    for (const { s } of frames) expect(mid(s, 'toe').distanceTo(t0)).toBeLessThan(0.003);
    for (const i of meshFrames) expect(Math.abs(low(skin(i), footList) - MAT.thick)).toBeLessThan(0.004);
  });

  test('only the hands and toes touch: knees, thighs, chest and face stay off the mat', () => {
    for (const i of meshFrames) expect(lowestOther(skin(i)) - MAT.thick).toBeGreaterThan(0.01);
  });

  test('at the bottom the chest is a few centimetres from the mat, the face a little higher', () => {
    const w = skin(bottomIndex);
    expect(Math.abs(low(w, chest) - MAT.thick - CHEST_GAP)).toBeLessThan(0.006);
    expect(low(w, head) - MAT.thick).toBeGreaterThan(CHEST_GAP);
    expect(low(w, head) - MAT.thick).toBeLessThan(0.12);
  });
});

describe('push-up: body', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('the body stays one straight line from shoulders to ankles (no sagging hips, no pike)', () => {
    for (const { s } of frames) {
      const sh = mid(s, 'shoulder'), an = mid(s, 'ankle'), hp = mid(s, 'hip');
      const d = an.clone().sub(sh).normalize(), v = hp.clone().sub(sh);
      const off = v.sub(d.multiplyScalar(v.dot(d)));
      expect(off.length()).toBeLessThan(0.02);
      for (const i of [0, 1]) expect(s.knee[i]).toBeLessThan(6);
    }
  });

  test('hands sit just outside and under the shoulders at the top; arms straight but not locked', () => {
    for (const i of [0, 1]) {
      const sh = top.s.joints[i === 0 ? 'shoulder.L' : 'shoulder.R'], g = top.s.grips[i];
      expect(Math.abs(g.x) - Math.abs(sh.x)).toBeGreaterThan(0.03);
      expect(Math.abs(g.x) - Math.abs(sh.x)).toBeLessThan(0.12);
      expect(Math.abs(g.z - sh.z)).toBeLessThan(0.08);
      expect(top.s.elbow[i]).toBeGreaterThan(4);
      expect(top.s.elbow[i]).toBeLessThan(12);
    }
  });

  test('the elbows bend back at about 45° from the body, not flared straight out', () => {
    for (const i of [0, 1]) {
      const ua = bottom.s.joints[i === 0 ? 'elbow.L' : 'elbow.R'].clone().sub(bottom.s.joints[i === 0 ? 'shoulder.L' : 'shoulder.R']);
      const flare = (Math.atan2(Math.abs(ua.x), -ua.z) * 180) / Math.PI;
      expect(flare).toBeGreaterThan(30);
      expect(flare).toBeLessThan(55);
      // Out to the sides, not inwards over the body.
      expect(Math.sign(ua.x)).toBe(i === 0 ? 1 : -1);
    }
  });

  test('joints stay within natural ranges', () => {
    for (const { s } of frames) {
      for (const i of [0, 1]) {
        expect(s.elbow[i]).toBeLessThan(150);
        // A flat palm under a near-vertical forearm: the wrist bent back about 90°, never more than 105°.
        expect(s.wristBend[i]).toBeLessThan(105);
        expect(s.wristTwist[i]).toBeLessThan(75);
        expect(s.ankle[i]).toBeLessThan(35);
      }
    }
    expect(bottom.s.elbow[0]).toBeGreaterThan(110);
  });

  test('the shoulders travel straight down and up, over the hands', () => {
    const zs = frames.map((f) => mid(f.s, 'shoulder').z);
    expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(0.08);
    expect(mid(top.s, 'shoulder').y - mid(bottom.s, 'shoulder').y).toBeGreaterThan(0.3);
  });

  test('the fit is done once per figure', () => {
    expect(fitPushUp(model)).toBe(fitPushUp(model));
    // The body tips about the toes: higher at the top, near level at the bottom.
    const f = fitPushUp(model);
    expect(f.top).toBeGreaterThan(f.bottom);
    expect(new Vector3(0, 1, 0).dot(mid(top.s, 'shoulder'))).toBeGreaterThan(0.45);
  });
});

describe('push-up: movement', () => {
  test('starts and ends at the top, so the loop is seamless', () => {
    expect(depthAt(0)).toBe(0);
    expect(depthAt(PHASES.bottom - 0.001)).toBeGreaterThan(0.97);
    expectSeamless(model, pushUp);
  });

  test('moves smoothly: no jumps, snaps or teleporting', () => {
    expect(worstJerk(model, pushUp, ['shoulder.L', 'elbow.L', 'hip.L', 'headC'])).toBeLessThan(0.002);
  });

  test('never stops for long', () => {
    expect(longestStill(model, pushUp, ['shoulder.L', 'elbow.L'])).toBeLessThan(0.3);
  });

  test('lowers more slowly than it pushes up', () => {
    expect(PHASES.down - PHASES.top).toBeGreaterThan(1.15 * (PHASES.up - PHASES.bottom));
  });
});

describe('push-up: camera and highlighting', () => {
  test('every angle keeps the arms, trunk and legs in clear view', () => {
    expectGoodCamera(model, pushUp);
  });

  test('chest is the main muscle; triceps, front shoulders and abs assist, on real muscle regions', () => {
    const a = EXERCISE_ASSETS['ex-pushup'];
    expect(a.status).toBe('verified');
    expect(a.primary).toEqual(['chest']);
    expect(a.secondary).toEqual(['triceps', 'frontDelts', 'abs']);
    for (const m of [...a.primary, ...a.secondary]) expect(model.muscles[m]?.index.length).toBeGreaterThan(100);
  });
});
