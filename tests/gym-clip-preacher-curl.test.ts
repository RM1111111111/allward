/**
 * Verification for the preacher curl with an EZ bar (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, verticesOf } from '../src/features/gym/anim/rig';
import { curlAt, fitPreacher, outsidePad, PHASES, preacherCurl, SEAT, SECTION } from '../src/features/gym/anim/clips/preacherCurl';
import { angleDeg, clipContext, describeClipBasics } from './helpers/clipSuite';

const model = humanModel();
const R = rigOf(model);
const c = clipContext(model, preacherCurl);
const { frames, skin, meshFrames } = c;
const fit = fitPreacher(model);
const upperArms = verticesOf(model, [R.bone['upperArm.L'], R.bone['upperArm.R']], 0.5);

/** Outside the seat and the arm pad (negative inside either). */
function outsideBench(p: Vector3): number {
  const dx = Math.abs(p.x) - 0.17, dy = p.y - SEAT.top, dz = Math.abs(p.z - SEAT.z) - 0.15;
  const seat = dx < 0 && dy < 0 && dy > -0.07 && dz < 0 ? Math.max(dx, dy, dz) : 1;
  return Math.min(seat, outsidePad(fit.pad, p));
}

describeClipBasics(c, {
  name: 'preacher curl', clip: preacherCurl, primary: ['biceps'], secondary: ['forearms'],
  smooth: ['wrist.L', 'wrist.R', 'headC'], feetPlanted: true,
  surfaces: (p) => outsideBench(p), surfaceGap: -0.01,
});

describe('preacher curl: the upper arms stay on the pad', () => {
  test('the shoulders and elbows hold still: only the forearms move', () => {
    const j0 = frames[0].s.joints;
    for (const { s } of frames) {
      for (const k of ['elbow.L', 'elbow.R', 'shoulder.L', 'shoulder.R', 'headC', 'hip.L']) expect(s.joints[k].distanceTo(j0[k])).toBeLessThan(0.006);
    }
  });

  test('the backs of the upper arms rest on the pad: touching, not sunk in, at every point', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      let closest = Infinity;
      const n = new Vector3(0, Math.sin(fit.pad.angle), Math.cos(fit.pad.angle));
      const top = new Vector3(0, fit.pad.top[0], fit.pad.top[1]);
      const along = new Vector3(0, -Math.cos(fit.pad.angle), Math.sin(fit.pad.angle));
      for (const v of upperArms) {
        const d = new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]).sub(top);
        // Over the pad only (between its top edge and its far end).
        if (d.dot(along) > 0 && d.dot(along) < fit.pad.len) closest = Math.min(closest, d.dot(n));
      }
      expect(closest).toBeGreaterThan(-0.008);
      expect(closest).toBeLessThan(0.012);
    }
  });

  test('the upper arms slope down and forward along the pad', () => {
    const s = frames[0].s;
    const ua = s.joints['elbow.L'].clone().sub(s.joints['shoulder.L']);
    const fromVertical = angleDeg(ua, new Vector3(0, -1, 0));
    expect(fromVertical).toBeGreaterThan(35);
    expect(fromVertical).toBeLessThan(65);
    expect(ua.z).toBeGreaterThan(0);
  });
});

describe('preacher curl: the curl', () => {
  test('from almost straight (never locked) to the forearms close to vertical', () => {
    const el = frames.map((f) => f.s.elbow[0]);
    expect(Math.min(...el)).toBeGreaterThan(8);
    expect(Math.min(...el)).toBeLessThan(28);
    expect(Math.max(...el)).toBeGreaterThan(105);
    const top = frames.reduce((a, b) => (curlAt(b.t) > curlAt(a.t) ? b : a)).s;
    const fore = top.joints['wrist.L'].clone().sub(top.joints['elbow.L']);
    expect(angleDeg(fore, new Vector3(0, 1, 0))).toBeLessThan(25);
    for (const { s } of frames) for (const i of [0, 1]) expect(s.wristBend[i]).toBeLessThan(20);
  });

  test('lowers more slowly than it lifts', () => {
    expect(PHASES.down - PHASES.squeeze).toBeGreaterThan(1.5 * (PHASES.up - PHASES.bottom));
  });

  test('both hands stay on the wide angled grip, underhand, the bar level', () => {
    for (const { s, f } of frames) {
      [0, 1].forEach((i) => expect(s.grips[i].distanceTo(f.body.arms[i].grip)).toBeLessThan(0.001));
      expect(Math.abs(s.grips[0].x - SECTION.mid[0])).toBeLessThan(0.002);
      expect(Math.abs(s.grips[1].x + SECTION.mid[0])).toBeLessThan(0.002);
      expect(Math.abs(s.grips[0].y - s.grips[1].y)).toBeLessThan(0.001);
    }
  });
});
