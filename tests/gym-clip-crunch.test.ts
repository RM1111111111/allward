/**
 * Verification for the crunch (shared checks in tests/helpers/clipSuite.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { regionOf } from '../src/features/gym/anim/clips/common';
import { crunch, curlAt, MAT, PHASES } from '../src/features/gym/anim/clips/crunch';
import { angleDeg, clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, crunch);
const { frames, skin, meshFrames } = c;
const topIndex = frames.reduce((best, x, i) => (curlAt(x.t) > curlAt(frames[best].t) ? i : best), 0);
const seat = Array.from(regionOf(model, (x, y, z) => Math.abs(x) < 2.2 && y > 0.4 && y < 4.6 && z < 0.2));
const blades = Array.from(regionOf(model, (x, y, z) => Math.abs(x) < 1.8 && y > 6.2 && y < 8.0 && z < -0.3));
const head = Array.from(regionOf(model, (x, y, z) => y > 8.9 && z < 0.6));
const lowestOf = (w: Float32Array, vs: number[]) => vs.reduce((m, v) => Math.min(m, w[v * 3 + 1]), Infinity);
const trunkLift = (s: (typeof frames)[number]['s']) => {
  const t = mid(s, 'shoulder.L', 'shoulder.R').sub(mid(s, 'hip.L', 'hip.R'));
  return (Math.atan2(t.y, -t.z) * 180) / Math.PI;
};

describeClipBasics(c, {
  name: 'crunch', clip: crunch, primary: ['abs'], secondary: [],
  smooth: ['shoulder.L', 'headC', 'elbow.L'],
});

describe('crunch: on the mat', () => {
  test('the lower back and seat stay down on the mat all the way', () => {
    for (const i of meshFrames) expect(Math.abs(lowestOf(skin(i), seat) - MAT.thick)).toBeLessThan(0.006);
  });

  test('at rest the upper back and head lie on the mat; at the top the shoulder blades are off it', () => {
    const w0 = skin(0);
    expect(lowestOf(w0, blades)).toBeLessThan(MAT.thick + 0.01);
    expect(lowestOf(w0, head)).toBeLessThan(MAT.thick + 0.01);
    expect(lowestOf(skin(topIndex), blades)).toBeGreaterThan(MAT.thick + 0.03);
  });

  test('a crunch, not a sit-up: the trunk curls up about 20–35°', () => {
    expect(trunkLift(frames[0].s)).toBeLessThan(8);
    const top = trunkLift(frames[topIndex].s);
    expect(top).toBeGreaterThan(20);
    expect(top).toBeLessThan(36);
  });

  test('knees bent to about a right angle, feet flat on the mat and still', () => {
    const a0 = frames[0].s.joints;
    for (const { s } of frames) {
      for (const k of ['ankle.L', 'ankle.R']) expect(s.joints[k].distanceTo(a0[k])).toBeLessThan(0.004);
      expect(s.knee[0]).toBeGreaterThan(75);
      expect(s.knee[0]).toBeLessThan(100);
    }
  });
});

describe('crunch: hands and head', () => {
  test('hands lightly by the head, elbows out wide (not pulling the head forward)', () => {
    for (const { s } of frames) {
      for (const [i, sd, sg] of [[0, '.L', 1], [1, '.R', -1]] as const) {
        expect(s.grips[i].distanceTo(s.joints.headC)).toBeLessThan(0.17);
        expect(sg * (s.joints['elbow' + sd].x - s.joints['shoulder' + sd].x)).toBeGreaterThan(0.12);
      }
    }
  });

  test('the chin stays clear of the chest: the neck only a little bent from the trunk', () => {
    for (const { s } of frames) {
      const trunk = mid(s, 'shoulder.L', 'shoulder.R').sub(mid(s, 'hip.L', 'hip.R'));
      const neck = s.joints.headC.clone().sub(s.joints.neck);
      expect(angleDeg(trunk, neck)).toBeLessThan(40);
    }
  });

  test('lowers more slowly than it curls', () => {
    expect(PHASES.down - PHASES.squeeze).toBeGreaterThan(PHASES.up - PHASES.rest);
  });
});
