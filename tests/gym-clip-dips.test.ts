/**
 * Verification for parallel-bar dips (shared checks in tests/helpers/clipSuite.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { centreOfMass } from '../src/features/gym/anim/rig';
import { depthAt, dips, ELBOW, fitDips, PHASES, STATION } from '../src/features/gym/anim/clips/dips';
import { clipContext, describeClipBasics } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, dips);
const { frames, skin, meshFrames, hands } = c;
const f = fitDips(model);
const bottomIndex = frames.reduce((best, x, i) => (depthAt(x.t) > depthAt(frames[best].t) ? i : best), 0);
const deg = (r: number) => (r * 180) / Math.PI;

describeClipBasics(c, {
  name: 'dips', clip: dips, primary: ['chest', 'triceps'], secondary: ['frontDelts'],
  smooth: ['shoulder.L', 'elbow.L', 'hip.L', 'headC', 'ankle.L'],
});

describe('dips: the bars', () => {
  test('both hands stay fixed on the bars, palms facing in, every frame', () => {
    for (const { s, f: fr } of frames) {
      for (const [i, sg] of [[0, 1], [1, -1]] as const) {
        const a = fr.body.arms[i];
        expect(s.grips[i].distanceTo(a.grip)).toBeLessThan(0.002);
        expect(a.grip.x).toBeCloseTo(sg * STATION.half, 9);
        expect(a.grip.y).toBeCloseTo(f.barY, 9);
        // The handle runs front to back (thumbs forward).
        expect(a.axis.z).toBe(1);
      }
    }
  });

  test('a standard station height, the feet clear of the floor all the way', () => {
    expect(f.barY).toBeGreaterThan(1.1);
    expect(f.barY).toBeLessThan(1.4);
    expect(dips.prepare(model).kit?.dipStation?.y).toBe(f.barY);
    for (const i of meshFrames) {
      const w = skin(i);
      for (let v = 0; v < model.vertices; v++) expect(w[v * 3 + 1]).toBeGreaterThan(0.1);
    }
  });

  test('nothing but the hands touches the bars', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      for (let v = 0; v < model.vertices; v++) {
        if (hands.has(v)) continue;
        const z = w[v * 3 + 2];
        if (Math.abs(z) > STATION.len / 2) continue;
        for (const sg of [1, -1]) {
          const d = Math.hypot(w[v * 3] - sg * STATION.half, w[v * 3 + 1] - f.barY) - STATION.r;
          expect(d).toBeGreaterThan(0.003);
        }
      }
    }
  });
});

describe('dips: body', () => {
  test('from straight arms down until the upper arms are close to level', () => {
    expect(frames[0].s.elbow[0]).toBeLessThan(10);
    const b = frames[bottomIndex].s;
    expect(b.elbow[0]).toBeGreaterThan(ELBOW.bottom - 2);
    const up = b.joints['shoulder.L'].clone().sub(b.joints['elbow.L']);
    const belowLevel = deg(Math.atan2(up.y, Math.hypot(up.x, up.z)));
    expect(belowLevel).toBeGreaterThan(0);
    expect(belowLevel).toBeLessThan(30);
  });

  test('the elbows point back, not out', () => {
    for (const { s } of frames) {
      const out = s.joints['elbow.L'].x - s.joints['shoulder.L'].x;
      expect(out).toBeLessThan(0.07);
    }
    const b = frames[bottomIndex].s;
    expect(b.joints['elbow.L'].z).toBeLessThan(b.joints['shoulder.L'].z - 0.15);
  });

  test('the weight stays over the hands, and the body leans forward a little more at the bottom', () => {
    for (const { s } of frames) {
      const m = centreOfMass(s);
      expect(Math.abs(m.z)).toBeLessThan(0.005);
      expect(Math.abs(m.x)).toBeLessThan(0.005);
    }
    const lean = (s: (typeof frames)[number]['s']) => {
      const t = s.joints['shoulder.L'].clone().add(s.joints['shoulder.R']).sub(s.joints['hip.L']).sub(s.joints['hip.R']);
      return deg(Math.atan2(t.z, t.y));
    };
    expect(lean(frames[0].s)).toBeGreaterThan(3);
    expect(lean(frames[bottomIndex].s)).toBeGreaterThan(lean(frames[0].s) + 8);
    expect(lean(frames[bottomIndex].s)).toBeLessThan(40);
  });

  test('legs hold their shape: knees bent, feet behind', () => {
    for (const { s } of frames) {
      expect(Math.abs(s.knee[0] - frames[0].s.knee[0])).toBeLessThan(1);
      expect(s.joints['ankle.L'].z).toBeLessThan(s.joints['knee.L'].z);
    }
  });

  test('wrists stay close to straight under the load', () => {
    for (const { s } of frames) for (const i of [0, 1]) expect(s.wristBend[i]).toBeLessThan(35);
  });

  test('lowers more slowly than it presses', () => {
    expect(PHASES.down - PHASES.top).toBeGreaterThan(PHASES.up - PHASES.bottom);
  });
});
