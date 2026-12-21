/**
 * Verification for the standing cable fly (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { centreOfMass } from '../src/features/gym/anim/rig';
import { crossoverPulleys } from '../src/features/gym/anim/equipment';
import { cableFly, ELBOW, fitCableFly, flyAt, MEET, PHASES } from '../src/features/gym/anim/clips/cableFly';
import { clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, cableFly);
const { frames, skin, meshFrames, hands } = c;
const f = fitCableFly(model);
const pulleys = crossoverPulleys(f.crossover);
const openIndex = frames.reduce((b, x, i) => (flyAt(x.t) < flyAt(frames[b].t) ? i : b), 0);
const closedIndex = frames.reduce((b, x, i) => (flyAt(x.t) > flyAt(frames[b].t) ? i : b), 0);

describeClipBasics(c, {
  name: 'cable fly', clip: cableFly, primary: ['chest'], secondary: ['frontDelts'],
  smooth: ['wrist.L', 'wrist.R', 'elbow.L', 'shoulder.L'], still: ['wrist.L', 'wrist.R'],
});

describe('cable fly: stance', () => {
  test('a planted split stance: front foot flat, back heel up, legs and hips still', () => {
    const j0 = frames[0].s.joints;
    for (const { s } of frames) {
      for (const k of ['ankle.L', 'ankle.R', 'knee.L', 'hip.L', 'hip.R']) expect(s.joints[k].distanceTo(j0[k])).toBeLessThan(0.004);
      expect(s.knee[0]).toBeGreaterThan(8);
      expect(s.knee[0]).toBeLessThan(25);
    }
    expect(j0['ankle.L'].z - j0['ankle.R'].z).toBeGreaterThan(0.35);
    expect(j0['heel.R'].y).toBeGreaterThan(j0['heel.L'].y + 0.04);
  });

  test('nothing sinks into the floor, and the weight stays between the feet', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      let low = Infinity;
      for (let v = 0; v < model.vertices; v++) low = Math.min(low, w[v * 3 + 1]);
      expect(low).toBeGreaterThan(-0.004);
      expect(low).toBeLessThan(0.006);
    }
    for (const { s } of frames) {
      const z = centreOfMass(s).z;
      expect(z).toBeLessThan(s.joints['ankle.L'].z);
      expect(z).toBeGreaterThan(s.joints['ankle.R'].z);
    }
  });
});

describe('cable fly: the arc', () => {
  test('the elbows keep the same slight bend all the way round', () => {
    for (const { s } of frames) for (const e of s.elbow) expect(Math.abs(e - ELBOW)).toBeLessThan(2.5);
  });

  test('opens wide to the sides at the start and brings the hands together in front of the chest', () => {
    const o = frames[openIndex].s.joints, cl = frames[closedIndex].s, J = cl.joints;
    expect(o['wrist.L'].x - o['shoulder.L'].x).toBeGreaterThan(0.4);
    expect(o['wrist.L'].z).toBeLessThan(o['shoulder.L'].z + 0.02);
    const h = frames[closedIndex].f.props.dHandles!;
    expect(h.grips[0].distanceTo(h.grips[1])).toBeCloseTo(2 * MEET, 2);
    const chest = mid(cl, 'shoulder.L', 'shoulder.R');
    for (const g of h.grips) {
      expect(g.z).toBeGreaterThan(chest.z + 0.35);
      expect(g.y).toBeLessThan(chest.y);
      expect(g.y).toBeGreaterThan(chest.y - 0.2);
    }
    expect(J['elbow.L'].x).toBeGreaterThan(J['wrist.L'].x);
  });

  test('a wide arc, mirrored left and right, at about shoulder height', () => {
    for (const { s } of frames) {
      const l = s.joints['wrist.L'], r = s.joints['wrist.R'];
      expect(Math.abs(l.x + r.x)).toBeLessThan(0.003);
      expect(Math.abs(l.y - r.y)).toBeLessThan(0.003);
      expect(Math.abs(l.y - s.joints['shoulder.L'].y)).toBeLessThan(0.15);
    }
  });

  test('wrists firm, opens more slowly than it closes', () => {
    for (const { s } of frames) for (const w of s.wristBend) expect(Math.abs(w)).toBeLessThan(20);
    expect(PHASES.back - PHASES.squeeze).toBeGreaterThan(PHASES.close - PHASES.open);
  });
});

describe('cable fly: handles and cables', () => {
  test('each hand stays fixed on its handle, each cable taut to its pulley about shoulder height', () => {
    const sh = frames[0].s.joints['shoulder.L'];
    expect(Math.abs(f.crossover.pulleyY - sh.y)).toBeLessThan(0.2);
    for (const { s, f: fr } of frames) {
      const h = fr.props.dHandles!;
      for (const i of [0, 1]) {
        expect(s.grips[i].distanceTo(h.grips[i])).toBeLessThan(0.002);
        expect(pulleys[i].distanceTo(h.clip[i])).toBeGreaterThanOrEqual(f.crossover.rest - 1e-9);
      }
    }
  });

  test('the handles and cables never pass through the body', () => {
    for (const i of meshFrames) {
      const w = skin(i), h = frames[i].f.props.dHandles!;
      const segs: [Vector3, Vector3][] = [];
      for (const k of [0, 1]) {
        segs.push([pulleys[k], h.clip[k]]);
        for (const e of [-0.06, 0.06]) segs.push([h.clip[k], h.grips[k].clone().addScaledVector(h.axis[k], e)]);
      }
      for (let v = 0; v < model.vertices; v++) {
        if (hands.has(v)) continue;
        const p = new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]);
        for (const [a, b] of segs) {
          const ab = b.clone().sub(a);
          const u = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / ab.lengthSq()));
          expect(p.distanceTo(a.clone().addScaledVector(ab, u))).toBeGreaterThan(0.01);
        }
      }
    }
  });
});
