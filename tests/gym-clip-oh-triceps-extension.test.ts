/**
 * Verification for the standing overhead triceps extension (shared checks in tests/helpers/clipSuite.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import {
  ELBOW, lowerAt, midFeet, overheadTricepsExtension, PHASES, systemCentre,
} from '../src/features/gym/anim/clips/overheadTricepsExtension';
import { angleDeg, clipContext, describeClipBasics } from './helpers/clipSuite';
import { Vector3 } from 'three';

const model = humanModel();
const c = clipContext(model, overheadTricepsExtension);
const { frames } = c;
const UP = new Vector3(0, 1, 0);

describeClipBasics(c, {
  name: 'overhead triceps extension', clip: overheadTricepsExtension, primary: ['triceps'], secondary: [],
  smooth: ['wrist.L', 'wrist.R', 'elbow.L', 'headC'], feetPlanted: true, bodyGap: 0.01,
});

describe('overhead triceps extension: the movement', () => {
  test('only the forearms move: upper arms, trunk and head stay still', () => {
    const J0 = frames[0].s.joints;
    for (const { s } of frames) {
      for (const k of ['elbow.L', 'elbow.R', 'shoulder.L', 'shoulder.R', 'hip.L', 'headC']) expect(s.joints[k].distanceTo(J0[k])).toBeLessThan(0.004);
    }
  });

  test('upper arms point up beside the head, elbows in (not flared)', () => {
    const s = frames[0].s;
    for (const sd of ['.L', '.R']) {
      const u = s.joints['elbow' + sd].clone().sub(s.joints['shoulder' + sd]);
      expect(angleDeg(u, UP)).toBeLessThan(22);
      // Elbows no wider than the shoulders.
      expect(Math.abs(s.joints['elbow' + sd].x)).toBeLessThan(Math.abs(s.joints['shoulder' + sd].x) + 0.06);
    }
  });

  test('lowers from almost straight to a full stretch behind the head, and back', () => {
    const el = frames.map((f) => f.s.elbow[0]);
    expect(Math.min(...el)).toBeLessThan(ELBOW.top + 2);
    expect(Math.max(...el)).toBeGreaterThan(105);
    expect(Math.max(...el)).toBeLessThan(125);
    const bottom = frames.find((f) => f.t >= (PHASES.down + PHASES.stretch) / 2)!;
    expect(bottom.f.props.dumbbells![0].at.z).toBeLessThan(bottom.s.joints.headC.z - 0.1);
    expect(lowerAt(0)).toBe(0);
  });

  test('one dumbbell in the middle, held by both hands, mirrored left and right', () => {
    for (const { s, f } of frames) {
      const d = f.props.dumbbells![0];
      expect(Math.abs(d.at.x)).toBeLessThan(1e-6);
      expect(Math.abs(s.joints['wrist.L'].x + s.joints['wrist.R'].x)).toBeLessThan(0.002);
      expect(Math.abs(s.joints['wrist.L'].y - s.joints['wrist.R'].y)).toBeLessThan(0.002);
      for (const i of [0, 1]) { expect(s.wristBend[i]).toBeLessThan(25); expect(s.wristTwist[i]).toBeLessThan(35); }
    }
  });

  test('balanced over the feet with the dumbbell (centred on average), ribs down (no arch)', () => {
    let sum = 0;
    for (const { s, f } of frames) {
      const cz = systemCentre(s, f.props.dumbbells![0].at).z;
      sum += cz - midFeet(s).z;
      for (const sd of ['.L', '.R']) {
        expect(cz).toBeGreaterThan(s.joints['heel' + sd].z + 0.04);
        expect(cz).toBeLessThan(s.joints['toe' + sd].z - 0.06);
      }
      expect(f.body.spine.every((v) => v >= 0)).toBe(true);
    }
    expect(Math.abs(sum / frames.length)).toBeLessThan(0.02);
  });

  test('lowers more slowly than it extends', () => {
    expect(PHASES.down - PHASES.top).toBeGreaterThan(1.3 * (PHASES.up - PHASES.stretch));
  });
});
