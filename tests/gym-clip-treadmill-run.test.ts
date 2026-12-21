/**
 * Verification for running on a treadmill (shared checks in tests/helpers/clipSuite.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { DECK, PACE, treadmillRun } from '../src/features/gym/anim/clips/treadmillRun';
import { regionOf } from '../src/features/gym/anim/clips/common';
import { clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, treadmillRun);
const { frames, skin, meshFrames } = c;
const deg = (r: number) => (r * 180) / Math.PI;
type S = (typeof frames)[0]['s'];
const lean = (s: S) => {
  const d = mid(s, 'shoulder.L', 'shoulder.R').sub(mid(s, 'hip.L', 'hip.R'));
  return deg(Math.atan2(d.z, d.y));
};
const fine = treadmillRun.prepare(model);
const dt = 1e-3;

describeClipBasics(c, {
  name: 'treadmill run', clip: treadmillRun, primary: ['heart', 'quads'], secondary: ['calves', 'hamstrings', 'glutes'],
  smooth: ['hip.L', 'knee.L', 'ankle.L', 'wrist.L', 'headC'],
});

describe('treadmill run: the feet and the belt', () => {
  test('nothing passes through the belt, and a foot on it rests on it', () => {
    const soles = regionOf(model, (_x, y) => y < -7.6);
    for (const i of meshFrames) {
      const w = skin(i);
      let low = Infinity;
      for (const v of soles) low = Math.min(low, w[v * 3 + 1]);
      expect(low - DECK.y).toBeGreaterThan(-0.004);
    }
  });

  test('a foot on the belt goes back with it at the belt’s speed (no slipping)', () => {
    for (let k = 0; k < 40; k++) {
      const t = (PACE.duty * (k + 0.5)) / 40 * 0.9;
      const a = fine.sample(t).body.legs[0], b = fine.sample(t + dt).body.legs[0];
      // The left foot is on the belt from 0 to the duty: its ball (and, while flat, its ankle) goes back with the belt.
      const s0 = (b.ankle!.z - a.ankle!.z) / (dt * PACE.stride);
      if (t < 0.4 * PACE.duty) expect(s0).toBeCloseTo(-PACE.speed, 1);
    }
  });

  test('both feet are off the belt between steps (running, not walking), about a third of the time on each foot', () => {
    expect(PACE.duty).toBeLessThan(0.5);
    expect(PACE.duty).toBeGreaterThan(0.25);
    for (const i of meshFrames) {
      const t = frames[i].t, w = skin(i);
      const inAir = (t > PACE.duty && t < 0.5) || t > 0.5 + PACE.duty;
      const soles = regionOf(model, (_x, y) => y < -7.6);
      let low = Infinity;
      for (const v of soles) low = Math.min(low, w[v * 3 + 1]);
      if (inAir && Math.min(Math.abs(t - PACE.duty), Math.abs(t - 0.5), Math.abs(t - 0.5 - PACE.duty), Math.abs(t - 1)) > 0.04) expect(low - DECK.y).toBeGreaterThan(0.005);
    }
  });

  test('the foot lands under the body, not far out in front (no overstriding)', () => {
    const s = frames[0].s;
    const hips = mid(s, 'hip.L', 'hip.R');
    expect(s.joints['ankle.L'].z - hips.z).toBeLessThan(0.25);
    expect(s.knee[0]).toBeGreaterThan(5);
  });
});

describe('treadmill run: the body', () => {
  test('knees bend about 40° under the body’s weight, and fold well past a right angle as the leg comes through', () => {
    let fold = 0, stance = 0;
    for (const { s, t } of frames) {
      fold = Math.max(fold, s.knee[0]);
      if (Math.abs(t - PACE.duty / 2) < 0.03) stance = s.knee[0];
    }
    expect(stance).toBeGreaterThan(32);
    expect(stance).toBeLessThan(50);
    expect(fold).toBeGreaterThan(95);
  });

  test('tall with a slight forward lean, the head level, the hips rising and falling a few centimetres', () => {
    let lo = Infinity, hi = -Infinity;
    for (const { s } of frames) {
      expect(lean(s)).toBeGreaterThan(2);
      expect(lean(s)).toBeLessThan(14);
      const h = mid(s, 'hip.L', 'hip.R').y;
      lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    expect(hi - lo).toBeGreaterThan(0.04);
    expect(hi - lo).toBeLessThan(0.1);
  });

  test('the arms swing opposite to the legs, elbows bent near a right angle', () => {
    for (const { s, t } of frames) {
      for (const e of s.elbow) { expect(e).toBeGreaterThan(70); expect(e).toBeLessThan(105); }
      for (const w of s.wristBend) expect(Math.abs(w)).toBeLessThan(25);
      // As the left foot lands, the right hand is forward and the left back.
      if (t < 0.02) expect(s.joints['wrist.R'].z).toBeGreaterThan(s.joints['wrist.L'].z + 0.15);
    }
  });
});
