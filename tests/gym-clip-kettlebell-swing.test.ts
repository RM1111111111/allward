/**
 * Verification for the kettlebell swing (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { armAt, KB, kettlebellSwing, SWING } from '../src/features/gym/anim/clips/kettlebellSwing';
import { clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, kettlebellSwing);
const { frames, skin, meshFrames, hands } = c;
const deg = (r: number) => (r * 180) / Math.PI;
type S = (typeof frames)[0]['s'];
/** The trunk's lean forward from upright: hips' middle to the shoulders' middle (degrees). */
const lean = (s: S) => {
  const d = mid(s, 'shoulder.L', 'shoulder.R').sub(mid(s, 'hip.L', 'hip.R'));
  return deg(Math.atan2(d.z, d.y));
};
const backIndex = frames.reduce((b, x, i) => (armAt(x.t) < armAt(frames[b].t) ? i : b), 0);
const topIndex = frames.reduce((b, x, i) => (armAt(x.t) > armAt(frames[b].t) ? i : b), 0);

describeClipBasics(c, {
  name: 'kettlebell swing', clip: kettlebellSwing, primary: ['glutes', 'hamstrings'], secondary: ['lowerBack', 'abs', 'frontDelts', 'forearms'],
  smooth: ['hip.L', 'shoulder.L', 'wrist.L', 'headC'], feetPlanted: true,
});

describe('kettlebell swing: a hinge, not a squat', () => {
  test('the knees only ever bend a little', () => {
    for (const { s } of frames) for (const k of s.knee) { expect(k).toBeGreaterThan(3); expect(k).toBeLessThan(30); }
  });

  test('hinged with a flat back at the back of the swing; standing tall at the top', () => {
    expect(lean(frames[backIndex].s)).toBeGreaterThan(45);
    expect(Math.abs(lean(frames[topIndex].s))).toBeLessThan(6);
    for (const { f } of frames) for (const x of f.body.spine) expect(x).toBeGreaterThanOrEqual(0);
  });

  test('the hips stand tall before the bell reaches the top, and stay tall until it falls back to the legs', () => {
    for (const { s, t } of frames) if (armAt(t) > SWING.top - 35) expect(lean(s)).toBeLessThan(8);
  });
});

describe('kettlebell swing: the bell', () => {
  test('both hands stay on the handle, the arms straight, the wrists firm', () => {
    for (const { s, f } of frames) {
      for (const i of [0, 1]) expect(s.grips[i].distanceTo(f.body.arms[i].grip)).toBeLessThan(0.002);
      for (const e of s.elbow) expect(e).toBeLessThan(15);
      for (const w of s.wristBend) expect(Math.abs(w)).toBeLessThan(25);
      // The bell hangs on along the arms' line from the handle.
      const k = f.props.kettlebell!;
      const handle = s.grips[0].clone().lerp(s.grips[1], 0.5);
      expect(k.at.clone().addScaledVector(k.up, KB.handleUp).distanceTo(handle)).toBeLessThan(0.003);
    }
  });

  test('it floats to chest height at the top and goes back between the legs, behind the knees', () => {
    const top = frames[topIndex], back = frames[backIndex];
    const sh = mid(top.s, 'shoulder.L', 'shoulder.R');
    const bt = top.f.props.kettlebell!.at;
    expect(bt.y).toBeGreaterThan(sh.y - 0.3);
    expect(bt.y).toBeLessThan(sh.y + 0.05);
    const bb = back.f.props.kettlebell!.at;
    expect(bb.z).toBeLessThan(mid(back.s, 'knee.L', 'knee.R').z);
    expect(Math.abs(bb.x)).toBeLessThan(0.01);
    expect(bb.y - KB.r).toBeGreaterThan(0.2);
  });

  test('the bell never passes through the body or the legs', () => {
    for (const i of meshFrames) {
      const w = skin(i), b = frames[i].f.props.kettlebell!.at;
      for (let v = 0; v < model.vertices; v++) {
        if (hands.has(v)) continue;
        expect(new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]).distanceTo(b)).toBeGreaterThan(KB.r + 0.004);
      }
    }
  });
});
