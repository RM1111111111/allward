/**
 * Verification for the jump rope (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { fitJumpRope, HOP, jumpRope, liftAt, ROPE, ropeAngle } from '../src/features/gym/anim/clips/jumpRope';
import { regionOf } from '../src/features/gym/anim/clips/common';
import { clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, jumpRope);
const { frames, skin, meshFrames, hands } = c;
const f = fitJumpRope(model);
const deg = (r: number) => (r * 180) / Math.PI;
type S = (typeof frames)[0]['s'];
const lean = (s: S) => {
  const d = mid(s, 'shoulder.L', 'shoulder.R').sub(mid(s, 'hip.L', 'hip.R'));
  return deg(Math.atan2(d.z, d.y));
};
const ropeLength = (p: Vector3[]) => p.slice(1).reduce((a, q, k) => a + q.distanceTo(p[k]), 0);

describeClipBasics(c, {
  name: 'jump rope', clip: jumpRope, primary: ['heart', 'calves'], secondary: ['quads', 'forearms', 'frontDelts'],
  smooth: ['hip.L', 'knee.L', 'ankle.L', 'wrist.L', 'headC'],
});

describe('jump rope: the bounce', () => {
  test('small jumps: the feet leave the floor by only a few centimetres, and land where they took off', () => {
    let high = 0;
    const b0 = frames[0].s.joints;
    for (const { s, t } of frames) {
      for (const k of ['ball.L', 'ball.R']) {
        const b = s.joints[k];
        expect(Math.hypot(b.x - b0[k].x, b.z - b0[k].z)).toBeLessThan(0.003);
        expect(b.y - b0[k].y).toBeCloseTo(liftAt(t), 3);
      }
      high = Math.max(high, liftAt(t));
    }
    expect(high).toBeGreaterThan(0.02);
    expect(high).toBeLessThan(0.06);
  });

  test('on the balls of the feet: the heels never touch the floor', () => {
    const heels = regionOf(model, (_x, y, z) => y < -7.9 && z < 0);
    for (const i of meshFrames) {
      const w = skin(i);
      let low = Infinity;
      for (const v of heels) low = Math.min(low, w[v * 3 + 1]);
      expect(low).toBeGreaterThan(0.01);
    }
  });

  test('tall and relaxed: knees give a little on landing, the trunk stays upright, over the balls of the feet', () => {
    for (const { s } of frames) {
      for (const k of s.knee) expect(k).toBeLessThan(30);
      expect(Math.abs(lean(s))).toBeLessThan(8);
    }
  });

  test('on the floor about half the time, one jump per turn of the rope', () => {
    expect(HOP.contact).toBeGreaterThan(0.35);
    expect(HOP.contact).toBeLessThan(0.65);
    expect(ropeAngle(1) - ropeAngle(0)).toBeCloseTo(2 * Math.PI, 9);
  });
});

describe('jump rope: arms and rope', () => {
  test('elbows by the sides and bent, hands on the handles, wrists firm', () => {
    for (const { s, f: fr } of frames) {
      for (const [i, sd] of [[0, '.L'], [1, '.R']] as const) {
        expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.002);
        expect(Math.abs(s.joints['elbow' + sd].x - s.joints['shoulder' + sd].x)).toBeLessThan(0.1);
        expect(s.elbow[i]).toBeGreaterThan(60);
        expect(s.elbow[i]).toBeLessThan(110);
        expect(Math.abs(s.wristBend[i])).toBeLessThan(20);
      }
    }
  });

  test('the rope keeps its length, brushes the floor at the bottom, and never goes through it', () => {
    const lens = frames.map(({ f: fr }) => ropeLength(fr.props.jumpRope!.rope));
    const avg = lens.reduce((a, b) => a + b, 0) / lens.length;
    for (const l of lens) expect(Math.abs(l / avg - 1)).toBeLessThan(0.05);
    let lowest = Infinity;
    for (const { f: fr } of frames) for (const p of fr.props.jumpRope!.rope) { expect(p.y).toBeGreaterThan(0); lowest = Math.min(lowest, p.y); }
    expect(lowest).toBeLessThan(0.02);
  });

  test('the rope passes under the feet only while they are in the air, and never through the body', () => {
    for (const i of meshFrames) {
      const w = skin(i), fr = frames[i].f;
      let gap = Infinity;
      for (const p of fr.props.jumpRope!.rope.slice(3, -3)) {
        for (let v = 0; v < model.vertices; v++) {
          if (hands.has(v)) continue;
          gap = Math.min(gap, Math.hypot(w[v * 3] - p.x, w[v * 3 + 1] - p.y, w[v * 3 + 2] - p.z));
        }
      }
      expect(gap).toBeGreaterThan(0.008);
    }
    // When the rope is down at the feet, they are off the floor.
    for (const { t, f: fr } of frames) {
      const low = Math.min(...fr.props.jumpRope!.rope.map((p) => p.y));
      if (low < 0.05) expect(liftAt(t)).toBeGreaterThan(0.6 * HOP.height);
    }
  });

  test('it clears the head as it goes over', () => {
    expect(ROPE.head).toBeGreaterThanOrEqual(0.1);
    expect(f.reach).toBeGreaterThan(0.8);
  });
});
