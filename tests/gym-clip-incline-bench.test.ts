/**
 * Verification for the incline barbell bench press (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { BAR, barPhase, GRIP_HALF } from '../src/features/gym/anim/clips/benchPress';
import { outsideBench } from '../src/features/gym/anim/clips/adjustableBench';
import { fitInclineBench, inclineBench } from '../src/features/gym/anim/clips/inclineBench';
import { clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, inclineBench);
const { frames, skin, meshFrames, hands } = c;
const fit = fitInclineBench(model);

describeClipBasics(c, {
  name: 'incline bench press', clip: inclineBench, primary: ['chest'], secondary: ['frontDelts', 'triceps'],
  smooth: ['wrist.L', 'wrist.R', 'elbow.L', 'headC'], feetPlanted: true,
  // The bar touches the chest at the bottom: it may meet the skin, but never sink in.
  bodyGap: -0.004,
  surfaces: (p) => outsideBench(fit.bench, p), surfaceGap: -0.01,
});

describe('incline bench press: the bar', () => {
  test('both hands stay on the bar, a little wider than the shoulders, the bar level', () => {
    for (const { s, f } of frames) {
      [0, 1].forEach((i) => expect(s.grips[i].distanceTo(f.body.arms[i].grip)).toBeLessThan(0.001));
      expect(Math.abs(s.grips[0].x - s.grips[1].x - 2 * GRIP_HALF)).toBeLessThan(0.002);
      expect(Math.abs(s.grips[0].y - s.grips[1].y)).toBeLessThan(0.001);
    }
  });

  test('locks out over the shoulders and touches the upper chest, just below the collarbones', () => {
    const top = frames[0], bottom = frames.find((f) => barPhase(f.t).p === 1)!;
    const sh = mid(top.s, 'shoulder.L', 'shoulder.R');
    expect(Math.abs(top.f.props.bar!.z - sh.z)).toBeLessThan(0.03);
    for (const i of [0, 1]) expect(top.s.elbow[i]).toBeLessThan(12);
    const sb = mid(bottom.s, 'shoulder.L', 'shoulder.R');
    expect(bottom.f.props.bar!.z - sb.z).toBeGreaterThan(0.02);
    expect(bottom.f.props.bar!.z - sb.z).toBeLessThan(0.1);
    // A near-vertical path.
    expect(Math.abs(bottom.f.props.bar!.z - top.f.props.bar!.z)).toBeLessThan(0.08);
    let touch = Infinity;
    for (const i of meshFrames) {
      if (barPhase(frames[i].t).p !== 1) continue;
      const w = skin(i), bar = frames[i].f.props.bar!;
      for (let v = 0; v < model.vertices; v++) {
        if (hands.has(v) || Math.abs(w[v * 3]) > BAR.collar) continue;
        touch = Math.min(touch, Math.hypot(w[v * 3 + 1] - bar.y, w[v * 3 + 2] - bar.z) - BAR.r);
      }
    }
    expect(touch).toBeLessThan(0.004);
  });

  test('the bar clears the rack uprights and their hooks all the way', () => {
    const rack = fit.bench.rack!;
    for (const { f } of frames) expect(f.props.bar!.z - (rack.z + 0.03 + 0.09)).toBeGreaterThan(0.05);
    expect(rack.hookY).toBeLessThan(fit.top.y);
  });

  test('the elbows bend deeply at the bottom, wrists over the forearms', () => {
    const el = frames.map((f) => f.s.elbow[0]);
    expect(Math.max(...el)).toBeGreaterThan(110);
    for (const { s } of frames) for (const i of [0, 1]) expect(s.wristBend[i]).toBeLessThan(32);
    // The elbows below the bar, not flared straight out: the upper arm 40–75° from the trunk at the bottom.
    const b = frames.find((f) => barPhase(f.t).p === 1)!.s;
    const up = b.joints['elbow.L'].clone().sub(b.joints['shoulder.L']);
    const trunkDown = mid(b, 'hip.L', 'hip.R').sub(b.joints.neck).normalize();
    const ang = (up.angleTo(trunkDown) * 180) / Math.PI;
    expect(ang).toBeGreaterThan(40);
    expect(ang).toBeLessThan(80);
    expect(new Vector3().copy(up).y).toBeLessThan(0.05);
  });
});
