/**
 * Verification for the barbell curl demonstration (shared checks in
 * tests/helpers/clipChecks.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, verticesOf } from '../src/features/gym/anim/rig';
import { maskOf } from '../src/features/gym/anim/bodyMaterial';
import { BAR } from '../src/features/gym/anim/clips/benchPress';
import { midFeet } from '../src/features/gym/anim/clips/dumbbellCurl';
import { barbellCurl, curlAt, handVerts, PHASES, systemCentre, WRIST_X } from '../src/features/gym/anim/clips/barbellCurl';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, sampleClip, skinner, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, barbellCurl, N);
const skin = skinner(model, frames);
const meshFrames = [...Array.from({ length: N / 6 }, (_, i) => i * 6), Math.round(N * PHASES.up), Math.round(N * 0.85), Math.round(N * 0.95)];
const hands = handVerts(model);
const handSet = new Set(hands);
const feet = verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5);
const deg = (r: number) => (r * 180) / Math.PI;

/** Distance from a point to the bar's shaft between the collars (negative inside). */
const shaftClearance = (p: Vector3, bar: Vector3) =>
  Math.abs(p.x) > BAR.collar ? Infinity : Math.hypot(p.y - bar.y, p.z - bar.z) - BAR.r;

describe('barbell curl: body and balance', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('the elbows stay still, just in front of the sides, through the whole curl', () => {
    const e0 = frames[0].s.joints;
    for (const { s } of frames) {
      for (const sd of ['.L', '.R']) {
        expect(s.joints['elbow' + sd].distanceTo(e0['elbow' + sd])).toBeLessThan(0.005);
        const off = s.joints['elbow' + sd].clone().sub(s.joints['shoulder' + sd]);
        expect(Math.abs(off.x)).toBeLessThan(0.08);
        expect(off.z).toBeGreaterThan(-0.02);
        expect(off.z).toBeLessThan(0.08);
      }
    }
  });

  test('no swinging or leaning back: the trunk, head and feet do not move', () => {
    const J0 = frames[0].s.joints;
    for (const { s } of frames) {
      for (const k of ['hip.L', 'hip.R', 'shoulder.L', 'shoulder.R', 'headC', 'ankle.L', 'ankle.R']) {
        expect(s.joints[k].distanceTo(J0[k])).toBeLessThan(0.003);
      }
      const hip = s.joints['hip.L'].clone().lerp(s.joints['hip.R'], 0.5), sh = s.joints['shoulder.L'].clone().lerp(s.joints['shoulder.R'], 0.5);
      expect(deg(Math.atan2(Math.abs(sh.z - hip.z), sh.y - hip.y))).toBeLessThan(5);
    }
  });

  test('the weight, bar included, stays over the middle of the feet', () => {
    for (const { f, s } of frames) {
      const c = systemCentre(s, f.props.bar!), m = midFeet(s);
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

  test('joints stay within natural ranges, palms up on the bar', () => {
    for (const { s } of frames) {
      for (const i of [0, 1]) {
        expect(s.knee[i]).toBeLessThan(8);
        expect(s.wristBend[i]).toBeLessThan(25);
        // An underhand grip: the forearms turned palm-up from the rig's palm-down rest.
        expect(s.wristTwist[i]).toBeGreaterThan(55);
        expect(s.wristTwist[i]).toBeLessThan(125);
      }
    }
  });
});

describe('barbell curl: the bar', () => {
  test('both hands hold one rigid, level bar at shoulder width', () => {
    for (const { f, s } of frames) {
      const bar = f.props.bar!;
      expect(Math.abs(bar.x)).toBeLessThan(1e-9);
      for (const i of [0, 1]) {
        // The grip point lies on the bar's line.
        expect(Math.hypot(s.grips[i].y - bar.y, s.grips[i].z - bar.z)).toBeLessThan(0.004);
        // The wrists keep their width: the hands never slide along the bar.
        expect(Math.abs(Math.abs(s.joints[i ? 'wrist.R' : 'wrist.L'].x) - WRIST_X)).toBeLessThan(0.01);
      }
    }
  });

  test('the bar never passes through the body or the hands, and clears the thighs at the bottom', () => {
    for (const i of meshFrames) {
      const w = skin(i), bar = frames[i].f.props.bar!;
      let worst = Infinity, hand = Infinity;
      for (let v = 0; v < model.vertices; v++) {
        const c = shaftClearance(new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]), bar);
        if (handSet.has(v)) hand = Math.min(hand, c);
        else worst = Math.min(worst, c);
      }
      expect(worst).toBeGreaterThan(0.004);
      expect(hand).toBeGreaterThan(-0.004);
    }
  });

  test('the bar travels up an arc in front of the body', () => {
    const ys = frames.map((f) => f.f.props.bar!.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.45);
    for (const { f, s } of frames) {
      const sh = s.joints['shoulder.L'];
      expect(f.props.bar!.z).toBeGreaterThan(sh.z + 0.05);
      // Below the shoulders even at the top: the curl does not finish with the bar at the chin.
      expect(f.props.bar!.y).toBeLessThan(sh.y - 0.04);
    }
  });
});

describe('barbell curl: movement', () => {
  test('curls from almost straight arms to fully bent, and the loop is seamless', () => {
    const el = frames.map((f) => f.s.elbow[0]);
    expect(Math.min(...el)).toBeLessThan(15);
    expect(Math.max(...el)).toBeGreaterThan(120);
    expect(Math.max(...el)).toBeLessThan(135);
    expect(curlAt(0)).toBe(0);
    expect(curlAt((PHASES.up + PHASES.squeeze) / 2)).toBeGreaterThan(0.97);
    expectSeamless(model, barbellCurl);
  });

  test('moves smoothly', () => {
    expect(worstJerk(model, barbellCurl, ['wrist.L', 'wrist.R', 'elbow.L', 'headC'])).toBeLessThan(0.002);
  });

  test('never stops for long, and lowers more slowly than it lifts', () => {
    expect(longestStill(model, barbellCurl, ['wrist.L'])).toBeLessThan(0.35);
    expect(PHASES.down - PHASES.squeeze).toBeGreaterThan(1.5 * (PHASES.up - PHASES.bottom));
  });
});

describe('barbell curl: camera and highlighting', () => {
  test('every angle keeps the arms in clear view', () => { expectGoodCamera(model, barbellCurl); });

  test('highlights the biceps, with the forearms helping', () => {
    const a = EXERCISE_ASSETS['ex-curl'];
    expect(a.primary).toEqual(['biceps']);
    expect(a.secondary).toEqual(['forearms']);
    expect(a.status).toBe('verified');
    const mask = maskOf(model, a.primary);
    let n = 0;
    for (let v = 0; v < model.vertices; v++) n += mask[v];
    expect(n).toBeGreaterThan(200);
  });
});
