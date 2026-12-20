/**
 * Verification for the dumbbell lateral raise demonstration (shared checks in tests/helpers/clipChecks.ts).
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, verticesOf } from '../src/features/gym/anim/rig';
import {
  fitLateralRaise, LIGHT_DUMBBELL, lateralRaise, midFeet, PHASES, raiseAt, RAISE, systemCentre,
} from '../src/features/gym/anim/clips/lateralRaise';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, sampleClip, skinner, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, lateralRaise, N);
const skin = skinner(model, frames);
const bottom = frames[0];
const topIndex = frames.findIndex((f) => f.t >= (PHASES.up + PHASES.top) / 2);
const top = frames[topIndex];
const meshFrames = [...Array.from({ length: N / 8 }, (_, i) => i * 8), topIndex];
const handBones = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + sd]);
const handSet = new Set(Array.from(verticesOf(model, [...handBones('.L'), ...handBones('.R')], 0.05)));
const feet = Array.from(verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5));
const deg = (r: number) => (r * 180) / Math.PI;
const SIDES = [['.L', 1], ['.R', -1]] as const;

/** How far a point is outside a dumbbell's heads (negative inside one). */
function outsideHeads(p: Vector3, at: Vector3, axis: Vector3): number {
  const h = LIGHT_DUMBBELL.headW / 2;
  let best = Infinity;
  for (const s of [-1, 1]) {
    const d = p.clone().sub(at.clone().addScaledVector(axis, s * (LIGHT_DUMBBELL.handle / 2 + h)));
    const a = Math.abs(d.dot(axis)), r = d.addScaledVector(axis, -d.dot(axis)).length();
    best = Math.min(best, a <= h ? r - LIGHT_DUMBBELL.headR : r <= LIGHT_DUMBBELL.headR ? a - h : Math.hypot(r - LIGHT_DUMBBELL.headR, a - h));
  }
  return best;
}

describe('lateral raise: body and balance', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('no swinging: the hips, head and feet do not move, and the trunk stays tipped forward only a touch', () => {
    const J0 = bottom.s.joints;
    for (const { s } of frames) {
      for (const k of ['hip.L', 'hip.R', 'headC', 'ankle.L', 'ankle.R']) expect(s.joints[k].distanceTo(J0[k])).toBeLessThan(0.002);
      const hip = s.joints['hip.L'].clone().lerp(s.joints['hip.R'], 0.5), sh = s.joints['shoulder.L'].clone().lerp(s.joints['shoulder.R'], 0.5);
      const lean = deg(Math.atan2(sh.z - hip.z, sh.y - hip.y));
      expect(lean).toBeGreaterThan(0);
      expect(lean).toBeLessThan(10);
    }
  });

  test('no shrug: the shoulders rise under 2.5 cm (the blade turning up), not towards the ears', () => {
    for (const [sd] of SIDES) {
      const rise = top.s.joints['shoulder' + sd].y - bottom.s.joints['shoulder' + sd].y;
      expect(rise).toBeLessThan(0.025);
      expect(top.f.body.depress).toBeGreaterThan(bottom.f.body.depress);
    }
  });

  test('balanced with the dumbbells over the middle of the feet; feet flat; knees soft', () => {
    for (const { s, f } of frames) {
      const c = systemCentre(s, f.props.dumbbells!.map((d) => d.at));
      expect(Math.abs(c.z - midFeet(s).z)).toBeLessThan(0.035);
      for (const i of [0, 1]) { expect(s.knee[i]).toBeGreaterThan(2); expect(s.knee[i]).toBeLessThan(8); }
    }
    for (const i of meshFrames) {
      const w = skin(i);
      expect(Math.abs(feet.reduce((m, v) => Math.min(m, w[v * 3 + 1]), Infinity))).toBeLessThan(0.006);
    }
  });

  test('the fit is done once per figure', () => {
    expect(fitLateralRaise(model)).toBe(fitLateralRaise(model));
  });
});

describe('lateral raise: the arms', () => {
  test('the elbows keep the same slight bend all the way', () => {
    for (const { s } of frames) for (const i of [0, 1]) expect(Math.abs(s.elbow[i] - RAISE.elbow)).toBeLessThan(1.5);
  });

  test('the arms rise from by the sides to level with the shoulders, no higher', () => {
    for (const [sd] of SIDES) {
      const ua = (s: (typeof frames)[number]['s']) => s.joints['elbow' + sd].clone().sub(s.joints['shoulder' + sd]);
      const out = (s: (typeof frames)[number]['s']) => deg(Math.acos(-ua(s).y / ua(s).length()));
      expect(out(bottom.s)).toBeLessThan(15);
      expect(out(top.s)).toBeGreaterThan(82);
      expect(out(top.s)).toBeLessThan(95);
      expect(Math.abs(top.s.joints['elbow' + sd].y - top.s.joints['shoulder' + sd].y)).toBeLessThan(0.04);
    }
  });

  test('out to the sides, a little in front of the body (the plane of the shoulder blades), symmetrically', () => {
    for (const [sd, s] of SIDES) {
      const ua = top.s.joints['elbow' + sd].clone().sub(top.s.joints['shoulder' + sd]);
      const forward = deg(Math.atan2(ua.z, s * ua.x));
      expect(forward).toBeGreaterThan(15);
      expect(forward).toBeLessThan(35);
    }
    for (const { s } of frames) {
      const l = s.joints['wrist.L'], r = s.joints['wrist.R'];
      expect(Math.abs(l.x + r.x)).toBeLessThan(0.002);
      expect(Math.abs(l.y - r.y)).toBeLessThan(0.002);
      expect(Math.abs(l.z - r.z)).toBeLessThan(0.002);
    }
  });

  test('leading with the elbows: at the top the hands are no higher than the elbows, palms facing the floor', () => {
    for (const [sd] of SIDES) expect(top.s.joints['wrist' + sd].y).toBeLessThanOrEqual(top.s.joints['elbow' + sd].y);
    for (const d of top.f.props.dumbbells!) expect(Math.abs(d.axis.y)).toBeLessThan(0.05);
  });

  test('joints stay within natural ranges: straight wrists, little twist', () => {
    for (const { s } of frames) {
      for (const i of [0, 1]) {
        expect(s.wristBend[i]).toBeLessThan(15);
        expect(s.wristTwist[i]).toBeLessThan(30);
      }
    }
  });
});

describe('lateral raise: the dumbbells', () => {
  test('held in the hands: each grip lands within 2 mm, centred in the hand', () => {
    for (const { s, f } of frames) {
      for (const i of [0, 1]) {
        expect(s.grips[i].distanceTo(f.body.arms[i].grip)).toBeLessThan(0.002);
        expect(f.props.dumbbells![i].at.distanceTo(s.grips[i])).toBeLessThan(0.1);
      }
    }
  });

  test('never pass into the body and stay well off the floor', () => {
    for (const i of meshFrames) {
      const w = skin(i);
      for (const d of frames[i].f.props.dumbbells!) {
        let clear = Infinity;
        for (let v = 0; v < model.vertices; v++) {
          if (handSet.has(v)) continue;
          clear = Math.min(clear, outsideHeads(new Vector3(w[v * 3], w[v * 3 + 1], w[v * 3 + 2]), d.at, d.axis));
        }
        expect(clear).toBeGreaterThan(0.015);
        expect(d.at.y - LIGHT_DUMBBELL.headR).toBeGreaterThan(0.5);
      }
    }
  });
});

describe('lateral raise: movement', () => {
  test('starts and ends with the arms down, so the loop is seamless', () => {
    expect(raiseAt(0)).toBe(0);
    expect(raiseAt(PHASES.top - 0.001)).toBeGreaterThan(0.97);
    expectSeamless(model, lateralRaise);
  });

  test('moves smoothly: no jumps, snaps or teleporting', () => {
    expect(worstJerk(model, lateralRaise, ['shoulder.L', 'elbow.L', 'wrist.L', 'elbow.R', 'wrist.R'])).toBeLessThan(0.002);
  });

  test('never stops for long', () => {
    expect(longestStill(model, lateralRaise, ['elbow.L', 'wrist.L'])).toBeLessThan(0.3);
  });

  test('lowers more slowly than it raises', () => {
    expect(PHASES.down - PHASES.top).toBeGreaterThan(1.4 * (PHASES.up - PHASES.bottom));
  });
});

describe('lateral raise: camera and highlighting', () => {
  test('every angle keeps both arms and the trunk in clear view', () => {
    expectGoodCamera(model, lateralRaise);
  });

  test('side shoulders are the main muscle, traps assist, on real muscle regions', () => {
    const a = EXERCISE_ASSETS['ex-lateral'];
    expect(a.status).toBe('verified');
    expect(a.primary).toEqual(['sideDelts']);
    expect(a.secondary).toEqual(['traps']);
    expect(lateralRaise.side).toBeUndefined();
    for (const m of [...a.primary, ...a.secondary]) expect(model.muscles[m]?.index.length).toBeGreaterThan(100);
  });
});
