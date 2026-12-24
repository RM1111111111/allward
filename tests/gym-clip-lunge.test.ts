/**
 * Verification for the walking lunge (shared checks in tests/helpers/clipSuite.ts): two lunges a
 * loop, one on each leg, travelling forward with the camera; the feet stay put against the
 * floor's painted lines, which move back past the walker at the walk's speed.
 */
import { humanModel } from '../src/features/gym/human/humanData';
import {
  BOTTOM, fitWalkingLunge, LEAN, lineGap, STEP, travelAt, walkingLunge,
} from '../src/features/gym/anim/clips/walkingLunge';
import { regionOf } from '../src/features/gym/anim/clips/common';
import { centreOfMass, rigOf, solveBody, verticesOf } from '../src/features/gym/anim/rig';
import { clipContext, describeClipBasics } from './helpers/clipSuite';

const model = humanModel();
const c = clipContext(model, walkingLunge);
const { frames, skin, meshFrames } = c;
const f = fitWalkingLunge(model);
const R = rigOf(model);
const D2R = Math.PI / 180;
const sd = (i: number) => (i ? '.R' : '.L');
const footV = [0, 1].map((i) => verticesOf(model, ['foot', 'toes'].map((b) => R.bone[b + sd(i)]).filter((b) => b !== undefined), 0.3));
const lowOf = (w: Float32Array, vs: ArrayLike<number>) => { let m = Infinity; for (let n = 0; n < vs.length; n++) m = Math.min(m, w[vs[n] * 3 + 1]); return m; };
const kneeY = R.lm('knee.L').y;
const kneeV = [1, -1].map((s) => regionOf(model, (x, y, z) => s * x > 0.2 && Math.abs(y - kneeY) < 0.7 && z > 0));
/** The part of a lunge (0 → 1) and which foot stands in front at its end. */
const partOf = (t: number) => { const u = ((t % 1) + 1) % 1; const half = u < 0.5 ? 0 : 1; return { s: u * 2 - half, stand: half, swing: 1 - half }; };
const near = (t: number) => frames.reduce((b, x, i) => (Math.abs(x.t - t) < Math.abs(frames[b].t - t) ? i : b), 0);

describeClipBasics(c, {
  name: 'walking lunge', clip: walkingLunge, primary: ['quads', 'glutes'], secondary: ['hamstrings', 'adductors', 'calves'],
  smooth: ['hip.L', 'knee.L', 'knee.R', 'ankle.L', 'ankle.R', 'headC'],
});

describe('walking lunge: travelling', () => {
  test('the floor moves back at the walk\'s speed, two strides a loop, and its lines meet up at the loop\'s end', () => {
    for (const { t, f: fr } of frames) {
      expect(fr.props.floor!.travel).toBeCloseTo(travelAt(f, t) - f.bottom.z, 9);
      expect(fr.props.floor!.gap).toBe(lineGap(f));
    }
    const n = (2 * f.stride) / lineGap(f);
    expect(Math.abs(n - Math.round(n))).toBeLessThan(1e-9);
    expect(lineGap(f)).toBeGreaterThan(0.3);
    expect(lineGap(f)).toBeLessThan(0.7);
  });

  test('a foot on the floor never slides against it', () => {
    // Over each foot's time on the floor, the point it rests on (the ball, or the heel as it
    // lands) stays at one place on the floor.
    for (const i of [0, 1]) {
      const seen: { key: string; at: number[] }[] = [];
      for (const { t, s, f: fr } of frames) {
        const leg = fr.body.legs[i], { s: p, swing } = partOf(t);
        const inAir = swing === i && p > STEP.off && p < STEP.land;
        if (inAir) continue;
        const travel = fr.props.floor!.travel;
        const pitch = leg.footPitch ?? 0;
        const contact = pitch > 1e-6 ? s.joints['heel' + sd(i)] : s.joints['ball' + sd(i)];
        // Which stance this is: by where on the floor it is.
        const z = contact.z + travel;
        let st = seen.find((x) => Math.abs(x.at[0] - z) < 0.2);
        if (!st) { st = { key: `${i}@${z.toFixed(2)}`, at: [] }; seen.push(st); }
        st.at.push(z);
        expect(Math.abs(contact.x - (i ? -1 : 1) * 0.1)).toBeLessThan(0.05);
      }
      for (const st of seen) {
        const lo = Math.min(...st.at), hi = Math.max(...st.at);
        expect(hi - lo).toBeLessThan(0.004);
      }
      // A stance a stride apart for each step.
      expect(seen.length).toBeGreaterThanOrEqual(2);
    }
  });

  test('the feet rest on the floor through each stance and clear it as they swing through', () => {
    for (const i of meshFrames) {
      const w = skin(i), { s: p, swing } = partOf(frames[i].t);
      for (const k of [0, 1]) {
        const low = lowOf(w, footV[k]);
        const air = swing === k && p > STEP.off && p < STEP.land;
        if (!air) expect(Math.abs(low)).toBeLessThan(0.006);
      }
    }
    // Passing the standing foot, the swinging one is well off the floor.
    for (const t of [STEP.top / 2, 0.5 + STEP.top / 2]) {
      const i = near(t), { swing } = partOf(frames[i].t);
      expect(lowOf(skin(i), footV[swing])).toBeGreaterThan(0.03);
    }
  });

  test('the legs take turns: left foot in front at the start, right foot in front halfway', () => {
    const a = frames[near(0)].s, b = frames[near(0.5)].s;
    expect(a.joints['ankle.L'].z - a.joints['ankle.R'].z).toBeGreaterThan(0.6);
    expect(b.joints['ankle.R'].z - b.joints['ankle.L'].z).toBeGreaterThan(0.6);
    // The step is a long one.
    expect(f.stride).toBeGreaterThan(0.75);
    expect(f.stride).toBeLessThan(1.1);
  });
});

describe('walking lunge: the lunge', () => {
  for (const [t, front, back] of [[0, 0, 1], [0.5, 1, 0]] as const) {
    test(`at the bottom (${front ? 'right' : 'left'} leg in front): front thigh about level, knee over the toes, back knee just off the floor`, () => {
      const i = near(t), s = frames[i].s, F = sd(front);
      const hip = s.joints['hip' + F], knee = s.joints['knee' + F], ankle = s.joints['ankle' + F], toe = s.joints['toe' + F];
      const thigh = Math.asin((hip.y - knee.y) / R.len.thigh) / D2R;
      expect(Math.abs(thigh - BOTTOM.thigh)).toBeLessThan(2);
      // The knee is in front of the ankle a little, but not past the toes.
      expect(knee.z - ankle.z).toBeGreaterThan(0.02);
      expect(knee.z).toBeLessThan(toe.z);
      // The knee is over the foot, not caving in.
      expect(Math.abs(knee.x - ankle.x)).toBeLessThan(0.05);
      const w = skin(i);
      const clear = lowOf(w, kneeV[back]);
      expect(clear).toBeGreaterThan(0.02);
      expect(clear).toBeLessThan(0.09);
      // The back foot is up on its ball.
      expect(s.joints['heel' + sd(back)].y - s.joints['ball' + sd(back)].y).toBeGreaterThan(0.06);
    });
  }

  test('the trunk stays upright and the body stands tall between lunges', () => {
    for (const { f: fr } of frames) {
      const lean = 2 * Math.asin(Math.abs(fr.body.orient.x));
      expect(lean).toBeLessThanOrEqual(Math.max(LEAN.top, LEAN.bottom) + 1e-6);
    }
    for (const t of [STEP.top / 2, 0.5 + STEP.top / 2]) {
      const s = frames[near(t)].s, { stand } = partOf(t);
      // Standing on the leading leg, knee almost straight.
      expect(s.knee[stand]).toBeLessThan(18);
    }
  });

  test('the weight, with its momentum, stays over the feet', () => {
    // On the floor's frame: the centre of mass, and with its speed the point it is heading for
    // (the extrapolated centre of mass: centre + speed / sqrt(g / height)).
    const p = walkingLunge.prepare(model), n = 400;
    const at = Array.from({ length: n + 1 }, (_, k) => {
      const t = k / n, s = solveBody(model, p.sample(t).body), travel = p.sample(t).props.floor!.travel;
      return { t, s, travel, c: centreOfMass(s).z + travel, h: centreOfMass(s).y };
    });
    for (let k = 1; k < n; k++) {
      const { t, s, travel, c, h } = at[k];
      const v = (at[k + 1].c - at[k - 1].c) / ((2 / n) * walkingLunge.seconds);
      const x = c + v / Math.sqrt(9.81 / h);
      const { s: q, stand, swing } = partOf(t);
      const on = (i: number, j: string) => s.joints[j + sd(i)].z + travel;
      if (q > STEP.off && q < STEP.land) {
        // On one foot: moving onto it from its heel end, and never further on than where the
        // swinging foot comes down to catch it.
        expect(x).toBeGreaterThan(on(stand, 'heel') - 0.01);
        const lands = at[Math.round(((stand + STEP.land) / 2) * n)];
        expect(x).toBeLessThan(lands.s.joints['heel' + sd(swing)].z + lands.travel);
      } else {
        // On both feet: between them.
        const zs = [0, 1].flatMap((i) => [on(i, 'heel'), on(i, 'toe')]);
        expect(c).toBeGreaterThan(Math.min(...zs));
        expect(c).toBeLessThan(Math.max(...zs));
      }
      expect(Math.abs(centreOfMass(s).x)).toBeLessThan(0.12);
    }
  });

  test('hands and feet reach where they are placed, the whole way through', () => {
    for (const { s, f: fr } of frames) {
      for (const i of [0, 1]) {
        expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.003);
        expect(s.joints[i ? 'ankle.R' : 'ankle.L'].distanceTo(fr.body.legs[i].ankle!)).toBeLessThan(0.003);
      }
    }
    // Same everywhere in the loop, not only at the sampled frames.
    const p = walkingLunge.prepare(model);
    for (let k = 0; k < 200; k++) {
      const fr = p.sample(k / 200), s = solveBody(model, fr.body);
      for (const i of [0, 1]) expect(s.joints[i ? 'ankle.R' : 'ankle.L'].distanceTo(fr.body.legs[i].ankle!)).toBeLessThan(0.003);
    }
  });
});
