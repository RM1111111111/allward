/**
 * Verification for the glute bridge demonstration (see tests/helpers/clipChecks.ts for
 * the checks every clip shares).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, verticesOf } from '../src/features/gym/anim/rig';
import { fitBridge, FEET, gluteBridge, hipBend, liftAt, MAT, PHASES } from '../src/features/gym/anim/clips/gluteBridge';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, lowestPoints, sampleClip, skinner, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, gluteBridge, N);
const skin = skinner(model, frames);
const names = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + sd]);
const handSet = new Set(verticesOf(model, [...names('.L'), ...names('.R')], 0.3));
const footVerts = verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5);
const top = frames.find((f) => f.t >= (PHASES.squeeze + PHASES.up) / 2)!;
const bottom = frames[0];
const meshFrames = [...Array.from({ length: N / 8 }, (_, i) => i * 8), N / 2, Math.round(N * PHASES.squeeze) - 1];
const mid = (s: (typeof frames)[number]['s'], a: string) => s.joints[a + '.L'].clone().add(s.joints[a + '.R']).multiplyScalar(0.5);
const P = model.positions;
const region = (test: (x: number, y: number, z: number) => boolean) =>
  Array.from({ length: model.vertices }, (_, v) => v).filter((v) => test(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]));
const upperBack = region((x, y, z) => Math.abs(x) < 1.8 && y > 4.5 && y < 8.4 && z < 0.2);
const head = region((_x, y, z) => y > 8.9 && z < 0.6);
const glutes = region((x, y, z) => Math.abs(x) < 2.2 && y > 0.4 && y < 3.2 && z < 0);
const low = (w: Float32Array, vs: number[]) => Math.min(...vs.map((v) => w[v * 3 + 1]));

describe('glute bridge clip: contact with the mat', () => {
  test('nothing passes through the mat (the palms and the thumb pad press in no more than the mat gives)', () => {
    for (const i of meshFrames) {
      const { body, hands } = lowestPoints(skin(i), handSet);
      expect(body - MAT.thick).toBeGreaterThan(-0.004);
      expect(hands - MAT.thick).toBeGreaterThan(-0.009);
    }
  });

  test('upper back and head rest on the mat throughout; the glutes rest on it at the bottom', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      expect(low(w, upperBack) - MAT.thick).toBeLessThan(0.006);
      expect(low(w, head) - MAT.thick).toBeLessThan(0.006);
    }
    expect(low(skin(0), glutes) - MAT.thick).toBeLessThan(0.006);
  });

  test('feet stay flat on the mat, hip-width apart, and never slide; hands stay put', () => {
    const a0 = frames[0].s.joints['ankle.L'], h0 = frames[0].s.grips[0];
    for (const { s } of frames) {
      expect(s.joints['ankle.L'].distanceTo(a0)).toBeLessThan(1e-6);
      expect(s.grips[0].distanceTo(h0)).toBeLessThan(0.001);
      expect(Math.abs(s.joints['ankle.L'].x - s.joints['ankle.R'].x - 2 * FEET.half)).toBeLessThan(0.002);
    }
    for (const i of meshFrames) {
      const w = skin(i);
      for (const side of [1, -1]) {
        let lo = Infinity;
        for (const v of footVerts) if (Math.sign(w[v * 3]) === side) lo = Math.min(lo, w[v * 3 + 1]);
        expect(Math.abs(lo - MAT.thick)).toBeLessThan(0.006);
      }
    }
  });

  test('the shoulders pivot on the mat without sliding', () => {
    const z = frames.map((f) => mid(f.s, 'shoulder').z);
    expect(Math.max(...z) - Math.min(...z)).toBeLessThan(0.005);
  });
});

describe('glute bridge clip: body', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('at the top, shoulders, hips and knees make one straight line (not over-arched), shins near vertical', () => {
    expect(Math.abs(hipBend(top.s))).toBeLessThan(3);
    const shin = mid(top.s, 'knee').z - mid(top.s, 'ankle').z;
    expect(Math.abs(shin)).toBeLessThan(0.03);
    // The hips really lift: well over 20 cm from the bottom.
    expect(mid(top.s, 'hip').y - mid(bottom.s, 'hip').y).toBeGreaterThan(0.2);
  });

  test('joints stay within natural ranges', () => {
    for (const { s, f } of frames) {
      for (const i of [0, 1]) {
        expect(s.knee[i]).toBeGreaterThan(90);
        expect(s.knee[i]).toBeLessThan(145);
        expect(s.ankle[i]).toBeLessThan(40);
        expect(s.elbow[i]).toBeLessThan(30);
        expect(s.wristBend[i]).toBeLessThan(30);
        expect(s.wristTwist[i]).toBeLessThan(45);
      }
      // Chin tucked at most ~30°, never thrown back.
      expect(f.body.neck).toBeGreaterThan(-0.15);
      expect(f.body.neck).toBeLessThan(0.55);
      expect(hipBend(s)).toBeGreaterThan(-3);
    }
  });

  test('the fit is done once per figure', () => {
    expect(fitBridge(model)).toBe(fitBridge(model));
  });
});

describe('glute bridge clip: movement', () => {
  test('starts and ends on the mat, so the loop is seamless', () => {
    expect(liftAt(0)).toBe(0);
    expect(liftAt(PHASES.squeeze - 0.001)).toBeGreaterThan(0.99);
    expectSeamless(model, gluteBridge);
  });

  test('moves smoothly: no jumps, snaps or teleporting', () => {
    expect(worstJerk(model, gluteBridge, ['hip.L', 'knee.L', 'shoulder.L', 'head', 'headC'])).toBeLessThan(0.002);
  });

  test('never stops for long: the squeeze keeps creeping up, the rest on the mat is brief', () => {
    expect(longestStill(model, gluteBridge, ['hip.L', 'knee.L'])).toBeLessThan(0.35);
  });

  test('lowers more slowly than it lifts', () => {
    expect(PHASES.down - PHASES.squeeze).toBeGreaterThan(1.3 * (PHASES.up - PHASES.rest));
  });
});

describe('glute bridge clip: camera and highlighting', () => {
  test('every angle keeps the hips, knees and shoulders in clear view', () => {
    const cv = expectGoodCamera(model, gluteBridge);
    // The side view sees the hip line square on.
    expect(Math.abs(Math.cos((cv.views.side.azimuth * Math.PI) / 180))).toBeGreaterThan(0.98);
  });

  test('glutes are the main muscle, hamstrings assist, on real muscle regions', () => {
    const a = EXERCISE_ASSETS['ex-glute-bridge'];
    expect(a.primary).toEqual(['glutes']);
    expect(a.secondary).toEqual(['hamstrings']);
    for (const m of [...a.primary, ...a.secondary]) expect(model.muscles[m]?.index.length).toBeGreaterThan(100);
  });
});
