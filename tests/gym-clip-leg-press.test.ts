/**
 * Verification for the 45° leg press demonstration (see tests/helpers/clipChecks.ts for the
 * checks every clip shares).
 */
import { Mesh, Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, verticesOf } from '../src/features/gym/anim/rig';
import {
  ALONG, backRegion, bellyRegion, BOTTOM_KNEE, depthAt, FEET, fitLegPress, HANDLE_AXIS, headRegion, legPress, PHASES, plateAt, reach,
  SEAT_UP, seatRegion, THIGH_CLEAR, thighGap, thighRegion, TOP_KNEE, TRUNK_OUT,
} from '../src/features/gym/anim/clips/legPress';
import { kitMaterials, legPressMachine } from '../src/features/gym/anim/equipment';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import { expectGoodCamera, expectRealBones, expectSeamless, longestStill, sampleClip, skinner, worstJerk } from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, legPress, N);
const skin = skinner(model, frames);
const machine = legPress.prepare(model).kit!.legPress!;
const f = fitLegPress(model);
const back = backRegion(model), head = headRegion(model), seat = seatRegion(model);
const belly = bellyRegion(model), thighs = thighRegion(model);
const feet = { L: verticesOf(model, [R.bone['foot.L']], 0.5), R: verticesOf(model, [R.bone['foot.R']], 0.5) };
const topFrame = frames[0];
const bottomFrame = frames.find((x) => x.t >= (PHASES.lower + PHASES.bottom) / 2)!;
const meshFrames = [...Array.from({ length: N / 8 }, (_, i) => i * 8), Math.round(N * PHASES.lower) + 2];
const knee = (s: (typeof frames)[number]['s']) => (s.knee[0] + s.knee[1]) / 2;
const deg = (r: number) => (r * 180) / Math.PI;

/** The sole verts of one foot: the lowest layer at rest (rest units, dm). */
const soles = (vs: ArrayLike<number>) => Array.from(vs).filter((v) => model.positions[v * 3 + 1] < -7.6);

describe('leg press clip: machine and sled', () => {
  test('the sled runs straight up and down the 45° rails, and goes deep enough to matter', () => {
    const a = plateAt(machine, f.top), b = plateAt(machine, f.bottom);
    const d = a.clone().sub(b);
    expect(deg(d.angleTo(ALONG))).toBeLessThan(0.01);
    expect(d.length()).toBeGreaterThan(0.25);
    for (const { f: fr } of frames) {
      expect(fr.props.sled!).toBeGreaterThanOrEqual(f.bottom - 1e-9);
      expect(fr.props.sled!).toBeLessThanOrEqual(f.top + 1e-9);
    }
  });

  test('the machine’s sled follows the frame’s travel along the rails', () => {
    const g = legPressMachine(kitMaterials({ steel: '#ccc', frame: '#444', plate: '#222', pad: '#333', rubber: '#111' }), machine);
    const meshes = () => { const out: Mesh[] = []; g.traverse((o) => { if (o instanceof Mesh) out.push(o); }); return out; };
    const at = (sled: number) => { g.userData.update({ sled, legPress: machine }); g.updateMatrixWorld(true); return meshes().map((m) => m.getWorldPosition(new Vector3())); };
    const top = at(f.top), bottom = at(f.bottom);
    const moved = top.map((p, i) => p.clone().sub(bottom[i])).filter((d) => d.length() > 1e-6);
    // The sled's parts move together, exactly the travel along the rails; the frame stays put.
    expect(moved.length).toBeGreaterThan(5);
    for (const d of moved) {
      expect(Math.abs(d.length() - (f.top - f.bottom))).toBeLessThan(1e-6);
      expect(deg(d.angleTo(ALONG))).toBeLessThan(0.01);
    }
    expect(moved.length).toBeLessThan(top.length - 5);
  });

  test('both hands hold the angled handles beside the seat, wrists comfortable', () => {
    for (const { s, f: fr } of frames) {
      for (const i of [0, 1]) {
        expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.003);
        expect(fr.body.arms[i].axis.distanceTo(HANDLE_AXIS)).toBeLessThan(1e-9);
        expect(s.wristBend[i]).toBeLessThan(30);
      }
    }
  });
});

describe('leg press clip: body on the machine', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('the back, the head and the glutes stay on their pads the whole time, without sinking into them', () => {
    for (const { s } of frames) {
      for (const [verts, dir, face] of [[back, TRUNK_OUT, machine.back], [head, TRUNK_OUT, machine.headRest], [seat, SEAT_UP, machine.seat]] as const) {
        const d = reach(model, s, verts, dir) - face;
        expect(d).toBeLessThan(0.001);
        expect(d).toBeGreaterThan(-0.012);
      }
    }
  });

  test('the hips stay down on the seat: the pelvis does not move or roll up as the knees come in', () => {
    const h0 = topFrame.s.joints['hip.L'];
    for (const { s } of frames) expect(s.joints['hip.L'].distanceTo(h0)).toBeLessThan(1e-6);
  });

  test('both feet stay flat on the footplate, heels and toes down, pressing in only a little', () => {
    for (const i of meshFrames) {
      const w = skin(i), face = plateAt(machine, frames[i].f.props.sled!).dot(ALONG);
      // Nothing passes through the footplate.
      let far = -Infinity;
      for (let v = 0; v < model.vertices; v++) far = Math.max(far, ALONG.x * w[v * 3] + ALONG.y * w[v * 3 + 1] + ALONG.z * w[v * 3 + 2]);
      expect(far - face).toBeLessThan(0.008);
      for (const vs of [feet.L, feet.R]) {
        const sole = soles(vs);
        const z = sole.map((v) => model.positions[v * 3 + 2]).sort((a, b) => a - b);
        const midZ = z[Math.floor(z.length / 2)];
        // The heel half and the toe half of each sole both reach the plate.
        for (const half of [sole.filter((v) => model.positions[v * 3 + 2] < midZ), sole.filter((v) => model.positions[v * 3 + 2] >= midZ)]) {
          let m = -Infinity;
          for (const v of half) m = Math.max(m, ALONG.x * w[v * 3] + ALONG.y * w[v * 3 + 1] + ALONG.z * w[v * 3 + 2]);
          expect(Math.abs(m - face)).toBeLessThan(0.008);
        }
      }
    }
  });

  test('feet hip-width, knees tracking over the toes: never caving in', () => {
    for (const { s } of frames) {
      expect(Math.abs(s.joints['ankle.L'].x - s.joints['ankle.R'].x - 2 * FEET.half)).toBeLessThan(0.002);
      for (const [sd, sx] of [['.L', 1], ['.R', -1]] as const) {
        const kx = s.joints['knee' + sd].x * sx;
        expect(kx).toBeGreaterThan(FEET.half - 0.03);
        expect(kx).toBeLessThan(FEET.half + 0.07);
      }
    }
  });
});

describe('leg press clip: movement', () => {
  test('at the top the knees are just short of locked; at the bottom they bend past 90°', () => {
    expect(Math.abs(knee(topFrame.s) - TOP_KNEE)).toBeLessThan(1);
    expect(Math.abs(knee(bottomFrame.s) - BOTTOM_KNEE)).toBeLessThan(2);
    for (const { s } of frames) expect(knee(s)).toBeGreaterThan(TOP_KNEE - 1);
  });

  test('the thighs come towards the chest but never squash into the belly (the lower back stays down)', () => {
    for (const { s } of frames) expect(thighGap(model, s, thighs, belly)).toBeGreaterThan(THIGH_CLEAR - 0.002);
    expect(thighGap(model, bottomFrame.s, thighs, belly)).toBeLessThan(thighGap(model, topFrame.s, thighs, belly) - 0.1);
  });

  test('joints stay within natural ranges', () => {
    for (const { s } of frames) {
      for (const i of [0, 1]) {
        expect(s.elbow[i]).toBeLessThan(110);
        expect(s.wristTwist[i]).toBeLessThan(48);
        expect(s.ankle[i]).toBeLessThan(55);
      }
      // Ankle flexion: the shin-to-foot angle stays between about 40° of dorsiflexion and a little pointing.
      const shin = s.joints['knee.L'].clone().sub(s.joints['ankle.L']);
      const foot = s.joints['toe.L'].clone().sub(s.joints['heel.L']);
      const a = deg(shin.angleTo(foot));
      expect(a).toBeGreaterThan(50);
      expect(a).toBeLessThan(100);
    }
  });

  test('starts and ends with the legs extended, so the loop is seamless', () => {
    expect(depthAt(0)).toBe(0);
    expect(depthAt(PHASES.bottom - 0.001)).toBeGreaterThan(0.99);
    expectSeamless(model, legPress);
  });

  test('moves smoothly: no jumps, snaps or teleporting', () => {
    expect(worstJerk(model, legPress, ['knee.L', 'ankle.L', 'toe.L', 'hip.L', 'headC'])).toBeLessThan(0.002);
  });

  test('never stops for long', () => {
    expect(longestStill(model, legPress, ['knee.L', 'ankle.L'])).toBeLessThan(0.35);
  });

  test('lowers under control, more slowly than it presses', () => {
    expect(PHASES.lower - PHASES.top).toBeGreaterThan(1.1 * (PHASES.press - PHASES.bottom));
  });

  test('the fit is done once per figure', () => {
    expect(fitLegPress(model)).toBe(fitLegPress(model));
  });
});

describe('leg press clip: camera and highlighting', () => {
  test('every angle keeps the legs, hips and trunk in clear view', () => {
    expectGoodCamera(model, legPress);
  });

  test('quads and glutes are the main muscles, hamstrings and adductors assist, on real muscle regions', () => {
    const a = EXERCISE_ASSETS['ex-leg-press'];
    expect(a.primary).toEqual(['quads', 'glutes']);
    expect(a.secondary).toEqual(['hamstrings', 'adductors']);
    for (const m of [...a.primary, ...a.secondary]) expect(model.muscles[m]?.index.length).toBeGreaterThan(100);
    expect(a.equipmentConfig).toEqual(['legPress']);
    expect(a.status).toBe('verified');
  });
});
