/**
 * Verification for the conventional deadlift demonstration (shared checks in
 * tests/helpers/clipChecks.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, skinVertices, verticesOf } from '../src/features/gym/anim/rig';
import { BAR } from '../src/features/gym/anim/clips/benchPress';
import {
  barAt, barClearance, deadlift, depthAt, fitDeadlift, GRIP, legFront, midFeet, PHASES, systemCentre,
} from '../src/features/gym/anim/clips/deadlift';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, sampleClip, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, deadlift, N);
const f = fitDeadlift(model);
const legs = legFront(model);
const floorIndex = 0;
// The top of the lift: the frame where the bar is highest.
const lockIndex = frames.reduce((best, x, i) => (x.f.props.bar!.y > frames[best].f.props.bar!.y ? i : best), 0);
const floor = frames[floorIndex], lock = frames[lockIndex];
const mid = (s: (typeof frames)[number]['s'], a: string) => s.joints[a + '.L'].clone().add(s.joints[a + '.R']).multiplyScalar(0.5);
const handBones = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + sd]);
const hands = verticesOf(model, [...handBones('.L'), ...handBones('.R')], 0.3);
const legVerts = verticesOf(model, ['thigh.L', 'thigh.R', 'shin.L', 'shin.R'].map((b) => R.bone[b]).filter((b) => b !== undefined), 0.5);
const deg = (r: number) => (r * 180) / Math.PI;

describe('deadlift: the bar', () => {
  test('the hands hold the bar just outside the legs, overhand, every frame', () => {
    for (const { s, f: fr } of frames) {
      for (const i of [0, 1]) expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.003);
      expect(Math.abs(fr.body.arms[0].grip.x - fr.props.bar!.x)).toBeCloseTo(GRIP, 6);
    }
    // The hands never touch the legs.
    for (const i of [floorIndex, Math.round(N * 0.2), Math.round(N * 0.3), lockIndex]) {
      const s = frames[i].s;
      const h = skinVertices(model, s.matrices, hands), l = skinVertices(model, s.matrices, legVerts);
      let gap = Infinity;
      for (let a = 0; a < hands.length; a += 3) {
        for (let b = 0; b < legVerts.length; b += 2) {
          const d = Math.hypot(h[a * 3] - l[b * 3], h[a * 3 + 1] - l[b * 3 + 1], h[a * 3 + 2] - l[b * 3 + 2]);
          if (d < gap) gap = d;
        }
      }
      expect(gap).toBeGreaterThan(0.005);
    }
  });

  test('starts with the plates on the floor, over the middle of the feet', () => {
    const bar = floor.f.props.bar!;
    expect(bar.y).toBeCloseTo(BAR.plateR, 6);
    expect(Math.abs(bar.z - midFeet(floor.s).z)).toBeLessThan(0.04);
    for (const { f: fr } of frames) expect(fr.props.bar!.y).toBeGreaterThanOrEqual(BAR.plateR - 1e-9);
  });

  test('travels in a straight line, within 5° of vertical', () => {
    const top = barAt(f, 0), bottom = barAt(f, 1);
    expect(deg(Math.atan2(Math.abs(top.z - bottom.z), top.y - bottom.y))).toBeLessThan(5);
    for (const { f: fr } of frames) {
      const b = fr.props.bar!;
      const along = (b.y - bottom.y) / (top.y - bottom.y);
      expect(Math.abs(b.z - (bottom.z + (top.z - bottom.z) * along))).toBeLessThan(1e-6);
    }
  });

  test('stays close to the legs without passing through them; starts against the shins', () => {
    for (const { s, f: fr } of frames) {
      const c = barClearance(model, s, legs, fr.props.bar!);
      expect(c).toBeGreaterThan(-0.002);
      expect(c).toBeLessThan(0.045);
    }
    expect(barClearance(model, floor.s, legs, floor.f.props.bar!)).toBeLessThan(0.02);
    expect(barClearance(model, lock.s, legs, lock.f.props.bar!)).toBeLessThan(0.015);
  });

  test('lifter and bar together stay balanced over the middle of the feet', () => {
    for (const { s, f: fr } of frames) {
      expect(Math.abs(systemCentre(s, fr.props.bar!).z - midFeet(s).z)).toBeLessThan(0.015);
    }
  });
});

describe('deadlift: body', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('arms stay straight: the legs and hips do the lifting', () => {
    for (const { s } of frames) for (const i of [0, 1]) expect(s.elbow[i]).toBeLessThan(10);
  });

  test('the back stays flat and the head in line with it', () => {
    for (const { f: fr } of frames) {
      expect(fr.body.spine).toEqual([0, 0, 0, 0.03, 0.05]);
      expect(fr.body.neck).toBeGreaterThan(-0.15);
      expect(fr.body.neck).toBeLessThanOrEqual(0);
    }
  });

  test('set-up: hips above the knees, shoulders a little in front of the bar', () => {
    const s = floor.s, bar = floor.f.props.bar!;
    expect(mid(s, 'hip').y - mid(s, 'knee').y).toBeGreaterThan(0.1);
    const ahead = mid(s, 'shoulder').z - bar.z;
    expect(ahead).toBeGreaterThan(0.02);
    expect(ahead).toBeLessThan(0.15);
    // Shoulders above the hips, back angled up from them.
    expect(mid(s, 'shoulder').y - mid(s, 'hip').y).toBeGreaterThan(0.08);
  });

  test('lockout: standing tall, knees straight, trunk upright (not leaning back)', () => {
    const s = lock.s;
    for (const i of [0, 1]) expect(s.knee[i]).toBeLessThan(8);
    // Through the whole moment standing tall the knees stay close to straight.
    for (const { t, s: q } of frames) if (t > PHASES.up && t < PHASES.top) expect(q.knee[0]).toBeLessThan(10);
    const trunk = mid(s, 'shoulder').sub(mid(s, 'hip'));
    const lean = deg(Math.atan2(trunk.z, trunk.y));
    expect(Math.abs(lean)).toBeLessThan(8);
  });

  test('knees track out over the toes, and joints stay within natural ranges', () => {
    for (const { s } of frames) {
      for (const [i, sd, sign] of [[0, '.L', 1], [1, '.R', -1]] as const) {
        expect(sign * (s.joints['knee' + sd].x - s.joints['ankle' + sd].x)).toBeGreaterThan(-0.005);
        expect(s.knee[i]).toBeLessThan(100);
        expect(s.ankle[i]).toBeLessThan(35);
        expect(s.wristBend[i]).toBeLessThan(25);
      }
    }
  });

  test('the fit is done once per figure', () => {
    expect(fitDeadlift(model)).toBe(fitDeadlift(model));
  });
});

describe('deadlift: movement', () => {
  test('starts and ends on the floor, so the loop is seamless', () => {
    expect(depthAt(0)).toBe(1);
    expect(depthAt(1)).toBe(1);
    expect(depthAt((PHASES.up + PHASES.top) / 2)).toBeLessThan(0.01);
    expectSeamless(model, deadlift);
  });

  test('moves smoothly: no jumps, snaps or teleporting', () => {
    expect(worstJerk(model, deadlift, ['hip.L', 'knee.L', 'shoulder.L', 'headC', 'wrist.L'])).toBeLessThan(0.002);
  });

  test('the dead stop on the floor is brief', () => {
    expect(longestStill(model, deadlift, ['hip.L', 'shoulder.L'])).toBeLessThan(0.35);
  });

  test('lowers under control, no faster than it lifts', () => {
    expect(PHASES.down - PHASES.top).toBeGreaterThan(PHASES.up - PHASES.floor);
  });
});

describe('deadlift: camera and highlighting', () => {
  test('every angle keeps the back, hips, knees and bar in clear view', () => {
    expectGoodCamera(model, deadlift);
  });

  test('hamstrings, glutes and lower back work; upper back, traps, forearms and quads assist', () => {
    const a = EXERCISE_ASSETS['ex-deadlift'];
    expect(a.status).toBe('verified');
    expect(a.primary).toEqual(['hamstrings', 'glutes', 'lowerBack']);
    expect(a.secondary).toEqual(['upperBack', 'traps', 'forearms', 'quads']);
    for (const m of [...a.primary, ...a.secondary]) expect(model.muscles[m]?.index.length).toBeGreaterThan(100);
  });
});
