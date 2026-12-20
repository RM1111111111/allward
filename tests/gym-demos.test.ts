import { BUILT_IN_EXERCISES } from '@/features/gym/logic';
import { EXERCISE_GUIDES } from '@/features/gym/guides';
import { EXERCISE_DEMOS } from '@/features/gym/demos';
import {
  BONES, capsulePath, demoJoints, dist, FLOOR_Y, poseAt, stillTime, twoBone,
  type Demo, type Limb, type Pose, type Pt,
} from '@/features/gym/demoRig';
import { cameraFor, demoShapes, demoView, smoothClosed, visibleMuscles, type DemoMuscles, type Shape } from '@/features/gym/demoArt';
import type { Muscle } from '@/features/gym/guides';

const musclesOf = (id: string): DemoMuscles => ({ primary: EXERCISE_GUIDES[id]?.primary ?? [], secondary: EXERCISE_GUIDES[id]?.secondary ?? [] });
/** Mean point of all the coordinates in the shapes painted in a tone. */
const centre = (shapes: Shape[], tone: string): Pt => {
  const xs: number[] = [], ys: number[] = [];
  for (const s of shapes) {
    if (s.tone !== tone || s.type !== 'path') continue;
    const n = (s.d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    for (let i = 0; i + 1 < n.length; i += 2) { xs.push(n[i]); ys.push(n[i + 1]); }
  }
  const m = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  return [m(xs), m(ys)];
};

/** Total screen area of the bright main-muscle paint (bounding boxes, roughly). */
const paintedArea = (shapes: Shape[]): number => shapes.reduce((sum, s) => {
  if (s.tone !== 'work' || s.type !== 'path') return sum;
  const n = (s.d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  const xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2 === 1);
  return sum + (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
}, 0);

const SAMPLES = Array.from({ length: 40 }, (_, i) => i / 40);
const entries = Object.entries(EXERCISE_DEMOS);
const limbKind = (l: Limb | undefined) => (!l ? 'none' : 'to' in l ? 'to' : 'rel' in l ? 'rel' : 'fk');
const foreshortened = (d: Demo, key: 'armN' | 'armF' | 'legN' | 'legF') => d.keys.some((k) => {
  const l = k[key];
  return !!l && (('fs' in l && l.fs !== undefined) || ('fs2' in l && l.fs2 !== undefined));
});

describe('exercise demonstrations', () => {
  // The 2D demos are the earlier system (no longer shown in the app). Exercises added in the
  // December 2026 library review have only the 3D pipeline, so they have no 2D demo.
  const ADDED_3D_ONLY = ['ex-incline-bench', 'ex-db-bench', 'ex-front-raise', 'ex-preacher', 'ex-oh-tri-ext', 'ex-goblet', 'ex-cable-crunch'];
  it('every earlier built-in exercise has a 2D demo, and no demo is orphaned', () => {
    const ids = BUILT_IN_EXERCISES.map((e) => e.id);
    expect(ids.filter((id) => !EXERCISE_DEMOS[id] && !ADDED_3D_ONLY.includes(id))).toEqual([]);
    expect(Object.keys(EXERCISE_DEMOS).filter((id) => !ids.includes(id))).toEqual([]);
  });

  it('keys of a demo describe the same limbs the same way, so they can be blended', () => {
    const bad: string[] = [];
    for (const [id, d] of entries) {
      for (const key of ['armN', 'armF', 'legN', 'legF'] as const) {
        const kinds = new Set(d.keys.map((k) => limbKind(k[key])));
        if (kinds.size > 1) bad.push(`${id}.${key}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('bones never stretch or shrink (except limbs drawn pointing at the camera)', () => {
    const bad: string[] = [];
    const near = (a: number, b: number) => Math.abs(a - b) < 0.05;
    for (const [id, d] of entries) {
      for (const t of SAMPLES) {
        const j = demoJoints(d, t);
        if (!foreshortened(d, 'armN') && !(near(dist(j.shoulderN, j.elbowN), BONES.upperArm) && near(dist(j.elbowN, j.handN), BONES.forearm))) bad.push(`${id} armN @${t}`);
        if (!foreshortened(d, 'armF') && !foreshortened(d, 'armN') && !(near(dist(j.shoulderF, j.elbowF), BONES.upperArm) && near(dist(j.elbowF, j.handF), BONES.forearm))) bad.push(`${id} armF @${t}`);
        if (!foreshortened(d, 'legN') && !(near(dist(j.hipN, j.kneeN), BONES.thigh) && near(dist(j.kneeN, j.ankleN), BONES.shin))) bad.push(`${id} legN @${t}`);
        if (!foreshortened(d, 'legF') && !foreshortened(d, 'legN') && !(near(dist(j.hipF, j.kneeF), BONES.thigh) && near(dist(j.kneeF, j.ankleF), BONES.shin))) bad.push(`${id} legF @${t}`);
        if (!near(dist(j.hip, j.shoulder), BONES.torso)) bad.push(`${id} torso @${t}`);
      }
    }
    expect(bad.slice(0, 6)).toEqual([]);
  });

  it('planted hands and feet actually reach their spot (bars, benches, the floor)', () => {
    const bad: string[] = [];
    for (const [id, d] of entries) {
      if ((d.view ?? 'side') !== 'side') continue;
      for (const key of ['armN', 'legN'] as const) {
        const targets = d.keys.map((k) => k[key]).map((l) => (l && 'to' in l ? l.to : null));
        if (targets.some((p) => !p)) continue;
        const fixed = targets.every((p) => p![0] === targets[0]![0] && p![1] === targets[0]![1]);
        if (!fixed || foreshortened(d, key)) continue;
        for (const t of SAMPLES) {
          const j = demoJoints(d, t);
          const end = key === 'armN' ? j.handN : j.ankleN;
          if (dist(end, targets[0] as Pt) > 2.5) { bad.push(`${id}.${key}`); break; }
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('the whole figure and its equipment stay inside the frame, which keeps a 6:5 shape', () => {
    const bad: string[] = [];
    for (const [id, d] of entries) {
      const muscles = musclesOf(id);
      const [x, y, w, h] = demoView(d, muscles).box;
      expect(w / h).toBeCloseTo(1.2, 2);
      const inside = (p: Pt, r = 0) => p[0] - r >= x - 3 && p[0] + r <= x + w + 3 && p[1] - r >= y - 3 && p[1] + r <= y + h + 3;
      for (const t of SAMPLES.filter((_, i) => i % 4 === 0)) {
        const ok = demoShapes(d, t, muscles).filter((s) => s.tone !== 'floor').every((s) => {
          if (s.type === 'circle' || s.type === 'ellipse') return inside([s.cx, s.cy]);
          if (s.type === 'line') return inside([s.x1, s.y1]) && inside([s.x2, s.y2]);
          const n = (s.d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
          for (let i = 0; i + 1 < n.length; i += 2) if (!inside([n[i], n[i + 1]])) return false;
          return true;
        });
        if (!ok) { bad.push(`${id} @${t}`); break; }
      }
    }
    expect(bad).toEqual([]);
  });

  it('feet never sink through the floor', () => {
    const bad: string[] = [];
    for (const [id, d] of entries) {
      if (d.floor === false) continue;
      for (const t of SAMPLES) {
        const j = demoJoints(d, t);
        if ([j.ankleN, j.ankleF].some((a) => a[1] > FLOOR_Y - 3) || [j.toeN, j.toeF].some((p) => p[1] > FLOOR_Y + 0.5)) { bad.push(id); break; }
      }
    }
    expect(bad).toEqual([]);
  });

  it('draws clean shapes at every moment (no NaN, nothing empty)', () => {
    for (const [id, d] of entries) {
      const muscles = musclesOf(id);
      for (const t of SAMPLES) {
        const shapes = demoShapes(d, t, muscles);
        expect(shapes.length).toBeGreaterThan(30);
        expect(JSON.stringify(shapes)).not.toMatch(/NaN|Infinity|null|undefined/);
        expect(shapes.every((s) => s.type !== 'path' || /^M[^]*$/.test(s.d))).toBe(true);
      }
    }
  });

  it('paints at least one main muscle on every strength exercise, and nothing for pure cardio muscles', () => {
    const none = BUILT_IN_EXERCISES.filter((e) => e.muscle !== 'cardio' && EXERCISE_DEMOS[e.id])
      .filter((e) => !visibleMuscles(EXERCISE_DEMOS[e.id], musclesOf(e.id)).some((m) => musclesOf(e.id).primary.includes(m)));
    expect(none.map((e) => e.id)).toEqual([]);
    for (const e of BUILT_IN_EXERCISES.filter((x) => x.muscle !== 'cardio' && EXERCISE_DEMOS[x.id])) {
      const shapes = demoShapes(EXERCISE_DEMOS[e.id], stillTime(EXERCISE_DEMOS[e.id]), musclesOf(e.id));
      expect(shapes.some((s) => s.tone === 'work')).toBe(true);
    }
    const run = demoShapes(EXERCISE_DEMOS['ex-run'], 0, { primary: ['heart'], secondary: [] });
    expect(run.some((s) => s.tone === 'work' || s.tone === 'work2')).toBe(false);
  });
});

describe('demo artwork', () => {
  const calf: Demo = EXERCISE_DEMOS['ex-calf'];
  const fromFront: Demo = { ...calf, camera: 'front' };
  const fromBehind: Demo = { ...calf, camera: 'rear' };
  const only = (m: Muscle, d: Demo): Shape[] => demoShapes(d, 0, { primary: [m], secondary: [] });
  const paints = (m: Muscle, d: Demo) => only(m, d).some((s) => s.tone === 'work');

  it('films from the front or from behind, whichever shows the main muscles', () => {
    expect(cameraFor(EXERCISE_DEMOS['ex-squat'], musclesOf('ex-squat'))).toBe('front');
    expect(cameraFor(EXERCISE_DEMOS['ex-bench'], musclesOf('ex-bench'))).toBe('front');
    expect(cameraFor(EXERCISE_DEMOS['ex-pullup'], musclesOf('ex-pullup'))).toBe('rear');
    expect(cameraFor(EXERCISE_DEMOS['ex-deadlift'], musclesOf('ex-deadlift'))).toBe('rear');
    // A demo can choose for itself.
    expect(cameraFor(fromFront, { primary: ['lats'], secondary: [] })).toBe('front');
  });

  it('only paints muscles that face the camera', () => {
    expect(paints('chest', fromFront)).toBe(true);
    expect(paints('abs', fromFront)).toBe(true);
    expect(paints('quads', fromFront)).toBe(true);
    // From behind, at most the outer edge of the chest peeks round the side.
    expect(paintedArea(only('chest', fromBehind))).toBeLessThan(paintedArea(only('chest', fromFront)) * 0.25);
    expect(paints('abs', fromBehind)).toBe(false);
    expect(paints('lats', fromBehind)).toBe(true);
    expect(paints('hamstrings', fromBehind)).toBe(true);
    expect(paints('calves', fromBehind)).toBe(true);
    // Pull-ups are filmed from behind: the lats show, the stomach does not.
    expect(visibleMuscles(EXERCISE_DEMOS['ex-pullup'], { primary: ['lats', 'upperBack'], secondary: ['abs'] })).toEqual(['lats', 'upperBack']);
  });

  it('puts each muscle in its place on the body', () => {
    // Chest sits high on the torso and abs low; quads below both; calves lowest.
    const y = (m: Muscle, d: Demo) => centre(only(m, d), 'work')[1];
    expect(y('chest', fromFront)).toBeLessThan(y('abs', fromFront));
    expect(y('abs', fromFront)).toBeLessThan(y('quads', fromFront));
    expect(y('upperBack', fromBehind)).toBeLessThan(y('lowerBack', fromBehind));
    expect(y('hamstrings', fromBehind)).toBeLessThan(y('calves', fromBehind));
    // Raising the arms out to the side turns the side of the shoulder up to the camera.
    expect(demoShapes(EXERCISE_DEMOS['ex-lateral'], 0.5, { primary: ['sideDelts'], secondary: [] }).some((s) => s.tone === 'work')).toBe(true);
  });

  it('main muscles are bright and helping muscles soft', () => {
    const shapes = demoShapes(fromFront, 0, { primary: ['chest'], secondary: ['quads'] });
    expect(shapes.some((s) => s.tone === 'work')).toBe(true);
    expect(shapes.some((s) => s.tone === 'work2')).toBe(true);
  });

  it('is lit and shaded, and draws the equipment in 3D', () => {
    const bench = demoShapes(EXERCISE_DEMOS['ex-bench'], 0, musclesOf('ex-bench'));
    expect(bench.some((s) => s.tone === 'hi')).toBe(true);
    expect(bench.some((s) => s.tone === 'shade')).toBe(true);
    expect(bench.filter((s) => s.tone === 'pad').length).toBeGreaterThanOrEqual(2); // the bench's top and its sides
    // Smooth shading ramps across each body part, and shorts over the hips.
    expect(bench.some((s) => s.type === 'path' && !!s.grad && s.grad.stops.length > 2)).toBe(true);
    expect(bench.some((s) => s.tone === 'shorts' && s.type === 'path' && !!s.clip)).toBe(true);
    // Both hands hold the bar: one on each side of the body.
    expect(EXERCISE_DEMOS['ex-bench'].grip).toBeGreaterThan(15);
  });

  it('smooth outlines are closed curves', () => {
    expect(smoothClosed([[0, 0], [10, 0], [10, 10], [0, 10]])).toMatch(/^M0 0(C[-\d. ]+){4}Z$/);
  });
});

describe('demo rig', () => {
  it('two-bone IK keeps bone lengths and reaches reachable targets', () => {
    const r = twoBone([0, 0], [30, 20], 29, 27, 1);
    expect(dist([0, 0], r.joint)).toBeCloseTo(29, 5);
    expect(dist(r.joint, r.end)).toBeCloseTo(27, 5);
    expect(dist(r.end, [30, 20])).toBeLessThan(0.01);
    // Out of reach: the limb straightens towards the target instead.
    const far = twoBone([0, 0], [200, 0], 29, 27, 1);
    expect(far.end[0]).toBeCloseTo(56, 1);
    // The bend flag picks the side the joint folds to.
    expect(twoBone([0, 0], [0, 40], 29, 27, 1).joint[0]).toBeLessThan(0);
    expect(twoBone([0, 0], [0, 40], 29, 27, -1).joint[0]).toBeGreaterThan(0);
  });

  it('ease loops pause on each key and wrap around', () => {
    const a: Pose = { hip: [0, 0], torso: -90, armN: { fk: [90, 90] }, legN: { fk: [90, 90] } };
    const b: Pose = { ...a, hip: [10, 0] };
    const d: Demo = { ms: 1000, keys: [{ ...a, hold: 1, move: 1 }, { ...b, hold: 1, move: 1 }] };
    expect(poseAt(d, 0.1).hip[0]).toBe(0);
    expect(poseAt(d, 0.375).hip[0]).toBeCloseTo(5, 5);
    expect(poseAt(d, 0.6).hip[0]).toBe(10);
    expect(poseAt(d, 1.1).hip[0]).toBe(0);
    expect(stillTime(d)).toBeGreaterThan(0.5);
    expect(stillTime(d)).toBeLessThan(0.55);
  });

  it('smooth loops are continuous across the wrap', () => {
    for (const [, d] of entries.filter(([, d]) => d.loop === 'smooth')) {
      const a = demoJoints(d, 0.9999), b = demoJoints(d, 0);
      expect(dist(a.ankleN, b.ankleN)).toBeLessThan(1);
      expect(dist(a.handN, b.handN)).toBeLessThan(1);
    }
  });

  it('capsules are closed paths, and degenerate ones become circles', () => {
    expect(capsulePath([0, 0], [40, 0], 8, 6)).toMatch(/^M.*Z$/);
    expect(capsulePath([0, 0], [1, 0], 8, 6)).toMatch(/a8 8/);
  });
});
