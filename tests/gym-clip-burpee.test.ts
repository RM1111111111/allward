/**
 * Verification for the burpee (shared checks in tests/helpers/clipSuite.ts): squat, kick back to
 * a plank, push-up, jump in, and a real jump with a soft landing.
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import {
  burpee, fitBurpee, JUMP, JUMP_AT, MAT, PHASES, PLANK, PLANK_BALLS_Z, SECONDS, SQUAT,
} from '../src/features/gym/anim/clips/burpee';
import { regionOf } from '../src/features/gym/anim/clips/common';
import { centreOfMass, rigOf, solveBody, verticesOf } from '../src/features/gym/anim/rig';
import { clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, burpee);
const { frames, skin, meshFrames } = c;
const f = fitBurpee(model);
const R = rigOf(model);
const N = frames.length;
const deg = (r: number) => (r * 180) / Math.PI;
const near = (t: number) => frames.reduce((b, x, i) => (Math.abs(x.t - t) < Math.abs(frames[b].t - t) ? i : b), 0);
const between = (a: number, b: number) => frames.map((x, i) => ({ ...x, i })).filter(({ t }) => t >= a && t <= b);
const handBones = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + sd]);
const handV = [verticesOf(model, handBones('.L'), 0.3), verticesOf(model, handBones('.R'), 0.3)];
const footV = verticesOf(model, ['foot.L', 'foot.R', 'toes.L', 'toes.R'].map((b) => R.bone[b]).filter((b) => b !== undefined), 0.3);
const lowOf = (w: Float32Array, vs: ArrayLike<number>) => { let m = Infinity; for (let n = 0; n < vs.length; n++) m = Math.min(m, w[vs[n] * 3 + 1]); return m; };
const kneeY = R.lm('knee.L').y;
const kneeV = regionOf(model, (_x, y) => Math.abs(y - kneeY) < 1.2);
const shC = R.lm('shoulderC');
const chest = regionOf(model, (x, y, z) => Math.abs(x) < 1.6 && y > shC.y - 2.6 && y < shC.y - 0.4 && z > 0.6);
type S = (typeof frames)[number]['s'];
/** How far the hips' middle sits off the straight line from the shoulders to the ankles (m; + = above). */
const offLine = (s: S) => {
  const sh = mid(s, 'shoulder.L', 'shoulder.R'), an = mid(s, 'ankle.L', 'ankle.R'), hp = mid(s, 'hip.L', 'hip.R');
  const d = an.clone().sub(sh).normalize(), r = hp.clone().sub(sh);
  const perp = r.sub(d.multiplyScalar(r.dot(d)));
  return Math.sign(perp.y) * perp.length();
};

describeClipBasics(c, {
  name: 'burpee', clip: burpee, primary: ['quads', 'chest'], secondary: ['glutes', 'triceps', 'abs', 'heart'],
  smooth: ['hip.L', 'knee.L', 'shoulder.L', 'wrist.L', 'headC'],
});

describe('burpee: hands and feet', () => {
  test('hands and feet reach where they are placed, the whole way through', () => {
    for (const { s, f: fr } of frames) {
      for (const i of [0, 1]) {
        expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.003);
        expect(s.joints[i ? 'ankle.R' : 'ankle.L'].distanceTo(fr.body.legs[i].ankle!)).toBeLessThan(0.003);
      }
    }
  });

  test('the hands lie flat on the mat from the squat until they push off, and never slide', () => {
    const down = between(PHASES.down, JUMP_AT.pushOff);
    expect(down.length).toBeGreaterThan(N * 0.4);
    for (const { s, f: fr, i } of down) {
      for (const k of [0, 1]) {
        expect(s.grips[k].distanceTo(f.hands[k])).toBeLessThan(0.001);
        expect(fr.body.arms[k].flat).toBe(1);
      }
      if (meshFrames.includes(i)) {
        const w = skin(i);
        for (const k of [0, 1]) expect(Math.abs(lowOf(w, handV[k]) - MAT.thick)).toBeLessThan(0.004);
      }
    }
    // Shoulder-width, a little out from the shoulders, in front of the feet.
    expect(f.hands[0].x - f.hands[1].x).toBeGreaterThan(0.45);
    expect(f.hands[0].x - f.hands[1].x).toBeLessThan(0.7);
  });

  test('the hands come down onto the mat and lift off it smoothly, opening and closing gradually', () => {
    for (let i = 1; i < N; i++) for (const k of [0, 1]) {
      const a = frames[i - 1].f.body.arms[k].flat ?? 0, b = frames[i].f.body.arms[k].flat ?? 0;
      expect(Math.abs(b - a)).toBeLessThan(0.12);
    }
    // Before landing on the mat the hands are above it, never through it.
    for (const { i } of between(PHASES.stand, PHASES.down)) {
      if (!meshFrames.includes(i)) continue;
      const w = skin(i);
      for (const k of [0, 1]) expect(lowOf(w, handV[k])).toBeGreaterThan(MAT.thick - 0.004);
    }
  });

  test('the balls of the feet stay put whenever the feet are on the mat', () => {
    const still = (a: number, b: number) => {
      const xs = between(a, b), b0 = xs[0].s.joints;
      for (const { s } of xs) for (const k of ['ball.L', 'ball.R']) expect(s.joints[k].distanceTo(b0[k])).toBeLessThan(0.004);
      return xs[0].s;
    };
    const front = still(0, PHASES.down);
    const plank = still(PHASES.back, PHASES.up);
    expect(Math.abs(mid(plank, 'ball.L', 'ball.R').z - PLANK_BALLS_Z)).toBeLessThan(0.01);
    // After jumping in, the feet land where they started, and again after the jump.
    const back = still(PHASES.in, JUMP_AT.takeoff - 0.01);
    for (const k of ['ball.L', 'ball.R']) expect(back.joints[k].distanceTo(front.joints[k])).toBeLessThan(0.004);
    const landed = still(JUMP_AT.landing + 0.01, 1);
    for (const k of ['ball.L', 'ball.R']) expect(landed.joints[k].distanceTo(front.joints[k])).toBeLessThan(0.004);
  });
});

describe('burpee: the positions', () => {
  test('standing tall: feet flat on the mat, knees almost straight, balanced over the middle of the feet', () => {
    const s = frames[0].s, w = skin(0);
    expect(Math.abs(lowOf(w, footV) - MAT.thick)).toBeLessThan(0.004);
    for (const k of s.knee) expect(k).toBeLessThan(8);
    const footMid = mid(s, 'ball.L', 'ball.R').add(mid(s, 'heel.L', 'heel.R')).multiplyScalar(0.5);
    expect(Math.abs(centreOfMass(s).z - footMid.z)).toBeLessThan(0.01);
    for (const e of s.elbow) expect(e).toBeLessThan(30);
  });

  test('the squat: hands just ahead of the feet, arms almost straight, shoulders over the hands, knees deeply bent, heels up', () => {
    const { s } = frames[near(PHASES.down)];
    for (const e of s.elbow) expect(e).toBeLessThan(10);
    for (const k of s.knee) { expect(k).toBeGreaterThan(100); expect(k).toBeLessThan(140); }
    const sh = mid(s, 'shoulder.L', 'shoulder.R'), hands = f.hands[0].clone().add(f.hands[1]).multiplyScalar(0.5);
    expect(Math.abs(sh.z - hands.z)).toBeLessThan(0.1);
    expect(hands.z - mid(s, 'ball.L', 'ball.R').z).toBeCloseTo(SQUAT.ahead, 2);
    // The weight between the feet and the hands.
    const com = centreOfMass(s).z;
    expect(com).toBeGreaterThan(mid(s, 'heel.L', 'heel.R').z);
    expect(com).toBeLessThan(hands.z);
    // Heels up off the mat a little.
    expect(mid(s, 'heel.L', 'heel.R').y).toBeGreaterThan(mid(s, 'ball.L', 'ball.R').y + 0.03);
  });

  test('the plank: one straight line from shoulders to ankles, knees straight, hands under the shoulders', () => {
    for (const t of [PHASES.back + 0.005, (PHASES.back + PHASES.low) / 2, PHASES.low, PHASES.up - 0.005]) {
      const { s } = frames[near(t)];
      expect(Math.abs(offLine(s))).toBeLessThan(0.03);
      for (const k of s.knee) expect(k).toBeLessThan(8);
    }
    const top = frames[near(PHASES.back + 0.002)].s;
    for (const [k, sd] of [[0, '.L'], [1, '.R']] as const) expect(Math.abs(top.joints['shoulder' + sd].z - f.hands[k].z)).toBeLessThan(0.06);
  });

  test('the push-up: the body pivots about the toes; elbows almost straight at the top, chest a few centimetres off the mat at the bottom', () => {
    const top = frames[near(PHASES.back + 0.002)].s;
    for (const e of top.elbow) expect(e).toBeLessThan(PLANK.elbow + 3);
    const i = near(PHASES.low), w = skin(i);
    expect(Math.abs(lowOf(w, chest) - MAT.thick - PLANK.chestGap)).toBeLessThan(0.01);
    for (const e of frames[i].s.elbow) expect(e).toBeGreaterThan(90);
    // Elbows angle back, not straight out to the sides.
    const s = frames[i].s;
    for (const sd of ['.L', '.R']) expect(s.joints['elbow' + sd].z).toBeLessThan(s.joints['wrist' + sd].z);
  });
});

describe('burpee: the jumps', () => {
  test('kicking back and jumping in: the feet leave the mat, the hips swing up, the knees stay well off it', () => {
    for (const [a, b] of [[PHASES.down, PHASES.back], [PHASES.up, PHASES.in]]) {
      const xs = between(a + 0.01, b - 0.01);
      let highest = 0, kneeLow = Infinity, hipsTop = 0;
      for (const { s, i } of xs) {
        hipsTop = Math.max(hipsTop, mid(s, 'hip.L', 'hip.R').y);
        if (!meshFrames.includes(i)) continue;
        const w = skin(i);
        highest = Math.max(highest, lowOf(w, footV));
        kneeLow = Math.min(kneeLow, lowOf(w, kneeV));
      }
      expect(highest).toBeGreaterThan(0.06);
      expect(kneeLow).toBeGreaterThan(0.1);
      // The hips swing up above the shoulders on the way.
      const sh = Math.min(...xs.map(({ s }) => mid(s, 'shoulder.L', 'shoulder.R').y));
      expect(hipsTop).toBeGreaterThan(sh);
    }
  });

  test('the jump is a real throw: the hips fall at g in the air, the feet clear the mat, arms overhead, toes pointed', () => {
    const p = burpee.prepare(model), dt = 0.002;
    const hipsAt = (t: number) => mid(solveBody(model, p.sample(t).body), 'hip.L', 'hip.R').y;
    const flight = (JUMP_AT.landing - JUMP_AT.takeoff) * SECONDS;
    expect(Math.abs(flight - JUMP.flight)).toBeLessThan(0.005);
    for (const t of [0.25, 0.5, 0.75].map((x) => JUMP_AT.takeoff + (JUMP_AT.landing - JUMP_AT.takeoff) * x)) {
      const acc = (hipsAt(t + dt) - 2 * hipsAt(t) + hipsAt(t - dt)) / (dt * SECONDS) ** 2;
      expect(Math.abs(acc + 9.81)).toBeLessThan(0.3);
    }
    const peak = near((JUMP_AT.takeoff + JUMP_AT.landing) / 2), s = frames[peak].s, w = skin(peak);
    expect(lowOf(w, footV) - MAT.thick).toBeGreaterThan(0.06);
    for (const sd of ['.L', '.R']) expect(s.joints['wrist' + sd].y).toBeGreaterThan(s.joints.headC.y + 0.25);
    for (const k of s.knee) expect(k).toBeLessThan(25);
    // Toes pointed: the foot well tipped down from flat.
    expect(mid(s, 'heel.L', 'heel.R').y - mid(s, 'ball.L', 'ball.R').y).toBeGreaterThan(0.06);
  });

  test('landing softly: on the balls of the feet, then the heels come down as the knees and hips give', () => {
    const land = frames[near(JUMP_AT.landing + 0.004)].s;
    expect(mid(land, 'heel.L', 'heel.R').y).toBeGreaterThan(mid(land, 'ball.L', 'ball.R').y + 0.03);
    const after = between(JUMP_AT.landing, 1);
    expect(Math.max(...after.map(({ s }) => s.knee[0]))).toBeGreaterThan(25);
    const settled = frames[near(JUMP_AT.settled)].s;
    expect(Math.abs(mid(settled, 'heel.L', 'heel.R').y - frames[0].s.joints['heel.L'].y)).toBeLessThan(0.005);
  });
});

describe('burpee: the body', () => {
  test('the arms never pass through the legs', () => {
    const armV = verticesOf(model, ['forearm.L', 'forearm.R', 'hand.L', 'hand.R', 'upperArm.L', 'upperArm.R'].map((b) => R.bone[b]), 0.5);
    const legV = verticesOf(model, ['thigh.L', 'thigh.R', 'shin.L', 'shin.R'].map((b) => R.bone[b]), 0.5);
    for (const i of meshFrames) {
      const w = skin(i);
      let gap = Infinity;
      for (let a = 0; a < armV.length; a += 2) for (let l = 0; l < legV.length; l += 2) {
        const ai = armV[a] * 3, li = legV[l] * 3;
        gap = Math.min(gap, (w[ai] - w[li]) ** 2 + (w[ai + 1] - w[li + 1]) ** 2 + (w[ai + 2] - w[li + 2]) ** 2);
      }
      expect(Math.sqrt(gap)).toBeGreaterThan(0.008);
    }
  });

  test('the back stays long in the plank and only rounds a little in the squat', () => {
    for (const { f: fr, t } of frames) {
      for (const x of fr.body.spine) { expect(x).toBeLessThanOrEqual(0.02); expect(x).toBeGreaterThan(-0.1); }
      if (t > PHASES.back && t < PHASES.up) for (const x of fr.body.spine) expect(Math.abs(x)).toBeLessThan(1e-9);
    }
    expect(deg(SQUAT.pitch)).toBeGreaterThan(55);
  });
});
