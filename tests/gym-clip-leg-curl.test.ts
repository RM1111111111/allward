/**
 * Verification for the lying machine leg curl (shared checks in tests/helpers/clipSuite.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { curlAt, fitLegCurl, KNEE, legCurl, PAD, PHASES } from '../src/features/gym/anim/clips/legCurl';
import { clipContext, describeClipBasics } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, legCurl);
const { frames, skin, meshFrames, hands } = c;
const f = fitLegCurl(model);
const m = f.machine;
const downIndex = frames.reduce((b, x, i) => (curlAt(x.t) < curlAt(frames[b].t) ? i : b), 0);
const upIndex = frames.reduce((b, x, i) => (curlAt(x.t) > curlAt(frames[b].t) ? i : b), 0);

describeClipBasics(c, {
  name: 'leg curl', clip: legCurl, primary: ['hamstrings'], secondary: ['calves'],
  smooth: ['ankle.L', 'ankle.R', 'knee.L', 'toe.L'], still: ['ankle.L', 'ankle.R'],
});

describe('leg curl: lying on the pad', () => {
  test('only the lower legs move: hips, knees, trunk and hands stay put', () => {
    const j0 = frames[0].s.joints;
    for (const { s, f: fr } of frames) {
      for (const k of ['hip.L', 'hip.R', 'shoulder.L', 'headC']) expect(s.joints[k].distanceTo(j0[k])).toBeLessThan(0.002);
      for (const k of ['knee.L', 'knee.R']) expect(s.joints[k].distanceTo(j0[k])).toBeLessThan(0.03);
      for (const i of [0, 1]) expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.002);
    }
  });

  test('hips, thighs and chest rest on the pad; nothing passes into it', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      let low = Infinity;
      for (let v = 0; v < model.vertices; v++) {
        if (hands.has(v)) continue;
        const x = w[v * 3], z = w[v * 3 + 2];
        if (Math.abs(x) < 0.15 && z > m.padZ0! && z < m.padZ1! - 0.1) low = Math.min(low, w[v * 3 + 1]);
      }
      expect(Math.abs(low - PAD.top)).toBeLessThan(0.007);
    }
  });

  test('the knees are on the pivot’s line, just past the end of the pad', () => {
    const k = frames[0].s.joints['knee.L'];
    expect(Math.abs(k.y - m.pivotY)).toBeLessThan(0.012);
    expect(Math.abs(k.z - m.pivotZ)).toBeLessThan(0.012);
    expect(m.padZ0!).toBeGreaterThan(k.z);
    expect(m.padZ0!).toBeLessThan(k.z + 0.1);
  });
});

describe('leg curl: the curl', () => {
  test('from almost straight legs to the lower legs past upright', () => {
    expect(frames[downIndex].s.knee[0]).toBeLessThan(KNEE.down + 5);
    expect(frames[upIndex].s.knee[0]).toBeGreaterThan(100);
    for (const { s } of frames) expect(Math.abs(s.knee[0] - s.knee[1])).toBeLessThan(1);
  });

  test('the roller rides on the backs of the lower legs, never sinking into them, on a rigid lever', () => {
    const arm0 = Math.hypot(frames[0].f.props.roller!.y - m.pivotY, frames[0].f.props.roller!.z - m.pivotZ);
    for (const i of meshFrames) {
      const w = skin(i), r = frames[i].f.props.roller!;
      let gap = Infinity;
      for (let v = 0; v < model.vertices; v++) {
        if (Math.abs(w[v * 3]) > 0.2) continue;
        gap = Math.min(gap, Math.hypot(w[v * 3 + 1] - r.y, w[v * 3 + 2] - r.z) - m.padR);
      }
      expect(gap).toBeGreaterThan(-0.005);
      expect(gap).toBeLessThan(0.01);
      expect(Math.hypot(r.y - m.pivotY, r.z - m.pivotZ)).toBeCloseTo(arm0, 6);
    }
  });

  test('wrists firm enough, and it lowers more slowly than it curls', () => {
    for (const { s } of frames) for (const w of s.wristBend) expect(Math.abs(w)).toBeLessThan(35);
    expect(PHASES.lower - PHASES.squeeze).toBeGreaterThan(PHASES.up - PHASES.down);
  });
});
