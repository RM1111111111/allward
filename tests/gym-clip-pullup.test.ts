/**
 * Verification for the pull-up demonstration (shared checks in tests/helpers/clipChecks.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { centreOfMass, rigOf, verticesOf } from '../src/features/gym/anim/rig';
import {
  BAR, CLEAR, depressAt, fitPullUp, GRIP, heightAt, PHASES, pullUp,
} from '../src/features/gym/anim/clips/pullUp';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, sampleClip, skinner, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, pullUp, N);
const skin = skinner(model, frames);
const f = fitPullUp(model);
const topIndex = frames.reduce((best, x, i) => (x.f.body.pelvis.y > frames[best].f.body.pelvis.y ? i : best), 0);
const hang = frames[0], top = frames[topIndex];
const meshFrames = [...Array.from({ length: N / 6 }, (_, i) => i * 6), topIndex];
const deg = (r: number) => (r * 180) / Math.PI;
const mid = (s: (typeof frames)[number]['s'], a: string) => s.joints[a + '.L'].clone().add(s.joints[a + '.R']).multiplyScalar(0.5);
// The body but not the arms (which reach up to the bar).
const trunkAndLegs = Array.from(verticesOf(model, ['hips', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck', 'head', 'thigh.L', 'thigh.R', 'shin.L', 'shin.R', 'foot.L', 'foot.R'].map((b) => R.bone[b]), 0.5));
const headC = R.lm('headC');
const headFront = Array.from(verticesOf(model, [R.bone.head], 0.6)).filter((v) => model.positions[v * 3 + 2] > headC.z + 0.3);
const chin = headFront.reduce((a, v) => (model.positions[v * 3 + 1] < model.positions[a * 3 + 1] ? v : a), headFront[0]);
/** A skin point's distance from the bar's surface. */
const fromBar = (w: Float32Array, v: number) => Math.hypot(w[v * 3 + 1] - f.barY, w[v * 3 + 2] - BAR.z) - BAR.r;

describe('pull-up: the bar and the grip', () => {
  test('both hands hold the bar overhand, a little wider than the shoulders, every frame', () => {
    for (const { s, f: fr } of frames) {
      for (const [i, sgn] of [[0, 1], [1, -1]] as const) {
        const a = fr.body.arms[i];
        expect(s.grips[i].distanceTo(a.grip)).toBeLessThan(0.002);
        expect(a.grip.x).toBeCloseTo(sgn * GRIP, 9);
        expect(a.grip.y).toBeCloseTo(f.barY, 9);
        expect(a.grip.z).toBeCloseTo(BAR.z, 9);
        expect(a.axis.x).toBe(-sgn);
      }
      const shoulders = Math.abs(s.joints['shoulder.L'].x - s.joints['shoulder.R'].x) / 2;
      expect(GRIP).toBeGreaterThan(shoulders + 0.02);
      expect(GRIP).toBeLessThan(shoulders * 1.5);
    }
  });

  test('the station is set up at the fitted bar height', () => {
    expect(pullUp.equipment).toEqual(['pullUpBar']);
    expect(pullUp.prepare(model).kit?.pullUpBar).toEqual({ y: f.barY, z: BAR.z, half: BAR.half, r: BAR.r });
    // A real station's height: a tall reach, but within normal sizes.
    expect(f.barY).toBeGreaterThan(2.1);
    expect(f.barY).toBeLessThan(2.6);
  });

  test('the feet stay clear of the floor all the way', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      for (const v of trunkAndLegs) expect(w[v * 3 + 1]).toBeGreaterThan(0.1);
    }
  });

  test('the face, neck, chest and legs never touch the bar', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      for (const v of trunkAndLegs) {
        if (Math.abs(w[v * 3]) > BAR.half) continue;
        expect(fromBar(w, v)).toBeGreaterThan(CLEAR - 0.003);
      }
    }
  });

  test('at the top the chin is over the bar', () => {
    const w = skin(topIndex);
    expect(w[chin * 3 + 1]).toBeGreaterThan(f.barY + BAR.r - 0.002);
    // And the face behind it, not over it.
    expect(w[chin * 3 + 2]).toBeLessThan(BAR.z);
  });
});

describe('pull-up: body', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('starts from a full, dead hang: arms straight, shoulders up', () => {
    for (const i of [0, 1]) expect(hang.s.elbow[i]).toBeLessThan(10);
    expect(hang.f.body.depress).toBeLessThan(0);
  });

  test('shoulders set down and back first, then the elbows do the pulling', () => {
    expect(depressAt(0.35)).toBeGreaterThan(0.2);
    // Most of the shoulder movement is done in the first third of the climb.
    expect(depressAt(0.3) - depressAt(0)).toBeGreaterThan(0.8 * (depressAt(1) - depressAt(0)));
  });

  test('the elbows bend steadily as the body rises, ending tightly bent at the top', () => {
    const climb = frames.filter((x) => x.t >= PHASES.hang && x.t <= PHASES.up);
    for (let i = 1; i < climb.length; i++) expect(climb[i].s.elbow[0]).toBeGreaterThan(climb[i - 1].s.elbow[0] - 0.01);
    expect(top.s.elbow[0]).toBeGreaterThan(140);
    expect(top.s.elbow[0]).toBeLessThan(162);
    // Both arms alike.
    for (const { s } of frames) expect(Math.abs(s.elbow[0] - s.elbow[1])).toBeLessThan(0.5);
  });

  test('no swinging: the weight hangs straight under the bar the whole time', () => {
    for (const { s } of frames) {
      const c = centreOfMass(s);
      expect(Math.abs(c.z - BAR.z)).toBeLessThan(0.005);
      expect(Math.abs(c.x)).toBeLessThan(0.005);
    }
  });

  test('legs still: the knees and ankles hold their shape', () => {
    for (const { s } of frames) {
      for (const i of [0, 1]) {
        expect(Math.abs(s.knee[i] - hang.s.knee[i])).toBeLessThan(1);
        expect(Math.abs(s.ankle[i] - hang.s.ankle[i])).toBeLessThan(1);
      }
    }
  });

  test('the body stays close to upright, leaning back only a little', () => {
    for (const { s } of frames) {
      const t = mid(s, 'shoulder').sub(mid(s, 'hip'));
      const back = deg(Math.atan2(-t.z, t.y));
      expect(back).toBeGreaterThan(-1);
      expect(back).toBeLessThan(15);
    }
  });

  test('joints stay within natural ranges', () => {
    for (const { s } of frames) {
      for (const i of [0, 1]) {
        expect(s.wristBend[i]).toBeLessThan(55);
        expect(s.wristTwist[i]).toBeLessThan(90);
        expect(s.knee[i]).toBeLessThan(20);
        expect(s.ankle[i]).toBeLessThan(50);
      }
    }
  });

  test('the fit is done once per figure', () => {
    expect(fitPullUp(model)).toBe(fitPullUp(model));
  });
});

describe('pull-up: movement', () => {
  test('starts and ends in the hang, so the loop is seamless', () => {
    expect(heightAt(0)).toBe(0);
    expect(heightAt(1)).toBe(0);
    expect(heightAt((PHASES.up + PHASES.top) / 2)).toBeGreaterThan(0.98);
    expectSeamless(model, pullUp);
  });

  test('moves smoothly: no jumps, snaps or teleporting', () => {
    expect(worstJerk(model, pullUp, ['hip.L', 'shoulder.L', 'elbow.L', 'headC', 'ankle.L'])).toBeLessThan(0.002);
  });

  test('never stops for long', () => {
    expect(longestStill(model, pullUp, ['hip.L', 'shoulder.L'])).toBeLessThan(0.35);
  });

  test('lowers under control, more slowly than it rises', () => {
    expect(PHASES.down - PHASES.top).toBeGreaterThan(PHASES.up - PHASES.hang);
  });
});

describe('pull-up: camera and highlighting', () => {
  test('every angle keeps the back, arms and bar in clear view', () => {
    expectGoodCamera(model, pullUp);
  });

  test('lats are the main muscle; biceps, upper back and forearms assist', () => {
    const a = EXERCISE_ASSETS['ex-pullup'];
    expect(a.status).toBe('verified');
    expect(a.primary).toEqual(['lats']);
    expect(a.secondary).toEqual(['biceps', 'upperBack', 'forearms']);
    for (const m of [...a.primary, ...a.secondary]) expect(model.muscles[m]?.index.length).toBeGreaterThan(100);
  });
});
