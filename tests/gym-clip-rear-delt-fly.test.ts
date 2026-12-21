/**
 * Verification for the bent-over dumbbell rear delt fly (shared checks in tests/helpers/clipSuite.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { midFeet, PHASES, REAR, rearDeltFly, systemCentre } from '../src/features/gym/anim/clips/lateralRaise';
import { clipContext, describeClipBasics } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, rearDeltFly);
const { frames } = c;
const deg = (r: number) => (r * 180) / Math.PI;
const top = frames.find((f) => f.t >= (PHASES.up + PHASES.top) / 2)!;
const bottom = frames[0];

describeClipBasics(c, {
  name: 'rear delt fly', clip: rearDeltFly, primary: ['rearDelts'], secondary: ['upperBack'],
  smooth: ['wrist.L', 'elbow.L', 'wrist.R', 'shoulder.L'], feetPlanted: true, bodyGap: 0.01,
});

describe('rear delt fly: the movement', () => {
  test('hinged forward about 60° with a flat back and soft knees, held still', () => {
    const J0 = bottom.s.joints;
    for (const { s, f } of frames) {
      for (const k of ['hip.L', 'hip.R', 'headC', 'knee.L']) expect(s.joints[k].distanceTo(J0[k])).toBeLessThan(0.002);
      const hip = s.joints['hip.L'].clone().lerp(s.joints['hip.R'], 0.5), sh = s.joints['shoulder.L'].clone().lerp(s.joints['shoulder.R'], 0.5);
      const lean = deg(Math.atan2(sh.z - hip.z, sh.y - hip.y));
      expect(lean).toBeGreaterThan(50);
      expect(lean).toBeLessThan(70);
      expect(f.body.spine.every((v) => Math.abs(v) < 0.05)).toBe(true);
      for (const i of [0, 1]) { expect(s.knee[i]).toBeGreaterThan(REAR.knee! - 2); expect(s.knee[i]).toBeLessThan(REAR.knee! + 2); }
    }
  });

  test('balanced over the middle of the feet with the dumbbells', () => {
    for (const { s, f } of frames) expect(Math.abs(systemCentre(s, f.props.dumbbells!.map((d) => d.at)).z - midFeet(s).z)).toBeLessThan(0.035);
  });

  test('the arms rise from hanging under the chest straight out to the sides, in line with the shoulders', () => {
    for (const sd of ['.L', '.R']) {
      const ua = (s: typeof top.s) => s.joints['elbow' + sd].clone().sub(s.joints['shoulder' + sd]).normalize();
      expect(deg(Math.acos(-ua(bottom.s).y))).toBeLessThan(12);
      const u = ua(top.s);
      expect(deg(Math.acos(-u.y))).toBeGreaterThan(74);
      expect(deg(Math.acos(-u.y))).toBeLessThan(88);
      // Out to the side, not forward or back.
      expect(Math.abs(u.z)).toBeLessThan(0.12);
    }
    // Dumbbells under the chest at the bottom (in front of the feet's middle, below the shoulders).
    for (const d of bottom.f.props.dumbbells!) expect(d.at.z).toBeGreaterThan(midFeet(bottom.s).z + 0.1);
    for (const { s } of frames) for (const i of [0, 1]) expect(Math.abs(s.elbow[i] - REAR.elbow)).toBeLessThan(1.5);
  });

  test('palms in at the bottom, down at the top; straight wrists', () => {
    for (const { f, s } of frames) {
      for (const d of f.props.dumbbells!) expect(Math.abs(d.axis.z)).toBeGreaterThan(0.95);
      for (const i of [0, 1]) { expect(s.wristBend[i]).toBeLessThan(15); expect(s.wristTwist[i]).toBeLessThan(30); }
    }
  });

  test('lowers more slowly than it raises', () => {
    expect(PHASES.down - PHASES.top).toBeGreaterThan(1.4 * (PHASES.up - PHASES.bottom));
  });
});
