/**
 * Verification for the incline dumbbell press and the seated dumbbell shoulder press, both on
 * the adjustable bench (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { barPhase } from '../src/features/gym/anim/clips/benchPress';
import { outsideBench } from '../src/features/gym/anim/clips/adjustableBench';
import { benchFor, inclineDumbbellPress, seatedDumbbellPress, shoulderMid, SPECS } from '../src/features/gym/anim/clips/lyingDumbbell';
import { angleDeg, clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const incline = clipContext(model, inclineDumbbellPress);
const seated = clipContext(model, seatedDumbbellPress);
const incBench = benchFor(SPECS.incline)!, seatBench = benchFor(SPECS.shoulder)!;

describeClipBasics(incline, {
  name: 'incline dumbbell press', clip: inclineDumbbellPress, primary: ['chest'], secondary: ['frontDelts', 'triceps'],
  smooth: ['wrist.L', 'wrist.R', 'elbow.L', 'headC'], feetPlanted: true,
  surfaces: (p) => outsideBench(incBench, p), surfaceGap: -0.01,
});
describeClipBasics(seated, {
  name: 'seated dumbbell shoulder press', clip: seatedDumbbellPress, primary: ['frontDelts', 'sideDelts'], secondary: ['triceps'],
  smooth: ['wrist.L', 'wrist.R', 'elbow.L', 'headC'], feetPlanted: true,
  surfaces: (p) => outsideBench(seatBench, p), surfaceGap: -0.01,
});

/**
 * The trunk's line, hip joints to the base of the neck. The hip joints sit deeper from the back
 * pad (behind the glutes) than the neck does (behind the upper back), so this line lies about
 * 13° flatter than the pad itself.
 */
const trunk = (s: (typeof incline.frames)[number]['s']) => s.joints.neck.clone().sub(mid(s, 'hip.L', 'hip.R'));

describe('incline dumbbell press', () => {
  const { frames } = incline;
  test('lying back on a low incline (about 30°): the trunk follows the back pad, which holds still', () => {
    for (const { s } of frames) {
      const t = trunk(s);
      const lean = (Math.atan2(t.y, -t.z) * 180) / Math.PI;
      expect(lean).toBeGreaterThan(12);
      expect(lean).toBeLessThan(45);
    }
    const p0 = frames[0].s.joints['hip.L'];
    for (const { s } of frames) expect(s.joints['hip.L'].distanceTo(p0)).toBeLessThan(0.004);
  });

  test('the dumbbells finish over the shoulders and come down to the sides of the upper chest', () => {
    const top = frames[0], bottom = frames.find((f) => barPhase(f.t).p === 1)!;
    expect(Math.abs(top.f.props.dumbbells![0].at.z - shoulderMid(top.s).z)).toBeLessThan(0.08);
    for (const i of [0, 1]) expect(top.s.elbow[i]).toBeLessThan(12);
    const d = bottom.f.props.dumbbells![0].at, sh = shoulderMid(bottom.s);
    // Beside the upper chest: out to the side, a little towards the feet from the shoulders, about chest height.
    expect(d.x).toBeGreaterThan(0.3);
    expect(d.z - sh.z).toBeGreaterThan(0.02);
    expect(d.z - sh.z).toBeLessThan(0.2);
    expect(d.y - sh.y).toBeGreaterThan(0.1);
    for (const i of [0, 1]) expect(bottom.s.elbow[i]).toBeGreaterThan(95);
  });

  test('wrists stacked over the elbows: forearms upright, palms towards the feet', () => {
    for (const { s, f } of frames) {
      const fore = s.joints['wrist.L'].clone().sub(s.joints['elbow.L']);
      expect(angleDeg(fore, new Vector3(0, 1, 0))).toBeLessThan(15);
      expect(Math.abs(f.props.dumbbells![0].axis.x)).toBeGreaterThan(0.99);
      for (const i of [0, 1]) expect(s.wristBend[i]).toBeLessThan(25);
    }
  });
});

describe('seated dumbbell shoulder press', () => {
  const { frames } = seated;
  test('sitting tall against the back pad: the trunk near upright and still', () => {
    for (const { s } of frames) {
      const t = trunk(s);
      expect(angleDeg(t, new Vector3(0, 1, 0))).toBeLessThan(26);
    }
    const p0 = frames[0].s.joints['hip.L'];
    for (const { s } of frames) expect(s.joints['hip.L'].distanceTo(p0)).toBeLessThan(0.004);
  });

  test('from about ear height to straight arms overhead, palms forward', () => {
    const top = frames[0], bottom = frames.find((f) => barPhase(f.t).p === 1)!;
    for (const i of [0, 1]) expect(top.s.elbow[i]).toBeLessThan(12);
    expect(top.f.props.dumbbells![0].at.y).toBeGreaterThan(top.s.joints.headC.y + 0.3);
    const d = bottom.f.props.dumbbells![0].at, sh = shoulderMid(bottom.s);
    expect(d.y - sh.y).toBeGreaterThan(0.08);
    expect(d.y - sh.y).toBeLessThan(0.3);
    // Elbows under the dumbbells, out to the sides and a little in front of the trunk.
    const e = bottom.s.joints['elbow.L'];
    expect(e.y).toBeLessThan(sh.y);
    expect(e.z).toBeGreaterThan(bottom.s.joints['shoulder.L'].z);
    for (const { f } of frames) expect(Math.abs(f.props.dumbbells![0].axis.x)).toBeGreaterThan(0.99);
  });

  test('the forearms stay upright under the dumbbells', () => {
    for (const { s } of frames) {
      const fore = s.joints['wrist.L'].clone().sub(s.joints['elbow.L']);
      expect(angleDeg(fore, new Vector3(0, 1, 0))).toBeLessThan(15);
      for (const i of [0, 1]) expect(s.wristBend[i]).toBeLessThan(25);
    }
  });
});
