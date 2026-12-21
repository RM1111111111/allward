/**
 * Verification for the chin-up (shares the pull-up's set-up; shared checks in tests/helpers/clipSuite.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { centreOfMass, rigOf, solveBody, verticesOf } from '../src/features/gym/anim/rig';
import { BAR, chinUp, fitPullUp, frameAt, OVERHAND, UNDERHAND } from '../src/features/gym/anim/clips/pullUp';
import { clipContext, describeClipBasics } from './helpers/clipSuite';

const model = humanModel();
const R = rigOf(model);
const c = clipContext(model, chinUp);
const { frames, skin } = c;
const f = fitPullUp(model, UNDERHAND);
const topIndex = frames.reduce((best, x, i) => (x.f.body.pelvis.y > frames[best].f.body.pelvis.y ? i : best), 0);
const headC = R.lm('headC');
const headFront = Array.from(verticesOf(model, [R.bone.head], 0.6)).filter((v) => model.positions[v * 3 + 2] > headC.z + 0.3);
const chin = headFront.reduce((a, v) => (model.positions[v * 3 + 1] < model.positions[a * 3 + 1] ? v : a), headFront[0]);

describeClipBasics(c, {
  name: 'chin-up', clip: chinUp, primary: ['lats', 'biceps'], secondary: ['upperBack', 'forearms'],
  smooth: ['hip.L', 'shoulder.L', 'elbow.L', 'headC', 'ankle.L'], still: ['hip.L', 'shoulder.L'],
});

describe('chin-up: grip and bar', () => {
  test('underhand (palms facing the body), about shoulder-width, both hands fixed to the bar', () => {
    for (const { s, f: fr } of frames) {
      for (const [i, sgn] of [[0, 1], [1, -1]] as const) {
        const a = fr.body.arms[i];
        expect(s.grips[i].distanceTo(a.grip)).toBeLessThan(0.002);
        expect(a.grip.x).toBeCloseTo(sgn * UNDERHAND.grip, 9);
        expect(a.grip.y).toBeCloseTo(f.barY, 9);
        // Thumbs point outwards: the opposite of the pull-up's overhand grip.
        expect(a.axis.x).toBe(sgn);
      }
      const shoulders = Math.abs(s.joints['shoulder.L'].x - s.joints['shoulder.R'].x) / 2;
      expect(UNDERHAND.grip).toBeGreaterThan(shoulders - 0.05);
      expect(UNDERHAND.grip).toBeLessThan(shoulders + 0.05);
    }
  });

  test('at the top the chin is over the bar, the face behind it', () => {
    const w = skin(topIndex);
    expect(w[chin * 3 + 1]).toBeGreaterThan(f.barY + BAR.r - 0.002);
    expect(w[chin * 3 + 2]).toBeLessThan(BAR.z);
  });
});

describe('chin-up: body', () => {
  test('from a dead hang to elbows tightly bent, elbows in front rather than flared', () => {
    expect(frames[0].s.elbow[0]).toBeLessThan(10);
    const top = frames[topIndex].s;
    expect(top.elbow[0]).toBeGreaterThan(135);
    expect(top.elbow[0]).toBeLessThan(162);
    // Elbows closer in and further forward than the pull-up's.
    const pull = solveBody(model, frameAt(model, 1, OVERHAND).body);
    expect(top.joints['elbow.L'].x).toBeLessThan(pull.joints['elbow.L'].x - 0.06);
    expect(top.joints['elbow.L'].z).toBeGreaterThan(pull.joints['elbow.L'].z + 0.03);
  });

  test('no swinging: the weight hangs under the bar', () => {
    for (const { s } of frames) {
      const m = centreOfMass(s);
      expect(Math.abs(m.z - BAR.z)).toBeLessThan(0.005);
      expect(Math.abs(m.x)).toBeLessThan(0.005);
    }
  });

  test('joints stay within natural ranges', () => {
    for (const { s } of frames) {
      for (const i of [0, 1]) {
        expect(s.wristBend[i]).toBeLessThan(55);
        expect(s.knee[i]).toBeLessThan(20);
      }
    }
  });
});
