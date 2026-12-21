/**
 * Verification for the hammer curl demonstration (shared checks in
 * tests/helpers/clipChecks.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, verticesOf } from '../src/features/gym/anim/rig';
import { maskOf } from '../src/features/gym/anim/bodyMaterial';
import { curlAt, DUMBBELL, hammerCurl, midFeet, PHASES, systemCentre } from '../src/features/gym/anim/clips/dumbbellCurl';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, sampleClip, skinner, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, hammerCurl, N);
const skin = skinner(model, frames);
const meshFrames = [...Array.from({ length: N / 6 }, (_, i) => i * 6), Math.round(N * PHASES.up), Math.round(N * 0.85), Math.round(N * 0.95)];
const handBones = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + sd]);
const hands = verticesOf(model, [...handBones('.L'), ...handBones('.R')], 0.1);
const handSet = new Set(hands);
const feet = verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5);
const deg = (r: number) => (r * 180) / Math.PI;

/** Distance from a point to a dumbbell's heads (negative inside). */
function headClearance(p: Vector3, at: Vector3, axis: Vector3) {
  const d = p.clone().sub(at), u = Math.abs(d.dot(axis));
  const r = d.sub(axis.clone().multiplyScalar(d.dot(axis))).length();
  const a0 = DUMBBELL.handle / 2, a1 = a0 + DUMBBELL.headW;
  const du = u < a0 ? a0 - u : u > a1 ? u - a1 : -Math.min(u - a0, a1 - u);
  const dr = r - DUMBBELL.headR;
  return du < 0 && dr < 0 ? Math.max(du, dr) : Math.hypot(Math.max(du, 0), Math.max(dr, 0));
}

describe('hammer curl: body and balance', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('the elbows stay still at the sides through the whole curl', () => {
    const e0 = frames[0].s.joints;
    for (const { s } of frames) {
      for (const sd of ['.L', '.R']) {
        expect(s.joints['elbow' + sd].distanceTo(e0['elbow' + sd])).toBeLessThan(0.005);
        // Close in by the trunk, not flared out or pushed forward.
        const off = s.joints['elbow' + sd].clone().sub(s.joints['shoulder' + sd]);
        expect(Math.abs(off.x)).toBeLessThan(0.07);
        expect(Math.abs(off.z)).toBeLessThan(0.03);
      }
    }
  });

  test('no swinging or leaning back: the trunk, head and feet do not move', () => {
    const J0 = frames[0].s.joints;
    for (const { s } of frames) {
      for (const k of ['hip.L', 'hip.R', 'shoulder.L', 'shoulder.R', 'headC', 'ankle.L', 'ankle.R']) {
        expect(s.joints[k].distanceTo(J0[k])).toBeLessThan(0.003);
      }
      // Upright: the shoulders stand over the hips.
      const hip = s.joints['hip.L'].clone().lerp(s.joints['hip.R'], 0.5), sh = s.joints['shoulder.L'].clone().lerp(s.joints['shoulder.R'], 0.5);
      expect(deg(Math.atan2(Math.abs(sh.z - hip.z), sh.y - hip.y))).toBeLessThan(5);
    }
  });

  test('the weight, dumbbells included, stays over the middle of the feet', () => {
    for (const { f, s } of frames) {
      const c = systemCentre(s, f.props.dumbbells!.map((d) => d.at)), m = midFeet(s);
      expect(Math.abs(c.x - m.x)).toBeLessThan(0.01);
      expect(Math.abs(c.z - m.z)).toBeLessThan(0.06);
      for (const sd of ['.L', '.R']) {
        expect(c.z).toBeGreaterThan(s.joints['heel' + sd].z + 0.04);
        expect(c.z).toBeLessThan(s.joints['toe' + sd].z - 0.08);
      }
    }
  });

  test('feet stay flat on the floor, hip-width apart, and nothing sinks into it', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      let foot = Infinity, body = Infinity;
      for (const v of feet) foot = Math.min(foot, w[v * 3 + 1]);
      for (let v = 0; v < model.vertices; v++) body = Math.min(body, w[v * 3 + 1]);
      expect(Math.abs(foot)).toBeLessThan(0.006);
      expect(body).toBeGreaterThan(-0.004);
    }
    const s = frames[0].s;
    const width = s.joints['ankle.L'].x - s.joints['ankle.R'].x;
    expect(width).toBeGreaterThan(0.18);
    expect(width).toBeLessThan(0.32);
  });

  test('joints stay within natural ranges, palms facing in, thumbs up', () => {
    for (const { s, f } of frames) {
      for (const i of [0, 1]) {
        expect(s.knee[i]).toBeLessThan(8);
        expect(s.wristBend[i]).toBeLessThan(25);
        // A neutral forearm (palms facing the body's midline): little twist from the rig's rest.
        expect(s.wristTwist[i]).toBeLessThan(35);
      }
      // The handles stay in the arms' front-to-back plane, never turning across the body.
      for (const d of f.props.dumbbells!) expect(Math.abs(d.axis.x)).toBeLessThan(0.15);
    }
  });
});

describe('hammer curl: the dumbbells', () => {
  test('each dumbbell sits in its hand, centred on the handle', () => {
    for (const { f, s } of frames) {
      f.props.dumbbells!.forEach((d, i) => {
        // The hand holds the handle: the grip point lies on the handle's line.
        const g = s.grips[i].clone().sub(d.at);
        expect(g.sub(d.axis.clone().multiplyScalar(g.dot(d.axis))).length()).toBeLessThan(0.005);
      });
    }
    for (const i of meshFrames) {
      const w = skin(i), f = frames[i].f;
      for (const v of hands) {
        const p = new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]);
        for (const d of f.props.dumbbells!) expect(headClearance(p, d.at, d.axis)).toBeGreaterThan(-0.003);
      }
    }
  });

  test('the dumbbells never pass through the body', () => {
    for (const i of meshFrames) {
      const w = skin(i), f = frames[i].f;
      let worst = Infinity;
      for (let v = 0; v < model.vertices; v++) {
        if (handSet.has(v)) continue;
        const p = new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]);
        for (const d of f.props.dumbbells!) worst = Math.min(worst, headClearance(p, d.at, d.axis));
      }
      expect(worst).toBeGreaterThan(0.003);
    }
  });

  test('the dumbbells travel up on an arc in front of the body, mirrored left and right', () => {
    const ys = frames.map((f) => f.f.props.dumbbells![0].at.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.45);
    for (const { f, s } of frames) {
      const [a, b] = f.props.dumbbells!;
      expect(Math.abs(a.at.x + b.at.x)).toBeLessThan(1e-6);
      expect(Math.abs(a.at.y - b.at.y)).toBeLessThan(1e-6);
      // Always the elbow's forearm-length away: the forearm swings round the still elbow.
      const r = a.at.distanceTo(s.joints['elbow.L']);
      expect(r).toBeGreaterThan(0.25);
      expect(r).toBeLessThan(0.36);
    }
  });
});

describe('hammer curl: movement', () => {
  test('curls from almost straight arms to fully bent, and the loop is seamless', () => {
    const el = frames.map((f) => f.s.elbow[0]);
    expect(Math.min(...el)).toBeLessThan(14);
    expect(Math.max(...el)).toBeGreaterThan(120);
    expect(Math.max(...el)).toBeLessThan(135);
    expect(curlAt(0)).toBe(0);
    expect(curlAt((PHASES.up + PHASES.squeeze) / 2)).toBeGreaterThan(0.97);
    expectSeamless(model, hammerCurl);
  });

  test('moves smoothly', () => {
    expect(worstJerk(model, hammerCurl, ['wrist.L', 'wrist.R', 'elbow.L', 'headC'])).toBeLessThan(0.002);
  });

  test('never stops for long, and lowers more slowly than it lifts', () => {
    expect(longestStill(model, hammerCurl, ['wrist.L'])).toBeLessThan(0.35);
    expect(PHASES.down - PHASES.squeeze).toBeGreaterThan(1.5 * (PHASES.up - PHASES.bottom));
  });
});

describe('hammer curl: camera and highlighting', () => {
  test('every angle keeps the arms in clear view', () => { expectGoodCamera(model, hammerCurl); });

  test('highlights the biceps and forearms together', () => {
    const a = EXERCISE_ASSETS['ex-hammer'];
    expect(a.primary).toEqual(['biceps', 'forearms']);
    expect(a.secondary).toEqual([]);
    expect(a.status).toBe('verified');
    const mask = maskOf(model, a.primary);
    let n = 0;
    for (let v = 0; v < model.vertices; v++) n += mask[v];
    expect(n).toBeGreaterThan(200);
  });
});
