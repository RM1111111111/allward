/**
 * Verification for the Romanian deadlift demonstration (shared checks in
 * tests/helpers/clipChecks.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { BAR } from '../src/features/gym/anim/clips/benchPress';
import { barClearance, legFront, midFeet, systemCentre } from '../src/features/gym/anim/clips/deadlift';
import {
  barAt, BELOW_KNEE, depthAt, fitRomanianDeadlift, GRIP, KNEE, PHASES, romanianDeadlift, STANCE,
} from '../src/features/gym/anim/clips/romanianDeadlift';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, sampleClip, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const N = 120;
const frames = sampleClip(model, romanianDeadlift, N);
const f = fitRomanianDeadlift(model);
const legs = legFront(model);
// The bottom of the hinge: the frame where the bar is lowest.
const bottomIndex = frames.reduce((best, x, i) => (x.f.props.bar!.y < frames[best].f.props.bar!.y ? i : best), 0);
const top = frames[0], bottom = frames[bottomIndex];
const mid = (s: (typeof frames)[number]['s'], a: string) => s.joints[a + '.L'].clone().add(s.joints[a + '.R']).multiplyScalar(0.5);
const deg = (r: number) => (r * 180) / Math.PI;
const trunkLean = (s: (typeof frames)[number]['s']) => {
  const t = mid(s, 'shoulder').sub(mid(s, 'hip'));
  return deg(Math.atan2(t.z, t.y));
};

describe('Romanian deadlift: the bar', () => {
  test('the hands hold the bar just outside the legs, overhand, every frame', () => {
    for (const { s, f: fr } of frames) {
      for (const i of [0, 1]) expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.003);
      expect(Math.abs(fr.body.arms[0].grip.x - fr.props.bar!.x)).toBeCloseTo(GRIP, 6);
      expect(fr.body.arms[0].axis.x).toBeLessThan(0);
    }
  });

  test('slides down the front of the legs: close to them, never through them', () => {
    for (const { s, f: fr } of frames) {
      const c = barClearance(model, s, legs, fr.props.bar!);
      expect(c).toBeGreaterThan(0.002);
      expect(c).toBeLessThan(0.015);
    }
  });

  test('goes just below the knees and never touches the floor', () => {
    const b = bottom.f.props.bar!, knees = mid(bottom.s, 'knee');
    expect(knees.y - b.y).toBeGreaterThan(BELOW_KNEE - 0.01);
    expect(knees.y - b.y).toBeLessThan(BELOW_KNEE + 0.02);
    for (const { f: fr } of frames) expect(fr.props.bar!.y - BAR.plateR).toBeGreaterThan(0.2);
  });

  test('moves up and down close to vertical, ending over the middle of the feet', () => {
    const a = barAt(f, 0), b = barAt(f, 1);
    expect(deg(Math.atan2(Math.abs(a.z - b.z), a.y - b.y))).toBeLessThan(17);
    expect(Math.abs(b.z - midFeet(bottom.s).z)).toBeLessThan(0.05);
  });

  test('lifter and bar together stay balanced over the middle of the feet', () => {
    for (const { s, f: fr } of frames) {
      expect(Math.abs(systemCentre(s, fr.props.bar!).z - midFeet(s).z)).toBeLessThan(0.015);
    }
  });
});

describe('Romanian deadlift: body', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('the knees keep the same soft bend all the way down and up', () => {
    for (const { s } of frames) for (const i of [0, 1]) expect(Math.abs(s.knee[i] - KNEE)).toBeLessThan(2);
  });

  test('a hip hinge, not a squat: the hips travel back a long way but hardly drop', () => {
    const back = mid(top.s, 'hip').z - mid(bottom.s, 'hip').z;
    expect(back).toBeGreaterThan(0.1);
    for (const { s } of frames) expect(Math.abs(mid(s, 'hip').y - mid(top.s, 'hip').y)).toBeLessThan(0.03);
    // The shins stay close to vertical: the knee joint barely moves.
    for (const { s } of frames) {
      const shin = s.joints['knee.L'].clone().sub(s.joints['ankle.L']);
      expect(deg(Math.atan2(Math.abs(shin.z), shin.y))).toBeLessThan(15);
      expect(Math.abs(s.joints['knee.L'].z - top.s.joints['knee.L'].z)).toBeLessThan(0.08);
    }
  });

  test('standing tall at the top; trunk close to horizontal at the bottom', () => {
    expect(Math.abs(trunkLean(top.s))).toBeLessThan(6);
    const lean = trunkLean(bottom.s);
    expect(lean).toBeGreaterThan(65);
    expect(lean).toBeLessThan(85);
  });

  test('arms stay straight: the hips do the work', () => {
    for (const { s } of frames) for (const i of [0, 1]) expect(s.elbow[i]).toBeLessThan(10);
  });

  test('the back stays flat and the head in line with it', () => {
    for (const { f: fr } of frames) {
      expect(fr.body.spine).toEqual([0, 0, 0, 0.02, 0.04]);
      expect(fr.body.neck).toBeGreaterThan(-0.1);
      expect(fr.body.neck).toBeLessThanOrEqual(0);
    }
  });

  test('feet stay planted hip-width apart; knees over the toes; joints within natural ranges', () => {
    for (const { s, f: fr } of frames) {
      for (const [i, sd, sign] of [[0, '.L', 1], [1, '.R', -1]] as const) {
        expect(fr.body.legs[i].sole.x).toBeCloseTo(sign * STANCE.half, 6);
        expect(fr.body.legs[i].sole.z).toBeCloseTo(0, 6);
        expect(sign * (s.joints['knee' + sd].x - s.joints['ankle' + sd].x)).toBeGreaterThan(-0.005);
        expect(s.ankle[i]).toBeLessThan(25);
        expect(s.wristBend[i]).toBeLessThan(25);
      }
    }
  });

  test('the fit is done once per figure', () => {
    expect(fitRomanianDeadlift(model)).toBe(fitRomanianDeadlift(model));
  });
});

describe('Romanian deadlift: movement', () => {
  test('starts and ends standing tall, so the loop is seamless', () => {
    expect(depthAt(0)).toBe(0);
    expect(depthAt(1)).toBe(0);
    expect(depthAt((PHASES.down + PHASES.bottom) / 2)).toBeGreaterThan(0.98);
    expectSeamless(model, romanianDeadlift);
  });

  test('moves smoothly: no jumps, snaps or teleporting', () => {
    expect(worstJerk(model, romanianDeadlift, ['hip.L', 'knee.L', 'shoulder.L', 'headC', 'wrist.L'])).toBeLessThan(0.002);
  });

  test('pauses only briefly, standing or in the stretch', () => {
    expect(longestStill(model, romanianDeadlift, ['hip.L', 'shoulder.L'])).toBeLessThan(0.35);
  });

  test('lowers under control, no faster than it rises', () => {
    expect(PHASES.down - PHASES.top).toBeGreaterThan(PHASES.up - PHASES.bottom);
  });
});

describe('Romanian deadlift: camera and highlighting', () => {
  test('every angle keeps the back, hips, knees and bar in clear view', () => {
    expectGoodCamera(model, romanianDeadlift);
  });

  test('hamstrings and glutes work; lower back and forearms assist', () => {
    const a = EXERCISE_ASSETS['ex-rdl'];
    expect(a.status).toBe('verified');
    expect(a.primary).toEqual(['hamstrings', 'glutes']);
    expect(a.secondary).toEqual(['lowerBack', 'forearms']);
    for (const m of [...a.primary, ...a.secondary]) expect(model.muscles[m]?.index.length).toBeGreaterThan(100);
  });
});
