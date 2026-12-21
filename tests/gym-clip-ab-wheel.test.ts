/**
 * Verification for the ab wheel rollout (shared checks in tests/helpers/clipSuite.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { AB_WHEEL, abWheelRollout, fitAbWheel, PHASES, rollAt } from '../src/features/gym/anim/clips/abWheel';
import { clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, abWheelRollout);
const { frames, skin, meshFrames, hands } = c;
const f = fitAbWheel(model);
const startIndex = frames.reduce((b, x, i) => (rollAt(x.t) < rollAt(frames[b].t) ? i : b), 0);
const outIndex = frames.reduce((b, x, i) => (rollAt(x.t) > rollAt(frames[b].t) ? i : b), 0);
const deg = (r: number) => (r * 180) / Math.PI;
type S = (typeof frames)[0]['s'];
/** The bend at the hips: between the thighs' line (knees to hips) and the trunk's (hips to shoulders), degrees. */
const hipBend = (s: S) => {
  const hips = mid(s, 'hip.L', 'hip.R');
  const thigh = hips.clone().sub(mid(s, 'knee.L', 'knee.R')).normalize();
  const trunk = mid(s, 'shoulder.L', 'shoulder.R').sub(hips).normalize();
  return deg(thigh.angleTo(trunk));
};

describeClipBasics(c, {
  name: 'ab wheel rollout', clip: abWheelRollout, primary: ['abs'], secondary: ['lats', 'obliques', 'frontDelts'],
  smooth: ['shoulder.L', 'hip.L', 'wrist.L', 'headC'],
});

describe('ab wheel: kneeling on the pad', () => {
  test('knees and feet stay put on the pad', () => {
    const j0 = frames[0].s.joints;
    for (const { s } of frames) {
      for (const k of ['ankle.L', 'ankle.R']) expect(s.joints[k].distanceTo(j0[k])).toBeLessThan(0.006);
      for (const k of ['knee.L', 'knee.R']) expect(s.joints[k].distanceTo(j0[k])).toBeLessThan(0.03);
    }
  });

  test('the knees and the tops of the feet rest on the pad, nothing sinks into it or the floor', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      let low = Infinity;
      for (let v = 0; v < model.vertices; v++) low = Math.min(low, w[v * 3 + 1]);
      expect(Math.abs(low - f.pad.thick)).toBeLessThan(0.007);
    }
    // Everything low down lies over the pad.
    const w = skin(meshFrames[0]);
    for (let v = 0; v < model.vertices; v++) if (w[v * 3 + 1] < 0.03 && !hands.has(v)) {
      expect(w[v * 3 + 2]).toBeGreaterThan(f.pad.z0);
      expect(w[v * 3 + 2]).toBeLessThan(f.pad.z1);
    }
  });
});

describe('ab wheel: the rollout', () => {
  test('both hands stay on the grips, the wheel rolls on the floor without slipping', () => {
    const z0 = frames[0].f.props.wheel!.at.z - frames[0].f.props.wheel!.spin * AB_WHEEL.r;
    for (const { s, f: fr } of frames) {
      const w = fr.props.wheel!;
      expect(w.at.y).toBeCloseTo(AB_WHEEL.r, 9);
      expect(w.at.z - w.spin * AB_WHEEL.r).toBeCloseTo(z0, 6);
      for (const i of [0, 1]) {
        const g = s.grips[i];
        expect(Math.abs(Math.abs(g.x) - AB_WHEEL.grip)).toBeLessThan(0.002);
        expect(Math.hypot(g.y - w.at.y, g.z - w.at.z)).toBeLessThan(0.002);
      }
    }
  });

  test('the arms stay straight while the body opens out into a long line', () => {
    for (const { s } of frames) for (const e of s.elbow) expect(e).toBeLessThan(12);
    const a = frames[startIndex], b = frames[outIndex];
    expect(b.f.props.wheel!.at.z - a.f.props.wheel!.at.z).toBeGreaterThan(0.7);
    expect(hipBend(a.s)).toBeGreaterThan(45);
    expect(hipBend(b.s)).toBeLessThan(25);
    expect(mid(b.s, 'hip.L', 'hip.R').y).toBeLessThan(mid(a.s, 'hip.L', 'hip.R').y - 0.1);
    // The arms reach out overhead at the far point.
    const arm = b.s.grips[0].clone().sub(b.s.joints['shoulder.L']);
    expect(deg(Math.atan2(arm.z, -arm.y))).toBeGreaterThan(44);
  });

  test('the back stays braced (never arched), the wrists firm, and the roll out is the slower half', () => {
    for (const { f: fr } of frames) for (const x of fr.body.spine) expect(x).toBeLessThanOrEqual(0);
    for (const { s } of frames) for (const w of s.wristBend) expect(Math.abs(w)).toBeLessThan(35);
    expect(PHASES.out - PHASES.set).toBeGreaterThan(PHASES.back - PHASES.pause);
  });

  test('the body never passes through the wheel', () => {
    for (const i of meshFrames) {
      const w = skin(i), at = frames[i].f.props.wheel!.at;
      for (let v = 0; v < model.vertices; v++) {
        if (Math.abs(w[v * 3]) > AB_WHEEL.half + 0.012) continue;
        expect(Math.hypot(w[v * 3 + 1] - at.y, w[v * 3 + 2] - at.z)).toBeGreaterThan(AB_WHEEL.r);
      }
    }
  });
});
