/**
 * Verification for the barbell bent-over row demonstration (shared checks in
 * tests/helpers/clipChecks.ts).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, skinVertices, verticesOf } from '../src/features/gym/anim/rig';
import { BAR } from '../src/features/gym/anim/clips/benchPress';
import { barClearance, legFront, midFeet } from '../src/features/gym/anim/clips/deadlift';
import {
  barAt, barbellRow, fitBarbellRow, GRIP, KNEE, PHASES, pullAt, STANCE, systemCentre,
} from '../src/features/gym/anim/clips/barbellRow';
import { regionOf } from '../src/features/gym/anim/clips/common';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, sampleClip, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, barbellRow, N);
const f = fitBarbellRow(model);
const legs = legFront(model);
const topIndex = frames.reduce((best, x, i) => (x.f.props.bar!.y > frames[best].f.props.bar!.y ? i : best), 0);
const hang = frames[0], top = frames[topIndex];
type S = (typeof frames)[number]['s'];
const mid = (s: S, a: string) => s.joints[a + '.L'].clone().add(s.joints[a + '.R']).multiplyScalar(0.5);
const deg = (r: number) => (r * 180) / Math.PI;
const trunkLean = (s: S) => {
  const t = mid(s, 'shoulder').sub(mid(s, 'hip'));
  return deg(Math.atan2(t.z, t.y));
};
/** The trunk's angle measured to the base of the neck (unaffected by the shoulder blades' travel). */
const spineLean = (s: S) => {
  const t = s.joints.neck.clone().sub(mid(s, 'hip'));
  return deg(Math.atan2(t.z, t.y));
};
// The trunk's skin (front, sides and back), and its front, for contact checks.
const trunk = verticesOf(model, ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'].map((b) => R.bone[b]), 0.6);
const trunkFront = regionOf(model, (x, y, z) => Math.abs(x) < 1.6 && y > 3.6 && y < 7.4 && z > 0.3);
/** The bar's surface distance from the nearest trunk skin between the hands (m), and that vertex. */
const trunkGap = (s: S, bar: { x: number; y: number; z: number }) => {
  const w = skinVertices(model, s.matrices, trunkFront);
  let gap = Infinity, v = -1;
  for (let i = 0; i < trunkFront.length; i++) {
    if (Math.abs(w[i * 3] - bar.x) > GRIP - 0.06) continue;
    const d = Math.hypot(w[i * 3 + 1] - bar.y, w[i * 3 + 2] - bar.z) - BAR.r;
    if (d < gap) { gap = d; v = trunkFront[i]; }
  }
  return { gap, v };
};

describe('Barbell row: the bar', () => {
  test('both hands hold the bar overhand, a little wider than the shoulders, every frame', () => {
    const shoulderHalf = Math.abs(hang.s.joints['shoulder.L'].x);
    expect(GRIP).toBeGreaterThan(shoulderHalf);
    expect(GRIP).toBeLessThan(shoulderHalf * 1.5);
    for (const { s, f: fr } of frames) {
      for (const i of [0, 1]) expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.003);
      expect(Math.abs(fr.body.arms[0].grip.x - fr.props.bar!.x)).toBeCloseTo(GRIP, 6);
      expect(fr.body.arms[0].axis.x).toBeLessThan(0);
    }
  });

  test('hangs under the shoulders at arm’s length, clear of the legs and well off the floor', () => {
    const b = hang.f.props.bar!, sh = mid(hang.s, 'shoulder');
    expect(Math.abs(b.z - sh.z)).toBeLessThan(0.03);
    for (const { s, f: fr } of frames) {
      expect(barClearance(model, s, legs, fr.props.bar!)).toBeGreaterThan(0.02);
      expect(fr.props.bar!.y - BAR.plateR).toBeGreaterThan(0.15);
    }
  });

  test('is pulled to the lower ribs: touching the trunk there, never pressing into it', () => {
    for (const { s, f: fr } of frames) expect(trunkGap(s, fr.props.bar!).gap).toBeGreaterThan(0.001);
    const { gap, v } = trunkGap(top.s, top.f.props.bar!);
    expect(gap).toBeLessThan(0.008);
    // Where it touches (rest height, model units): below the chest's lower edge, above the navel.
    const y = model.positions[v * 3 + 1];
    expect(y).toBeGreaterThan(4.5);
    expect(y).toBeLessThan(5.6);
  });

  test('travels in a straight line, mostly up and a little back towards the hips', () => {
    const a = barAt(f, 0), b = barAt(f, 1);
    const tip = deg(Math.atan2(a.z - b.z, b.y - a.y));
    expect(tip).toBeGreaterThan(5);
    expect(tip).toBeLessThan(30);
    expect(a.distanceTo(b)).toBeGreaterThan(0.3);
    for (const u of [0.25, 0.5, 0.75]) {
      const p = barAt(f, u), q = a.clone().lerp(b, u);
      expect(p.distanceTo(q)).toBeLessThan(1e-9);
    }
  });

  test('lifter and bar stay balanced over the feet', () => {
    for (const { s, f: fr } of frames) {
      const c = systemCentre(s, fr.props.bar!);
      expect(Math.abs(c.z - midFeet(s).z)).toBeLessThan(0.04);
      expect(c.z).toBeGreaterThan(Math.max(s.joints['heel.L'].z, s.joints['heel.R'].z) + 0.03);
      expect(c.z).toBeLessThan(Math.min(s.joints['toe.L'].z, s.joints['toe.R'].z) - 0.03);
    }
  });
});

describe('Barbell row: body', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('not a deadlift: the hips, knees and trunk stay still while the bar moves', () => {
    for (const { s } of frames) {
      expect(mid(s, 'hip').distanceTo(mid(hang.s, 'hip'))).toBeLessThan(0.003);
      for (const i of [0, 1]) expect(Math.abs(s.knee[i] - KNEE)).toBeLessThan(1);
      expect(Math.abs(spineLean(s) - spineLean(hang.s))).toBeLessThan(0.5);
    }
    expect(top.f.props.bar!.y - hang.f.props.bar!.y).toBeGreaterThan(0.3);
  });

  test('bent over with the chest well down: the trunk about 50–65° forward of upright', () => {
    const lean = trunkLean(hang.s);
    expect(lean).toBeGreaterThan(50);
    expect(lean).toBeLessThan(65);
  });

  test('arms straight at the hang; elbows bent 120–150° at the top, driven up past the back', () => {
    for (const i of [0, 1]) {
      expect(hang.s.elbow[i]).toBeLessThan(10);
      expect(top.s.elbow[i]).toBeGreaterThan(120);
      expect(top.s.elbow[i]).toBeLessThan(150);
    }
    // At the top the elbows are higher than the shoulders' line down the back would put them:
    // above the shoulder joints' height or close to it, and behind them.
    for (const sd of ['.L', '.R']) {
      expect(top.s.joints['elbow' + sd].y).toBeGreaterThan(top.s.joints['shoulder' + sd].y - 0.03);
      expect(top.s.joints['elbow' + sd].z).toBeLessThan(top.s.joints['shoulder' + sd].z - 0.1);
    }
  });

  test('elbows angled out about 30–50° from the body, never into it', () => {
    for (const sd of ['.L', '.R']) {
      const ua = top.s.joints['elbow' + sd].clone().sub(top.s.joints['shoulder' + sd]).normalize();
      const flare = deg(Math.asin(Math.abs(ua.x)));
      expect(flare).toBeGreaterThan(30);
      expect(flare).toBeLessThan(50);
    }
    for (const { s } of frames) {
      const w = skinVertices(model, s.matrices, trunk);
      for (const sd of ['.L', '.R']) {
        const e = s.joints['elbow' + sd];
        let m = Infinity;
        for (let i = 0; i < trunk.length; i++) m = Math.min(m, Math.hypot(w[i * 3] - e.x, w[i * 3 + 1] - e.y, w[i * 3 + 2] - e.z));
        expect(m).toBeGreaterThan(0.05);
      }
    }
  });

  test('the shoulder blades draw back first and squeeze together at the top', () => {
    const r = (u: number) => frames.find((x) => Math.abs(pullAt(x.t) - u) < 0.03)?.f.body.retract as number;
    const half = frames.filter((x) => x.t < PHASES.up).find((x) => pullAt(x.t) > 0.5)!.f.body.retract as number;
    expect(half - (hang.f.body.retract as number)).toBeGreaterThan(0.7 * ((top.f.body.retract as number) - (hang.f.body.retract as number)));
    expect(top.f.body.retract as number).toBeGreaterThan(0.2);
    expect(r(0)).toBeLessThan(0.05);
  });

  test('the back stays flat and the head in line with it', () => {
    for (const { f: fr } of frames) {
      expect(fr.body.spine).toEqual([0, 0, 0, 0.02, 0.04]);
      expect(fr.body.neck).toBeGreaterThan(-0.2);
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
        expect(s.wristBend[i]).toBeLessThan(40);
      }
    }
  });

  test('the fit is done once per figure', () => {
    expect(fitBarbellRow(model)).toBe(fitBarbellRow(model));
  });
});

describe('Barbell row: movement', () => {
  test('starts and ends with the arms straight, so the loop is seamless', () => {
    expect(pullAt(0)).toBe(0);
    expect(pullAt(1)).toBe(0);
    expect(pullAt((PHASES.up + PHASES.squeeze) / 2)).toBeGreaterThan(0.97);
    expectSeamless(model, barbellRow);
  });

  test('moves smoothly: no jumps, snaps or teleporting', () => {
    expect(worstJerk(model, barbellRow, ['elbow.L', 'wrist.L', 'shoulder.L', 'headC', 'hip.L'])).toBeLessThan(0.002);
  });

  test('pauses only briefly, at the hang or the squeeze', () => {
    expect(longestStill(model, barbellRow, ['elbow.L', 'wrist.L'])).toBeLessThan(0.35);
  });

  test('lowers under control, slower than it pulls', () => {
    expect(PHASES.down - PHASES.squeeze).toBeGreaterThan(PHASES.up - PHASES.hang);
  });
});

describe('Barbell row: camera and highlighting', () => {
  test('every angle keeps the back, arms and bar in clear view', () => {
    expectGoodCamera(model, barbellRow);
  });

  test('upper back and lats work; rear shoulders, biceps and lower back assist', () => {
    const a = EXERCISE_ASSETS['ex-row'];
    expect(a.status).toBe('verified');
    expect(a.primary).toEqual(['upperBack', 'lats']);
    expect(a.secondary).toEqual(['rearDelts', 'biceps', 'lowerBack']);
    for (const m of [...a.primary, ...a.secondary]) expect(model.muscles[m]?.index.length).toBeGreaterThan(100);
  });
});
