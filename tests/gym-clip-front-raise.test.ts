/**
 * Verification for the dumbbell front raise (shared checks in tests/helpers/clipSuite.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { FRONT, frontRaise, midFeet, PHASES, raiseAt, systemCentre } from '../src/features/gym/anim/clips/lateralRaise';
import { clipContext, describeClipBasics } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, frontRaise);
const { frames } = c;
const deg = (r: number) => (r * 180) / Math.PI;
const top = frames.find((f) => f.t >= (PHASES.up + PHASES.top) / 2)!;
const bottom = frames[0];

describeClipBasics(c, {
  name: 'front raise', clip: frontRaise, primary: ['frontDelts'], secondary: ['sideDelts', 'chest'],
  smooth: ['wrist.L', 'elbow.L', 'wrist.R', 'shoulder.L'], feetPlanted: true, bodyGap: 0.01,
});

describe('front raise: the movement', () => {
  test('stands tall and still: no lean back or swing, hips and head fixed', () => {
    const J0 = bottom.s.joints;
    for (const { s } of frames) {
      for (const k of ['hip.L', 'hip.R', 'headC']) expect(s.joints[k].distanceTo(J0[k])).toBeLessThan(0.002);
      const hip = s.joints['hip.L'].clone().lerp(s.joints['hip.R'], 0.5), sh = s.joints['shoulder.L'].clone().lerp(s.joints['shoulder.R'], 0.5);
      const lean = deg(Math.atan2(sh.z - hip.z, sh.y - hip.y));
      expect(lean).toBeGreaterThan(-1);
      expect(lean).toBeLessThan(8);
      for (const i of [0, 1]) expect(s.knee[i]).toBeLessThan(8);
    }
  });

  test('balanced over the feet with the dumbbells: centred on average, never near the toes or heels', () => {
    let sum = 0;
    for (const { s, f } of frames) {
      const cz = systemCentre(s, f.props.dumbbells!.map((d) => d.at)).z;
      sum += cz - midFeet(s).z;
      for (const sd of ['.L', '.R']) {
        expect(cz).toBeGreaterThan(s.joints['heel' + sd].z + 0.04);
        expect(cz).toBeLessThan(s.joints['toe' + sd].z - 0.06);
      }
    }
    expect(Math.abs(sum / frames.length)).toBeLessThan(0.02);
  });

  test('the arms rise straight forward from in front of the thighs to shoulder height, no higher', () => {
    for (const sd of ['.L', '.R']) {
      const ua = (s: typeof top.s) => s.joints['elbow' + sd].clone().sub(s.joints['shoulder' + sd]).normalize();
      expect(deg(Math.acos(-ua(bottom.s).y))).toBeLessThan(24);
      const u = ua(top.s);
      expect(deg(Math.acos(-u.y))).toBeGreaterThan(80);
      expect(deg(Math.acos(-u.y))).toBeLessThan(92);
      // Straight ahead, not out to the side.
      expect(Math.abs(u.x)).toBeLessThan(0.08);
      expect(top.s.joints['wrist' + sd].y).toBeLessThan(top.s.joints['shoulder' + sd].y + 0.06);
    }
    for (const { s } of frames) for (const i of [0, 1]) expect(Math.abs(s.elbow[i] - FRONT.elbow)).toBeLessThan(1.5);
  });

  test('palms face the body, then the floor: the handles lie across, level', () => {
    for (const { f, s } of frames) {
      for (const d of f.props.dumbbells!) { expect(Math.abs(d.axis.x)).toBeGreaterThan(0.95); }
      for (const i of [0, 1]) { expect(s.wristBend[i]).toBeLessThan(15); expect(s.wristTwist[i]).toBeLessThan(30); }
    }
  });

  test('no shrug: the shoulders stay down as the arms rise', () => {
    for (const sd of ['.L', '.R']) expect(top.s.joints['shoulder' + sd].y - bottom.s.joints['shoulder' + sd].y).toBeLessThan(0.025);
  });

  test('lowers more slowly than it raises', () => {
    expect(raiseAt(0)).toBe(0);
    expect(PHASES.down - PHASES.top).toBeGreaterThan(1.4 * (PHASES.up - PHASES.bottom));
  });
});
