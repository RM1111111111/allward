/**
 * Verification for the Russian twist with a medicine ball (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { solveBody, TWIST_SHARE } from '../src/features/gym/anim/rig';
import { MAT, MED_BALL, russianTwist, TWIST, twistAt } from '../src/features/gym/anim/clips/russianTwist';
import { clipContext, describeClipBasics } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, russianTwist);
const { frames, skin, meshFrames, hands } = c;
const deg = (r: number) => (r * 180) / Math.PI;
type S = (typeof frames)[0]['s'];
/** The shoulders' line turned from the hips' line, seen from above (degrees; + = towards the figure's left). */
const turn = (s: S) => {
  const a = s.joints['shoulder.L'].clone().sub(s.joints['shoulder.R']);
  const b = s.joints['hip.L'].clone().sub(s.joints['hip.R']);
  return deg(Math.atan2(b.z, b.x) - Math.atan2(a.z, a.x));
};
const leftIndex = frames.reduce((b, x, i) => (twistAt(x.t) > twistAt(frames[b].t) ? i : b), 0);
const rightIndex = frames.reduce((b, x, i) => (twistAt(x.t) < twistAt(frames[b].t) ? i : b), 0);

describeClipBasics(c, {
  name: 'Russian twist', clip: russianTwist, primary: ['obliques'], secondary: ['abs'],
  smooth: ['shoulder.L', 'shoulder.R', 'wrist.L', 'headC'],
});

describe('Russian twist: the rig’s spine turn', () => {
  test('is shared along the spine, mostly through the upper back, and adds up to the whole turn', () => {
    expect(TWIST_SHARE.reduce((a, x) => a + x, 0)).toBeCloseTo(1, 9);
    expect(TWIST_SHARE[4] + TWIST_SHARE[3]).toBeGreaterThan(0.5);
    expect(TWIST_SHARE[0]).toBeLessThan(0.1);
  });

  test('without a turn, a pose is exactly what it was before the turn existed', () => {
    const g = frames[0].f.body;
    const a = solveBody(model, { ...g, twist: 0 }), b = solveBody(model, { ...g, twist: undefined });
    for (let i = 0; i < a.matrices.length; i++) expect(a.matrices[i]).toBeCloseTo(b.matrices[i], 9);
  });
});

describe('Russian twist: seated and still below the ribs', () => {
  test('hips and feet stay put, the knees bent and steady', () => {
    const j0 = frames[0].s.joints;
    for (const { s } of frames) {
      for (const k of ['hip.L', 'hip.R', 'ankle.L', 'ankle.R', 'knee.L', 'knee.R']) expect(s.joints[k].distanceTo(j0[k])).toBeLessThan(0.005);
      for (const k of s.knee) { expect(k).toBeGreaterThan(80); expect(k).toBeLessThan(100); }
    }
  });

  test('the seat and heels rest on the mat, nothing sinks into it', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      let low = Infinity;
      for (let v = 0; v < model.vertices; v++) low = Math.min(low, w[v * 3 + 1]);
      expect(Math.abs(low - MAT.thick)).toBeLessThan(0.007);
    }
  });

  test('a long back leaning back, not slumped', () => {
    for (const { f } of frames) expect(f.body.spine.reduce((a, x) => a + Math.abs(x), 0)).toBeLessThan(0.12);
    const s = frames[0].s;
    const lean = s.joints['shoulder.L'].clone().add(s.joints['shoulder.R']).multiplyScalar(0.5).sub(s.joints['hip.L'].clone().add(s.joints['hip.R']).multiplyScalar(0.5));
    const a = deg(Math.atan2(-lean.z, lean.y));
    expect(a).toBeGreaterThan(20);
    expect(a).toBeLessThan(45);
  });
});

describe('Russian twist: the turn and the ball', () => {
  test('the chest turns well to each side, evenly, from the ribs', () => {
    expect(turn(frames[leftIndex].s)).toBeGreaterThan(28);
    expect(turn(frames[rightIndex].s)).toBeLessThan(-28);
    expect(Math.abs(turn(frames[leftIndex].s) + turn(frames[rightIndex].s))).toBeLessThan(2);
    expect(deg(TWIST)).toBeLessThan(50);
  });

  test('both palms stay on the ball’s sides; it goes beside each hip at the ends of the turn', () => {
    for (const { s, f } of frames) {
      const b = f.props.ball!.at;
      for (const i of [0, 1]) {
        expect(s.grips[i].distanceTo(f.body.arms[i].grip)).toBeLessThan(0.002);
        expect(Math.abs(s.grips[i].distanceTo(b) - (MED_BALL.r + 0.012))).toBeLessThan(0.002);
      }
      expect(b.y - MED_BALL.r).toBeGreaterThan(0.05);
      for (const e of s.elbow) { expect(e).toBeGreaterThan(45); expect(e).toBeLessThan(115); }
      for (const w of s.wristBend) expect(Math.abs(w)).toBeLessThan(30);
    }
    const L = frames[leftIndex], R = frames[rightIndex];
    expect(L.f.props.ball!.at.x).toBeGreaterThan(L.s.joints['hip.L'].x + 0.2);
    expect(R.f.props.ball!.at.x).toBeLessThan(R.s.joints['hip.R'].x - 0.2);
  });

  test('the ball never passes through the body or the legs', () => {
    for (const i of meshFrames) {
      const w = skin(i), b = frames[i].f.props.ball!.at;
      for (let v = 0; v < model.vertices; v++) {
        if (hands.has(v)) continue;
        expect(new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]).distanceTo(b)).toBeGreaterThan(MED_BALL.r + 0.004);
      }
    }
  });
});
