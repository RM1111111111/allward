/**
 * Verification for the rowing machine (shared checks in tests/helpers/clipSuite.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import {
  CATCH_SHIN, FEET, fitRowingMachine, HANDLE, PHASES, rowingMachine, SEAT, strokeAt,
} from '../src/features/gym/anim/clips/rowingMachine';
import { regionOf } from '../src/features/gym/anim/clips/common';
import { clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, rowingMachine);
const { frames, skin, meshFrames, hands } = c;
const f = fitRowingMachine(model);
const deg = (r: number) => (r * 180) / Math.PI;
type S = (typeof frames)[0]['s'];
/** The trunk's lean forward from upright: hips' middle to the shoulders' middle (degrees). */
const lean = (s: S) => {
  const d = mid(s, 'shoulder.L', 'shoulder.R').sub(mid(s, 'hip.L', 'hip.R'));
  return deg(Math.atan2(d.z, d.y));
};
const catchIndex = 0;
const finishIndex = frames.reduce((b, x, i) => (Math.abs(x.t - PHASES.drive) < Math.abs(frames[b].t - PHASES.drive) ? i : b), 0);

describeClipBasics(c, {
  name: 'rowing machine', clip: rowingMachine, primary: ['heart', 'upperBack', 'quads'], secondary: ['lats', 'glutes', 'hamstrings', 'biceps'],
  smooth: ['hip.L', 'knee.L', 'shoulder.L', 'wrist.L', 'headC'],
  // (The legs rest straight while the trunk and arms work at the finish: something is always moving.)
  still: ['knee.L', 'wrist.L', 'headC'],
});

describe('rowing machine: seat and feet', () => {
  test('sitting on the sliding seat the whole stroke, nothing sinking into it', () => {
    for (const i of meshFrames) {
      const w = skin(i), z0 = frames[i].f.props.erg!.seatZ;
      let low = Infinity;
      for (let v = 0; v < model.vertices; v++) {
        const x = w[v * 3], z = w[v * 3 + 2];
        if (Math.abs(x) < SEAT.width / 2 - 0.02 && Math.abs(z - z0) < SEAT.len / 2) low = Math.min(low, w[v * 3 + 1]);
      }
      expect(Math.abs(low - SEAT.top)).toBeLessThan(0.007);
    }
  });

  test('the seat slides with the hips, and only along the rail', () => {
    for (const { s, f: fr } of frames) expect(Math.abs(fr.props.erg!.seatZ - (mid(s, 'hip.L', 'hip.R').z - SEAT.behind))).toBeLessThan(0.002);
    expect(f.zCatch - f.zFinish).toBeGreaterThan(0.35);
  });

  test('the feet stay strapped to the plates: nothing passes through them, the balls of the feet stay put', () => {
    const n = new Vector3(0, Math.cos(FEET.pitch), -Math.sin(FEET.pitch));
    const face = new Vector3(0, f.erg.foot.y, f.erg.foot.z);
    const footV = regionOf(model, (_x, y) => y < -6.4);
    let closest = Infinity;
    for (const i of meshFrames) {
      const w = skin(i);
      for (const v of footV) closest = Math.min(closest, new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]).sub(face).dot(n));
    }
    expect(closest).toBeGreaterThan(-0.004);
    expect(closest).toBeLessThan(0.006);
    const b0 = frames[0].s.joints;
    for (const { s } of frames) for (const k of ['ball.L', 'ball.R']) expect(s.joints[k].distanceTo(b0[k])).toBeLessThan(0.006);
  });

  test('the heels lift a little at the catch and are down once the legs have pushed', () => {
    for (const { s, t } of frames) {
      const st = strokeAt(t);
      for (const a of s.ankle) expect(a).toBeLessThan(45);
      if (st.legs > 0.5) for (const k of ['ankle.L', 'ankle.R']) expect(s.joints[k].distanceTo(k === 'ankle.L' ? f.ankles[0] : f.ankles[1])).toBeLessThan(0.002);
    }
    expect(frames[catchIndex].s.joints['ankle.L'].distanceTo(f.ankles[0])).toBeGreaterThan(0.02);
  });
});

describe('rowing machine: the stroke', () => {
  test('the catch: shins near vertical, knees well bent, trunk forward from the hips, arms long', () => {
    const s = frames[catchIndex].s, J = s.joints;
    const shin = deg(Math.atan2(J['knee.L'].z - J['ankle.L'].z, J['knee.L'].y - J['ankle.L'].y));
    expect(Math.abs(shin - CATCH_SHIN)).toBeLessThan(2);
    expect(s.knee[0]).toBeGreaterThan(95);
    expect(lean(s)).toBeGreaterThan(15);
    expect(lean(s)).toBeLessThan(35);
    for (const e of s.elbow) expect(e).toBeLessThan(10);
  });

  test('the finish: legs long, leaning back a little, handle drawn to the lower ribs with the elbows past the body', () => {
    const s = frames[finishIndex].s, J = s.joints;
    for (const k of s.knee) expect(k).toBeLessThan(10);
    expect(lean(s)).toBeLessThan(-8);
    expect(lean(s)).toBeGreaterThan(-25);
    for (const sd of ['.L', '.R']) expect(J['elbow' + sd].z).toBeLessThan(J['shoulder' + sd].z - 0.05);
    const hipsMid = mid(s, 'hip.L', 'hip.R'), chest = mid(s, 'shoulder.L', 'shoulder.R');
    const h = frames[finishIndex].f.props.erg!.handle;
    expect(h.y).toBeGreaterThan(hipsMid.y + 0.15);
    expect(h.y).toBeLessThan(chest.y - 0.12);
  });

  test('legs, body, arms on the drive; arms, body, legs on the recovery', () => {
    for (const { t } of frames) {
      const st = strokeAt(t);
      if (t < PHASES.drive) {
        // The arms stay straight until the legs are nearly down, and the trunk swings only once they are well on their way.
        if (st.arms > 0.02) expect(st.legs).toBeGreaterThan(0.8);
        if (st.body > 0.02) expect(st.legs).toBeGreaterThan(0.25);
      } else {
        // The knees do not bend until the arms are straight and the trunk is well over.
        if (st.legs < 0.98) { expect(st.arms).toBeLessThan(0.02); expect(st.body).toBeLessThan(0.3); }
      }
    }
  });

  test('the recovery takes about twice as long as the drive', () => {
    const ratio = (1 - PHASES.drive) / PHASES.drive;
    expect(ratio).toBeGreaterThan(1.8);
    expect(ratio).toBeLessThan(2.2);
  });

  test('the back stays long: no rounding beyond a slight forward curve at the catch', () => {
    for (const { f: fr } of frames) for (const x of fr.body.spine) { expect(x).toBeLessThanOrEqual(0); expect(x).toBeGreaterThan(-0.08); }
  });
});

describe('rowing machine: the handle and chain', () => {
  test('both hands stay on the handle, which runs level; wrists flat', () => {
    for (const { s, f: fr } of frames) {
      const h = fr.props.erg!.handle;
      for (const i of [0, 1]) {
        expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.003);
        expect(Math.abs(fr.body.arms[i].grip.x)).toBeCloseTo(HANDLE.half, 6);
        expect(fr.body.arms[i].grip.y).toBeCloseTo(f.handleY, 6);
      }
      expect(h.y).toBeCloseTo(f.handleY, 6);
      for (const w of s.wristBend) expect(Math.abs(w)).toBeLessThan(20);
    }
  });

  test('the handle stays clear of the housing at the catch, and the chain leaves the housing at its height', () => {
    const h = f.erg.housing;
    const mouthZ = h.z - Math.sqrt(h.r * h.r - (f.handleY - h.y) ** 2);
    for (const { f: fr } of frames) expect(fr.props.erg!.handle.z).toBeLessThan(mouthZ - 0.08);
    expect(f.handleY).toBeLessThan(h.y + h.r);
  });

  test('the handle, and the arms, never pass through the body or the legs', () => {
    const armV = regionOf(model, (x, y) => Math.abs(x) > 2.4 && y > 3);
    const legV = regionOf(model, (_x, y) => y < 0.5 && y > -4);
    for (const i of meshFrames) {
      const w = skin(i), h = frames[i].f.props.erg!.handle;
      for (let v = 0; v < model.vertices; v++) {
        if (hands.has(v)) continue;
        const p = new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]);
        if (Math.abs(p.x) > f.erg.handle.half) continue;
        expect(Math.hypot(p.y - h.y, p.z - h.z)).toBeGreaterThan(HANDLE.r + 0.008);
      }
      let gap = Infinity;
      for (let a = 0; a < armV.length; a += 2) for (let b = 0; b < legV.length; b += 2) {
        const ai = armV[a] * 3, bi = legV[b] * 3;
        gap = Math.min(gap, (w[ai] - w[bi]) ** 2 + (w[ai + 1] - w[bi + 1]) ** 2 + (w[ai + 2] - w[bi + 2]) ** 2);
      }
      expect(Math.sqrt(gap)).toBeGreaterThan(0.02);
    }
  });
});
