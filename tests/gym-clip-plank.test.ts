/**
 * Verification for the forearm plank (shared checks in tests/helpers/clipSuite.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, verticesOf } from '../src/features/gym/anim/rig';
import { MAT, plank } from '../src/features/gym/anim/clips/plank';
import { angleDeg, clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const R = rigOf(model);
const c = clipContext(model, plank);
const { frames, skin, meshFrames } = c;
const forearms = Array.from(verticesOf(model, ['forearm.L', 'forearm.R', 'forearmTwist.L', 'forearmTwist.R'].map((b) => R.bone[b]), 0.5));
const feet = Array.from(verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5));
const lowestOf = (w: Float32Array, vs: number[]) => vs.reduce((m, v) => Math.min(m, w[v * 3 + 1]), Infinity);

describeClipBasics(c, {
  name: 'plank', clip: plank, primary: ['abs'], secondary: ['obliques', 'frontDelts', 'glutes'],
  smooth: ['shoulder.L', 'hip.L', 'headC'],
  // A hold: the body is meant to stay put; only the breath moves it.
  stillLimit: plank.seconds,
});

describe('plank: the hold', () => {
  test('one straight line from shoulders through hips to ankles (no sagging, no piking)', () => {
    for (const { s } of frames) {
      const sh = mid(s, 'shoulder.L', 'shoulder.R'), hip = mid(s, 'hip.L', 'hip.R'), ank = mid(s, 'ankle.L', 'ankle.R');
      expect(angleDeg(hip.clone().sub(sh), ank.clone().sub(hip))).toBeLessThan(8);
      // The body slopes gently from the shoulders down to the heels.
      expect(sh.y).toBeGreaterThan(ank.y);
    }
  });

  test('elbows straight under the shoulders, upper arms upright, forearms forward', () => {
    for (const { s } of frames) {
      for (const sd of ['.L', '.R']) {
        const sh = s.joints['shoulder' + sd], el = s.joints['elbow' + sd], wr = s.joints['wrist' + sd];
        expect(Math.abs(sh.z - el.z)).toBeLessThan(0.03);
        expect(wr.z).toBeGreaterThan(el.z + 0.2);
      }
      expect(s.elbow[0]).toBeGreaterThan(80);
      expect(s.elbow[0]).toBeLessThan(100);
    }
  });

  test('rests on the forearms and toes: both on the mat, never through it', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      expect(Math.abs(lowestOf(w, forearms) - MAT.thick)).toBeLessThan(0.006);
      expect(Math.abs(lowestOf(w, feet) - MAT.thick)).toBeLessThan(0.006);
    }
  });

  test('the body holds still apart from a slow breath (under 1 cm of movement)', () => {
    const j0 = frames[0].s.joints;
    for (const { s } of frames) for (const k of ['shoulder.L', 'hip.L', 'knee.L', 'elbow.L', 'headC']) expect(s.joints[k].distanceTo(j0[k])).toBeLessThan(0.01);
  });
});
