/**
 * Verification for the stationary bike (shared checks in tests/helpers/clipSuite.ts), and for the
 * seated body it is shown on: the figure's seat pressed onto the saddle (src/features/gym/anim/seated.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import {
  BALL_ABOVE, bikeBody, CRANK, crankAt, ELBOW, fitBike, KNEE_LOW, pedalAt, stationaryBike,
} from '../src/features/gym/anim/clips/stationaryBike';
import { outOfSaddle, SADDLE, saddleHalf } from '../src/features/gym/anim/saddle';
import { baseOf, modelFor, seatedBody } from '../src/features/gym/anim/seated';
import { regionOf } from '../src/features/gym/anim/clips/common';
import { rigOf } from '../src/features/gym/anim/rig';
import { clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const base = humanModel();
const c = clipContext(base, stationaryBike);
const { model, frames, skin, meshFrames, hands } = c;
const f = fitBike(base);
const b = f.bike;

describeClipBasics(c, {
  name: 'stationary bike', clip: stationaryBike, primary: ['heart', 'quads'], secondary: ['glutes', 'hamstrings', 'calves'],
  smooth: ['knee.L', 'ankle.L', 'knee.R', 'ankle.R'],
});

describe('stationary bike: the seated body', () => {
  test('is made from the ordinary figure, keeps its rig, and is what the renderer draws for this clip', () => {
    expect(model).toBe(bikeBody(base));
    expect(modelFor(base, stationaryBike)).toBe(model);
    expect(baseOf(model)).toBe(base);
    expect(model.vertices).toBe(base.vertices);
    expect(model.index).toBe(base.index);
    expect(model.bones).toBe(base.bones);
    // Other clips keep the ordinary figure.
    expect(modelFor(base, { bodyFor: undefined })).toBe(base);
  });

  test('only the seat and the tops of the thighs change shape, by at most 3 cm', () => {
    const hipY = rigOf(base).lm('hip.L').y;
    let most = 0;
    for (let v = 0; v < base.vertices; v++) {
      const d = Math.hypot(...[0, 1, 2].map((k) => model.positions[v * 3 + k] - base.positions[v * 3 + k]));
      if (d < 1e-6) continue;
      // (Rest model in decimetres.)
      expect(base.positions[v * 3 + 1]).toBeGreaterThan(hipY - 4.5);
      expect(base.positions[v * 3 + 1]).toBeLessThan(hipY + 1.5);
      most = Math.max(most, d / 10);
    }
    expect(most).toBeGreaterThan(0.005);
    expect(most).toBeLessThan(0.03);
  });

  test('the buttocks are carried by the pelvis, not the thighs, so they stay under the hips when sitting', () => {
    const seated = seatedBody(base);
    const seatV = regionOf(base, (x, y, z) => Math.abs(x) < 1.6 && z < -0.4 && y < rigOf(base).lm('hip.L').y - 0.6 && y > rigOf(base).lm('hip.L').y - 2);
    const pelvisShare = (m: typeof base, v: number) => {
      let w = 0;
      for (let j = 0; j < 4; j++) if (m.skinIndex[v * 4 + j] === 0) w += m.skinWeight[v * 4 + j];
      return w / 255;
    };
    let before = 0, after = 0;
    for (const v of seatV) { before += pelvisShare(base, v); after += pelvisShare(seated, v); }
    expect(after / seatV.length).toBeGreaterThan(before / seatV.length + 0.3);
    // Weights still sum to one everywhere.
    for (let v = 0; v < base.vertices; v++) {
      let s = 0;
      for (let j = 0; j < 4; j++) s += seated.skinWeight[v * 4 + j];
      expect(s).toBe(255);
    }
  });
});

describe('stationary bike: on the saddle', () => {
  test('sitting on the saddle all the way round: nothing passes into it, and the seat rests on its top', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      let deepest = 0, low = Infinity;
      const touching = new Set<string>();
      for (let v = 0; v < model.vertices; v++) {
        const x = w[v * 3], y = w[v * 3 + 1], z = w[v * 3 + 2];
        const o = outOfSaddle(x, y, z, b.saddleY, b.saddleZ);
        if (o) deepest = Math.max(deepest, 'up' in o ? o.up : Math.abs(o.side));
        const hw = saddleHalf(z - b.saddleZ);
        if (hw > 0 && Math.abs(x) < hw) {
          if (y > b.saddleY - 0.001) low = Math.min(low, y);
          if (Math.abs(y - b.saddleY) < 0.004) touching.add(`${Math.round(x * 100)},${Math.round(z * 100)}`);
        }
      }
      expect(deepest).toBeLessThan(0.001);
      // Resting on it: within 2 mm of its top, over a few square centimetres at least.
      expect(low - b.saddleY).toBeLessThan(0.002);
      expect(touching.size).toBeGreaterThanOrEqual(3);
    }
  });

  test('the saddle sits under the sit bones, just behind the hip joints, and the hips stay still', () => {
    const h0 = mid(frames[0].s, 'hip.L', 'hip.R');
    expect(b.saddleZ - h0.z).toBeGreaterThan(-0.06);
    expect(b.saddleZ - h0.z).toBeLessThan(0);
    // The saddle's top 4 to 12 cm below the hip joints.
    expect(h0.y - b.saddleY).toBeGreaterThan(0.04);
    expect(h0.y - b.saddleY).toBeLessThan(0.12);
    for (const { s } of frames) expect(mid(s, 'hip.L', 'hip.R').distanceTo(h0)).toBeLessThan(0.001);
  });

  test('the saddle is a short-nosed, padded saddle, wide at the back', () => {
    expect(saddleHalf(SADDLE.rear + 0.03)).toBeGreaterThan(0.06);
    expect(saddleHalf(SADDLE.nose - 0.02)).toBeLessThan(0.03);
    expect(saddleHalf(SADDLE.nose + 0.05)).toBe(-1);
  });
});

describe('stationary bike: the pedal stroke', () => {
  test('the balls of the feet stay on the pedals all the way round, which turn one full circle', () => {
    for (const { s, t } of frames) {
      const a = crankAt(t);
      for (const i of [0, 1] as const) {
        const p = pedalAt(f, a, i);
        const ball = s.joints[i === 0 ? 'ball.L' : 'ball.R'];
        expect(ball.distanceTo(p)).toBeGreaterThan(BALL_ABOVE - 0.006);
        expect(ball.distanceTo(p)).toBeLessThan(BALL_ABOVE + 0.006);
      }
    }
    expect(crankAt(1) - crankAt(0)).toBeCloseTo(2 * Math.PI, 6);
  });

  test('the knee is slightly bent at the bottom, never locked, and well bent at the top', () => {
    const knees = frames.map(({ s }) => s.knee[0]);
    expect(Math.abs(Math.min(...knees) - KNEE_LOW)).toBeLessThan(4);
    expect(Math.max(...knees)).toBeGreaterThan(95);
    expect(Math.max(...knees)).toBeLessThan(125);
  });

  test('the legs work half a turn apart', () => {
    const n = frames.length, k = (i: number) => frames[i % n].s.knee;
    for (let i = 0; i < n; i += 5) expect(Math.abs(k(i)[0] - k(i + n / 2)[1])).toBeLessThan(2);
  });

  test('the knees track over the feet: they stay between the hips and a little outside the pedals', () => {
    for (const { s } of frames) for (const sd of ['.L', '.R']) {
      const x = Math.abs(s.joints['knee' + sd].x);
      expect(x).toBeGreaterThan(0.05);
      expect(x).toBeLessThan(CRANK.pedalX + 0.07);
    }
  });

  test('the crank arms run inside the feet: no skin passes into them all the way round', () => {
    const all = regionOf(base, () => true);
    for (let i = 0; i < frames.length; i += 2) {
      const w = skin(i), a = crankAt(frames[i].t);
      for (const side of [0, 1] as const) {
        const sx = side === 0 ? 1 : -1, ang = a + side * Math.PI;
        // The arm points from the axle along (cos, sin) in y and z.
        const dy = Math.cos(ang), dz = Math.sin(ang);
        for (const v of all) {
          if (Math.abs(sx * w[v * 3] - CRANK.armX) > CRANK.armWidth / 2) continue;
          const ry = w[v * 3 + 1] - CRANK.y, rz = w[v * 3 + 2] - f.crankZ;
          const along = ry * dy + rz * dz;
          if (along < -0.015 || along > CRANK.length + 0.015) continue;
          expect(Math.abs(rz * dy - ry * dz)).toBeGreaterThan(CRANK.armDepth / 2);
        }
      }
    }
  });
});

describe('stationary bike: hands and trunk', () => {
  test('both hands stay on the grips, elbows softly bent, wrists near straight', () => {
    for (const { s, f: fr } of frames) {
      for (const i of [0, 1]) {
        expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.002);
        expect(Math.abs(fr.body.arms[i].grip.x)).toBeCloseTo(b.barHalf, 6);
        expect(fr.body.arms[i].grip.y).toBeCloseTo(b.barY, 6);
      }
      for (const e of s.elbow) expect(Math.abs(e - ELBOW)).toBeLessThan(2);
      for (const w of s.wristBend) expect(Math.abs(w)).toBeLessThan(35);
    }
  });

  test('leaning forward from the hips, back long, head up; the upper body still', () => {
    const s0 = frames[0].s;
    const d = mid(s0, 'shoulder.L', 'shoulder.R').sub(mid(s0, 'hip.L', 'hip.R'));
    const lean = (Math.atan2(d.z, d.y) * 180) / Math.PI;
    expect(lean).toBeGreaterThan(30);
    expect(lean).toBeLessThan(55);
    for (const { s } of frames) expect(s.joints.headC.distanceTo(s0.joints.headC)).toBeLessThan(0.001);
    for (const x of frames[0].f.body.spine) { expect(x).toBeLessThanOrEqual(0); expect(x).toBeGreaterThan(-0.12); }
  });

  test('the arms stay clear of the thighs and knees', () => {
    const armV = regionOf(base, (x, y) => Math.abs(x) > 2.4 && y > 3);
    const legV = regionOf(base, (_x, y) => y < 0.5 && y > -4);
    for (const i of meshFrames) {
      const w = skin(i);
      let gap = Infinity;
      for (let a = 0; a < armV.length; a += 2) {
        if (hands.has(armV[a])) continue;
        for (let l = 0; l < legV.length; l += 2) {
          const ai = armV[a] * 3, li = legV[l] * 3;
          gap = Math.min(gap, (w[ai] - w[li]) ** 2 + (w[ai + 1] - w[li + 1]) ** 2 + (w[ai + 2] - w[li + 2]) ** 2);
        }
      }
      expect(Math.sqrt(gap)).toBeGreaterThan(0.02);
    }
  });
});
