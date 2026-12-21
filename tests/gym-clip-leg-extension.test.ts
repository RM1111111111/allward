/**
 * Verification for the machine leg extension (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { extendAt, fitLegExtension, KNEE, legExtension, PHASES, SEAT } from '../src/features/gym/anim/clips/legExtension';
import { clipContext, describeClipBasics } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, legExtension);
const { frames, skin, meshFrames } = c;
const f = fitLegExtension(model);
const m = f.machine;
const bottomIndex = frames.reduce((b, x, i) => (extendAt(x.t) < extendAt(frames[b].t) ? i : b), 0);
const topIndex = frames.reduce((b, x, i) => (extendAt(x.t) > extendAt(frames[b].t) ? i : b), 0);

describeClipBasics(c, {
  name: 'leg extension', clip: legExtension, primary: ['quads'], secondary: [],
  smooth: ['ankle.L', 'ankle.R', 'knee.L', 'toe.L'], still: ['ankle.L', 'ankle.R'],
});

describe('leg extension: seated', () => {
  test('only the lower legs move: hips, knees, trunk and hands stay put', () => {
    const j0 = frames[0].s.joints;
    for (const { s, f: fr } of frames) {
      for (const k of ['hip.L', 'hip.R', 'shoulder.L', 'headC']) expect(s.joints[k].distanceTo(j0[k])).toBeLessThan(0.002);
      for (const k of ['knee.L', 'knee.R']) expect(s.joints[k].distanceTo(j0[k])).toBeLessThan(0.012);
      for (const i of [0, 1]) expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.002);
    }
  });

  test('sitting on the seat with the back on the pad, nothing passing into either', () => {
    const n = new Vector3(0, Math.sin(m.backAngle!), Math.cos(m.backAngle!));
    const face = new Vector3(0, SEAT.top, m.backZ!).dot(n);
    for (const i of meshFrames) {
      const w = skin(i);
      let seat = Infinity, back = Infinity;
      for (let v = 0; v < model.vertices; v++) {
        const p = new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]);
        if (Math.abs(p.x) < 0.2 && p.z > m.seatZ0! && p.z < m.seatZ1! && p.y > SEAT.top - 0.08) seat = Math.min(seat, p.y);
        if (Math.abs(p.x) < 0.2 && p.y > SEAT.top + 0.05 && p.y < SEAT.top + 0.62) back = Math.min(back, p.dot(n) - face);
      }
      expect(Math.abs(seat - SEAT.top)).toBeLessThan(0.007);
      expect(back).toBeGreaterThan(-0.004);
      expect(back).toBeLessThan(0.01);
    }
  });

  test('the knees are on the pivot’s line, the backs of the knees at the seat’s edge', () => {
    const k = frames[0].s.joints['knee.L'];
    expect(Math.abs(k.y - m.pivotY)).toBeLessThan(0.012);
    expect(Math.abs(k.z - m.pivotZ)).toBeLessThan(0.012);
    expect(m.seatZ1!).toBeLessThan(k.z);
    expect(m.seatZ1!).toBeGreaterThan(k.z - 0.14);
  });
});

describe('leg extension: the lift', () => {
  test('from about a right angle at the knee to almost straight', () => {
    expect(frames[bottomIndex].s.knee[0]).toBeGreaterThan(KNEE.bottom - 4);
    expect(frames[topIndex].s.knee[0]).toBeLessThan(14);
    for (const { s } of frames) expect(Math.abs(s.knee[0] - s.knee[1])).toBeLessThan(1);
  });

  test('the roller rides on the front of the lower shins, never sinking into them', () => {
    for (const i of meshFrames) {
      const w = skin(i), r = frames[i].f.props.roller!;
      let gap = Infinity;
      for (let v = 0; v < model.vertices; v++) {
        if (Math.abs(w[v * 3]) > 0.2) continue;
        gap = Math.min(gap, Math.hypot(w[v * 3 + 1] - r.y, w[v * 3 + 2] - r.z) - m.padR);
      }
      expect(gap).toBeGreaterThan(-0.005);
      expect(gap).toBeLessThan(0.01);
      // Its distance from the pivot is fixed (a rigid lever).
      expect(Math.hypot(r.y - m.pivotY, r.z - m.pivotZ)).toBeCloseTo(Math.hypot(frames[0].f.props.roller!.y - m.pivotY, frames[0].f.props.roller!.z - m.pivotZ), 6);
    }
  });

  test('the feet clear the floor and the frame, and it lowers more slowly than it lifts', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      for (let v = 0; v < model.vertices; v++) expect(w[v * 3 + 1]).toBeGreaterThan(0.01);
    }
    expect(PHASES.down - PHASES.squeeze).toBeGreaterThan(PHASES.up - PHASES.bottom);
  });
});
