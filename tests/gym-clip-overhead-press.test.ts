/**
 * Verification for the standing barbell overhead press demonstration (shared checks in
 * tests/helpers/clipChecks.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, skinVertices, verticesOf } from '../src/features/gym/anim/rig';
import { BAR } from '../src/features/gym/anim/clips/benchPress';
import {
  barAt, barClearance, depthAt, fitOverheadPress, GRIP, headRegion, KNEE, midFeet, overheadPress, PHASES, RACK_LEAN, systemCentre,
} from '../src/features/gym/anim/clips/overheadPress';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, sampleClip, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, overheadPress, N);
const f = fitOverheadPress(model);
const head = headRegion(model);
const topIndex = frames.reduce((best, x, i) => (x.f.props.bar!.y > frames[best].f.props.bar!.y ? i : best), 0);
const rack = frames[0], top = frames[topIndex];
const mid = (s: (typeof frames)[number]['s'], a: string) => s.joints[a + '.L'].clone().add(s.joints[a + '.R']).multiplyScalar(0.5);
const deg = (r: number) => (r * 180) / Math.PI;
// Everything but the hands and forearms, which hold the bar.
const holding = new Set(verticesOf(model, ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb', 'forearm', 'forearmTwist']
  .flatMap((n) => [R.bone[n + '.L'], R.bone[n + '.R']]).filter((b) => b !== undefined), 0.2));
const body = Uint32Array.from(Array.from({ length: model.vertices }, (_, v) => v).filter((v) => !holding.has(v)));

describe('overhead press: the bar', () => {
  test('the hands hold the bar overhand just outside the shoulders, every frame', () => {
    for (const { s, f: fr } of frames) {
      for (const i of [0, 1]) {
        expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.003);
        expect(fr.body.arms[i].axis.x).toBe(i === 0 ? -1 : 1);
      }
      expect(fr.body.arms[0].grip.x - fr.props.bar!.x).toBeCloseTo(GRIP, 6);
      expect(GRIP - Math.abs(s.joints['shoulder.L'].x)).toBeGreaterThan(0.02);
    }
  });

  test('travels in a straight line within 9° of vertical (back a little over the head), ending over the middle of the feet', () => {
    const t0 = barAt(f, 0), t1 = barAt(f, 1);
    expect(deg(Math.atan2(Math.abs(t0.z - t1.z), t0.y - t1.y))).toBeLessThan(9);
    // Never forward: the top of the path is behind (or over) the start.
    expect(t0.z).toBeLessThanOrEqual(t1.z);
    expect(Math.abs(top.f.props.bar!.z - midFeet(top.s).z)).toBeLessThan(0.01);
    // Starting no more than a few centimetres in front of the middle of the feet.
    expect(rack.f.props.bar!.z - midFeet(rack.s).z).toBeGreaterThan(0);
    expect(rack.f.props.bar!.z - midFeet(rack.s).z).toBeLessThan(0.11);
  });

  test('never touches the body; the face keeps clear as it passes', () => {
    for (const { s, f: fr } of frames) {
      const bar = fr.props.bar!;
      const w = skinVertices(model, s.matrices, body);
      let gap = Infinity;
      for (let i = 0; i < body.length; i++) {
        if (Math.abs(w[i * 3]) > GRIP - 0.05) continue;
        gap = Math.min(gap, Math.hypot(w[i * 3 + 1] - bar.y, w[i * 3 + 2] - bar.z) - BAR.r);
      }
      expect(gap).toBeGreaterThan(0.01);
      expect(barClearance(model, s, head, bar)).toBeGreaterThan(0.015);
    }
  });

  test('at lockout the arms are straight with the shoulders under the bar', () => {
    for (const i of [0, 1]) {
      expect(top.s.elbow[i]).toBeGreaterThan(2);
      expect(top.s.elbow[i]).toBeLessThan(8);
    }
    expect(Math.abs(mid(top.s, 'shoulder').z - top.f.props.bar!.z)).toBeLessThan(0.02);
    // Shrugged up under the bar.
    expect(top.f.body.depress).toBeLessThan(-0.15);
    // Above the top of the head.
    expect(top.f.props.bar!.y - top.s.joints.headC.y).toBeGreaterThan(0.25);
  });

  test('lifter and bar together stay balanced over the feet', () => {
    for (const { s, f: fr } of frames) {
      expect(Math.abs(systemCentre(s, fr.props.bar!).z - midFeet(s).z)).toBeLessThan(0.015);
    }
  });
});

describe('overhead press: body', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('stands tall: knees soft, feet planted, the body leaning back only a little', () => {
    const a0 = rack.s.joints['ankle.L'];
    for (const { s, f: fr } of frames) {
      expect(s.joints['ankle.L'].distanceTo(a0)).toBeLessThan(1e-6);
      for (const i of [0, 1]) expect(Math.abs(s.knee[i] - KNEE)).toBeLessThan(2);
      const lean = deg(2 * Math.atan2(fr.body.orient.x, fr.body.orient.w));
      expect(lean).toBeGreaterThan(-12);
      expect(lean).toBeLessThan(2);
    }
    expect(deg(2 * Math.atan2(rack.f.body.orient.x, rack.f.body.orient.w))).toBeCloseTo(deg(RACK_LEAN), 0);
  });

  test('the head moves back for the bar, then comes through under it', () => {
    const passing = frames.filter(({ f: fr, s }) => Math.abs(fr.props.bar!.y - s.joints.headC.y) < 0.06);
    expect(passing.length).toBeGreaterThan(0);
    for (const { f: fr } of passing) expect(fr.body.neck).toBeLessThan(-0.15);
    expect(top.f.body.neck).toBeGreaterThan(0);
  });

  test('joints stay within natural ranges', () => {
    for (const { s } of frames) {
      for (const i of [0, 1]) {
        expect(s.elbow[i]).toBeLessThan(158);
        expect(s.wristBend[i]).toBeLessThan(70);
        expect(s.wristTwist[i]).toBeLessThan(100);
      }
    }
  });

  test('the fit is done once per figure', () => {
    expect(fitOverheadPress(model)).toBe(fitOverheadPress(model));
  });
});

describe('overhead press: movement', () => {
  test('starts and ends with the bar at the shoulders, so the loop is seamless', () => {
    expect(depthAt(0)).toBe(1);
    expect(depthAt(1)).toBe(1);
    expectSeamless(model, overheadPress);
  });

  test('moves smoothly: no jumps, snaps or teleporting', () => {
    expect(worstJerk(model, overheadPress, ['wrist.L', 'elbow.L', 'shoulder.L', 'headC', 'hip.L'])).toBeLessThan(0.002);
  });

  test('never stops for long', () => {
    expect(longestStill(model, overheadPress, ['wrist.L', 'elbow.L'])).toBeLessThan(0.35);
  });

  test('lowers under control, more slowly than it presses', () => {
    expect(PHASES.down - PHASES.top).toBeGreaterThan(PHASES.up - PHASES.rack);
  });
});

describe('overhead press: camera and highlighting', () => {
  test('every angle keeps the arms, head and bar in clear view', () => {
    expectGoodCamera(model, overheadPress);
  });

  test('front and side shoulders work; triceps, upper back and abs assist', () => {
    const a = EXERCISE_ASSETS['ex-ohp'];
    expect(a.status).toBe('verified');
    expect(a.primary).toEqual(['frontDelts', 'sideDelts']);
    expect(a.secondary).toEqual(['triceps', 'upperBack', 'abs']);
    for (const m of [...a.primary, ...a.secondary]) expect(model.muscles[m]?.index.length).toBeGreaterThan(100);
  });
});
