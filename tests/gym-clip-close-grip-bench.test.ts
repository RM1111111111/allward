/**
 * Verification for the close-grip bench press (shared checks in tests/helpers/clipSuite.ts).
 * It shares the bench press's set-up and bar path; what sets it apart is checked here: the
 * hands at shoulder width, the elbows tucked by the sides, and the bar touching lower down.
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { BAR, barPhase, benchPress, CLOSE, closeGripBench, PAD } from '../src/features/gym/anim/clips/benchPress';
import { solveBody } from '../src/features/gym/anim/rig';
import { angleDeg, clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, closeGripBench);
const { frames, skin, meshFrames, hands } = c;

/** How far a point is above the bench pad's top, where it is over the pad (Infinity elsewhere). */
const abovePad = (p: Vector3) =>
  Math.abs(p.x) < PAD.width / 2 && p.z > PAD.z0 && p.z < PAD.z1 && p.y < PAD.top + 0.2 && p.y > PAD.top - PAD.thick ? p.y - PAD.top : Infinity;

describeClipBasics(c, {
  name: 'close-grip bench press', clip: closeGripBench, primary: ['triceps'], secondary: ['chest', 'frontDelts'],
  smooth: ['wrist.L', 'wrist.R', 'elbow.L', 'headC'], feetPlanted: true,
  // The bar touches the chest at the bottom: it may meet the skin, but never sink in.
  bodyGap: -0.004,
  surfaces: (p) => abovePad(p), surfaceGap: -0.01,
});

describe('close-grip bench press: the grip and the elbows', () => {
  test('the hands hold the bar at shoulder width, closer than the regular bench press', () => {
    for (const { s, f } of frames) {
      [0, 1].forEach((i) => expect(s.grips[i].distanceTo(f.body.arms[i].grip)).toBeLessThan(0.001));
      const width = s.grips[0].x - s.grips[1].x;
      expect(Math.abs(width - 2 * CLOSE.gripHalf)).toBeLessThan(0.002);
      const shoulders = s.joints['shoulder.L'].x - s.joints['shoulder.R'].x;
      // About shoulder-width: not much narrower (wrist strain), not wide.
      expect(width / shoulders).toBeGreaterThan(1);
      expect(width / shoulders).toBeLessThan(1.3);
    }
  });

  test('the elbows stay tucked in by the sides, far less flared than the regular bench press', () => {
    const flare = (s: ReturnType<typeof solveBody>) => {
      const e = s.joints['elbow.L'].clone().sub(s.joints['shoulder.L']);
      return (Math.atan2(Math.abs(e.x), Math.abs(e.z)) * 180) / Math.PI;
    };
    const wide = benchPress.prepare(model);
    for (const { s, t } of frames) {
      if (barPhase(t).p < 0.5) continue;
      expect(flare(s)).toBeLessThan(35);
      expect(flare(solveBody(model, wide.sample(t).body))).toBeGreaterThan(flare(s) + 15);
    }
  });

  test('wrists stay stacked over the forearms, and the arms bend fully at the bottom', () => {
    for (const { s } of frames) for (const i of [0, 1]) expect(s.wristBend[i]).toBeLessThan(40);
    const el = frames.map((f) => f.s.elbow[0]);
    expect(Math.min(...el)).toBeLessThan(12);
    expect(Math.max(...el)).toBeGreaterThan(120);
  });
});

describe('close-grip bench press: the bar', () => {
  test('the bar comes down to the lower chest and touches it without sinking in', () => {
    let touch = Infinity;
    for (const i of meshFrames) {
      const w = skin(i), bar = frames[i].f.props.bar!;
      let closest = Infinity;
      for (let v = 0; v < model.vertices; v++) {
        if (hands.has(v) || Math.abs(w[v * 3]) > BAR.collar) continue;
        closest = Math.min(closest, Math.hypot(w[v * 3 + 1] - bar.y, w[v * 3 + 2] - bar.z) - BAR.r);
      }
      if (barPhase(frames[i].t).p === 1) touch = Math.min(touch, closest);
    }
    expect(touch).toBeLessThan(0.004);
    // Lower than the regular bench press's touch point, below the nipple line.
    const bottom = frames.find((f) => barPhase(f.t).p === 1)!;
    const sh = mid(bottom.s, 'shoulder.L', 'shoulder.R');
    expect(bottom.f.props.bar!.z - sh.z).toBeGreaterThan(0.17);
  });

  test('the forearms stand near vertical under the bar at the bottom', () => {
    const bottom = frames.find((f) => barPhase(f.t).p === 1)!.s;
    const fore = bottom.joints['wrist.L'].clone().sub(bottom.joints['elbow.L']);
    expect(angleDeg(fore, new Vector3(0, 1, 0))).toBeLessThan(30);
  });
});
