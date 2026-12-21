/**
 * Verification for the dumbbell bench press and the dumbbell fly (shared checks in
 * tests/helpers/clipSuite.ts). Both lie on a plain flat bench, as fitted for the barbell bench press.
 */
import { Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { barPhase } from '../src/features/gym/anim/clips/benchPress';
import { BENCH, DUMBBELL, dumbbellBench, dumbbellFly, shoulderMid } from '../src/features/gym/anim/clips/lyingDumbbell';
import { angleDeg, clipContext, describeClipBasics, mid } from './helpers/clipSuite';

const model = humanModel();

/** How far a point is above the pad's top, where it is over the pad (Infinity elsewhere). */
const abovePad = (p: Vector3) =>
  Math.abs(p.x) < BENCH.width / 2 && p.z > BENCH.z0 && p.z < BENCH.z1 && p.y < BENCH.top + 0.2 && p.y > BENCH.top - 0.08 ? p.y - BENCH.top : Infinity;

const press = clipContext(model, dumbbellBench);
const fly = clipContext(model, dumbbellFly);

describeClipBasics(press, {
  name: 'dumbbell bench press', clip: dumbbellBench, primary: ['chest'], secondary: ['frontDelts', 'triceps'],
  smooth: ['wrist.L', 'wrist.R', 'elbow.L', 'headC'], feetPlanted: true,
  surfaces: (p) => abovePad(p), surfaceGap: -0.01,
});
describeClipBasics(fly, {
  name: 'dumbbell fly', clip: dumbbellFly, primary: ['chest'], secondary: ['frontDelts'],
  smooth: ['wrist.L', 'wrist.R', 'elbow.L', 'headC'], feetPlanted: true,
  surfaces: (p) => abovePad(p), surfaceGap: -0.01,
});

/** The elbow's angle out from the trunk, seen from above (0 = by the side, 90 = straight out). */
const flare = (s: (typeof press.frames)[number]['s']) => {
  const e = s.joints['elbow.L'].clone().sub(s.joints['shoulder.L']);
  return (Math.atan2(Math.abs(e.x), Math.abs(e.z)) * 180) / Math.PI;
};

describe('dumbbell bench press: the movement', () => {
  const { frames } = press;
  test('palms towards the feet: the handles lie across the body in one line, mirrored left and right', () => {
    for (const { f } of frames) {
      const [a, b] = f.props.dumbbells!;
      expect(Math.abs(a.axis.x)).toBeGreaterThan(0.99);
      expect(Math.abs(a.at.x + b.at.x)).toBeLessThan(1e-6);
      expect(Math.abs(a.at.y - b.at.y)).toBeLessThan(1e-6);
    }
  });

  test('straight arms over the shoulders at the top, the dumbbells close but not touching', () => {
    const top = frames[0];
    for (const i of [0, 1]) expect(top.s.elbow[i]).toBeLessThan(12);
    const [a, b] = top.f.props.dumbbells!;
    const gap = a.at.x - b.at.x - 2 * (DUMBBELL.handle / 2 + DUMBBELL.headW);
    expect(gap).toBeGreaterThan(0.02);
    expect(gap).toBeLessThan(0.2);
    expect(Math.abs(a.at.z - shoulderMid(top.s).z)).toBeLessThan(0.08);
  });

  test('at the bottom: handles level with the chest, elbows 45–70° out from the body, forearms upright', () => {
    const bottom = frames.find((f) => barPhase(f.t).p === 1)!;
    const { s, f } = bottom;
    expect(flare(s)).toBeGreaterThan(45);
    expect(flare(s)).toBeLessThan(70);
    for (const i of [0, 1]) expect(s.elbow[i]).toBeGreaterThan(95);
    const fore = s.joints['wrist.L'].clone().sub(s.joints['elbow.L']);
    expect(angleDeg(fore, new Vector3(0, 1, 0))).toBeLessThan(15);
    // The handle about level with the front of the chest (chest surface ~15 cm above the shoulder joints).
    const sh = shoulderMid(s);
    expect(f.props.dumbbells![0].at.y - sh.y).toBeGreaterThan(0.12);
    expect(f.props.dumbbells![0].at.y - sh.y).toBeLessThan(0.3);
    // The elbows do not drop far below the bench.
    expect(s.joints['elbow.L'].y).toBeGreaterThan(BENCH.top - 0.08);
  });

  test('wrists stay stacked: little bend at the wrist all the way', () => {
    for (const { s } of frames) for (const i of [0, 1]) expect(s.wristBend[i]).toBeLessThan(25);
  });
});

describe('dumbbell fly: the movement', () => {
  const { frames } = fly;
  test('palms facing each other: the handles run along the bench', () => {
    for (const { f } of frames) for (const d of f.props.dumbbells!) expect(Math.abs(d.axis.z)).toBeGreaterThan(0.95);
  });

  test('the elbows stay softly bent the whole way: never straight, never a press', () => {
    for (const { s } of frames) for (const i of [0, 1]) {
      expect(s.elbow[i]).toBeGreaterThan(10);
      expect(s.elbow[i]).toBeLessThan(30);
    }
  });

  test('the arms open wide in an arc, the elbows about level with the bench at the bottom', () => {
    const bottom = frames.find((f) => barPhase(f.t).p === 1)!;
    const { s, f } = bottom;
    expect(flare(s)).toBeGreaterThan(70);
    expect(Math.abs(s.joints['elbow.L'].y - BENCH.top)).toBeLessThan(0.06);
    // Wide: the dumbbells far out to the sides, still in front of the shoulders' line.
    expect(f.props.dumbbells![0].at.x).toBeGreaterThan(0.6);
    expect(f.props.dumbbells![0].at.z).toBeGreaterThan(shoulderMid(s).z);
    // Each dumbbell stays at a near-constant distance from its shoulder: an arc, not a press.
    const r = frames.map((g) => g.f.props.dumbbells![0].at.distanceTo(g.s.joints['shoulder.L']));
    expect(Math.max(...r) - Math.min(...r)).toBeLessThan(0.06);
  });

  test('the dumbbells meet over the chest at the top without touching', () => {
    const [a, b] = frames[0].f.props.dumbbells!;
    const gap = a.at.x - b.at.x - 2 * DUMBBELL.headR;
    expect(gap).toBeGreaterThan(0.02);
    expect(gap).toBeLessThan(0.3);
    const sh = mid(frames[0].s, 'shoulder.L', 'shoulder.R');
    expect(Math.abs(a.at.z - sh.z)).toBeLessThan(0.08);
  });
});
