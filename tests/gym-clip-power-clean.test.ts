/**
 * Verification for the power clean (shared checks in tests/helpers/clipSuite.ts): the pull from
 * the floor, the jump onto the toes, the pull under, the catch in a fingertip front rack, and the
 * bar lowered back to the thighs and the floor.
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { skinVertices, solveBody, verticesOf, rigOf } from '../src/features/gym/anim/rig';
import { BAR } from '../src/features/gym/anim/clips/benchPress';
import { midFeet } from '../src/features/gym/anim/clips/deadlift';
import {
  balancePoint, CLEAN_GRIP, fitPowerClean, frameAt, poseAt, powerClean, systemCentre, T,
} from '../src/features/gym/anim/clips/powerClean';
import { clipContext, describeClipBasics } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, powerClean);
const { frames } = c;
const deg = (r: number) => (r * 180) / Math.PI;
const at = (t: number) => { const f = frameAt(model, t); return { f, s: solveBody(model, f.body), q: poseAt(model, t) }; };
const between = (a: number, b: number) => frames.filter(({ t }) => t >= a && t <= b);

describeClipBasics(c, {
  name: 'power clean', clip: powerClean,
  primary: ['glutes', 'hamstrings', 'traps'], secondary: ['quads', 'upperBack', 'calves', 'frontDelts'],
  // Not `feetPlanted`: the heels lift in the jump, turning the ankles about the balls of the feet
  // (checked below: the balls stay put).
  smooth: ['hip.L', 'knee.L', 'wrist.L', 'headC'],
  // Racked, the bar rests on the front of the shoulders and may press in very slightly (3 mm).
  bodyGap: -0.003,
});

describe('power clean: the hands on the bar', () => {
  test('both hands hold the bar at a clean grip, a little wider than the shoulders, every frame', () => {
    for (const { f, s } of frames) {
      const bar = f.props.bar!;
      for (const i of [0, 1]) {
        expect(s.grips[i].distanceTo(f.body.arms[i].grip)).toBeLessThan(0.002);
        expect(Math.abs(f.body.arms[i].grip.x - bar.x)).toBeCloseTo(CLEAN_GRIP, 4);
      }
      expect(CLEAN_GRIP).toBeGreaterThan(Math.abs(s.joints['shoulder.L'].x) + 0.1);
    }
  });

  test('the hands grip it in the pull and the lowering, and let it roll onto the fingers in the rack', () => {
    for (const { f, t } of frames) {
      const release = f.body.arms[0].release ?? 0;
      if (t <= T.highPull || t >= T.hips) expect(release).toBeLessThan(0.01);
      if (t >= T.catch && t <= T.hold) expect(release).toBeGreaterThan(0.99);
    }
  });

  test('the opening and closing fingers never sink into the bar (checked densely, every 1/600)', () => {
    const R = rigOf(model);
    const hand = verticesOf(model, ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].flatMap((b) => [R.bone[b + '.L'], R.bone[b + '.R']]), 0.1);
    let worst = Infinity;
    for (let i = 0; i < 600; i++) {
      const t = i / 600;
      if (!(t > T.power && t < T.hips)) continue;
      const { f, s } = at(t), bar = f.props.bar!, w = skinVertices(model, s.matrices, hand);
      for (let j = 0; j < hand.length; j++) {
        if (Math.abs(w[j * 3] - bar.x) > BAR.collar) continue;
        worst = Math.min(worst, Math.hypot(w[j * 3 + 1] - bar.y, w[j * 3 + 2] - bar.z) - BAR.r);
      }
    }
    expect(worst).toBeGreaterThan(-0.006);
  });
});

describe('power clean: the lift', () => {
  test('starts with the plates on the floor over the middle of the feet, and ends there', () => {
    for (const t of [0, 0.999]) {
      const { f, s } = at(t), bar = f.props.bar!;
      expect(bar.y).toBeLessThan(0.3);
      expect(Math.abs(bar.z - midFeet(s).z)).toBeLessThan(0.04);
    }
  });

  test('the arms stay long while the legs and hips do the first pull and the lowering to the floor', () => {
    for (const { s } of [...between(0, T.power), ...between(T.hips, 1)]) {
      expect(s.elbow[0]).toBeLessThan(25);
      expect(s.elbow[1]).toBeLessThan(25);
    }
  });

  test('the jump: up on the toes, knees and hips nearly straight, the bar at the top of the thighs', () => {
    const { f, s, q } = at(T.extension), J = s.joints, bar = f.props.bar!;
    expect(q.heel).toBeGreaterThan(0.3);
    expect(J['heel.L'].y - J['ball.L'].y).toBeGreaterThan(0.06);
    expect(s.knee[0]).toBeLessThan(20);
    expect(J['shoulder.L'].y).toBeGreaterThan(J['hip.L'].y + 0.4);
    expect(bar.y).toBeLessThan(J['hip.L'].y + 0.05);
    expect(bar.y).toBeGreaterThan(J['hip.L'].y - 0.25);
  });

  test('the high pull: elbows bent, high and out to the sides, the bar floating up the chest', () => {
    const { f, s } = at(T.highPull), J = s.joints, bar = f.props.bar!;
    for (const sd of ['.L', '.R']) {
      expect(Math.abs(J['elbow' + sd].x) - Math.abs(J['shoulder' + sd].x)).toBeGreaterThan(0.15);
      expect(J['elbow' + sd].y).toBeGreaterThan(J['wrist' + sd].y);
    }
    expect(s.elbow[0]).toBeGreaterThan(90);
    expect(bar.y).toBeGreaterThan(J['hip.L'].y + 0.2);
  });

  test('pulling under, the elbows go out and round under the bar, never up past the head', () => {
    for (const { s } of between(T.highPull, T.catch)) {
      for (const sd of ['.L', '.R']) expect(s.joints['elbow' + sd].y).toBeLessThan(s.joints.headC.y - 0.05);
    }
    // The whip: elbows dropped well below the bar, forearms pointing up to it, on their way forward into the rack.
    const { f, s } = at(T.whip), J = s.joints;
    for (const sd of ['.L', '.R']) {
      expect(J['elbow' + sd].y).toBeLessThan(f.props.bar!.y - 0.15);
      expect(J['wrist' + sd].y).toBeGreaterThan(J['elbow' + sd].y + 0.1);
    }
  });

  test('the catch: the bar on the front of the shoulders, elbows forward and high, in a quarter squat', () => {
    for (const { f, s, t } of between(T.catch, T.hold)) {
      const J = s.joints, bar = f.props.bar!;
      const sh = J['shoulder.L'].clone().lerp(J['shoulder.R'], 0.5);
      expect(bar.y - sh.y).toBeGreaterThan(0.02);
      expect(bar.y - sh.y).toBeLessThan(0.08);
      expect(Math.abs(bar.z - sh.z)).toBeLessThan(0.05);
      for (const sd of ['.L', '.R']) {
        expect(J['elbow' + sd].z - J['shoulder' + sd].z).toBeGreaterThan(0.15);
        const u = J['elbow' + sd].clone().sub(J['shoulder' + sd]).normalize();
        expect(Math.abs(deg(Math.asin(u.y)))).toBeLessThan(20);
      }
      // A power catch: the hips stay above the knees.
      if (t <= T.absorb + 0.01) expect(J['hip.L'].y - J['knee.L'].y).toBeGreaterThan(0.25);
    }
    expect(at(T.absorb).s.knee[0]).toBeGreaterThan(45);
    expect(at(T.hold).s.knee[0]).toBeLessThan(10);
  });

  test('lifter and bar together stay balanced over the feet (over the balls when up on the toes)', () => {
    for (let i = 0; i < 240; i++) {
      const { f, s, q } = at(i / 240);
      expect(Math.abs(systemCentre(s, f.props.bar!).z - balancePoint(s, q.heel).z)).toBeLessThan(0.025);
    }
  });

  test('the balls of the feet stay planted; the heels are down except in the jump', () => {
    const b0 = frames[0].s.joints;
    for (const { s, t } of frames) {
      for (const k of ['ball.L', 'ball.R']) expect(s.joints[k].distanceTo(b0[k])).toBeLessThan(0.004);
      if (t < T.power || t > T.turnover) {
        for (const k of ['ankle.L', 'ankle.R']) expect(s.joints[k].distanceTo(b0[k])).toBeLessThan(0.004);
      }
    }
  });

  test('the fit is done once per figure', () => {
    expect(fitPowerClean(model)).toBe(fitPowerClean(model));
  });
});
