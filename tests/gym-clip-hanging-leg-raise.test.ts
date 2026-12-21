/**
 * Verification for the hanging leg raise (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { centreOfMass } from '../src/features/gym/anim/rig';
import { BAR, fitLegRaise, hangingLegRaise, PHASES, raiseAt } from '../src/features/gym/anim/clips/hangingLegRaise';
import { GRIP } from '../src/features/gym/anim/clips/pullUp';
import { angleDeg, clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, hangingLegRaise);
const { frames } = c;
const f = fitLegRaise(model);
const topIndex = frames.reduce((best, x, i) => (raiseAt(x.t) > raiseAt(frames[best].t) ? i : best), 0);
const DOWN = new Vector3(0, -1, 0);
/** The legs' angle from hanging straight down (hip to ankle), degrees. */
const legAngle = (s: (typeof frames)[number]['s']) => angleDeg(mid(s, 'ankle.L', 'ankle.R').sub(mid(s, 'hip.L', 'hip.R')), DOWN);

describeClipBasics(c, {
  name: 'hanging leg raise', clip: hangingLegRaise, primary: ['abs', 'hipFlexors'], secondary: ['forearms', 'obliques'],
  smooth: ['ankle.L', 'knee.L', 'hip.L', 'shoulder.L', 'headC'], still: ['ankle.L', 'knee.L'],
});

describe('hanging leg raise: the hang', () => {
  test('both hands stay fixed on the bar, overhand, every frame', () => {
    for (const { s, f: fr } of frames) {
      for (const [i, sgn] of [[0, 1], [1, -1]] as const) {
        expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.002);
        expect(fr.body.arms[i].grip.x).toBeCloseTo(sgn * GRIP, 9);
        expect(fr.body.arms[i].grip.y).toBeCloseTo(f.barY, 9);
        expect(fr.body.arms[i].axis.x).toBe(-sgn);
      }
    }
  });

  test('arms stay straight (the abs and hips do the work, not a pull)', () => {
    for (const { s } of frames) for (const i of [0, 1]) expect(s.elbow[i]).toBeLessThan(12);
  });

  test('no swinging: the weight stays under the hands as the legs rise', () => {
    for (const { s } of frames) {
      const m = centreOfMass(s);
      expect(Math.abs(m.z - BAR.z)).toBeLessThan(0.006);
      expect(Math.abs(m.x)).toBeLessThan(0.005);
    }
  });

  test('the bar is a real station height and the feet hang clear of the floor', () => {
    expect(f.barY).toBeGreaterThan(2.1);
    expect(f.barY).toBeLessThan(2.6);
    expect(hangingLegRaise.prepare(model).kit?.pullUpBar?.y).toBe(f.barY);
  });
});

describe('hanging leg raise: the legs', () => {
  test('from hanging straight to a little above level with the hips', () => {
    expect(legAngle(frames[0].s)).toBeLessThan(10);
    const top = legAngle(frames[topIndex].s);
    expect(top).toBeGreaterThan(85);
    expect(top).toBeLessThan(115);
  });

  test('knees nearly straight and the legs together all the way', () => {
    for (const { s } of frames) {
      for (const i of [0, 1]) expect(s.knee[i]).toBeLessThan(15);
      expect(s.joints['ankle.L'].distanceTo(s.joints['ankle.R'])).toBeLessThan(0.2);
    }
  });

  test('the pelvis curls up at the top: the lower back rounds a little', () => {
    const top = frames[topIndex].f.body.spine;
    expect(top[0]).toBeLessThan(-0.1);
    expect(frames[0].f.body.spine[0]).toBeCloseTo(0, 6);
  });

  test('lowers slowly, under control: longer down than up', () => {
    expect(PHASES.down - PHASES.top).toBeGreaterThan(PHASES.up - PHASES.hang);
  });
});
