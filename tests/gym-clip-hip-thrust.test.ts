/**
 * Verification for the barbell hip thrust demonstration (see tests/helpers/clipChecks.ts
 * for the checks every clip shares).
 */
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, verticesOf } from '../src/features/gym/anim/rig';
import {
  BAR_PAD, BENCH, BOTTOM_BEND, backRegion, benchDistance, benchGap, creaseRegion, FEET, fitHipThrust, GRIP, hipThrust, liftAt, padGap, PHASES,
} from '../src/features/gym/anim/clips/hipThrust';
import { hipBend } from '../src/features/gym/anim/clips/gluteBridge';
import { BAR } from '../src/features/gym/anim/clips/benchPress';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, lowestPoints, sampleClip, skinner, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, hipThrust, N);
const skin = skinner(model, frames);
const names = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + sd]);
const handSet = new Set(verticesOf(model, [...names('.L'), ...names('.R')], 0.3));
const footVerts = verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5);
const top = frames.find((f) => f.t >= (PHASES.squeeze + PHASES.up) / 2)!;
const bottom = frames[0];
const meshFrames = [...Array.from({ length: N / 8 }, (_, i) => i * 8), Math.round(N * PHASES.up), Math.round(N * PHASES.squeeze) - 1];
const mid = (s: (typeof frames)[number]['s'], a: string) => s.joints[a + '.L'].clone().add(s.joints[a + '.R']).multiplyScalar(0.5);
const P = model.positions;
const back = backRegion(model), crease = creaseRegion(model);
const headVerts = Array.from({ length: model.vertices }, (_, v) => v).filter((v) => P[v * 3 + 1] > 8.4);
const deg = (r: number) => (r * 180) / Math.PI;
/** The angle of the shoulder–hip line above horizontal (degrees). */
const trunkAngle = (s: (typeof frames)[number]['s']) => {
  const sh = mid(s, 'shoulder'), hip = mid(s, 'hip');
  return deg(Math.atan2(sh.y - hip.y, hip.z - sh.z));
};

describe('hip thrust clip: bench, bar and floor', () => {
  test('the upper back rests on the bench edge throughout, sinking in no more than the pad gives', () => {
    for (const { s } of frames) {
      const gap = benchGap(model, s, back);
      expect(gap).toBeLessThan(0.002);
      expect(gap).toBeGreaterThan(-0.009);
    }
  });

  test('nothing else passes into the bench; the head stays clear of it', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      let body = Infinity, head = Infinity;
      for (let v = 0; v < model.vertices; v++) {
        if (Math.abs(w[v * 3]) > BENCH.length / 2) continue;
        const d = benchDistance(w[v * 3 + 1], w[v * 3 + 2]);
        body = Math.min(body, d);
        if (P[v * 3 + 1] > 8.4) head = Math.min(head, d);
      }
      expect(body).toBeGreaterThan(-0.009);
      expect(head).toBeGreaterThan(0.02);
    }
    expect(headVerts.length).toBeGreaterThan(100);
  });

  test("the bar's pad rests on the hip crease: touching, never sinking into the body", () => {
    for (const { s, f } of frames) {
      const g = padGap(model, s, crease, f.props.bar!);
      expect(Math.abs(g)).toBeLessThan(0.003);
      // Over the hips: measured from the hip joints, deep in the pelvis.
      const d = f.props.bar!.distanceTo(mid(s, 'hip'));
      expect(d).toBeGreaterThan(0.08);
      expect(d).toBeLessThan(0.25);
    }
    for (const i of meshFrames) {
      const w = skin(i), bar = frames[i].f.props.bar!;
      for (let v = 0; v < model.vertices; v++) {
        if (handSet.has(v) || Math.abs(w[v * 3] - bar.x) > BAR_PAD.half) continue;
        expect(Math.hypot(w[v * 3 + 1] - bar.y, w[v * 3 + 2] - bar.z) - BAR_PAD.r).toBeGreaterThan(-0.003);
      }
    }
  });

  test('both hands hold the bar just outside the pad and the hips, overhand', () => {
    for (const { s, f } of frames) {
      for (const i of [0, 1]) expect(s.grips[i].distanceTo(f.body.arms[i].grip)).toBeLessThan(0.003);
      expect(f.body.arms[0].grip.x - f.props.bar!.x).toBeCloseTo(GRIP, 6);
      expect(GRIP).toBeGreaterThan(BAR_PAD.half + 0.05);
      // Hands wider than the hips.
      expect(f.body.arms[0].grip.x).toBeGreaterThan(s.joints['hip.L'].x + 0.15);
    }
  });

  test('the plates never touch the floor, nor the body or the bench', () => {
    for (const { f } of frames) {
      const bar = f.props.bar!;
      expect(bar.y - BAR.plateR).toBeGreaterThan(0.01);
      // The plates stand well out from the body and in front of the bench.
      expect(bar.z - BAR.plateR).toBeGreaterThan(BENCH.z + BENCH.depth / 2 - 0.4);
    }
    for (const i of meshFrames) {
      const w = skin(i);
      for (let v = 0; v < model.vertices; v++) expect(Math.abs(w[v * 3])).toBeLessThan(BAR.collar);
    }
  });

  test('nothing passes through the floor; the feet stay flat, hip-width apart, and never slide', () => {
    const a0 = frames[0].s.joints['ankle.L'];
    for (const { s } of frames) {
      expect(s.joints['ankle.L'].distanceTo(a0)).toBeLessThan(1e-6);
      expect(Math.abs(s.joints['ankle.L'].x - s.joints['ankle.R'].x - 2 * FEET.half)).toBeLessThan(0.002);
    }
    for (const i of meshFrames) {
      const w = skin(i);
      const { body } = lowestPoints(w, handSet);
      expect(body).toBeGreaterThan(-0.004);
      for (const side of [1, -1]) {
        let lo = Infinity;
        for (const v of footVerts) if (Math.sign(w[v * 3]) === side) lo = Math.min(lo, w[v * 3 + 1]);
        expect(Math.abs(lo)).toBeLessThan(0.006);
      }
    }
  });
});

describe('hip thrust clip: body', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('at the top, shoulders, hips and knees make one straight line, level, with the shins vertical', () => {
    expect(Math.abs(hipBend(top.s))).toBeLessThan(4);
    expect(Math.abs(trunkAngle(top.s))).toBeLessThan(10);
    expect(Math.abs(mid(top.s, 'knee').z - mid(top.s, 'ankle').z)).toBeLessThan(0.02);
    // Knees about square at the top.
    for (const i of [0, 1]) expect(Math.abs(top.s.knee[i] - 90)).toBeLessThan(12);
  });

  test('at the bottom, the hips are bent to about 100° and low, the glutes still off the floor', () => {
    expect(Math.abs(hipBend(bottom.s) - BOTTOM_BEND)).toBeLessThan(3);
    expect(trunkAngle(bottom.s)).toBeGreaterThan(40);
    expect(trunkAngle(bottom.s)).toBeLessThan(65);
    expect(mid(top.s, 'hip').y - mid(bottom.s, 'hip').y).toBeGreaterThan(0.25);
  });

  test('never over-arches; the chin stays tucked with the eyes on the knees', () => {
    for (const { s, f } of frames) {
      expect(hipBend(s)).toBeGreaterThan(-3);
      expect(f.body.spine.every((x) => x <= 0.001)).toBe(true);
      expect(f.body.neck).toBeGreaterThan(0.25);
      expect(f.body.neck).toBeLessThan(1);
    }
  });

  test('joints stay within natural ranges', () => {
    for (const { s } of frames) {
      for (const i of [0, 1]) {
        expect(s.knee[i]).toBeGreaterThan(80);
        expect(s.knee[i]).toBeLessThan(135);
        expect(s.ankle[i]).toBeLessThan(40);
        expect(s.elbow[i]).toBeLessThan(140);
        expect(s.wristBend[i]).toBeLessThan(40);
        expect(s.wristTwist[i]).toBeLessThan(45);
      }
    }
  });

  test('the fit is done once per figure', () => {
    expect(fitHipThrust(model)).toBe(fitHipThrust(model));
  });
});

describe('hip thrust clip: movement', () => {
  test('starts and ends at the bottom, so the loop is seamless', () => {
    expect(liftAt(0)).toBe(0);
    expect(liftAt(PHASES.squeeze - 0.001)).toBeGreaterThan(0.99);
    expectSeamless(model, hipThrust);
  });

  test('moves smoothly: no jumps, snaps or teleporting', () => {
    expect(worstJerk(model, hipThrust, ['hip.L', 'knee.L', 'shoulder.L', 'elbow.L', 'head', 'headC'])).toBeLessThan(0.002);
  });

  test('never stops for long: the squeeze keeps creeping up, the pause at the bottom is brief', () => {
    expect(longestStill(model, hipThrust, ['hip.L', 'knee.L'])).toBeLessThan(0.35);
  });

  test('lowers more slowly than it lifts', () => {
    expect(PHASES.down - PHASES.squeeze).toBeGreaterThan(1.3 * (PHASES.up - PHASES.bottom));
  });
});

describe('hip thrust clip: camera and highlighting', () => {
  test('every angle keeps the hips, knees and shoulders in clear view', () => {
    const cv = expectGoodCamera(model, hipThrust);
    expect(Math.abs(Math.cos((cv.views.side.azimuth * Math.PI) / 180))).toBeGreaterThan(0.98);
  });

  test('glutes are the main muscle, hamstrings and quads assist, on real muscle regions', () => {
    const a = EXERCISE_ASSETS['ex-hip-thrust'];
    expect(a.primary).toEqual(['glutes']);
    expect(a.secondary).toEqual(['hamstrings', 'quads']);
    for (const m of [...a.primary, ...a.secondary]) expect(model.muscles[m]?.index.length).toBeGreaterThan(100);
    expect(a.equipmentConfig).toEqual(['crossBench', 'barbell', 'barPad']);
  });
});
