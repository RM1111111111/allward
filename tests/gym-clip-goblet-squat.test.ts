/**
 * Verification for the goblet squat (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { regionOf } from '../src/features/gym/anim/clips/common';
import { rigOf, skinVertices } from '../src/features/gym/anim/rig';
import {
  BELOW_KNEE, bellClearance, depthAt, gobletSquat, midFeet, PHASES, STANCE, systemCentre,
} from '../src/features/gym/anim/clips/gobletSquat';
import { clipContext, describeClipBasics } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, gobletSquat);
const { frames } = c;
const deg = (r: number) => (r * 180) / Math.PI;
const bottom = frames.find((f) => f.t >= (PHASES.down + PHASES.bottom) / 2)!;

describeClipBasics(c, {
  name: 'goblet squat', clip: gobletSquat, primary: ['quads', 'glutes'], secondary: ['adductors', 'abs', 'upperBack'],
  smooth: ['hip.L', 'knee.L', 'knee.R', 'shoulder.L', 'wrist.L'], feetPlanted: true, bodyGap: 0.003,
});

describe('goblet squat: the movement', () => {
  test('balanced over the middle of the feet with the dumbbell at every depth', () => {
    for (const { s, f } of frames) {
      const cc = systemCentre(s, f.props.dumbbells![0].at), m = midFeet(s);
      expect(Math.abs(cc.x - m.x)).toBeLessThan(0.005);
      expect(Math.abs(cc.z - m.z)).toBeLessThan(0.01);
    }
  });

  test('sits down until the hips are below the knees, knees out over the toes, heels down', () => {
    const s = bottom.s;
    const thigh = (s.joints['hip.L'].y - s.joints['knee.L'].y);
    expect(thigh).toBeLessThan(-BELOW_KNEE + 0.01);
    expect(thigh).toBeGreaterThan(-BELOW_KNEE - 0.02);
    for (const sd of ['.L', '.R']) {
      // The knee travels out over the foot (between the heel and toes, not caving in).
      const k = s.joints['knee' + sd], heel = s.joints['heel' + sd], toe = s.joints['toe' + sd];
      expect(Math.abs(k.x)).toBeGreaterThan(Math.abs(heel.x) - 0.02);
      expect(Math.abs(k.x)).toBeLessThan(Math.abs(toe.x) + 0.1);
    }
    expect(depthAt(0)).toBe(0);
    const toes = frames[0].s.joints['toe.L'].clone().sub(frames[0].s.joints['heel.L']);
    expect(Math.abs(deg(Math.atan2(toes.x, toes.z)) - deg(STANCE.out))).toBeLessThan(6);
  });

  test('chest up: the trunk leans no more than about 35° even at the bottom', () => {
    for (const { s } of frames) {
      const hip = s.joints['hip.L'].clone().lerp(s.joints['hip.R'], 0.5), sh = s.joints['shoulder.L'].clone().lerp(s.joints['shoulder.R'], 0.5);
      expect(deg(Math.atan2(sh.z - hip.z, sh.y - hip.y))).toBeLessThan(38);
    }
  });

  test('the elbows pass inside the knees at the bottom', () => {
    for (const sd of ['.L', '.R']) expect(Math.abs(bottom.s.joints['elbow' + sd].x)).toBeLessThan(Math.abs(bottom.s.joints['knee' + sd].x) - 0.02);
  });

  test('the dumbbell stays held against the chest, upright with the trunk, below the chin', () => {
    const R = rigOf(model);
    const shC = R.lm('shoulderC');
    const chest = regionOf(model, (x, y, z) => Math.abs(x) < 1.4 && y > shC.y - 3.2 && y < shC.y + 0.5 && z > 0.3);
    for (const i of [0, 30, 60, 68, 90]) {
      const { s, f } = frames[i];
      const d = f.props.dumbbells![0], w = skinVertices(model, s.matrices, chest);
      let near = Infinity;
      for (let j = 0; j < chest.length; j++) near = Math.min(near, bellClearance(new Vector3(w[j * 3], w[j * 3 + 1], w[j * 3 + 2]), d.at, d.axis));
      expect(near).toBeGreaterThan(0.002);
      expect(near).toBeLessThan(0.02);
      expect(d.at.y).toBeLessThan(s.joints.headC.y - 0.2);
      for (const sd of ['.L', '.R']) expect(f.body.arms[sd === '.L' ? 0 : 1].grip.distanceTo(s.grips[sd === '.L' ? 0 : 1])).toBeLessThan(0.002);
      for (const k of [0, 1]) { expect(s.wristBend[k]).toBeLessThan(25); expect(s.wristTwist[k]).toBeLessThan(30); }
    }
  });
});
