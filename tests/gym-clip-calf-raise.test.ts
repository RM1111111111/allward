/**
 * Verification for the standing calf raise on a step (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, verticesOf } from '../src/features/gym/anim/rig';
import {
  balls, calfRaise, fitCalfRaise, HEEL, KNEE, PHASES, riseAt, STEP, systemCentre,
} from '../src/features/gym/anim/clips/calfRaise';
import { clipContext, describeClipBasics } from './helpers/clipSuite';

const model = humanModel();
const R = rigOf(model);
const c = clipContext(model, calfRaise);
const { frames, skin, meshFrames } = c;
const fit = fitCalfRaise(model);

/** How far a point is outside the step (negative inside it). */
function outsideStep(p: Vector3): number {
  const dx = Math.abs(p.x) - STEP.width / 2, dy = p.y - STEP.top, dz = Math.abs(p.z - fit.stepZ) - STEP.depth / 2;
  if (dx < 0 && dy < 0 && dz < 0) return Math.max(dx, dy, dz);
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0));
}

describeClipBasics(c, {
  name: 'calf raise', clip: calfRaise, primary: ['calves'], secondary: [],
  smooth: ['heel.L', 'heel.R', 'hip.L', 'headC'], still: ['heel.L', 'hip.L'], stillLimit: 0.45, bodyGap: 0.005,
  surfaces: (p) => outsideStep(p),
});

describe('calf raise: the feet and the step', () => {
  test('the toes stay flat on the step, where they started, while the heels drop below it and rise', () => {
    const toes0 = frames[0].s.joints['toe.L'].clone(), ball0 = balls(frames[0].s);
    for (const { s } of frames) {
      for (const sd of ['.L', '.R']) expect(Math.abs(s.joints['toe' + sd].y - frames[0].s.joints['toe' + sd].y)).toBeLessThan(0.001);
      expect(s.joints['toe.L'].distanceTo(toes0)).toBeLessThan(0.001);
      expect(balls(s).distanceTo(ball0)).toBeLessThan(0.001);
    }
    const heelY = frames.map((f) => f.s.joints['heel.L'].y);
    // Below the step's top in the stretch, several centimetres above it on the toes.
    expect(Math.min(...heelY)).toBeLessThan(STEP.top - 0.01);
    expect(Math.max(...heelY)).toBeGreaterThan(STEP.top + 0.1);
  });

  test('the balls of the feet are on the step, the heels hang off its back edge', () => {
    const s = frames[0].s;
    for (const sd of ['.L', '.R']) {
      expect(s.joints['ball' + sd].z).toBeGreaterThan(fit.edge);
      expect(s.joints['ball' + sd].z).toBeLessThan(fit.edge + 0.05);
      expect(s.joints['heel' + sd].z).toBeLessThan(fit.edge - 0.05);
    }
  });

  test('the soles under the toes rest on the step: touching, not sunk in or floating', () => {
    const toes = verticesOf(model, [R.bone['toes.L'], R.bone['toes.R']], 0.5);
    for (const i of meshFrames) {
      const w = skin(i);
      let low = Infinity;
      for (const v of toes) low = Math.min(low, w[v * 3 + 1]);
      expect(low - STEP.top).toBeGreaterThan(-0.006);
      expect(low - STEP.top).toBeLessThan(0.008);
    }
  });
});

describe('calf raise: the movement', () => {
  test('only the ankles move: knees straight, body tall', () => {
    for (const { s, f } of frames) {
      for (const i of [0, 1]) expect(Math.abs(s.knee[i] - KNEE)).toBeLessThan(1);
      const hip = s.joints['hip.L'].clone().lerp(s.joints['hip.R'], 0.5), sh = s.joints['shoulder.L'].clone().lerp(s.joints['shoulder.R'], 0.5);
      expect(Math.abs(Math.atan2(sh.z - hip.z, sh.y - hip.y))).toBeLessThan(0.1);
      expect(f.body.legs[0].heelRaise).toBeGreaterThanOrEqual(HEEL.low - 1e-9);
      expect(f.body.legs[0].heelRaise).toBeLessThanOrEqual(HEEL.high + 1e-9);
    }
  });

  test('balanced over the balls of the feet, with the dumbbells, at every point', () => {
    for (const { s, f } of frames) {
      const cz = systemCentre(s, f.body).z, b = balls(s).z;
      expect(cz - b).toBeGreaterThan(0);
      expect(cz - b).toBeLessThan(0.04);
    }
  });

  test('a pause in the stretch and at the top; lowers more slowly than it rises', () => {
    expect(riseAt(0)).toBe(0);
    expect(riseAt((PHASES.up + PHASES.top) / 2)).toBeGreaterThan(0.97);
    expect(PHASES.down - PHASES.top).toBeGreaterThan(1.4 * (PHASES.up - PHASES.stretch));
  });
});
