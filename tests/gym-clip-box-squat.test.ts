/**
 * Verification for the single-leg box squat demonstration (shared checks in
 * tests/helpers/clipChecks.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { centreOfMass, rigOf, verticesOf } from '../src/features/gym/anim/rig';
import { maskOf } from '../src/features/gym/anim/bodyMaterial';
import { BOX, depthAt, fitBoxSquat, HEEL_GAP, midFoot, PHASES, singleLegBoxSquat } from '../src/features/gym/anim/clips/singleLegBoxSquat';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import { BUILT_IN_EXERCISES } from '../src/features/gym/logic';
import { guideFor } from '../src/features/gym/guides';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, sampleClip, skinner, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, singleLegBoxSquat, N);
const skin = skinner(model, frames);
const fit = fitBoxSquat(model);
const meshFrames = [...Array.from({ length: N / 8 }, (_, i) => i * 8), Math.round(N * PHASES.down), Math.round(N * (PHASES.down + PHASES.touch) / 2)];
const stanceFoot = verticesOf(model, [R.bone['foot.L']], 0.5);
const freeFoot = verticesOf(model, [R.bone['foot.R']], 0.5);
const bottomFrame = Math.round(N * (PHASES.down + PHASES.touch) / 2);
const P = model.positions;
const glutes = Array.from({ length: model.vertices }, (_, v) => v)
  .filter((v) => Math.abs(P[v * 3]) < 2.2 && P[v * 3 + 1] > 0.4 && P[v * 3 + 1] < 3.2 && P[v * 3 + 2] < 0);
const front = fit.boxZ + BOX.depth / 2;
const overBox = (w: Float32Array, v: number) => w[v * 3 + 2] < front && w[v * 3 + 2] > front - BOX.depth && Math.abs(w[v * 3] - fit.boxX) < BOX.width / 2;

describe('single-leg box squat: library entry', () => {
  test('is in the exercise library with a guide: quads and glutes, steps and safety notes', () => {
    const e = BUILT_IN_EXERCISES.find((x) => x.id === 'ex-single-leg-box-squat');
    expect(e?.name).toBe('Single-leg box squat');
    expect(e?.muscle).toBe('legs');
    const g = guideFor('ex-single-leg-box-squat')!;
    expect(g.primary).toEqual(['quads', 'glutes']);
    expect(g.steps.length).toBeGreaterThanOrEqual(4);
    expect(g.mistakes.length).toBeGreaterThan(0);
    expect(EXERCISE_ASSETS['ex-single-leg-box-squat'].equipment).toMatch(/box/i);
  });
});

describe('single-leg box squat: balance and contact', () => {
  test('the centre of mass stays over the middle of the standing foot', () => {
    for (const { s } of frames) {
      const c = centreOfMass(s), m = midFoot(s);
      expect(Math.abs(c.x - m.x)).toBeLessThan(0.01);
      expect(Math.abs(c.z - m.z)).toBeLessThan(0.01);
      // And so inside the foot, between heel and toes.
      expect(c.z).toBeGreaterThan(s.joints['heel.L'].z);
      expect(c.z).toBeLessThan(s.joints['toe.L'].z);
    }
  });

  test('the standing foot stays flat and never slides; the free foot never touches the floor', () => {
    const a0 = frames[0].s.joints['ankle.L'];
    for (const { s } of frames) expect(s.joints['ankle.L'].distanceTo(a0)).toBeLessThan(1e-6);
    for (const i of meshFrames) {
      const w = skin(i);
      let stand = Infinity, free = Infinity, body = Infinity;
      for (const v of stanceFoot) stand = Math.min(stand, w[v * 3 + 1]);
      for (const v of freeFoot) free = Math.min(free, w[v * 3 + 1]);
      for (let v = 0; v < model.vertices; v++) body = Math.min(body, w[v * 3 + 1]);
      expect(Math.abs(stand)).toBeLessThan(0.006);
      expect(free).toBeGreaterThan(0.02);
      expect(body).toBeGreaterThan(-0.004);
    }
  });

  test('the glutes touch the box lightly at the bottom, nothing sinks into it, and they clear it standing', () => {
    let touch = Infinity;
    for (const i of meshFrames) {
      const w = skin(i);
      let low = Infinity;
      for (let v = 0; v < model.vertices; v++) if (overBox(w, v)) low = Math.min(low, w[v * 3 + 1]);
      expect(low - BOX.top).toBeGreaterThan(-0.006);
      if (i === bottomFrame) touch = low;
    }
    expect(touch - BOX.top).toBeLessThan(0.006);
    const w0 = skin(0);
    expect(Math.min(...glutes.map((v) => w0[v * 3 + 1])) - BOX.top).toBeGreaterThan(0.3);
  });

  test('the box stands just behind the standing heel, clear of the leg', () => {
    expect(Math.abs(frames[0].s.joints['heel.L'].z - HEEL_GAP - front)).toBeLessThan(1e-6);
    for (const i of meshFrames) {
      const w = skin(i);
      for (const v of stanceFoot) expect(w[v * 3 + 2]).toBeGreaterThan(front);
    }
  });
});

describe('single-leg box squat: body', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('the standing knee bends deep, tracks over the toes and never caves in', () => {
    const knees = frames.map((f) => f.s.knee[0]);
    expect(Math.min(...knees)).toBeLessThan(8);
    expect(Math.max(...knees)).toBeGreaterThan(95);
    for (const { s } of frames) {
      // Seen from above, the knee travels forward along the line of the toes, never inwards.
      const k = s.joints['knee.L'].clone().sub(frames[0].s.joints['knee.L']).setY(0);
      const toes = s.joints['toe.L'].clone().sub(s.joints['heel.L']).setY(0).normalize();
      expect(s.joints['knee.L'].x - s.joints['ankle.L'].x).toBeGreaterThan(-0.01);
      if (k.length() > 0.1) expect((k.angleTo(toes) * 180) / Math.PI).toBeLessThan(15);
    }
  });

  test('joints stay within natural ranges', () => {
    for (const { s } of frames) {
      expect(s.knee[0]).toBeLessThan(120);
      expect(s.ankle[0]).toBeLessThan(42);
      expect(s.knee[1]).toBeLessThan(60);
      expect(s.ankle[1]).toBeLessThan(35);
      for (const i of [0, 1]) {
        expect(s.elbow[i]).toBeLessThan(40);
        expect(s.wristBend[i]).toBeLessThan(30);
        expect(s.wristTwist[i]).toBeLessThan(75);
      }
    }
  });

  test('the free leg stays clear of the standing leg', () => {
    const seg = (p: import('three').Vector3, a: import('three').Vector3, b: import('three').Vector3) => {
      const ab = b.clone().sub(a), t = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / ab.lengthSq()));
      return p.distanceTo(a.clone().add(ab.multiplyScalar(t)));
    };
    for (const { s } of frames) {
      const J = s.joints;
      for (const p of [J['knee.R'], J['ankle.R'], J['toe.R'], J['heel.R']]) {
        expect(Math.min(seg(p, J['hip.L'], J['knee.L']), seg(p, J['knee.L'], J['ankle.L']))).toBeGreaterThan(0.1);
      }
    }
  });
});

describe('single-leg box squat: movement', () => {
  test('starts and ends standing, so the loop is seamless', () => {
    expect(depthAt(0)).toBe(0);
    expect(depthAt((PHASES.down + PHASES.touch) / 2)).toBeGreaterThan(0.99);
    expectSeamless(model, singleLegBoxSquat);
  });

  test('moves smoothly', () => {
    expect(worstJerk(model, singleLegBoxSquat, ['hip.L', 'knee.L', 'knee.R', 'ankle.R', 'wrist.L', 'headC'])).toBeLessThan(0.002);
  });

  test('never stops for long, and lowers more slowly than it rises', () => {
    expect(longestStill(model, singleLegBoxSquat, ['hip.L', 'knee.L'])).toBeLessThan(0.35);
    expect(PHASES.down - PHASES.stand).toBeGreaterThan(1.3 * (PHASES.up - PHASES.touch));
  });
});

describe('single-leg box squat: camera and highlighting', () => {
  test('every angle keeps the legs in clear view', () => { expectGoodCamera(model, singleLegBoxSquat); });

  test('highlights the working leg only: quads and glutes main, on the standing side', () => {
    const a = EXERCISE_ASSETS['ex-single-leg-box-squat'];
    expect(a.primary).toEqual(['quads', 'glutes']);
    const mask = maskOf(model, a.primary, singleLegBoxSquat.side);
    let left = 0, right = 0;
    for (let v = 0; v < model.vertices; v++) { if (P[v * 3] > 0.5) left += mask[v]; else if (P[v * 3] < -0.5) right += mask[v]; }
    expect(left).toBeGreaterThan(200);
    expect(right).toBe(0);
  });
});
