/**
 * Verification for the barbell back squat demonstration (shared checks in
 * tests/helpers/clipChecks.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, verticesOf } from '../src/features/gym/anim/rig';
import { maskOf } from '../src/features/gym/anim/bodyMaterial';
import { BAR } from '../src/features/gym/anim/clips/benchPress';
import {
  ANKLE_BOTTOM, backSquat, depthAt, fitBackSquat, GRIP, midFeet, PHASES, STANCE, standsFor, systemCentre,
} from '../src/features/gym/anim/clips/backSquat';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, sampleClip, skinner, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, backSquat, N);
const skin = skinner(model, frames);
const fit = fitBackSquat(model);
const stands = standsFor(fit);
const bottomFrame = Math.round(N * (PHASES.down + PHASES.bottom) / 2);
const meshFrames = [...Array.from({ length: N / 8 }, (_, i) => i * 8), bottomFrame, Math.round(N * PHASES.down)];
const handBones = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + sd]);
const handSet = new Set(verticesOf(model, [...handBones('.L'), ...handBones('.R')], 0.1));
const feet = verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5);
const deg = (r: number) => (r * 180) / Math.PI;
const mid = (a: Vector3, b: Vector3) => a.clone().lerp(b, 0.5);

/** Distance from a point to the bar's centre line (the bar lies along x). */
const fromBar = (w: Float32Array, v: number, bar: Vector3) => Math.hypot(w[v * 3 + 1] - bar.y, w[v * 3 + 2] - bar.z);

describe('back squat: balance and contact', () => {
  test('the weight of body and bar stays over the middle of the feet, and so does the bar', () => {
    for (const { f, s } of frames) {
      const bar = f.props.bar!, c = systemCentre(s, bar), m = midFeet(s);
      expect(Math.abs(c.x - m.x)).toBeLessThan(0.005);
      expect(Math.abs(c.z - m.z)).toBeLessThan(0.01);
      // The bar travels in a near-vertical line over the mid-foot.
      expect(Math.abs(bar.x)).toBeLessThan(1e-6);
      expect(Math.abs(bar.z - m.z)).toBeLessThan(0.07);
    }
    const zs = frames.map((f) => f.f.props.bar!.z);
    expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(0.1);
  });

  test('feet stay flat, heels down and never slide; nothing sinks into the floor', () => {
    const J0 = frames[0].s.joints;
    for (const { s } of frames) {
      for (const k of ['heel.L', 'heel.R', 'toe.L', 'toe.R', 'ankle.L', 'ankle.R']) expect(s.joints[k].distanceTo(J0[k])).toBeLessThan(1e-6);
    }
    for (const i of meshFrames) {
      const w = skin(i);
      let foot = Infinity, body = Infinity;
      for (const v of feet) foot = Math.min(foot, w[v * 3 + 1]);
      for (let v = 0; v < model.vertices; v++) body = Math.min(body, w[v * 3 + 1]);
      expect(Math.abs(foot)).toBeLessThan(0.006);
      expect(body).toBeGreaterThan(-0.004);
    }
    // A little wider than the hips, toes turned out about 25°.
    expect(Math.abs(J0['ankle.L'].x - J0['ankle.R'].x - 2 * STANCE.half)).toBeLessThan(0.03);
    const toes = J0['toe.L'].clone().sub(J0['heel.L']).setY(0);
    expect(Math.abs(deg(Math.atan2(toes.x, toes.z)) - 25)).toBeLessThan(6);
  });

  test('the bar rests on the upper back, below the neck, and never presses into the body', () => {
    for (const i of meshFrames) {
      const w = skin(i), bar = frames[i].f.props.bar!;
      let near = Infinity;
      for (let v = 0; v < model.vertices; v++) if (!handSet.has(v)) near = Math.min(near, fromBar(w, v, bar));
      expect(near - BAR.r).toBeGreaterThan(-0.003);
      expect(near - BAR.r).toBeLessThan(0.006);
    }
    for (const { f, s } of frames) {
      const bar = f.props.bar!, J = s.joints;
      const sh = mid(J['shoulder.L'], J['shoulder.R']);
      // Above the shoulder joints and behind them (in the trunk's frame), well below the head.
      const up = new Vector3(0, 1, 0).applyQuaternion(f.body.orient), fwd = new Vector3(0, 0, 1).applyQuaternion(f.body.orient);
      const d = bar.clone().sub(sh);
      expect(d.dot(up)).toBeGreaterThan(0.02);
      expect(d.dot(up)).toBeLessThan(0.09);
      expect(d.dot(fwd)).toBeLessThan(0);
      expect(J.headC.clone().sub(bar).dot(up)).toBeGreaterThan(0.12);
    }
  });

  test('the hands hold the bar a little wider than the shoulders, elbows down and back', () => {
    for (const { f, s } of frames) {
      const bar = f.props.bar!, J = s.joints;
      const down = new Vector3(0, -1, 0).applyQuaternion(f.body.orient);
      for (const [i, sd] of [[0, '.L'], [1, '.R']] as const) {
        expect(s.grips[i].distanceTo(f.body.arms[i].grip)).toBeLessThan(0.002);
        expect(Math.abs(Math.abs(s.grips[i].x) - GRIP)).toBeLessThan(0.002);
        expect(Math.abs(s.grips[i].x)).toBeGreaterThan(Math.abs(J['shoulder' + sd].x) + 0.12);
        // The elbows point down under the bar (and a little behind it), not up or flared back.
        const e = J['elbow' + sd].clone().sub(bar);
        expect(e.dot(down)).toBeGreaterThan(0.2);
      }
    }
  });
});

describe('back squat: body', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('reaches parallel: the thighs level at the bottom', () => {
    const s = frames[bottomFrame].s, J = s.joints;
    expect(depthAt(bottomFrame / N)).toBeGreaterThan(0.99);
    for (const sd of ['.L', '.R']) expect(Math.abs(J['hip' + sd].y - J['knee' + sd].y)).toBeLessThan(0.012);
    // Standing tall at the top.
    expect(frames[0].s.knee[0]).toBeLessThan(6);
  });

  test('the knees track out over the toes and never cave in', () => {
    const J0 = frames[0].s.joints;
    for (const { t, s } of frames) {
      for (const sd of ['.L', '.R']) {
        const sign = sd === '.L' ? 1 : -1;
        // Seen from above, through the lower half of the squat, the knee sits out along the line
        // of the foot (over the toes), not inside it. (Standing, the knee starts a little inside
        // the line of the wide-set foot and moves out to it.)
        const k = s.joints['knee' + sd].clone().sub(s.joints['ankle' + sd]).setY(0);
        const toes = s.joints['toe' + sd].clone().sub(s.joints['heel' + sd]).setY(0).normalize();
        if (depthAt(t) > 0.5) expect(deg(k.angleTo(toes))).toBeLessThan(10);
        // Never inwards from where they started (standing, the legs angle in from the wide feet).
        expect(sign * (s.joints['knee' + sd].x - J0['knee' + sd].x)).toBeGreaterThan(-0.002);
      }
    }
  });

  test('the back stays flat and the trunk leans only as balance needs', () => {
    const leans = frames.map(({ f }) => deg(new Vector3(0, 1, 0).angleTo(new Vector3(0, 1, 0).applyQuaternion(f.body.orient))));
    expect(Math.min(...leans)).toBeLessThan(4);
    expect(Math.max(...leans)).toBeGreaterThan(35);
    expect(Math.max(...leans)).toBeLessThan(52);
    for (const { f } of frames) {
      // No rounding: the spine never bends forward.
      for (const a of f.body.spine) expect(a).toBeGreaterThanOrEqual(0);
    }
  });

  test('joints stay within natural ranges', () => {
    for (const { s } of frames) {
      for (const i of [0, 1]) {
        expect(s.knee[i]).toBeLessThan(130);
        expect(s.ankle[i]).toBeLessThan(42);
        expect(s.elbow[i]).toBeLessThan(150);
        expect(s.wristBend[i]).toBeLessThan(35);
        expect(Math.abs(s.wristTwist[i])).toBeLessThan(45);
      }
    }
    expect(Math.abs(frames[bottomFrame].s.ankle[0] - ANKLE_BOTTOM)).toBeLessThan(1.5);
  });
});

describe('back squat: the stands', () => {
  test('the safety arms sit just below the bar at the bottom, and the hooks just below it standing', () => {
    const lowest = Math.min(...frames.map((f) => f.f.props.bar!.y));
    expect(lowest - BAR.r - stands.safety).toBeGreaterThan(0.04);
    expect(lowest - BAR.r - stands.safety).toBeLessThan(0.1);
    const top = frames[0].f.props.bar!.y;
    expect(top - frames[0].f.props.hooks!).toBeGreaterThan(0.02);
    expect(top - frames[0].f.props.hooks!).toBeLessThan(0.08);
    // The arms reach back past the bar's path, under the bar's ends.
    for (const { f } of frames) expect(stands.safetyZ).toBeLessThan(f.props.bar!.z - 0.1);
    expect(stands.x).toBeGreaterThan(GRIP + 0.06);
    expect(stands.x).toBeLessThan(BAR.collar - 0.06);
  });

  test('the lifter stays clear of the uprights and safety arms', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      for (let v = 0; v < model.vertices; v++) {
        const x = Math.abs(w[v * 3]), y = w[v * 3 + 1], z = w[v * 3 + 2];
        const inUpright = Math.abs(x - stands.x) < 0.04 && Math.abs(z - stands.z) < 0.04;
        const onArm = Math.abs(x - stands.x) < 0.03 && y < stands.safety + 0.01 && y > stands.safety - 0.06 && z > stands.safetyZ && z < stands.z;
        expect(inUpright || onArm).toBe(false);
      }
    }
  });
});

describe('back squat: movement', () => {
  test('starts and ends standing, so the loop is seamless', () => {
    expect(depthAt(0)).toBe(0);
    expectSeamless(model, backSquat);
  });

  test('moves smoothly', () => {
    expect(worstJerk(model, backSquat, ['hip.L', 'knee.L', 'knee.R', 'wrist.L', 'headC'])).toBeLessThan(0.002);
  });

  test('never stops for long, and lowers more slowly than it rises', () => {
    expect(longestStill(model, backSquat, ['hip.L', 'knee.L'])).toBeLessThan(0.35);
    expect(PHASES.down - PHASES.top).toBeGreaterThan(1.15 * (PHASES.up - PHASES.bottom));
  });
});

describe('back squat: camera and highlighting', () => {
  test('every angle keeps the legs in clear view', () => { expectGoodCamera(model, backSquat); });

  test('highlights the quads and glutes, with the adductors, hamstrings, lower back and abs helping', () => {
    const a = EXERCISE_ASSETS['ex-squat'];
    expect(a.primary).toEqual(['quads', 'glutes']);
    expect(a.secondary).toEqual(['adductors', 'hamstrings', 'lowerBack', 'abs']);
    expect(a.status).toBe('verified');
    const mask = maskOf(model, a.primary);
    let n = 0;
    for (let v = 0; v < model.vertices; v++) n += mask[v];
    expect(n).toBeGreaterThan(500);
  });
});
